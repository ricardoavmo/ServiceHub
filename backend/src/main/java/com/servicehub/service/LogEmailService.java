package com.servicehub.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Implementación de desarrollo de EmailService: imprime el enlace de recuperación en el log
 * para permitir probar el flujo completo sin configurar un servidor SMTP.
 */
@Service
@ConditionalOnProperty(name = "app.mail.enabled", havingValue = "false", matchIfMissing = true)
public class LogEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(LogEmailService.class);

    @Override
    public void sendPasswordResetEmail(String toEmail, String displayName, String resetLink) {
        log.info("[DEV EMAIL] Recuperación de contraseña para {} <{}>", displayName, maskEmail(toEmail));
    }

    @Override
    public void sendNotificationEmail(String toEmail, String subject, String plainBody) {
        String safeBody = plainBody != null ? plainBody.replaceAll("\\b\\d{6}\\b", "******") : "";
        log.info("[DEV EMAIL NOTIF] Para <{}> | Asunto: {} | Mensaje: {}", maskEmail(toEmail), subject, safeBody);
    }

    private String maskEmail(String email) {
        if (email == null || email.isBlank() || !email.contains("@")) {
            return "***";
        }
        int at = email.indexOf('@');
        String local = email.substring(0, at);
        String domain = email.substring(at);
        String prefix = local.isEmpty() ? "*" : local.substring(0, 1);
        return prefix + "***" + domain;
    }
}
