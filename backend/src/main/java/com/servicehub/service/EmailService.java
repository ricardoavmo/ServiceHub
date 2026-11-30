package com.servicehub.service;

/** Interfaz para envío de correos transaccionales (recuperación de contraseña y notificaciones). */
public interface EmailService {

    void sendPasswordResetEmail(String toEmail, String displayName, String resetLink);

    void sendNotificationEmail(String toEmail, String subject, String plainBody);
}
