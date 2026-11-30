package com.servicehub.service.notification;

import com.servicehub.model.CanalNotificacion;
import com.servicehub.model.TipoEventoNotificacion;

/**
 * Interfaz común para canales externos de notificación (Correo, Web Push con VAPID, WhatsApp Cloud API).
 * Cada implementación se activa o desactiva por configuración sin tocar la lógica de negocio.
 */
public interface NotificationChannel {

    CanalNotificacion getChannel();

    boolean isEnabled();

    void send(NotificationPayload payload);

    record NotificationPayload(
            Long usuarioId,
            String recipientEmail,
            String recipientPhone,
            TipoEventoNotificacion eventType,
            String subject,
            String body) {
    }
}
