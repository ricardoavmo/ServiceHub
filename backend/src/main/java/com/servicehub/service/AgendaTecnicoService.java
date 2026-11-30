package com.servicehub.service;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.security.AuthorizationService;
import com.servicehub.service.notification.ExternalNotificationService;
import lombok.Builder;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Gestión de la agenda semanal del técnico (DisponibilidadTecnico), bloqueos puntuales
 * (BloqueoAgenda), validación de solapamientos considerando tiempo real de traslado (Haversine)
 * y envío programado (@Scheduled) de recordatorios 24 h y 1 h antes del servicio.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AgendaTecnicoService {

    private static final Set<EstadoSolicitud> ESTADOS_CITA_ACTIVA = Set.of(
            EstadoSolicitud.ASIGNADA,
            EstadoSolicitud.EN_CAMINO,
            EstadoSolicitud.EN_PROCESO
    );

    private final DisponibilidadTecnicoRepository disponibilidadRepo;
    private final BloqueoAgendaRepository bloqueoRepo;
    private final SolicitudRepository solicitudRepository;
    private final TecnicoRepository tecnicoRepo;
    private final UsuarioRepository usuarioRepo;
    private final ConfiguracionPlataformaRepository configRepo;
    private final EventoTimelineRepository timelineRepo;
    private final NotificacionRepository notificacionRepo;
    private final AuditLogRepository auditRepo;
    private final AuthorizationService authz;
    private final ExternalNotificationService externalNotificationService;

    @Value("${app.tracking.average-speed-kmh:22.0}")
    private double averageSpeedKmh = 22.0;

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

    @Transactional(readOnly = true)
    public List<DisponibilidadSlotDTO> obtenerDisponibilidadSemanal(Long tecnicoId) {
        tecnicoRepo.findById(tecnicoId)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + tecnicoId));
        List<DisponibilidadTecnico> guardados = disponibilidadRepo.findByTecnicoIdOrderByDiaSemanaAscHoraInicioAsc(tecnicoId);
        if (!guardados.isEmpty()) {
            return guardados.stream()
                    .map(d -> DisponibilidadSlotDTO.builder()
                            .id(d.getId())
                            .diaSemana(d.getDiaSemana())
                            .horaInicio(d.getHoraInicio())
                            .horaFin(d.getHoraFin())
                            .activo(d.isActivo())
                            .build())
                    .toList();
        }
        List<DisponibilidadSlotDTO> porDefecto = new ArrayList<>();
        for (int dia = 1; dia <= 7; dia++) {
            porDefecto.add(DisponibilidadSlotDTO.builder()
                    .diaSemana(dia)
                    .horaInicio("08:00")
                    .horaFin("19:00")
                    .activo(dia <= 6)
                    .build());
        }
        return porDefecto;
    }

    @Transactional(rollbackFor = Exception.class)
    public List<DisponibilidadSlotDTO> guardarDisponibilidadSemanal(Authentication auth, List<DisponibilidadSlotDTO> slots) {
        Tecnico tecnico = resolverTecnicoAutenticado(auth);
        if (slots == null || slots.isEmpty()) {
            throw new IllegalArgumentException("Debes enviar al menos una franja semanal de disponibilidad.");
        }

        List<DisponibilidadTecnico> entidades = new ArrayList<>();
        for (DisponibilidadSlotDTO dto : slots) {
            if (dto.getDiaSemana() == null || dto.getDiaSemana() < 1 || dto.getDiaSemana() > 7) {
                throw new IllegalArgumentException("El día de la semana debe estar entre 1 (Lunes) y 7 (Domingo).");
            }
            LocalTime inicio = parseHora(dto.getHoraInicio(), "horaInicio");
            LocalTime fin = parseHora(dto.getHoraFin(), "horaFin");
            if (!fin.isAfter(inicio)) {
                throw new IllegalArgumentException(
                        "La hora de fin (" + dto.getHoraFin() + ") debe ser posterior a la hora de inicio (" + dto.getHoraInicio() + ").");
            }
            entidades.add(DisponibilidadTecnico.builder()
                    .tecnico(tecnico)
                    .diaSemana(dto.getDiaSemana())
                    .horaInicio(inicio.toString())
                    .horaFin(fin.toString())
                    .activo(dto.isActivo())
                    .build());
        }

        disponibilidadRepo.deleteByTecnicoId(tecnico.getId());
        disponibilidadRepo.flush();
        List<DisponibilidadTecnico> saved = disponibilidadRepo.saveAll(entidades);

        long diasActivos = saved.stream().filter(DisponibilidadTecnico::isActivo).map(DisponibilidadTecnico::getDiaSemana).distinct().count();
        tecnico.setHorario(diasActivos + " días/sem configurados en agenda");
        tecnicoRepo.save(tecnico);

        auditRepo.save(AuditLog.builder()
                .actor(auth.getName() + " [TECNICO]")
                .action("ACTUALIZAR_DISPONIBILIDAD_AGENDA")
                .target("Técnico #" + tecnico.getId() + " (" + diasActivos + " días activos)")
                .timestamp(now())
                .build());

        return obtenerDisponibilidadSemanal(tecnico.getId());
    }

    @Transactional(readOnly = true)
    public List<BloqueoDTO> listarBloqueos(Long tecnicoId) {
        return bloqueoRepo.findByTecnicoIdOrderByFechaInicioAsc(tecnicoId).stream()
                .map(b -> BloqueoDTO.builder()
                        .id(b.getId())
                        .fechaInicio(b.getFechaInicio().toString())
                        .fechaFin(b.getFechaFin().toString())
                        .motivo(b.getMotivo())
                        .build())
                .toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public BloqueoDTO crearBloqueo(Authentication auth, LocalDateTime fechaInicio, LocalDateTime fechaFin, String motivo) {
        Tecnico tecnico = resolverTecnicoAutenticado(auth);
        if (fechaInicio == null || fechaFin == null) {
            throw new IllegalArgumentException("Las fechas de inicio y fin del bloqueo son obligatorias.");
        }
        if (!fechaFin.isAfter(fechaInicio)) {
            throw new IllegalArgumentException("La fecha/hora de fin del bloqueo debe ser posterior al inicio.");
        }
        String cleanMotivo = (motivo == null || motivo.isBlank()) ? "Bloqueo personal de agenda" : motivo.trim();
        if (cleanMotivo.length() > 250) {
            cleanMotivo = cleanMotivo.substring(0, 250);
        }

        BloqueoAgenda saved = bloqueoRepo.save(BloqueoAgenda.builder()
                .tecnico(tecnico)
                .fechaInicio(fechaInicio)
                .fechaFin(fechaFin)
                .motivo(cleanMotivo)
                .createdAt(now())
                .build());

        auditRepo.save(AuditLog.builder()
                .actor(auth.getName() + " [TECNICO]")
                .action("CREAR_BLOQUEO_AGENDA")
                .target("Técnico #" + tecnico.getId() + " · " + cleanMotivo)
                .timestamp(now())
                .build());

        return BloqueoDTO.builder()
                .id(saved.getId())
                .fechaInicio(saved.getFechaInicio().toString())
                .fechaFin(saved.getFechaFin().toString())
                .motivo(saved.getMotivo())
                .build();
    }

    @Transactional(rollbackFor = Exception.class)
    public void eliminarBloqueo(Authentication auth, Long bloqueoId) {
        Tecnico tecnico = resolverTecnicoAutenticado(auth);
        BloqueoAgenda b = bloqueoRepo.findById(bloqueoId)
                .orElseThrow(() -> new ResourceNotFoundException("Bloqueo de agenda no encontrado id: " + bloqueoId));
        if (!b.getTecnico().getId().equals(tecnico.getId())) {
            throw new AccessDeniedException("No tienes permiso para eliminar el bloqueo de otro técnico.");
        }
        bloqueoRepo.delete(b);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerAgendaCompleta(Long tecnicoId) {
        List<DisponibilidadSlotDTO> disp = obtenerDisponibilidadSemanal(tecnicoId);
        List<BloqueoDTO> bloqueos = listarBloqueos(tecnicoId);
        ConfiguracionPlataforma cfg = obtenerConfig();
        int duracionMin = cfg.getEstimatedServiceDurationMinutes() != null ? cfg.getEstimatedServiceDurationMinutes() : 90;

        List<Map<String, Object>> citas = solicitudRepository.findByTecnicoAsignadoId(tecnicoId).stream()
                .filter(s -> ESTADOS_CITA_ACTIVA.contains(s.getEstado()))
                .filter(s -> s.getFechaProgramada() != null && !s.getFechaProgramada().isBlank())
                .map(s -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("solicitudId", s.getId());
                    m.put("codigo", s.getCodigo() != null ? s.getCodigo() : "#" + s.getId());
                    m.put("titulo", s.getTitulo());
                    m.put("estado", s.getEstado().name());
                    m.put("fechaProgramada", s.getFechaProgramada());
                    m.put("horaProgramada", s.getHoraProgramada());
                    m.put("duracionEstimadaMin", duracionMin);
                    m.put("distrito", s.getDistrito() != null ? s.getDistrito().getNombre() : "");
                    m.put("direccion", s.getDireccionServicio());
                    return m;
                })
                .toList();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("tecnicoId", tecnicoId);
        res.put("estimatedServiceDurationMinutes", duracionMin);
        res.put("travelBufferMinutes", cfg.getTravelBufferMinutes() != null ? cfg.getTravelBufferMinutes() : 30);
        res.put("disponibilidad", disp);
        res.put("bloqueos", bloqueos);
        res.put("citasActivas", citas);
        return res;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerMiAgenda(Authentication auth) {
        Tecnico tecnico = resolverTecnicoAutenticado(auth);
        return obtenerAgendaCompleta(tecnico.getId());
    }

    /**
     * Valida que el técnico pueda atender el servicio en (fechaStr, horaStr) verificando:
     * 1) Disponibilidad semanal configurada (si el técnico definió franjas).
     * 2) Ausencia de BloqueoAgenda (vacaciones, citas).
     * 3) Ausencia de servicios activos solapados, sumando el tiempo real de traslado Haversine entre domicilios.
     */
    @Transactional(readOnly = true)
    public void validarDisponibilidadYSolapamiento(
            Tecnico tecnico,
            String fechaStr,
            String horaStr,
            Double latDestino,
            Double lngDestino,
            Long excludeSolicitudId) {
        if (tecnico == null || fechaStr == null || fechaStr.isBlank() || horaStr == null || horaStr.isBlank()) {
            return;
        }
        LocalDate fecha;
        LocalTime hora;
        try {
            fecha = LocalDate.parse(fechaStr.trim());
            hora = LocalTime.parse(horaStr.trim());
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("Formato de fecha u hora inválido para validar agenda.");
        }

        ConfiguracionPlataforma cfg = obtenerConfig();
        int duracionMin = cfg.getEstimatedServiceDurationMinutes() != null && cfg.getEstimatedServiceDurationMinutes() > 0
                ? cfg.getEstimatedServiceDurationMinutes()
                : 90;
        int bufferTrasladoBase = cfg.getTravelBufferMinutes() != null && cfg.getTravelBufferMinutes() >= 0
                ? cfg.getTravelBufferMinutes()
                : 30;

        LocalDateTime inicioNuevo = LocalDateTime.of(fecha, hora);
        LocalDateTime finNuevo = inicioNuevo.plusMinutes(duracionMin);

        // 1. Validar franja horaria semanal si el técnico tiene horario configurado explícitamente
        if (disponibilidadRepo.countByTecnicoId(tecnico.getId()) > 0) {
            int diaSemana = fecha.getDayOfWeek().getValue();
            List<DisponibilidadTecnico> franjasDia = disponibilidadRepo
                    .findByTecnicoIdAndDiaSemanaAndActivoTrue(tecnico.getId(), diaSemana);
            boolean cubierto = franjasDia.stream().anyMatch(f -> {
                LocalTime fIni = LocalTime.parse(f.getHoraInicio().trim());
                LocalTime fFin = LocalTime.parse(f.getHoraFin().trim());
                LocalTime horaFinServicio = finNuevo.toLocalDate().equals(fecha)
                        ? finNuevo.toLocalTime()
                        : LocalTime.MAX;
                return !hora.isBefore(fIni) && !horaFinServicio.isAfter(fFin);
            });
            if (!cubierto) {
                throw new IllegalStateException(
                        "El horario solicitado (" + fecha + " " + hora
                                + ") está fuera de la disponibilidad semanal configurada por el técnico.");
            }
        }

        // 2. Validar bloqueos puntuales de agenda (vacaciones, citas, descansos)
        List<BloqueoAgenda> bloqueos = bloqueoRepo.findSolapados(tecnico.getId(), inicioNuevo, finNuevo);
        if (!bloqueos.isEmpty()) {
            BloqueoAgenda b = bloqueos.get(0);
            throw new IllegalStateException(
                    "El técnico tiene un bloqueo en su agenda (" + b.getMotivo() + ") que coincide con el horario solicitado.");
        }

        // 3. Validar solapamiento con otros servicios activos + tiempo de traslado Haversine
        List<SolicitudServicio> activas = solicitudRepository.findByTecnicoAsignadoId(tecnico.getId());
        for (SolicitudServicio existente : activas) {
            if (excludeSolicitudId != null && excludeSolicitudId.equals(existente.getId())) {
                continue;
            }
            if (!ESTADOS_CITA_ACTIVA.contains(existente.getEstado())) {
                continue;
            }
            if (existente.getFechaProgramada() == null || existente.getFechaProgramada().isBlank()
                    || existente.getHoraProgramada() == null || existente.getHoraProgramada().isBlank()) {
                continue;
            }
            LocalDateTime inicioExist;
            try {
                inicioExist = LocalDateTime.of(
                        LocalDate.parse(existente.getFechaProgramada().trim()),
                        LocalTime.parse(existente.getHoraProgramada().trim()));
            } catch (DateTimeParseException ex) {
                continue;
            }
            LocalDateTime finExist = inicioExist.plusMinutes(duracionMin);

            int trasladoMin = calcularTiempoTrasladoMinutos(
                    existente.getLatitudServicio(),
                    existente.getLongitudServicio(),
                    latDestino,
                    lngDestino,
                    bufferTrasladoBase);

            LocalDateTime ventanaOcupadaInicio = inicioExist.minusMinutes(trasladoMin);
            LocalDateTime ventanaOcupadaFin = finExist.plusMinutes(trasladoMin);

            if (inicioNuevo.isBefore(ventanaOcupadaFin) && finNuevo.isAfter(ventanaOcupadaInicio)) {
                String cod = existente.getCodigo() != null ? existente.getCodigo() : "#" + existente.getId();
                throw new IllegalStateException(
                        "Conflicto de agenda: el servicio se solapa con la cita activa " + cod
                                + " (" + existente.getFechaProgramada() + " " + existente.getHoraProgramada()
                                + ") considerando " + trasladoMin + " min requeridos de traslado entre ambos puntos.");
            }
        }
    }

    @Transactional(readOnly = true)
    public boolean estaDisponibleParaSlot(
            Tecnico tecnico,
            String fechaStr,
            String horaStr,
            Double latDestino,
            Double lngDestino,
            Long excludeSolicitudId) {
        try {
            validarDisponibilidadYSolapamiento(tecnico, fechaStr, horaStr, latDestino, lngDestino, excludeSolicitudId);
            return true;
        } catch (RuntimeException ex) {
            return false;
        }
    }

    public int calcularTiempoTrasladoMinutos(
            Double latA,
            Double lngA,
            Double latB,
            Double lngB,
            int bufferBaseMinutos) {
        if (latA == null || lngA == null || latB == null || lngB == null) {
            return Math.max(15, bufferBaseMinutos);
        }
        double distKm = calcularDistanciaKm(latA, lngA, latB, lngB);
        double speed = averageSpeedKmh > 1.0 ? averageSpeedKmh : 22.0;
        int minutosViaje = (int) Math.ceil((distKm / speed) * 60.0) + 10;
        return Math.max(bufferBaseMinutos, minutosViaje);
    }

    public static double calcularDistanciaKm(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(r * c * 100.0) / 100.0;
    }

    /**
     * Tarea programada (@Scheduled) para enviar recordatorios automáticos 24 h y 1 h antes
     * de la cita confirmada a cliente y técnico.
     */
    @Scheduled(fixedDelayString = "${app.schedule.reminders-check-ms:60000}")
    @Transactional
    public int enviarRecordatoriosAutomaticos() {
        LocalDateTime currentTime = now();
        List<SolicitudServicio> asignadas = solicitudRepository.findByEstado(EstadoSolicitud.ASIGNADA);
        int enviados = 0;

        for (SolicitudServicio sol : asignadas) {
            if (sol.getFechaProgramada() == null || sol.getFechaProgramada().isBlank()
                    || sol.getHoraProgramada() == null || sol.getHoraProgramada().isBlank()) {
                continue;
            }
            LocalDateTime cita;
            try {
                cita = LocalDateTime.of(
                        LocalDate.parse(sol.getFechaProgramada().trim()),
                        LocalTime.parse(sol.getHoraProgramada().trim()));
            } catch (DateTimeParseException ex) {
                continue;
            }

            long minutosRestantes = Duration.between(currentTime, cita).toMinutes();
            if (minutosRestantes <= 0) {
                continue;
            }

            if (minutosRestantes <= 60 && !sol.isReminder1hSent()) {
                sol.setReminder1hSent(true);
                solicitudRepository.save(sol);
                emitirRecordatorio(sol, "1 hora", currentTime);
                enviados++;
            } else if (minutosRestantes > 60 && minutosRestantes <= 24 * 60 && !sol.isReminder24hSent()) {
                sol.setReminder24hSent(true);
                solicitudRepository.save(sol);
                emitirRecordatorio(sol, "menos de 24 horas", currentTime);
                enviados++;
            }
        }
        return enviados;
    }

    private void emitirRecordatorio(SolicitudServicio sol, String etiquetaAntelacion, LocalDateTime currentTime) {
        String codigo = sol.getCodigo() != null ? sol.getCodigo() : "#" + sol.getId();
        String detalle = "Tu servicio está programado para el " + sol.getFechaProgramada()
                + " a las " + sol.getHoraProgramada() + " (" + etiquetaAntelacion + ").";

        notificacionRepo.save(Notificacion.builder()
                .targetRole("cliente")
                .solicitud(sol)
                .type("recordatorio")
                .title("Recordatorio de servicio (" + etiquetaAntelacion + ")")
                .message(detalle)
                .build());
        notificacionRepo.save(Notificacion.builder()
                .targetRole("profesional")
                .solicitud(sol)
                .type("recordatorio")
                .title("Recordatorio de visita técnica (" + etiquetaAntelacion + ")")
                .message(detalle)
                .build());

        timelineRepo.save(EventoTimeline.builder()
                .solicitud(sol)
                .status(sol.getEstado().name())
                .label("Recordatorio automático enviado (" + etiquetaAntelacion + ")")
                .actor("Sistema ServiceHub")
                .note(detalle)
                .timestamp(currentTime)
                .build());

        Map<String, String> vars = Map.of("codigo", codigo, "detalle", detalle);
        if (sol.getCliente() != null) {
            externalNotificationService.notifyClienteAsync(sol.getCliente(), TipoEventoNotificacion.RECORDATORIO_CITA, vars);
        }
        if (sol.getTecnicoAsignado() != null) {
            externalNotificationService.notifyTecnicoAsync(sol.getTecnicoAsignado(), TipoEventoNotificacion.RECORDATORIO_CITA, vars);
        }
    }

    private Tecnico resolverTecnicoAutenticado(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            throw new AccessDeniedException("Autenticación requerida");
        }
        Usuario user = usuarioRepo.findByUsername(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Usuario no encontrado"));
        if (user.getRol() != Rol.TECNICO) {
            throw new AccessDeniedException("Esta operación de agenda es exclusiva para técnicos.");
        }
        Tecnico tec = authz.resolveTecnico(user);
        if (tec == null) {
            throw new ResourceNotFoundException("Perfil de técnico no encontrado para el usuario actual.");
        }
        return tec;
    }

    private LocalTime parseHora(String raw, String field) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("El campo " + field + " es obligatorio (formato HH:mm).");
        }
        try {
            return LocalTime.parse(raw.trim());
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("Formato inválido en " + field + ": usa HH:mm (ej. 08:00).");
        }
    }

    private ConfiguracionPlataforma obtenerConfig() {
        return configRepo.findById(1L).orElseGet(() -> ConfiguracionPlataforma.builder().id(1L).build());
    }

    @Data
    @Builder
    @lombok.NoArgsConstructor
    @lombok.AllArgsConstructor
    public static class DisponibilidadSlotDTO {
        private Long id;
        private Integer diaSemana;
        private String horaInicio;
        private String horaFin;
        private boolean activo;
    }

    @Data
    @Builder
    @lombok.NoArgsConstructor
    @lombok.AllArgsConstructor
    public static class BloqueoDTO {
        private Long id;
        private String fechaInicio;
        private String fechaFin;
        private String motivo;
    }
}
