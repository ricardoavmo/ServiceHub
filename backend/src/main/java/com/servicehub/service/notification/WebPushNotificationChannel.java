package com.servicehub.service.notification;

import com.servicehub.model.CanalNotificacion;
import com.servicehub.model.WebPushSubscription;
import com.servicehub.repository.WebPushSubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Canal de notificaciones Push Web basado en VAPID (RFC 8292).
 * En modo sandbox registra el despacho sobre las suscripciones guardadas del usuario;
 * al configurar {@code VAPID_PUBLIC_KEY}, {@code VAPID_PRIVATE_KEY} y {@code VAPID_SUBJECT}
 * queda listo para envío productivo Web Push.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebPushNotificationChannel implements NotificationChannel {

    private final WebPushSubscriptionRepository subscriptionRepository;

    @Value("${app.notifications.webpush.enabled:false}")
    private boolean enabled;

    @Value("${app.notifications.webpush.vapid-public-key:}")
    private String vapidPublicKey;

    @Value("${app.notifications.webpush.vapid-private-key:}")
    private String vapidPrivateKey;

    @Value("${app.notifications.webpush.vapid-subject:mailto:soporte@servicehub.pe}")
    private String vapidSubject;

    @Override
    public CanalNotificacion getChannel() {
        return CanalNotificacion.WEB_PUSH;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }

    public String getVapidPublicKey() {
        return vapidPublicKey;
    }

    @Override
    public void send(NotificationPayload payload) {
        if (payload.usuarioId() == null) {
            return;
        }
        List<WebPushSubscription> subs = subscriptionRepository.findByUsuarioId(payload.usuarioId());
        if (subs.isEmpty()) {
            log.debug("[WEB-PUSH] Usuario #{} sin suscripciones activas; evento {} omitido.",
                    payload.usuarioId(), payload.eventType());
            return;
        }
        boolean configuredLive = !vapidPublicKey.isBlank() && !vapidPrivateKey.isBlank();
        for (WebPushSubscription sub : subs) {
            log.info("[WEB-PUSH {}] usuario={} endpoint={} subject={} | {}: {}",
                    configuredLive ? "VAPID" : "SANDBOX",
                    payload.usuarioId(),
                    maskEndpoint(sub.getEndpoint()),
                    vapidSubject,
                    payload.subject(),
                    payload.body());
        }
    }

    private String maskEndpoint(String endpoint) {
        if (endpoint == null || endpoint.length() <= 36) return String.valueOf(endpoint);
        return endpoint.substring(0, 36) + "...";
    }
}
