package com.servicehub.service;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Motor transaccional e idempotente de cancelaciones por franja horaria, penalidades,
 * compensación al técnico y reportes de no-show (técnico con strikes/suspensión y cliente con evidencia GPS < 100 m).
 */
@Service
@RequiredArgsConstructor
public class CancelacionNoShowService {

    private static final double EARTH_RADIUS_METERS = 6_371_000.0;

    private final SolicitudRepository solicitudRepository;
    private final SolicitudService solicitudService;
    private final ConfiguracionPlataformaRepository configRepository;
    private final TecnicoRepository tecnicoRepository;
    private final UsuarioRepository usuarioRepository;
    private final TransaccionBilleteraRepository billeteraRepository;
    private final EventoTimelineRepository timelineRepository;
    private final AuditLogRepository auditLogRepository;
    private final PagoEscrowService pagoEscrowService;

    public record CancellationPreview(
            Long solicitudId,
            String window,
            double penaltyPercent,
            double baseAmount,
            double paidAmount,
            double penaltyAmount,
            double refundAmount,
            double technicianCompensation,
            Long minutesUntilScheduled,
            String explanation) {
    }

    /**
     * Calcula la vista previa exacta de penalidad/reembolso ANTES de que el cliente confirme la cancelación.
     */
    @Transactional(readOnly = true)
    public CancellationPreview simularCancelacion(Long solicitudId, LocalDateTime referenceNow) {
        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        if (sol.getEstado() == EstadoSolicitud.COMPLETADA || sol.getEstado() == EstadoSolicitud.CALIFICADA) {
            throw new IllegalStateException("No se puede cancelar un servicio ya completado o calificado.");
        }

        ConfiguracionPlataforma cfg = obtenerConfig();
        int freeMin = cfg.getCancelFreeWindowMinutes() != null ? cfg.getCancelFreeWindowMinutes() : 120;
        int partialMin = cfg.getCancelPartialWindowMinutes() != null ? cfg.getCancelPartialWindowMinutes() : 30;
        double partialPct = cfg.getCancelPartialPenaltyPercent() != null ? cfg.getCancelPartialPenaltyPercent() : 50.0;
        double latePct = cfg.getCancelLatePenaltyPercent() != null ? cfg.getCancelLatePenaltyPercent() : 100.0;
        double commissionRate = cfg.getCommissionPercent() != null ? cfg.getCommissionPercent() : 12.0;

        LocalDateTime now = referenceNow != null ? referenceNow : LocalDateTime.now();
        double baseAmount = resolveBaseAmount(sol);
        double paidAmount = resolvePaidHeldAmount(sol);

        LocalDateTime scheduled = parseScheduledDateTime(sol.getFechaProgramada(), sol.getHoraProgramada());
        Long minutesUntil = scheduled != null ? ChronoUnit.MINUTES.between(now, scheduled) : null;

        String window;
        double penaltyPct;
        String explanation;

        if (sol.getEstado() == EstadoSolicitud.EN_CAMINO || sol.getEstado() == EstadoSolicitud.EN_PROCESO) {
            window = "TECNICO_EN_CAMINO";
            penaltyPct = latePct;
            explanation = String.format(Locale.US,
                    "El técnico ya inició ruta o está en ejecución. Aplica penalidad de %.0f%%.", penaltyPct);
        } else if (scheduled == null || sol.getEstado() == EstadoSolicitud.SOLICITADA || sol.getEstado() == EstadoSolicitud.NEGOCIACION) {
            window = "GRATIS";
            penaltyPct = 0.0;
            explanation = "Cancelación gratuita antes de la asignación o sin cita confirmada.";
        } else if (minutesUntil >= freeMin) {
            window = "GRATIS";
            penaltyPct = 0.0;
            explanation = String.format(Locale.US,
                    "Cancelación gratuita: faltan %d minutos (ventana gratuita: %d+ minutos antes).", minutesUntil, freeMin);
        } else if (minutesUntil >= partialMin) {
            window = "PENALIDAD_PARCIAL";
            penaltyPct = partialPct;
            explanation = String.format(Locale.US,
                    "Cancelación entre %d y %d minutos antes de la cita: aplica penalidad de %.0f%%.",
                    partialMin, freeMin, penaltyPct);
        } else {
            window = "PENALIDAD_TOTAL";
            penaltyPct = latePct;
            explanation = String.format(Locale.US,
                    "Cancelación con menos de %d minutos de anticipación: aplica penalidad de %.0f%%.",
                    partialMin, penaltyPct);
        }

        double referenceAmount = paidAmount > 0 ? paidAmount : baseAmount;
        double penaltyAmount = round2(referenceAmount * (penaltyPct / 100.0));
        double refundAmount = paidAmount > 0 ? round2(Math.max(0.0, paidAmount - penaltyAmount)) : 0.0;
        double techComp = penaltyAmount > 0
                ? round2(penaltyAmount * (1.0 - (commissionRate / 100.0)))
                : 0.0;

        return new CancellationPreview(
                solicitudId,
                window,
                penaltyPct,
                baseAmount,
                paidAmount,
                penaltyAmount,
                refundAmount,
                techComp,
                minutesUntil,
                explanation);
    }

    /**
     * Aplica la cancelación de forma transaccional e idempotente, procesando el reembolso vía PaymentGateway
     * y acreditando la compensación neta al técnico cuando corresponda.
     */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> aplicarCancelacionConReglas(
            Long solicitudId,
            String motivo,
            String actor,
            LocalDateTime referenceNow) {
        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        if (sol.getEstado() == EstadoSolicitud.CANCELADA) {
            return buildResultMap(sol, null, "Solicitud ya cancelada previamente (idempotente).");
        }

        CancellationPreview preview = simularCancelacion(solicitudId, referenceNow);

        // 1. Procesar reembolso en PaymentGateway si había monto retenido en escrow
        PagoServicio pg = sol.getPago();
        if (preview.paidAmount() > 0 && pg != null && pg.getEstadoPago() == EstadoPago.AUTORIZADO) {
            if (preview.refundAmount() > 0) {
                Double partialArg = preview.refundAmount() < preview.paidAmount() ? preview.refundAmount() : null;
                pagoEscrowService.reembolsar(
                        solicitudId,
                        partialArg,
                        "Cancelación (" + preview.window() + "): " + (motivo != null ? motivo : "Cancelado por usuario"),
                        actor);
            } else {
                // Penalidad 100%: el pago retenido pasa a compensación del técnico
                pg.setMontoRetenido(0.0);
                pg.setEstadoPago(EstadoPago.LIBERADO);
                pg.setFechaLiberacion(LocalDateTime.now());
            }
        }

        // 2. Compensación al técnico si aplica penalidad
        if (preview.penaltyAmount() > 0 && sol.getTecnicoAsignado() != null) {
            double commission = round2(preview.penaltyAmount() - preview.technicianCompensation());
            billeteraRepository.save(TransaccionBilletera.builder()
                    .tecnico(sol.getTecnicoAsignado())
                    .type("ingreso")
                    .description("Compensación por cancelación (" + preview.window() + ") - "
                            + (sol.getCodigo() != null ? sol.getCodigo() : "#" + solicitudId))
                    .grossAmount(preview.penaltyAmount())
                    .commissionAmount(commission)
                    .netAmount(preview.technicianCompensation())
                    .date(LocalDate.now().toString())
                    .status("completado")
                    .build());
        }

        // 3. Actualizar estado, liberar técnico y auditar
        sol.setEstado(EstadoSolicitud.CANCELADA);
        sol.setCancelPenaltyAmount(preview.penaltyAmount());
        sol.setCancelRefundAmount(preview.refundAmount());
        if (motivo != null && !motivo.isBlank()) {
            sol.setNotasEjecucion(motivo.trim());
        }
        liberarTecnico(sol);
        solicitudRepository.save(sol);

        timelineRepository.save(EventoTimeline.builder()
                .solicitud(sol)
                .status("CANCELADA")
                .label("Cancelado (" + preview.window() + ") · Penalidad S/ " + preview.penaltyAmount())
                .actor(actor)
                .note(preview.explanation())
                .build());

        registrarAudit(actor, "CANCELACION_CON_REGLAS",
                "Solicitud #" + solicitudId + " · " + preview.window()
                        + " · Penalidad S/ " + preview.penaltyAmount()
                        + " · Reembolso S/ " + preview.refundAmount());

        return buildResultMap(sol, preview, preview.explanation());
    }

    /**
     * Reporte de no-show del técnico: si pasaron >= N minutos desde la hora programada sin iniciar ejecución,
     * reembolsa el 100% al cliente, suma un strike al técnico y suspende su perfil al llegar a maxStrikes.
     */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> reportarNoShowTecnico(
            Long solicitudId,
            String motivo,
            String actor,
            LocalDateTime referenceNow) {
        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        if ("TECNICO_NO_SHOW".equals(sol.getNoShowType())) {
            return buildResultMap(sol, null, "No-show del técnico ya registrado previamente.");
        }
        if (sol.getEstado() != EstadoSolicitud.ASIGNADA && sol.getEstado() != EstadoSolicitud.EN_CAMINO) {
            throw new IllegalStateException("Solo se puede reportar no-show del técnico en estado ASIGNADA o EN_CAMINO.");
        }

        ConfiguracionPlataforma cfg = obtenerConfig();
        int graceMin = cfg.getNoShowGraceMinutes() != null ? cfg.getNoShowGraceMinutes() : 30;
        int maxStrikes = cfg.getNoShowMaxStrikes() != null ? cfg.getNoShowMaxStrikes() : 3;
        int suspensionDays = cfg.getNoShowSuspensionDays() != null ? cfg.getNoShowSuspensionDays() : 7;

        LocalDateTime now = referenceNow != null ? referenceNow : LocalDateTime.now();
        LocalDateTime scheduled = parseScheduledDateTime(sol.getFechaProgramada(), sol.getHoraProgramada());
        if (scheduled != null) {
            long minutesLate = ChronoUnit.MINUTES.between(scheduled, now);
            if (minutesLate < graceMin) {
                throw new IllegalArgumentException(
                        "Aún no se cumple el tiempo de tolerancia de " + graceMin
                                + " minutos tras la hora programada (retraso actual: " + Math.max(0, minutesLate) + " min).");
            }
        }

        // Reembolso 100% si había pago retenido
        double paidAmount = resolvePaidHeldAmount(sol);
        if (paidAmount > 0 && sol.getPago() != null && sol.getPago().getEstadoPago() == EstadoPago.AUTORIZADO) {
            pagoEscrowService.reembolsar(solicitudId, null, "Reembolso total por no-show del técnico", actor);
        }

        // Strike + suspensión temporal si alcanza el umbral
        boolean suspended = false;
        int strikes = 0;
        if (sol.getTecnicoAsignado() != null) {
            Tecnico tec = sol.getTecnicoAsignado();
            strikes = (tec.getNoShowStrikes() != null ? tec.getNoShowStrikes() : 0) + 1;
            tec.setNoShowStrikes(strikes);
            if (strikes >= maxStrikes) {
                suspended = true;
                tec.setAccountStatus("suspendido");
                tec.setEstado(EstadoTecnico.INACTIVO);
                tec.setAvailableNow(false);
                tec.setSuspendedUntil(now.plusDays(suspensionDays));
                usuarioRepository.findByTecnicoId(tec.getId()).ifPresent(u -> {
                    u.setActivo(false);
                    usuarioRepository.save(u);
                });
            } else {
                tec.setEstado(EstadoTecnico.DISPONIBLE);
                tec.setAvailableNow(true);
            }
            tecnicoRepository.save(tec);
        }

        sol.setEstado(EstadoSolicitud.CANCELADA);
        sol.setNoShowType("TECNICO_NO_SHOW");
        sol.setCancelPenaltyAmount(0.0);
        sol.setCancelRefundAmount(paidAmount);
        sol.setNotasEjecucion("No-show técnico reportado" + (motivo != null && !motivo.isBlank() ? ": " + motivo.trim() : ""));
        if (sol.getTracking() != null) {
            sol.getTracking().setProLat(null);
            sol.getTracking().setProLng(null);
        }
        solicitudRepository.save(sol);

        timelineRepository.save(EventoTimeline.builder()
                .solicitud(sol)
                .status("CANCELADA")
                .label("No-show del técnico reportado (Strike #" + strikes + (suspended ? " · Perfil suspendido" : "") + ")")
                .actor(actor)
                .note(motivo)
                .build());

        registrarAudit(actor, "NO_SHOW_TECNICO",
                "Solicitud #" + solicitudId + " · Strikes=" + strikes + " · Suspendido=" + suspended);

        Map<String, Object> result = buildResultMap(sol, null,
                suspended ? "Reembolso total aplicado y técnico suspendido temporalmente por acumular " + strikes + " strikes."
                        : "Reembolso total aplicado y strike #" + strikes + " registrado al técnico.");
        result.put("technicianStrikes", strikes);
        result.put("technicianSuspended", suspended);
        return result;
    }

    /**
     * Reporte de no-show del cliente: el técnico debe acreditar estar a menos de 100 m (configurable)
     * del domicilio del servicio mediante GPS y recibe la tarifa de visita configurada.
     */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> reportarNoShowCliente(
            Long solicitudId,
            Double proLat,
            Double proLng,
            String motivo,
            String actor) {
        if (proLat == null || proLng == null) {
            throw new IllegalArgumentException("Las coordenadas GPS actuales del técnico (lat, lng) son obligatorias como evidencia.");
        }
        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        if ("CLIENTE_NO_SHOW".equals(sol.getNoShowType())) {
            return buildResultMap(sol, null, "No-show del cliente ya registrado previamente.");
        }
        if (sol.getEstado() != EstadoSolicitud.ASIGNADA && sol.getEstado() != EstadoSolicitud.EN_CAMINO) {
            throw new IllegalStateException("Solo se puede marcar no-show del cliente en estado ASIGNADA o EN_CAMINO.");
        }

        ConfiguracionPlataforma cfg = obtenerConfig();
        double maxDistMeters = cfg.getClientNoShowMaxDistanceMeters() != null ? cfg.getClientNoShowMaxDistanceMeters() : 100.0;
        double visitFeeCfg = cfg.getClientNoShowVisitFee() != null ? cfg.getClientNoShowVisitFee() : 35.0;
        double commissionRate = cfg.getCommissionPercent() != null ? cfg.getCommissionPercent() : 12.0;

        double destLat = sol.getLatitudServicio() != null ? sol.getLatitudServicio()
                : (sol.getTracking() != null && sol.getTracking().getClienteLat() != null ? sol.getTracking().getClienteLat() : -12.1244);
        double destLng = sol.getLongitudServicio() != null ? sol.getLongitudServicio()
                : (sol.getTracking() != null && sol.getTracking().getClienteLng() != null ? sol.getTracking().getClienteLng() : -77.0295);

        double distanceMeters = haversineMeters(proLat, proLng, destLat, destLng);
        if (distanceMeters > maxDistMeters) {
            throw new IllegalArgumentException(String.format(Locale.US,
                    "Evidencia GPS rechazada: te encuentras a %.1f m del domicilio (máximo permitido: %.0f m).",
                    distanceMeters, maxDistMeters));
        }

        double baseAmount = resolveBaseAmount(sol);
        double visitFee = round2(baseAmount > 0 ? Math.min(visitFeeCfg, baseAmount) : visitFeeCfg);
        double paidAmount = resolvePaidHeldAmount(sol);
        double refundAmount = 0.0;

        if (paidAmount > 0 && sol.getPago() != null && sol.getPago().getEstadoPago() == EstadoPago.AUTORIZADO) {
            refundAmount = round2(Math.max(0.0, paidAmount - visitFee));
            if (refundAmount > 0) {
                pagoEscrowService.reembolsar(solicitudId, refundAmount,
                        "Reembolso descontando tarifa de visita por no-show del cliente", actor);
            } else {
                sol.getPago().setMontoRetenido(0.0);
                sol.getPago().setEstadoPago(EstadoPago.LIBERADO);
                sol.getPago().setFechaLiberacion(LocalDateTime.now());
            }
        }

        double commission = round2(visitFee * (commissionRate / 100.0));
        double netTech = round2(visitFee - commission);
        if (sol.getTecnicoAsignado() != null && netTech > 0) {
            billeteraRepository.save(TransaccionBilletera.builder()
                    .tecnico(sol.getTecnicoAsignado())
                    .type("ingreso")
                    .description("Tarifa de visita por no-show del cliente - "
                            + (sol.getCodigo() != null ? sol.getCodigo() : "#" + solicitudId))
                    .grossAmount(visitFee)
                    .commissionAmount(commission)
                    .netAmount(netTech)
                    .date(LocalDate.now().toString())
                    .status("completado")
                    .build());
        }

        sol.setEstado(EstadoSolicitud.CANCELADA);
        sol.setNoShowType("CLIENTE_NO_SHOW");
        sol.setCancelPenaltyAmount(visitFee);
        sol.setCancelRefundAmount(refundAmount);
        sol.setNotasEjecucion(String.format(Locale.US, "No-show cliente (GPS verificado a %.1f m)%s",
                distanceMeters, motivo != null && !motivo.isBlank() ? ": " + motivo.trim() : ""));
        liberarTecnico(sol);
        solicitudRepository.save(sol);

        timelineRepository.save(EventoTimeline.builder()
                .solicitud(sol)
                .status("CANCELADA")
                .label(String.format(Locale.US, "No-show del cliente verificado (%.0f m) · Tarifa visita S/ %.2f",
                        distanceMeters, visitFee))
                .actor(actor)
                .note(motivo)
                .build());

        registrarAudit(actor, "NO_SHOW_CLIENTE",
                String.format(Locale.US, "Solicitud #%d · Dist=%.1fm · TarifaVisita=S/%.2f · Reembolso=S/%.2f",
                        solicitudId, distanceMeters, visitFee, refundAmount));

        Map<String, Object> result = buildResultMap(sol, null,
                String.format(Locale.US, "No-show del cliente verificado a %.1f m. Tarifa de visita aplicada: S/ %.2f.",
                        distanceMeters, visitFee));
        result.put("distanceMeters", round2(distanceMeters));
        result.put("visitFee", visitFee);
        result.put("refundAmount", refundAmount);
        result.put("technicianCompensation", netTech);
        return result;
    }

    public static double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private LocalDateTime parseScheduledDateTime(String dateStr, String timeStr) {
        if (dateStr == null || dateStr.isBlank()) return null;
        try {
            LocalDate date = LocalDate.parse(dateStr.trim());
            LocalTime time = LocalTime.of(9, 0);
            if (timeStr != null && !timeStr.isBlank()) {
                String clean = timeStr.trim();
                time = clean.length() == 5
                        ? LocalTime.parse(clean, DateTimeFormatter.ofPattern("HH:mm"))
                        : LocalTime.parse(clean);
            }
            return LocalDateTime.of(date, time);
        } catch (Exception ex) {
            return null;
        }
    }

    private void liberarTecnico(SolicitudServicio sol) {
        if (sol.getTecnicoAsignado() != null && sol.getTecnicoAsignado().getEstado() == EstadoTecnico.OCUPADO) {
            Tecnico t = sol.getTecnicoAsignado();
            t.setEstado(EstadoTecnico.DISPONIBLE);
            t.setAvailableNow(true);
            tecnicoRepository.save(t);
        }
        if (sol.getTracking() != null) {
            sol.getTracking().setProLat(null);
            sol.getTracking().setProLng(null);
            sol.getTracking().setUltimaActualizacion(null);
        }
    }

    private double resolveBaseAmount(SolicitudServicio sol) {
        double base = sol.getMontoAcordado() != null ? sol.getMontoAcordado()
                : (sol.getPresupuestoPropuesto() != null ? sol.getPresupuestoPropuesto() : 0.0);
        return round2(base);
    }

    private double resolvePaidHeldAmount(SolicitudServicio sol) {
        PagoServicio pg = sol.getPago();
        if (pg != null && pg.getEstadoPago() == EstadoPago.AUTORIZADO && pg.getMontoRetenido() != null) {
            return round2(pg.getMontoRetenido());
        }
        return 0.0;
    }

    private ConfiguracionPlataforma obtenerConfig() {
        return configRepository.findById(1L).orElseGet(() -> ConfiguracionPlataforma.builder().id(1L).build());
    }

    private Map<String, Object> buildResultMap(SolicitudServicio sol, CancellationPreview preview, String message) {
        SolicitudDTO.Response dto = solicitudService.toResponse(sol);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("contrato", dto);
        m.put("message", message);
        m.put("penaltyAmount", sol.getCancelPenaltyAmount() != null ? sol.getCancelPenaltyAmount() : 0.0);
        m.put("refundAmount", sol.getCancelRefundAmount() != null ? sol.getCancelRefundAmount() : 0.0);
        m.put("noShowType", sol.getNoShowType());
        if (preview != null) {
            m.put("preview", preview);
        }
        return m;
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private void registrarAudit(String actor, String action, String target) {
        auditLogRepository.save(AuditLog.builder()
                .actor(actor != null ? actor : "SISTEMA")
                .action(action)
                .target(target.length() > 190 ? target.substring(0, 190) : target)
                .timestamp(LocalDateTime.now())
                .build());
    }
}
