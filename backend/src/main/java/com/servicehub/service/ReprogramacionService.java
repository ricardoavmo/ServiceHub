package com.servicehub.service;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.security.AuthorizationService;
import com.servicehub.security.RealtimeSolicitudPublisher;
import com.servicehub.service.notification.ExternalNotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Servicio de reprogramación bilateral de citas:
 * - Cliente o técnico proponen un nuevo horario; identidad deducida exclusivamente del JWT.
 * - La otra parte debe aceptar o rechazar explícitamente (nadie puede aceptar su propia propuesta -> 409).
 * - Valida disponibilidad semanal, bloqueos y no-solapamiento con tiempo de traslado antes de proponer y al confirmar.
 * - Registra en EventoTimeline y AuditLog, y notifica por los canales activos.
 */
@Service
@RequiredArgsConstructor
public class ReprogramacionService {

    private static final String ROL_CLIENTE = "cliente";
    private static final String ROL_PROFESIONAL = "profesional";
    private static final Set<EstadoSolicitud> ESTADOS_REPROGRAMABLES = Set.of(
            EstadoSolicitud.SOLICITADA,
            EstadoSolicitud.NEGOCIACION,
            EstadoSolicitud.ASIGNADA
    );

    private final SolicitudRepository solicitudRepository;
    private final SolicitudService solicitudService;
    private final PropuestaReprogramacionRepository reprogramacionRepo;
    private final AgendaTecnicoService agendaTecnicoService;
    private final UsuarioRepository usuarioRepo;
    private final AuthorizationService authz;
    private final EventoTimelineRepository timelineRepo;
    private final AuditLogRepository auditRepo;
    private final NotificacionRepository notificacionRepo;
    private final ExternalNotificationService externalNotificationService;
    private final SimpMessagingTemplate messagingTemplate;
    private final RealtimeSolicitudPublisher realtimeSolicitudPublisher;

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarPropuestas(Long solicitudId) {
        return reprogramacionRepo.findBySolicitudIdOrderByIdAsc(solicitudId).stream()
                .map(this::toMap)
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> proponerReprogramacion(
            Long solicitudId,
            String nuevaFecha,
            String nuevaHora,
            String motivo,
            Authentication auth) {
        SolicitudServicio sol = solicitudRepository.findByIdWithLock(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));
        if (!ESTADOS_REPROGRAMABLES.contains(sol.getEstado())) {
            throw new IllegalStateException(
                    "Solo se puede reprogramar un servicio antes de que inicie la ruta (estado actual: " + sol.getEstado() + ").");
        }

        PartyActor actor = resolvePartyActor(sol, auth);
        if (nuevaFecha == null || nuevaFecha.isBlank() || nuevaHora == null || nuevaHora.isBlank()) {
            throw new IllegalArgumentException("Debes indicar la nueva fecha (YYYY-MM-DD) y nueva hora (HH:mm).");
        }

        LocalDate fecha;
        LocalTime hora;
        try {
            fecha = LocalDate.parse(nuevaFecha.trim());
            hora = LocalTime.parse(nuevaHora.trim());
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("Formato de fecha u hora de reprogramación inválido.");
        }

        LocalDateTime citaPropuesta = LocalDateTime.of(fecha, hora);
        LocalDateTime currentTime = LocalDateTime.now();
        if (citaPropuesta.isBefore(currentTime.minusMinutes(1))) {
            throw new IllegalArgumentException("El nuevo horario propuesto debe ser futuro.");
        }

        if (nuevaFecha.trim().equals(sol.getFechaProgramada()) && nuevaHora.trim().equals(sol.getHoraProgramada())) {
            throw new IllegalArgumentException("El nuevo horario propuesto debe ser distinto al horario actual de la cita.");
        }

        if (sol.getTecnicoAsignado() != null) {
            agendaTecnicoService.validarDisponibilidadYSolapamiento(
                    sol.getTecnicoAsignado(),
                    nuevaFecha.trim(),
                    nuevaHora.trim(),
                    sol.getLatitudServicio(),
                    sol.getLongitudServicio(),
                    sol.getId());
        }

        reprogramacionRepo.findFirstBySolicitudIdAndEstadoOrderByIdDesc(solicitudId, EstadoOferta.PENDIENTE)
                .ifPresent(prev -> {
                    if (prev.getProposedByRole().equalsIgnoreCase(actor.role())) {
                        throw new IllegalStateException(
                                "Ya tienes una propuesta de reprogramación pendiente; espera la respuesta de la otra parte.");
                    }
                    prev.setEstado(EstadoOferta.REEMPLAZADA);
                    prev.setRespondedAt(currentTime);
                    prev.setRespondedByRol(actor.role());
                    reprogramacionRepo.save(prev);
                });

        String cleanMotivo = (motivo == null || motivo.isBlank())
                ? "Solicitud de ajuste de fecha y hora"
                : (motivo.trim().length() > 450 ? motivo.trim().substring(0, 450) : motivo.trim());

        PropuestaReprogramacion saved = reprogramacionRepo.save(PropuestaReprogramacion.builder()
                .solicitud(sol)
                .proposedByRole(actor.role())
                .proposedByName(actor.displayName())
                .nuevaFecha(fecha.toString())
                .nuevaHora(hora.toString())
                .motivo(cleanMotivo)
                .estado(EstadoOferta.PENDIENTE)
                .createdAt(currentTime)
                .build());

        String codigo = sol.getCodigo() != null ? sol.getCodigo() : "#" + sol.getId();
        String detalle = actor.displayName() + " propuso reprogramar al " + fecha + " a las " + hora + ".";

        timelineRepo.save(EventoTimeline.builder()
                .solicitud(sol)
                .status(sol.getEstado().name())
                .label("Reprogramación propuesta: " + fecha + " · " + hora)
                .actor(actor.displayName() + " (" + actor.role() + ")")
                .note(cleanMotivo)
                .timestamp(currentTime)
                .build());

        auditRepo.save(AuditLog.builder()
                .actor(actor.username() + " [" + actor.role().toUpperCase(Locale.ROOT) + "]")
                .action("REPROGRAMACION_PROPUESTA")
                .target(codigo + " -> " + fecha + " " + hora)
                .timestamp(currentTime)
                .build());

        String targetRole = ROL_CLIENTE.equals(actor.role()) ? ROL_PROFESIONAL : ROL_CLIENTE;
        notificacionRepo.save(Notificacion.builder()
                .targetRole(targetRole)
                .solicitud(sol)
                .type("reprogramacion")
                .title("Nueva propuesta de horario en " + codigo)
                .message(detalle)
                .build());

        Map<String, String> vars = Map.of("codigo", codigo, "detalle", detalle);
        if (ROL_CLIENTE.equals(actor.role()) && sol.getTecnicoAsignado() != null) {
            externalNotificationService.notifyTecnicoAsync(
                    sol.getTecnicoAsignado(), TipoEventoNotificacion.REPROGRAMACION_PROPUESTA, vars);
        } else if (ROL_PROFESIONAL.equals(actor.role()) && sol.getCliente() != null) {
            externalNotificationService.notifyClienteAsync(
                    sol.getCliente(), TipoEventoNotificacion.REPROGRAMACION_PROPUESTA, vars);
        }

        messagingTemplate.convertAndSend("/topic/contratos/" + solicitudId + "/reprogramaciones", (Object) listarPropuestas(solicitudId));
        return toMap(saved);
    }

    @Transactional(rollbackFor = Exception.class)
    public SolicitudDTO.Response responderReprogramacion(
            Long solicitudId,
            Long propuestaId,
            boolean aceptar,
            String motivoRespuesta,
            Authentication auth) {
        SolicitudServicio sol = solicitudRepository.findByIdWithLock(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));
        if (!ESTADOS_REPROGRAMABLES.contains(sol.getEstado())) {
            throw new IllegalStateException("El contrato ya no admite reprogramación en estado " + sol.getEstado() + ".");
        }

        PartyActor actor = resolvePartyActor(sol, auth);
        PropuestaReprogramacion prop = reprogramacionRepo.findById(propuestaId)
                .orElseThrow(() -> new ResourceNotFoundException("Propuesta de reprogramación no encontrada id: " + propuestaId));

        if (!prop.getSolicitud().getId().equals(solicitudId)) {
            throw new IllegalArgumentException("La propuesta no pertenece al contrato indicado.");
        }
        if (prop.getEstado() != EstadoOferta.PENDIENTE) {
            throw new IllegalStateException("Esta propuesta de reprogramación ya fue respondida (" + prop.getEstado() + ").");
        }

        // Regla de confirmación de ambas partes: nadie puede aceptar su propia propuesta
        if (prop.getProposedByRole().equalsIgnoreCase(actor.role())) {
            throw new IllegalStateException(
                    "No puedes responder ni confirmar tu propia propuesta de reprogramación; la otra parte debe confirmarla.");
        }

        LocalDateTime currentTime = LocalDateTime.now();
        String codigo = sol.getCodigo() != null ? sol.getCodigo() : "#" + sol.getId();

        if (aceptar) {
            if (sol.getTecnicoAsignado() != null) {
                agendaTecnicoService.validarDisponibilidadYSolapamiento(
                        sol.getTecnicoAsignado(),
                        prop.getNuevaFecha(),
                        prop.getNuevaHora(),
                        sol.getLatitudServicio(),
                        sol.getLongitudServicio(),
                        sol.getId());
            }
            prop.setEstado(EstadoOferta.ACEPTADA);
            prop.setRespondedAt(currentTime);
            prop.setRespondedByRol(actor.role());
            reprogramacionRepo.save(prop);

            sol.setFechaProgramada(prop.getNuevaFecha());
            sol.setHoraProgramada(prop.getNuevaHora());
            sol.setReminder24hSent(false);
            sol.setReminder1hSent(false);
            solicitudRepository.save(sol);

            String detalle = "Nuevo horario confirmado por ambas partes: " + prop.getNuevaFecha() + " a las " + prop.getNuevaHora() + ".";
            timelineRepo.save(EventoTimeline.builder()
                    .solicitud(sol)
                    .status(sol.getEstado().name())
                    .label("Reprogramación confirmada: " + prop.getNuevaFecha() + " · " + prop.getNuevaHora())
                    .actor(actor.displayName() + " (" + actor.role() + ")")
                    .note(motivoRespuesta != null && !motivoRespuesta.isBlank() ? motivoRespuesta.trim() : detalle)
                    .timestamp(currentTime)
                    .build());

            auditRepo.save(AuditLog.builder()
                    .actor(actor.username() + " [" + actor.role().toUpperCase(Locale.ROOT) + "]")
                    .action("REPROGRAMACION_CONFIRMADA")
                    .target(codigo + " -> " + prop.getNuevaFecha() + " " + prop.getNuevaHora())
                    .timestamp(currentTime)
                    .build());

            Map<String, String> vars = Map.of("codigo", codigo, "detalle", detalle);
            if (sol.getCliente() != null) {
                externalNotificationService.notifyClienteAsync(
                        sol.getCliente(), TipoEventoNotificacion.REPROGRAMACION_CONFIRMADA, vars);
            }
            if (sol.getTecnicoAsignado() != null) {
                externalNotificationService.notifyTecnicoAsync(
                        sol.getTecnicoAsignado(), TipoEventoNotificacion.REPROGRAMACION_CONFIRMADA, vars);
            }
        } else {
            prop.setEstado(EstadoOferta.RECHAZADA);
            prop.setRespondedAt(currentTime);
            prop.setRespondedByRol(actor.role());
            reprogramacionRepo.save(prop);

            String detalle = "Se mantiene el horario actual (" + sol.getFechaProgramada() + " " + sol.getHoraProgramada() + ").";
            timelineRepo.save(EventoTimeline.builder()
                    .solicitud(sol)
                    .status(sol.getEstado().name())
                    .label("Propuesta de reprogramación rechazada")
                    .actor(actor.displayName() + " (" + actor.role() + ")")
                    .note(motivoRespuesta != null && !motivoRespuesta.isBlank() ? motivoRespuesta.trim() : detalle)
                    .timestamp(currentTime)
                    .build());

            auditRepo.save(AuditLog.builder()
                    .actor(actor.username() + " [" + actor.role().toUpperCase(Locale.ROOT) + "]")
                    .action("REPROGRAMACION_RECHAZADA")
                    .target(codigo)
                    .timestamp(currentTime)
                    .build());

            Map<String, String> vars = Map.of("codigo", codigo, "detalle", detalle);
            if (ROL_CLIENTE.equals(actor.role()) && sol.getTecnicoAsignado() != null) {
                externalNotificationService.notifyTecnicoAsync(
                        sol.getTecnicoAsignado(), TipoEventoNotificacion.REPROGRAMACION_RECHAZADA, vars);
            } else if (ROL_PROFESIONAL.equals(actor.role()) && sol.getCliente() != null) {
                externalNotificationService.notifyClienteAsync(
                        sol.getCliente(), TipoEventoNotificacion.REPROGRAMACION_RECHAZADA, vars);
            }
        }

        SolicitudDTO.Response resp = solicitudService.toResponse(sol);
        realtimeSolicitudPublisher.publish(resp);
        messagingTemplate.convertAndSend("/topic/contratos/" + solicitudId + "/reprogramaciones", (Object) listarPropuestas(solicitudId));
        return resp;
    }

    private PartyActor resolvePartyActor(SolicitudServicio sol, Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            throw new AccessDeniedException("Autenticación requerida");
        }
        Usuario user = usuarioRepo.findByUsername(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Usuario no encontrado"));

        if (user.getRol() == Rol.ADMIN) {
            throw new IllegalStateException("El administrador no propone ni acepta reprogramaciones en nombre de las partes.");
        }
        if (user.getRol() == Rol.CLIENTE) {
            if (user.getCliente() == null || sol.getCliente() == null
                    || !user.getCliente().getId().equals(sol.getCliente().getId())) {
                throw new AccessDeniedException("No eres el cliente titular de este contrato.");
            }
            String fullName = (user.getCliente().getNombre() + " " + user.getCliente().getApellido()).trim();
            return new PartyActor(ROL_CLIENTE, fullName, user.getUsername());
        }
        if (user.getRol() == Rol.TECNICO) {
            Tecnico tec = authz.resolveTecnico(user);
            if (tec == null || sol.getTecnicoAsignado() == null
                    || !tec.getId().equals(sol.getTecnicoAsignado().getId())) {
                throw new AccessDeniedException("No eres el técnico asignado a este contrato.");
            }
            String fullName = (tec.getNombre() + " " + tec.getApellido()).trim();
            return new PartyActor(ROL_PROFESIONAL, fullName, user.getUsername());
        }
        throw new AccessDeniedException("Rol no autorizado.");
    }

    private Map<String, Object> toMap(PropuestaReprogramacion p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("solicitudId", p.getSolicitud().getId());
        m.put("proposedByRole", p.getProposedByRole());
        m.put("proposedByName", p.getProposedByName());
        m.put("nuevaFecha", p.getNuevaFecha());
        m.put("nuevaHora", p.getNuevaHora());
        m.put("motivo", p.getMotivo());
        m.put("estado", p.getEstado().name());
        m.put("createdAt", p.getCreatedAt());
        m.put("respondedAt", p.getRespondedAt());
        m.put("respondedByRol", p.getRespondedByRol());
        return m;
    }

    private record PartyActor(String role, String displayName, String username) {
    }
}
