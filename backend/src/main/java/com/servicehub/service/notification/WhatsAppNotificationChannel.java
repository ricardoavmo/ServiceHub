package com.servicehub.service.notification;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.CanalNotificacion;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/**
 * Canal de notificaciones vía WhatsApp Cloud API (Meta Graph API).
 * Por defecto opera en modo sandbox (registra el envío en log sin exponer
 * secretos).
 * Cuando {@code WHATSAPP_LIVE_HTTP=true} y se configuran
 * {@code WHATSAPP_PHONE_NUMBER_ID} y
 * {@code WHATSAPP_ACCESS_TOKEN}, envía mensajes reales por HTTPS.
 */
@Slf4j
@Component
public class WhatsAppNotificationChannel implements NotificationChannel {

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

    @Value("${app.notifications.whatsapp.enabled:false}")
    private boolean enabled;

    @Value("${app.notifications.whatsapp.live-http:false}")
    private boolean liveHttp;

    @Value("${app.notifications.whatsapp.api-url:https://graph.facebook.com/v21.0}")
    private String apiUrl;

    @Value("${app.notifications.whatsapp.phone-number-id:}")
    private String phoneNumberId;

    @Value("${app.notifications.whatsapp.access-token:}")
    private String accessToken;

    @Override
    public CanalNotificacion getChannel() {
        return CanalNotificacion.WHATSAPP;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }

    @Override
    public void send(NotificationPayload payload) {
        String rawPhone = payload.recipientPhone();
        if (rawPhone == null || rawPhone.isBlank()) {
            return;
        }
        String normalizedPhone = normalizePeruPhone(rawPhone);
        if (!liveHttp || phoneNumberId.isBlank() || accessToken.isBlank()) {
            String safeBody = payload.body() != null ? payload.body().replaceAll("\\b\\d{6}\\b", "******") : "";
            log.info("[WHATSAPP-SANDBOX] destino=****{} | {}: {}",
                    lastFour(normalizedPhone), payload.subject(), safeBody);
            return;
        }

        try {
            String endpoint = apiUrl.replaceAll("/+$", "") + "/" + phoneNumberId + "/messages";
            Map<String, Object> body = Map.of(
                    "messaging_product", "whatsapp",
                    "to", normalizedPhone,
                    "type", "text",
                    "text", Map.of("body", payload.subject() + "\n" + payload.body()));
            HttpRequest req = HttpRequest.newBuilder(URI.create(endpoint))
                    .header("Authorization", "Bearer " + accessToken)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> resp = httpClient().send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("WhatsApp Cloud API respondió HTTP " + resp.statusCode());
            }
        } catch (Exception ex) {
            throw new IllegalStateException("Error enviando WhatsApp: " + ex.getMessage(), ex);
        }
    }

    private String normalizePeruPhone(String phone) {
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() == 9 && digits.startsWith("9")) {
            return "51" + digits;
        }
        return digits;
    }

    private String lastFour(String digits) {
        return digits.length() > 4 ? digits.substring(digits.length() - 4) : digits;
    }
}
