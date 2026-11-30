package com.servicehub.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.EstadoPago;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

/**
 * Implementación Culqi v2 (tarjeta y Yape) con soporte de sandbox local y API HTTP real.
 * Todas las claves provienen de variables de entorno (CULQI_SECRET_KEY, CULQI_WEBHOOK_SECRET).
 */
@Service
@ConditionalOnProperty(name = "app.payment.provider", havingValue = "culqi", matchIfMissing = true)
public class CulqiPaymentGateway implements PaymentGateway {

    private static final Logger log = LoggerFactory.getLogger(CulqiPaymentGateway.class);

    private final String secretKey;
    private final String apiUrl;
    private final String webhookSecret;
    private final boolean liveHttp;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private volatile HttpClient httpClient;

    private HttpClient httpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            synchronized (this) {
                client = this.httpClient;
                if (client == null) {
                    client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
                    this.httpClient = client;
                }
            }
        }
        return client;
    }

    public CulqiPaymentGateway(
            @Value("${app.payment.culqi.secret-key:}") String secretKey,
            @Value("${app.payment.culqi.api-url:https://api.culqi.com/v2}") String apiUrl,
            @Value("${app.payment.culqi.webhook-secret:}") String webhookSecret,
            @Value("${app.payment.culqi.live-http:false}") boolean liveHttp) {
        this.secretKey = secretKey;
        this.apiUrl = apiUrl;
        this.webhookSecret = webhookSecret;
        this.liveHttp = liveHttp;
    }

    @Override
    public String getProviderName() {
        return "CULQI";
    }

    @Override
    public ChargeResult createCharge(ChargeRequest request) {
        if (request.paymentToken() == null || request.paymentToken().isBlank()) {
            return new ChargeResult(false, EstadoPago.FALLIDO, null, "Token de pago inválido o ausente.");
        }
        if (request.amountSoles() <= 0) {
            return new ChargeResult(false, EstadoPago.FALLIDO, null, "El monto del cargo debe ser mayor a 0.");
        }

        // Modo HTTP real contra Culqi API v2 (sandbox o prod con clave sk_test_/sk_live_)
        if (liveHttp && secretKey != null && !secretKey.isBlank()) {
            return callCulqiCreateCharge(request);
        }

        // Modo sandbox local determinista (sin exponer datos reales ni requerir red en pruebas)
        String token = request.paymentToken().trim();
        if (token.startsWith("tok_fail") || token.startsWith("yape_fail") || token.contains("reject")) {
            return new ChargeResult(false, EstadoPago.FALLIDO, null, "Fondos insuficientes o tarjeta rechazada (Culqi sandbox).");
        }
        if (token.startsWith("yape_async")) {
            String extId = "chr_test_yape_" + UUID.randomUUID().toString().substring(0, 10);
            return new ChargeResult(true, EstadoPago.PENDIENTE, extId, "Cargo Yape pendiente de confirmación vía webhook.");
        }

        String extId = "chr_test_" + UUID.randomUUID().toString().substring(0, 12);
        return new ChargeResult(true, EstadoPago.AUTORIZADO, extId, "Cargo autorizado y retenido en escrow (Culqi sandbox).");
    }

    @Override
    public ChargeResult confirmCharge(String externalTransactionId) {
        if (externalTransactionId == null || externalTransactionId.isBlank()) {
            return new ChargeResult(false, EstadoPago.FALLIDO, null, "ID de transacción externa requerido.");
        }
        return new ChargeResult(true, EstadoPago.AUTORIZADO, externalTransactionId, "Cargo confirmado.");
    }

    @Override
    public RefundResult refund(String externalTransactionId, double amountSoles, String reason) {
        if (externalTransactionId == null || externalTransactionId.isBlank()) {
            return new RefundResult(false, null, 0.0, "No existe transacción externa para reembolsar.");
        }
        if (amountSoles <= 0) {
            return new RefundResult(false, null, 0.0, "El monto de reembolso debe ser mayor a 0.");
        }

        if (liveHttp && secretKey != null && !secretKey.isBlank()) {
            return callCulqiRefund(externalTransactionId, amountSoles, reason);
        }

        String refundId = "ref_test_" + UUID.randomUUID().toString().substring(0, 12);
        return new RefundResult(true, refundId, Math.round(amountSoles * 100.0) / 100.0,
                "Reembolso procesado correctamente en Culqi sandbox.");
    }

    @Override
    public ChargeResult queryCharge(String externalTransactionId) {
        if (externalTransactionId == null || externalTransactionId.isBlank()) {
            return new ChargeResult(false, EstadoPago.FALLIDO, null, "Transacción no encontrada.");
        }
        return new ChargeResult(true, EstadoPago.AUTORIZADO, externalTransactionId, "Consulta exitosa.");
    }

    @Override
    public boolean verifyWebhookSignature(String rawPayload, String signatureHeader) {
        if (rawPayload == null || signatureHeader == null || signatureHeader.isBlank()
                || webhookSecret == null || webhookSecret.isBlank()) {
            return false;
        }
        try {
            String expected = computeHmacSha256Hex(rawPayload, webhookSecret);
            String provided = signatureHeader.trim().toLowerCase();
            if (provided.startsWith("sha256=")) {
                provided = provided.substring(7);
            }
            return MessageDigest.isEqual(
                    expected.getBytes(StandardCharsets.UTF_8),
                    provided.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            log.warn("Error verificando firma de webhook Culqi", e);
            return false;
        }
    }

    public static String computeHmacSha256Hex(String payload, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(digest);
    }

    private ChargeResult callCulqiCreateCharge(ChargeRequest request) {
        try {
            long amountCents = Math.round(request.amountSoles() * 100.0);
            String body = objectMapper.writeValueAsString(Map.of(
                    "amount", amountCents,
                    "currency_code", request.currency() != null ? request.currency() : "PEN",
                    "email", request.customerEmail() != null ? request.customerEmail() : "cliente@servicehub.pe",
                    "source_id", request.paymentToken(),
                    "description", request.description() != null ? request.description() : "Servicio técnico ServiceHub",
                    "capture", true
            ));
            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(apiUrl + "/charges"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + secretKey)
                    .header("Content-Type", "application/json")
                    .header("Idempotency-Key", request.idempotencyKey())
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> resp = httpClient().send(httpReq, HttpResponse.BodyHandlers.ofString());
            JsonNode json = objectMapper.readTree(resp.body());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                String id = json.path("id").asText();
                return new ChargeResult(true, EstadoPago.AUTORIZADO, id, "Cargo aprobado en Culqi.");
            }
            String userMsg = json.path("user_message").asText("Pago rechazado por Culqi");
            return new ChargeResult(false, EstadoPago.FALLIDO, null, userMsg);
        } catch (Exception e) {
            log.error("Error comunicando con Culqi /charges", e);
            return new ChargeResult(false, EstadoPago.FALLIDO, null, "Error de comunicación con la pasarela de pagos.");
        }
    }

    private RefundResult callCulqiRefund(String chargeId, double amountSoles, String reason) {
        try {
            long amountCents = Math.round(amountSoles * 100.0);
            String body = objectMapper.writeValueAsString(Map.of(
                    "amount", amountCents,
                    "charge_id", chargeId,
                    "reason", "solicitud_comprador"
            ));
            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(apiUrl + "/refunds"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + secretKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> resp = httpClient().send(httpReq, HttpResponse.BodyHandlers.ofString());
            JsonNode json = objectMapper.readTree(resp.body());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return new RefundResult(true, json.path("id").asText(), amountSoles, "Reembolso aprobado en Culqi.");
            }
            return new RefundResult(false, null, 0.0, json.path("user_message").asText("Reembolso rechazado"));
        } catch (Exception e) {
            log.error("Error comunicando con Culqi /refunds", e);
            return new RefundResult(false, null, 0.0, "Error de comunicación con la pasarela de pagos.");
        }
    }
}
