package com.servicehub.service.notification;

import com.servicehub.model.CanalNotificacion;
import com.servicehub.service.EmailService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Canal de notificación por correo electrónico que reutiliza {@link EmailService}. */
@Component
@RequiredArgsConstructor
public class EmailNotificationChannel implements NotificationChannel {

    private final EmailService emailService;

    @Value("${app.notifications.email.enabled:true}")
    private boolean enabled;

    @Override
    public CanalNotificacion getChannel() {
        return CanalNotificacion.EMAIL;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }

    @Override
    public void send(NotificationPayload payload) {
        if (payload.recipientEmail() == null || payload.recipientEmail().isBlank()) {
            return;
        }
        emailService.sendNotificationEmail(payload.recipientEmail(), payload.subject(), payload.body());
    }
}
