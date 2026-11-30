package com.servicehub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.PagoRechazadoException;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.payment.PaymentGateway;
import com.servicehub.repository.*;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Servicio transaccional, idempotente y auditado de pagos reales con retención (escrow).
 * Flujo: PENDIENTE -> AUTORIZADO (retenido) -> LIBERADO (billetera técnico) o REEMBOLSADO / REEMBOLSO_PARCIAL / FALLIDO.
 */
@Service
@RequiredArgsConstructor
public class PagoEscrowService {

    private static final Logger log = LoggerFactory.getLogger(PagoEscrowService.class);

    private final SolicitudRepository solicitudRepository;
    private final SolicitudService solicitudService;
    private final PagoServicioRepository pagoRepository;
    private final PagoWebhookEventoRepository webhookEventoRepository;
    private final TransaccionBilleteraRepository billeteraRepository;
    private final ConfiguracionPlataformaRepository configRepository;
    private final DisputaRepository disputaRepository;
    private final EventoTimelineRepository timelineRepository;
    private final AuditLogRepository auditLogRepository;
    private final PaymentGateway paymentGateway;
    private final com.servicehub.service.notification.ExternalNotificationService externalNotificationService;
    private final SimpMessagingTemplate messagingTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();

    /**
     * Cobra al cliente mediante la pasarela usando un token del SDK del navegador e idempotencyKey.
     * Los fondos quedan RETENIDOS (AUTORIZADO) y NO se acreditan a la billetera del técnico hasta la liberación.
     */
    @Transactional(rollbackFor = Exception.class, noRollbackFor = PagoRechazadoException.class)
    public SolicitudDTO.Response pagarConEscrow(
            Long solicitudId,
            String paymentMethod,
            String paymentToken,
            String idempotencyKey,
            String customerEmail,
            String actor) {

        String effectiveIdemKey = (idempotencyKey != null && !idempotencyKey.isBlank())
                ? idempotencyKey.trim()
                : "pay-sol-" + solicitudId + "-" + UUID.randomUUID().toString().substring(0, 8);

        // 1. Idempotencia estricta por idempotencyKey
        Optional<PagoServicio> existingByKey = pagoRepository.findByIdempotencyKey(effectiveIdemKey);
        if (existingByKey.isPresent()) {
            return solicitudService.toResponse(existingByKey.get().getSolicitud());
        }

        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        PagoServicio pg = obtenerOCrearPago(sol);

        // 2. Si ya está autorizado o liberado, devolver estado actual sin cobrar dos veces
        if (pg.getEstadoPago() == EstadoPago.AUTORIZADO || pg.getEstadoPago() == EstadoPago.LIBERADO) {
            return solicitudService.toResponse(sol);
        }

        double gross = calcularMontoTotal(sol, pg);
        if (gross <= 0) {
            throw new IllegalArgumentException("El monto total a pagar debe ser mayor a 0");
        }

        String method = (paymentMethod != null && !paymentMethod.isBlank()) ? paymentMethod.trim() : "Yape / Plin";
        String email = (customerEmail != null && !customerEmail.isBlank())
                ? customerEmail.trim()
                : (sol.getCliente() != null ? sol.getCliente().getEmail() : "cliente@servicehub.pe");

        // El backend jamás recibe número de tarjeta: solo el token generado en el navegador por el SDK
        String tokenToCharge = (paymentToken != null && !paymentToken.isBlank())
                ? paymentToken.trim()
                : ("Efectivo".equalsIgnoreCase(method) ? "tok_cash_" + solicitudId : null);

        if (tokenToCharge == null) {
            throw new IllegalArgumentException(
                    "El token de pago generado por la pasarela (paymentToken) es obligatorio para pagos digitales.");
        }

        double rate = configRepository.findById(1L)
                .map(ConfiguracionPlataforma::getCommissionPercent)
                .orElse(pg.getTasaComision() != null ? pg.getTasaComision() : 12.0);
        pg.setTasaComision(rate);
        pg.setMetodoPago(method);
        pg.setProveedor(paymentGateway.getProviderName());
        pg.setIdempotencyKey(effectiveIdemKey);

        PaymentGateway.ChargeResult charge = paymentGateway.createCharge(
                new PaymentGateway.ChargeRequest(
                        gross,
                        "PEN",
                        tokenToCharge,
                        method,
                        email,
                        "Servicio " + (sol.getCodigo() != null ? sol.getCodigo() : "#" + solicitudId) + " - " + sol.getTitulo(),
                        effectiveIdemKey
                ));

        if (!charge.success() || charge.status() == EstadoPago.FALLIDO) {
            pg.setEstadoPago(EstadoPago.FALLIDO);
            pg.setIdempotencyKey(null); // permitir reintento con nuevo token/clave
            solicitudRepository.save(sol);
            registrarAudit(actor, "PAGO_FALLIDO",
                    "Solicitud #" + solicitudId + " · S/ " + gross + " · " + charge.message());
            throw new PagoRechazadoException("El pago fue rechazado: " + charge.message());
        }

        pg.setIdTransaccionExterna(charge.externalTransactionId());
        pg.setEstadoPago(charge.status());

        if (pg.getAjusteExtraMonto() != null && pg.getAjusteExtraMonto() > 0) {
            pg.setAjusteExtraAprobado(true);
        }

        if (charge.status() == EstadoPago.AUTORIZADO) {
            pg.setMontoRetenido(gross);
            pg.setFechaPago(LocalDateTime.now());
            pg.setNumeroRecibo("REC-" + String.format("%06d", Math.abs((solicitudId * 7919 + System.currentTimeMillis()) % 1_000_000)));
            sol.setEstado(EstadoSolicitud.PAGADA);
            java.util.Map<String, String> notifVars = java.util.Map.of(
                    "codigo", sol.getCodigo() != null ? sol.getCodigo() : "#" + solicitudId,
                    "monto", String.format(java.util.Locale.US, "%.2f", gross),
                    "detalle", "Fondos retenidos en garantía hasta confirmación del servicio.");
            externalNotificationService.notifyClienteAsync(sol.getCliente(), TipoEventoNotificacion.PAGO_CONFIRMADO, notifVars);
            externalNotificationService.notifyTecnicoAsync(sol.getTecnicoAsignado(), TipoEventoNotificacion.PAGO_CONFIRMADO, notifVars);
            timelineRepository.save(EventoTimeline.builder()
                    .solicitud(sol)
                    .status("PAGADA")
                    .label("Pago autorizado en garantía (escrow) vía " + method)
                    .actor(actor)
                    .note(pg.getNumeroRecibo() + " · Ref: " + charge.externalTransactionId())
                    .build());
            registrarAudit(actor, "PAGO_AUTORIZADO_ESCROW",
                    "Solicitud #" + solicitudId + " · S/ " + gross + " retenidos · Ref " + charge.externalTransactionId());
        } else {
            // PENDIENTE (p.ej. Yape asíncrono pendiente de webhook)
            pg.setMontoRetenido(0.0);
            registrarAudit(actor, "PAGO_PENDIENTE_CONFIRMACION",
                    "Solicitud #" + solicitudId + " · S/ " + gross + " · Ref " + charge.externalTransactionId());
        }

        SolicitudDTO.Response resp = solicitudService.toResponse(solicitudRepository.save(sol));
        messagingTemplate.convertAndSend("/topic/solicitudes", resp);
        return resp;
    }

    /**
     * Libera los fondos retenidos en escrow hacia la billetera del técnico (descontando la comisión).
     * Idempotente: si ya fue liberado, no duplica el movimiento de billetera.
     */
    @Transactional(rollbackFor = Exception.class)
    public SolicitudDTO.Response liberarFondos(Long solicitudId, String actor) {
        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        PagoServicio pg = sol.getPago();
        if (pg == null) {
            throw new IllegalStateException("La solicitud no tiene un pago registrado.");
        }
        if (pg.getEstadoPago() == EstadoPago.LIBERADO) {
            return solicitudService.toResponse(sol);
        }
        if (pg.getEstadoPago() != EstadoPago.AUTORIZADO && pg.getEstadoPago() != EstadoPago.REEMBOLSO_PARCIAL) {
            throw new IllegalStateException(
                    "Solo se pueden liberar fondos de pagos retenidos (AUTORIZADO). Estado actual: " + pg.getEstadoPago());
        }

        boolean tieneDisputaAbierta = disputaRepository.findBySolicitudId(solicitudId)
                .map(d -> "ABIERTA".equalsIgnoreCase(d.getStatus()) || "EN_REVISION".equalsIgnoreCase(d.getStatus()))
                .orElse(false);
        if (tieneDisputaAbierta) {
            throw new IllegalStateException("No se pueden liberar los fondos mientras exista una disputa abierta o en revisión.");
        }

        double montoALiberar = pg.getMontoRetenido() != null && pg.getMontoRetenido() > 0
                ? pg.getMontoRetenido()
                : calcularMontoTotal(sol, pg);
        double rate = pg.getTasaComision() != null ? pg.getTasaComision() : 12.0;
        double commission = Math.round(montoALiberar * (rate / 100.0) * 100.0) / 100.0;
        double net = Math.round((montoALiberar - commission) * 100.0) / 100.0;

        if (sol.getTecnicoAsignado() != null && montoALiberar > 0) {
            billeteraRepository.save(TransaccionBilletera.builder()
                    .tecnico(sol.getTecnicoAsignado())
                    .type("ingreso")
                    .description("Liberación escrow " + (sol.getCodigo() != null ? sol.getCodigo() : "#" + solicitudId)
                            + " · " + sol.getTitulo())
                    .grossAmount(montoALiberar)
                    .commissionAmount(commission)
                    .netAmount(net)
                    .date(LocalDate.now().toString())
                    .status("completado")
                    .build());
        }

        pg.setEstadoPago(EstadoPago.LIBERADO);
        pg.setMontoRetenido(0.0);
        pg.setFechaLiberacion(LocalDateTime.now());

        timelineRepository.save(EventoTimeline.builder()
                .solicitud(sol)
                .status(sol.getEstado().name())
                .label("Fondos liberados al técnico (Neto S/ " + net + ")")
                .actor(actor)
                .note("Comisión plataforma: S/ " + commission)
                .build());
        registrarAudit(actor, "ESCROW_FONDOS_LIBERADOS",
                "Solicitud #" + solicitudId + " · Bruto S/ " + montoALiberar + " · Neto S/ " + net);

        SolicitudDTO.Response resp = solicitudService.toResponse(solicitudRepository.save(sol));
        messagingTemplate.convertAndSend("/topic/solicitudes", resp);
        return resp;
    }

    /**
     * Reembolso total o parcial. Diseñado para uso por ADMIN y reglas de cancelación/disputas.
     */
    @Transactional(rollbackFor = Exception.class)
    public SolicitudDTO.Response reembolsar(Long solicitudId, Double montoParcial, String motivo, String actor) {
        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        PagoServicio pg = sol.getPago();
        if (pg == null || pg.getIdTransaccionExterna() == null) {
            throw new ResourceNotFoundException("No existe un pago procesado para reembolsar en la solicitud #" + solicitudId);
        }
        if (pg.getEstadoPago() == EstadoPago.REEMBOLSADO) {
            return solicitudService.toResponse(sol);
        }
        if (pg.getEstadoPago() != EstadoPago.AUTORIZADO && pg.getEstadoPago() != EstadoPago.REEMBOLSO_PARCIAL) {
            throw new IllegalStateException(
                    "Solo se pueden reembolsar pagos retenidos o parcialmente reembolsados. Estado actual: " + pg.getEstadoPago());
        }

        double retenidoActual = pg.getMontoRetenido() != null ? pg.getMontoRetenido() : 0.0;
        double montoReembolso = (montoParcial == null) ? retenidoActual : Math.round(montoParcial * 100.0) / 100.0;
        if (montoReembolso <= 0 || montoReembolso > retenidoActual + 0.001) {
            throw new IllegalArgumentException(
                    "El monto a reembolsar debe ser mayor a 0 y no superar el saldo retenido (S/ " + retenidoActual + ").");
        }

        PaymentGateway.RefundResult refundResult = paymentGateway.refund(
                pg.getIdTransaccionExterna(),
                montoReembolso,
                motivo != null ? motivo : "Reembolso administrativo");
        if (!refundResult.success()) {
            registrarAudit(actor, "PAGO_REEMBOLSO_FALLIDO",
                    "Solicitud #" + solicitudId + " · " + refundResult.message());
            throw new IllegalStateException("La pasarela rechazó el reembolso: " + refundResult.message());
        }

        double nuevoReembolsado = Math.round(((pg.getMontoReembolsado() != null ? pg.getMontoReembolsado() : 0.0) + montoReembolso) * 100.0) / 100.0;
        double nuevoRetenido = Math.max(0.0, Math.round((retenidoActual - montoReembolso) * 100.0) / 100.0);

        pg.setMontoReembolsado(nuevoReembolsado);
        pg.setMontoRetenido(nuevoRetenido);
        pg.setEstadoPago(nuevoRetenido <= 0.001 ? EstadoPago.REEMBOLSADO : EstadoPago.REEMBOLSO_PARCIAL);

        timelineRepository.save(EventoTimeline.builder()
                .solicitud(sol)
                .status(sol.getEstado().name())
                .label(nuevoRetenido <= 0.001
                        ? "Reembolso total procesado (S/ " + montoReembolso + ")"
                        : "Reembolso parcial procesado (S/ " + montoReembolso + ")")
                .actor(actor)
                .note((motivo != null ? motivo : "Reembolso") + " · Ref: " + refundResult.externalRefundId())
                .build());
        registrarAudit(actor,
                nuevoRetenido <= 0.001 ? "PAGO_REEMBOLSADO_TOTAL" : "PAGO_REEMBOLSADO_PARCIAL",
                "Solicitud #" + solicitudId + " · S/ " + montoReembolso + " · Ref " + refundResult.externalRefundId());

        SolicitudDTO.Response resp = solicitudService.toResponse(solicitudRepository.save(sol));
        messagingTemplate.convertAndSend("/topic/solicitudes", resp);
        return resp;
    }

    /**
     * Procesa eventos webhook de la pasarela (p.ej. confirmación asíncrona de Yape).
     * Valida firma HMAC e idempotencia por eventId.
     */
    @Transactional(rollbackFor = Exception.class)
    public boolean procesarWebhook(String rawPayload, String signatureHeader) {
        if (!paymentGateway.verifyWebhookSignature(rawPayload, signatureHeader)) {
            registrarAudit("WEBHOOK_GATEWAY", "PAGO_WEBHOOK_FIRMA_INVALIDA", "Firma rechazada");
            throw new SecurityException("Firma de webhook inválida.");
        }

        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            String eventId = root.path("id").asText("");
            String eventType = root.path("type").asText("");
            String chargeId = root.path("data").path("id").asText(root.path("chargeId").asText(""));

            if (eventId.isBlank() || chargeId.isBlank()) {
                throw new IllegalArgumentException("Payload de webhook incompleto (requiere id y data.id).");
            }

            // Idempotencia: si el evento ya se procesó, no repetir cambios ni movimientos
            if (webhookEventoRepository.existsByEventId(eventId)) {
                return false;
            }

            webhookEventoRepository.save(PagoWebhookEvento.builder()
                    .eventId(eventId)
                    .provider(paymentGateway.getProviderName())
                    .eventType(eventType)
                    .externalChargeId(chargeId)
                    .processedAt(LocalDateTime.now())
                    .build());

            Optional<PagoServicio> optPago = pagoRepository.findByIdTransaccionExterna(chargeId);
            if (optPago.isEmpty()) {
                log.warn("Webhook {} recibido para cargo desconocido {}", eventId, chargeId);
                return true;
            }

            PagoServicio pg = optPago.get();
            SolicitudServicio sol = pg.getSolicitud();

            if ("charge.succeeded".equalsIgnoreCase(eventType) || "charge.creation.succeeded".equalsIgnoreCase(eventType)) {
                if (pg.getEstadoPago() == EstadoPago.PENDIENTE) {
                    double gross = calcularMontoTotal(sol, pg);
                    pg.setEstadoPago(EstadoPago.AUTORIZADO);
                    pg.setMontoRetenido(gross);
                    pg.setFechaPago(LocalDateTime.now());
                    if (pg.getNumeroRecibo() == null) {
                        pg.setNumeroRecibo("REC-" + String.format("%06d", Math.abs(System.currentTimeMillis() % 1_000_000)));
                    }
                    sol.setEstado(EstadoSolicitud.PAGADA);
                    solicitudRepository.save(sol);
                    registrarAudit("WEBHOOK_" + paymentGateway.getProviderName(), "PAGO_WEBHOOK_CONFIRMADO",
                            "Evento " + eventId + " · Solicitud #" + sol.getId() + " · S/ " + gross + " retenidos");
                    messagingTemplate.convertAndSend("/topic/solicitudes", solicitudService.toResponse(sol));
                }
            } else if ("charge.failed".equalsIgnoreCase(eventType)) {
                if (pg.getEstadoPago() == EstadoPago.PENDIENTE) {
                    pg.setEstadoPago(EstadoPago.FALLIDO);
                    solicitudRepository.save(sol);
                    registrarAudit("WEBHOOK_" + paymentGateway.getProviderName(), "PAGO_WEBHOOK_FALLIDO",
                            "Evento " + eventId + " · Solicitud #" + sol.getId());
                }
            }

            return true;
        } catch (SecurityException | IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("Payload JSON de webhook inválido: " + e.getMessage());
        }
    }

    /**
     * Tarea programada: libera automáticamente pagos en escrow tras N horas sin disputa abierta.
     */
    @Scheduled(fixedDelayString = "${app.escrow.auto-release-poll-ms:300000}")
    @Transactional(rollbackFor = Exception.class)
    public int liberarFondosVencidosAutomaticamente() {
        int hours = configRepository.findById(1L)
                .map(ConfiguracionPlataforma::getEscrowReleaseHours)
                .filter(h -> h != null && h > 0)
                .orElse(48);

        LocalDateTime cutoff = LocalDateTime.now().minusHours(hours);
        List<PagoServicio> vencidos = pagoRepository.findByEstadoPagoAndFechaPagoBefore(EstadoPago.AUTORIZADO, cutoff);
        int count = 0;
        for (PagoServicio pg : vencidos) {
            try {
                boolean tieneDisputa = disputaRepository.findBySolicitudId(pg.getSolicitudId())
                        .map(d -> "ABIERTA".equalsIgnoreCase(d.getStatus()) || "EN_REVISION".equalsIgnoreCase(d.getStatus()))
                        .orElse(false);
                if (!tieneDisputa) {
                    liberarFondos(pg.getSolicitudId(), "SCHEDULER_ESCROW");
                    count++;
                }
            } catch (Exception ex) {
                log.warn("No se pudo liberar automáticamente la solicitud #{}: {}", pg.getSolicitudId(), ex.getMessage());
            }
        }
        return count;
    }

    public double calcularMontoTotal(SolicitudServicio sol, PagoServicio pg) {
        double base = sol.getMontoAcordado() != null
                ? sol.getMontoAcordado()
                : (sol.getPresupuestoPropuesto() != null ? sol.getPresupuestoPropuesto() : 0.0);
        double extra = (pg != null && pg.getAjusteExtraMonto() != null && pg.getAjusteExtraMonto() > 0)
                ? pg.getAjusteExtraMonto()
                : 0.0;
        return Math.round((base + extra) * 100.0) / 100.0;
    }

    private PagoServicio obtenerOCrearPago(SolicitudServicio sol) {
        if (sol.getPago() == null) {
            sol.setPago(PagoServicio.builder().solicitud(sol).build());
        }
        return sol.getPago();
    }

    private void registrarAudit(String actor, String action, String target) {
        auditLogRepository.save(AuditLog.builder()
                .actor(actor != null ? actor : "SISTEMA")
                .action(action)
                .target(target.length() > 195 ? target.substring(0, 195) : target)
                .build());
    }
}
