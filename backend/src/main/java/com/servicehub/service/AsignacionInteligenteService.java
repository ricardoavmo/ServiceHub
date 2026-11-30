package com.servicehub.service;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.security.AuthorizationService;
import com.servicehub.service.notification.ExternalNotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Asignación inteligente multi-técnico:
 * - Puntaje ponderado configurable por el admin (distancia real, calificación, tasa de aceptación, tiempo de respuesta y carga actual).
 * - Solicitud abierta enviada simultáneamente a los N técnicos más aptos con límite de tiempo.
 * - El primero que acepta gana (carrera protegida con bloqueo optimista @Version en SolicitudServicio).
 * - Ampliación automática de radio y reenvío (@Scheduled) si nadie responde en la primera oleada.
 * - La negociación bilateral de precio (Tarea 2) inicia únicamente con el técnico ganador.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AsignacionInteligenteService {

    private static final Set<EstadoSolicitud> ESTADOS_CARGA_ACTIVA = Set.of(
            EstadoSolicitud.ASIGNADA,
            EstadoSolicitud.EN_CAMINO,
            EstadoSolicitud.EN_PROCESO
    );

    private final SolicitudRepository solicitudRepository;
    private final TecnicoRepository tecnicoRepo;
    private final OfertaBroadcastTecnicoRepository broadcastRepo;
    private final ConfiguracionPlataformaRepository configRepo;
    private final UsuarioRepository usuarioRepo;
    private final EventoTimelineRepository timelineRepo;
    private final AuditLogRepository auditRepo;
    private final NotificacionRepository notificacionRepo;
    private final AuthorizationService authz;
    private final AgendaTecnicoService agendaTecnicoService;
    private final NegociacionPrecioService negociacionPrecioService;
    private final ExternalNotificationService externalNotificationService;
    private final SimpMessagingTemplate messagingTemplate;

    private volatile Clock clock = Clock.systemDefaultZone();

    public void setClock(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemDefaultZone();
    }

    public Clock getClock() {
        return this.clock;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    /**
     * Difunde una solicitud abierta a los N técnicos mejor puntuados dentro del radio correspondiente.
     */
    @Transactional
    public List<OfertaBroadcastTecnico> difundirSolicitudAbierta(SolicitudServicio sol, int oleada, Double radioOverrideKm) {
        if (sol == null || sol.getId() == null || sol.getTecnicoAsignado() != null) {
            return List.of();
        }
        ConfiguracionPlataforma cfg = obtenerConfig();
        int topN = cfg.getBroadcastTopN() != null && cfg.getBroadcastTopN() > 0 ? cfg.getBroadcastTopN() : 5;
        int timeoutMin = cfg.getBroadcastTimeoutMinutes() != null && cfg.getBroadcastTimeoutMinutes() > 0
                ? cfg.getBroadcastTimeoutMinutes()
                : 5;
        double initialRadius = cfg.getBroadcastInitialRadiusKm() != null && cfg.getBroadcastInitialRadiusKm() > 0
                ? cfg.getBroadcastInitialRadiusKm()
                : 8.0;
        double expandedRadius = cfg.getBroadcastExpandedRadiusKm() != null && cfg.getBroadcastExpandedRadiusKm() > 0
                ? cfg.getBroadcastExpandedRadiusKm()
                : 20.0;
        double maxRadiusKm = radioOverrideKm != null
                ? radioOverrideKm
                : (oleada <= 1 ? initialRadius : expandedRadius);

        Double targetLat = sol.getLatitudServicio() != null ? sol.getLatitudServicio() : -12.1181;
        Double targetLng = sol.getLongitudServicio() != null ? sol.getLongitudServicio() : -77.0282;

        List<CandidatoPuntuado> candidatos = evaluarCandidatosElegibles(sol, targetLat, targetLng, maxRadiusKm, cfg, true);
        if (candidatos.isEmpty() && oleada >= 2) {
            // En oleada ampliada, permitir alcance extendido metropolitano si aún no hubo coincidencias cercanas
            candidatos = evaluarCandidatosElegibles(sol, targetLat, targetLng, Math.max(expandedRadius * 2.5, 50.0), cfg, true);
        }

        LocalDateTime currentTime = now();
        LocalDateTime expiraEn = currentTime.plusMinutes(timeoutMin);

        sol.setEsAbierta(true);
        sol.setBroadcastOleada(oleada);
        sol.setBroadcastExpiresAt(expiraEn);
        solicitudRepository.save(sol);

        List<OfertaBroadcastTecnico> enviadas = new ArrayList<>();
        for (CandidatoPuntuado cand : candidatos.stream().limit(topN).toList()) {
            OfertaBroadcastTecnico inv = broadcastRepo.save(OfertaBroadcastTecnico.builder()
                    .solicitud(sol)
                    .tecnico(cand.tecnico())
                    .puntaje(cand.puntaje())
                    .distanciaKm(cand.distanciaKm())
                    .oleada(oleada)
                    .estado(EstadoBroadcastOferta.PENDIENTE)
                    .enviadaEn(currentTime)
                    .expiraEn(expiraEn)
                    .build());
            enviadas.add(inv);

            String codigo = sol.getCodigo() != null ? sol.getCodigo() : "#" + sol.getId();
            notificacionRepo.save(Notificacion.builder()
                    .targetRole("profesional")
                    .solicitud(sol)
                    .type("solicitud_abierta")
                    .title("Solicitud abierta cercana · " + String.format(Locale.US, "%.1f km", cand.distanciaKm()))
                    .message("Sé el primero en aceptar " + codigo + " (" + sol.getTitulo() + ") antes de " + timeoutMin + " min.")
                    .build());

            externalNotificationService.notifyTecnicoAsync(
                    cand.tecnico(),
                    TipoEventoNotificacion.SOLICITUD_NUEVA,
                    Map.of(
                            "codigo", codigo,
                            "detalle", sol.getTitulo() + " (Solicitud abierta · " + timeoutMin + " min para aceptar)"));

            messagingTemplate.convertAndSend(
                    "/topic/tecnicos/" + cand.tecnico().getId() + "/ofertas-abiertas",
                    (Object) toInvitacionMap(inv, currentTime));
        }

        timelineRepo.save(EventoTimeline.builder()
                .solicitud(sol)
                .status("SOLICITADA")
                .label("Solicitud abierta enviada (oleada " + oleada + ", radio "
                        + String.format(Locale.US, "%.1f km", maxRadiusKm) + ")")
                .actor("Asignación Inteligente")
                .note("Oferta enviada a " + enviadas.size() + " técnico(s) mejor puntuados.")
                .timestamp(currentTime)
                .build());

        return enviadas;
    }

    /**
     * Calcula el mejor técnico disponible usando el puntaje ponderado del admin (para /asignar-auto).
     */
    @Transactional(readOnly = true)
    public Tecnico seleccionarMejorTecnico(SolicitudServicio sol) {
        ConfiguracionPlataforma cfg = obtenerConfig();
        double expandedRadius = cfg.getBroadcastExpandedRadiusKm() != null ? cfg.getBroadcastExpandedRadiusKm() : 20.0;
        Double targetLat = sol.getLatitudServicio() != null ? sol.getLatitudServicio()
                : (sol.getCliente() != null ? sol.getCliente().getLatitud() : -12.1181);
        Double targetLng = sol.getLongitudServicio() != null ? sol.getLongitudServicio()
                : (sol.getCliente() != null ? sol.getCliente().getLongitud() : -77.0282);

        List<CandidatoPuntuado> candidatos = evaluarCandidatosElegibles(sol, targetLat, targetLng, expandedRadius, cfg, false);
        if (candidatos.isEmpty()) {
            candidatos = evaluarCandidatosElegibles(sol, targetLat, targetLng, 5000.0, cfg, false);
        }
        return candidatos.isEmpty() ? null : candidatos.get(0).tecnico();
    }

    /**
     * El primer técnico que acepta gana la solicitud abierta.
     * Usa el bloqueo optimista (@Version de SolicitudServicio) con saveAndFlush para resolver carreras concurrentes:
     * el segundo hilo recibe ObjectOptimisticLockingFailureException -> HTTP 409 Conflict.
     */
    @Transactional(rollbackFor = Exception.class)
    public Long reclamarSolicitudAbierta(Long solicitudId, Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            throw new AccessDeniedException("Autenticación requerida");
        }
        Usuario user = usuarioRepo.findByUsername(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Usuario no encontrado"));
        if (user.getRol() != Rol.TECNICO) {
            throw new IllegalStateException("Solo un técnico verificado puede aceptar una solicitud abierta.");
        }
        Tecnico tecnico = authz.resolveTecnico(user);
        if (tecnico == null) {
            throw new ResourceNotFoundException("Perfil de técnico no encontrado.");
        }

        SolicitudServicio sol = solicitudRepository.findById(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));

        if (sol.getTecnicoAsignado() != null) {
            throw new IllegalStateException(
                    "Otro técnico ya ganó esta solicitud abierta. Sigue atento a nuevas ofertas cercanas.");
        }
        if (sol.getEstado() != EstadoSolicitud.SOLICITADA) {
            throw new IllegalStateException(
                    "Esta solicitud abierta ya no admite postulaciones (estado actual: " + sol.getEstado() + ").");
        }
        if (!cumpleEspecialidad(tecnico, sol.getEspecialidadRequerida())) {
            throw new IllegalStateException("Tu especialidad no coincide con la requerida por esta solicitud abierta.");
        }

        LocalDateTime currentTime = now();

        OfertaBroadcastTecnico miInvitacion = broadcastRepo
                .findFirstBySolicitudIdAndTecnicoIdOrderByIdDesc(solicitudId, tecnico.getId())
                .orElse(null);
        if (miInvitacion != null) {
            if (miInvitacion.getEstado() != EstadoBroadcastOferta.PENDIENTE) {
                throw new IllegalStateException("Tu invitación para esta solicitud ya no está activa (" + miInvitacion.getEstado() + ").");
            }
            if (miInvitacion.getExpiraEn() != null && miInvitacion.getExpiraEn().isBefore(currentTime)) {
                throw new IllegalStateException("El tiempo límite para aceptar esta oferta abierta expiró.");
            }
        } else if (broadcastRepo.findBySolicitudIdOrderByPuntajeDesc(solicitudId).stream()
                .anyMatch(i -> i.getEstado() == EstadoBroadcastOferta.PENDIENTE)) {
            throw new IllegalStateException("Esta solicitud abierta fue enviada únicamente al grupo de técnicos mejor puntuados en el radio actual.");
        }

        // Validar agenda semanal, bloqueos y no-solapamiento con tiempo de traslado
        agendaTecnicoService.validarDisponibilidadYSolapamiento(
                tecnico,
                sol.getFechaProgramada(),
                sol.getHoraProgramada(),
                sol.getLatitudServicio(),
                sol.getLongitudServicio(),
                sol.getId());

        // Reclamar solicitud usando @Version optimista (saveAndFlush fuerza el UPDATE ... WHERE version = ?)
        sol.setTecnicoAsignado(tecnico);
        sol.setBroadcastExpiresAt(null);
        SolicitudServicio savedSol = solicitudRepository.saveAndFlush(sol);

        if (miInvitacion != null) {
            miInvitacion.setEstado(EstadoBroadcastOferta.GANADA);
            miInvitacion.setRespondidaEn(currentTime);
            broadcastRepo.save(miInvitacion);
        }

        List<OfertaBroadcastTecnico> restantes = broadcastRepo.findBySolicitudIdAndEstado(
                solicitudId, EstadoBroadcastOferta.PENDIENTE);
        for (OfertaBroadcastTecnico otra : restantes) {
            if (miInvitacion != null && otra.getId().equals(miInvitacion.getId())) {
                continue;
            }
            otra.setEstado(EstadoBroadcastOferta.PERDIDA);
            otra.setRespondidaEn(currentTime);
            broadcastRepo.save(otra);
        }

        // Iniciar la negociación bilateral de precio (Tarea 2) exclusivamente con el técnico ganador
        negociacionPrecioService.registrarOfertaInicialSiAplica(savedSol);

        String tecNombre = (tecnico.getNombre() + " " + tecnico.getApellido()).trim();
        String codigo = savedSol.getCodigo() != null ? savedSol.getCodigo() : "#" + savedSol.getId();

        timelineRepo.save(EventoTimeline.builder()
                .solicitud(savedSol)
                .status("SOLICITADA")
                .label("Solicitud abierta adjudicada a " + tecNombre)
                .actor(tecNombre + " (profesional)")
                .note("Primer técnico en aceptar dentro del plazo. Inicia confirmación/negociación de precio.")
                .timestamp(currentTime)
                .build());

        auditRepo.save(AuditLog.builder()
                .actor(auth.getName() + " [TECNICO]")
                .action("SOLICITUD_ABIERTA_GANADA")
                .target(codigo + " -> " + tecNombre)
                .timestamp(currentTime)
                .build());

        notificacionRepo.save(Notificacion.builder()
                .targetRole("cliente")
                .solicitud(savedSol)
                .type("sistema")
                .title("Técnico encontrado para tu solicitud abierta")
                .message(tecNombre + " tomó tu solicitud " + codigo + ". Ya pueden confirmar o negociar el precio final.")
                .build());

        return savedSol.getId();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarInvitacionesAbiertasParaUsuario(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return List.of();
        }
        Usuario user = usuarioRepo.findByUsername(auth.getName()).orElse(null);
        if (user == null || user.getRol() != Rol.TECNICO) {
            return List.of();
        }
        Tecnico tec = authz.resolveTecnico(user);
        if (tec == null) {
            return List.of();
        }
        LocalDateTime currentTime = now();
        return broadcastRepo.findInvitacionesActivasParaTecnico(tec.getId(), currentTime).stream()
                .map(inv -> toInvitacionMap(inv, currentTime))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarRankingSolicitud(Long solicitudId) {
        LocalDateTime currentTime = now();
        return broadcastRepo.findBySolicitudIdOrderByPuntajeDesc(solicitudId).stream()
                .map(inv -> toInvitacionMap(inv, currentTime))
                .toList();
    }

    /**
     * Tarea programada (@Scheduled): cuando vence el tiempo límite de respuesta de una solicitud abierta
     * sin ganador, amplía el radio y reenvía la oferta a nuevos técnicos elegibles.
     */
    @Scheduled(fixedDelayString = "${app.broadcast.expiration-check-ms:30000}")
    @Transactional
    public int procesarVencimientosBroadcast() {
        LocalDateTime currentTime = now();
        ConfiguracionPlataforma cfg = obtenerConfig();
        double expandedRadius = cfg.getBroadcastExpandedRadiusKm() != null ? cfg.getBroadcastExpandedRadiusKm() : 20.0;

        List<SolicitudServicio> abiertas = solicitudRepository.findByEstado(EstadoSolicitud.SOLICITADA);
        int procesadas = 0;

        for (SolicitudServicio sol : abiertas) {
            if (!sol.isEsAbierta() || sol.getTecnicoAsignado() != null || sol.getBroadcastExpiresAt() == null) {
                continue;
            }
            if (sol.getBroadcastExpiresAt().isAfter(currentTime)) {
                continue;
            }

            List<OfertaBroadcastTecnico> pendientes = broadcastRepo.findBySolicitudIdAndEstado(
                    sol.getId(), EstadoBroadcastOferta.PENDIENTE);
            for (OfertaBroadcastTecnico inv : pendientes) {
                inv.setEstado(EstadoBroadcastOferta.EXPIRADA);
                inv.setRespondidaEn(currentTime);
                broadcastRepo.save(inv);
            }

            int oleadaActual = sol.getBroadcastOleada() != null ? sol.getBroadcastOleada() : 1;
            if (oleadaActual < 2) {
                difundirSolicitudAbierta(sol, 2, expandedRadius);
            } else {
                sol.setBroadcastExpiresAt(null);
                solicitudRepository.save(sol);
                timelineRepo.save(EventoTimeline.builder()
                        .solicitud(sol)
                        .status("SOLICITADA")
                        .label("Tiempo agotado tras ampliar radio de búsqueda")
                        .actor("Asignación Inteligente")
                        .note("Ningún técnico aceptó en la oleada ampliada.")
                        .timestamp(currentTime)
                        .build());
            }
            procesadas++;
        }
        return procesadas;
    }

    public double calcularPuntajeTecnico(Tecnico t, double distKm, double maxRadiusKm, ConfiguracionPlataforma cfg) {
        double wDist = cfg.getWeightDistance() != null ? Math.max(0.0, cfg.getWeightDistance()) : 35.0;
        double wRating = cfg.getWeightRating() != null ? Math.max(0.0, cfg.getWeightRating()) : 30.0;
        double wAcc = cfg.getWeightAcceptanceRate() != null ? Math.max(0.0, cfg.getWeightAcceptanceRate()) : 20.0;
        double wResp = cfg.getWeightResponseTime() != null ? Math.max(0.0, cfg.getWeightResponseTime()) : 15.0;
        double sumW = wDist + wRating + wAcc + wResp;
        if (sumW <= 0.001) {
            wDist = 35.0;
            wRating = 30.0;
            wAcc = 20.0;
            wResp = 15.0;
            sumW = 100.0;
        }

        double effectiveMaxDist = Math.max(1.0, maxRadiusKm);
        double scoreDist = clamp(100.0 * (1.0 - (distKm / effectiveMaxDist)), 0.0, 100.0);

        double rating = t.getCalificacion() != null ? t.getCalificacion() : 4.5;
        double scoreRating = clamp((rating / 5.0) * 100.0, 0.0, 100.0);

        double acceptanceRate = calcularTasaAceptacionPct(t.getId());
        double avgRespSecs = calcularTiempoMedioRespuestaSegundos(t.getId());
        int timeoutSecs = (cfg.getBroadcastTimeoutMinutes() != null ? cfg.getBroadcastTimeoutMinutes() : 5) * 60;
        double scoreResp = clamp(100.0 * (1.0 - (Math.max(0.0, avgRespSecs - 15.0) / Math.max(60.0, timeoutSecs))), 0.0, 100.0);

        long activeLoad = solicitudRepository.findByTecnicoAsignadoId(t.getId()).stream()
                .filter(s -> ESTADOS_CARGA_ACTIVA.contains(s.getEstado()))
                .count();
        double loadPenalty = Math.min(25.0, activeLoad * 8.0);

        double weighted = ((scoreDist * wDist) + (scoreRating * wRating) + (acceptanceRate * wAcc) + (scoreResp * wResp)) / sumW;
        return Math.round(clamp(weighted - loadPenalty, 0.0, 100.0) * 100.0) / 100.0;
    }

    private List<CandidatoPuntuado> evaluarCandidatosElegibles(
            SolicitudServicio sol,
            Double targetLat,
            Double targetLng,
            double maxRadiusKm,
            ConfiguracionPlataforma cfg,
            boolean excluirYaInvitados) {
        List<Tecnico> todos = tecnicoRepo.findAll();
        List<CandidatoPuntuado> resultado = new ArrayList<>();

        for (Tecnico t : todos) {
            if (t.getEstado() != EstadoTecnico.DISPONIBLE) {
                continue;
            }
            if (!t.isAvailableNow()) {
                continue;
            }
            if (t.getAccountStatus() != null && !"activo".equalsIgnoreCase(t.getAccountStatus())) {
                continue;
            }
            if (!cumpleEspecialidad(t, sol.getEspecialidadRequerida())) {
                continue;
            }
            if (excluirYaInvitados && sol.getId() != null && broadcastRepo.existsBySolicitudIdAndTecnicoId(sol.getId(), t.getId())) {
                continue;
            }

            double tLat = t.getLatitud() != null ? t.getLatitud() : -12.1143;
            double tLng = t.getLongitud() != null ? t.getLongitud() : -77.0295;
            double distKm = AgendaTecnicoService.calcularDistanciaKm(targetLat, targetLng, tLat, tLng);
            if (distKm > maxRadiusKm) {
                continue;
            }

            if (!agendaTecnicoService.estaDisponibleParaSlot(
                    t, sol.getFechaProgramada(), sol.getHoraProgramada(), targetLat, targetLng, sol.getId())) {
                continue;
            }

            double score = calcularPuntajeTecnico(t, distKm, maxRadiusKm, cfg);
            resultado.add(new CandidatoPuntuado(t, distKm, score));
        }

        resultado.sort(Comparator.comparingDouble(CandidatoPuntuado::puntaje).reversed()
                .thenComparingDouble(CandidatoPuntuado::distanciaKm));
        return resultado;
    }

    private boolean cumpleEspecialidad(Tecnico t, Especialidad requerida) {
        if (requerida == null || requerida.getId() == null) {
            return true;
        }
        if (t.getEspecialidad() != null && requerida.getId().equals(t.getEspecialidad().getId())) {
            return true;
        }
        return t.getEspecialidadesAdicionales() != null
                && t.getEspecialidadesAdicionales().stream().anyMatch(e -> requerida.getId().equals(e.getId()));
    }

    private double calcularTasaAceptacionPct(Long tecnicoId) {
        long ganadas = broadcastRepo.countByTecnicoIdAndEstado(tecnicoId, EstadoBroadcastOferta.GANADA);
        long rechazadas = broadcastRepo.countByTecnicoIdAndEstado(tecnicoId, EstadoBroadcastOferta.RECHAZADA);
        long expiradas = broadcastRepo.countByTecnicoIdAndEstado(tecnicoId, EstadoBroadcastOferta.EXPIRADA);
        long denom = ganadas + rechazadas + expiradas;
        if (denom == 0) {
            return 100.0;
        }
        return (ganadas * 100.0) / denom;
    }

    private double calcularTiempoMedioRespuestaSegundos(Long tecnicoId) {
        List<OfertaBroadcastTecnico> respondidas = broadcastRepo.findAll().stream()
                .filter(o -> o.getTecnico() != null && tecnicoId.equals(o.getTecnico().getId()))
                .filter(o -> o.getEstado() == EstadoBroadcastOferta.GANADA
                        && o.getEnviadaEn() != null
                        && o.getRespondidaEn() != null)
                .toList();
        if (respondidas.isEmpty()) {
            return 45.0;
        }
        return respondidas.stream()
                .mapToLong(o -> Math.max(1L, Duration.between(o.getEnviadaEn(), o.getRespondidaEn()).getSeconds()))
                .average()
                .orElse(45.0);
    }

    private Map<String, Object> toInvitacionMap(OfertaBroadcastTecnico inv, LocalDateTime currentTime) {
        SolicitudServicio s = inv.getSolicitud();
        long remSecs = inv.getExpiraEn() != null
                ? Math.max(0L, Duration.between(currentTime, inv.getExpiraEn()).getSeconds())
                : 0L;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("invitacionId", inv.getId());
        m.put("solicitudId", s.getId());
        m.put("codigo", s.getCodigo() != null ? s.getCodigo() : "#" + s.getId());
        m.put("titulo", s.getTitulo());
        m.put("descripcion", s.getDescripcion());
        m.put("distrito", s.getDistrito() != null ? s.getDistrito().getNombre() : "");
        m.put("direccionServicio", s.getDireccionServicio());
        m.put("especialidadNombre", s.getEspecialidadRequerida() != null ? s.getEspecialidadRequerida().getNombre() : "");
        m.put("clienteNombre", s.getCliente() != null ? (s.getCliente().getNombre() + " " + s.getCliente().getApellido()).trim() : "");
        m.put("fechaProgramada", s.getFechaProgramada());
        m.put("horaProgramada", s.getHoraProgramada());
        m.put("presupuestoPropuesto", s.getPresupuestoPropuesto());
        m.put("tecnicoId", inv.getTecnico() != null ? inv.getTecnico().getId() : null);
        m.put("tecnicoNombre", inv.getTecnico() != null ? (inv.getTecnico().getNombre() + " " + inv.getTecnico().getApellido()).trim() : "");
        m.put("puntaje", inv.getPuntaje());
        m.put("distanciaKm", inv.getDistanciaKm());
        m.put("oleada", inv.getOleada());
        m.put("estado", inv.getEstado().name());
        m.put("expiraEn", inv.getExpiraEn());
        m.put("remainingSeconds", remSecs);
        return m;
    }

    private ConfiguracionPlataforma obtenerConfig() {
        return configRepo.findById(1L).orElseGet(() -> ConfiguracionPlataforma.builder().id(1L).build());
    }

    private static double clamp(double val, double min, double max) {
        return Math.max(min, Math.min(max, val));
    }

    private record CandidatoPuntuado(Tecnico tecnico, double distanciaKm, double puntaje) {
    }
}
