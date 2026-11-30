package com.servicehub.service;

/** Interfaz para envío de correos transaccionales (recuperación de contraseña). */
public interface EmailService {

    void sendPasswordResetEmail(String toEmail, String displayName, String resetLink);
}
