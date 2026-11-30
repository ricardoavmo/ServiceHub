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
        log.info("==================================================================");
        log.info("[DEV EMAIL] Recuperación de contraseña para {} <{}>", displayName, toEmail);
        log.info("[DEV EMAIL] Enlace temporal (30 min): {}", resetLink);
        log.info("==================================================================");
    }

    @Override
    public void sendNotificationEmail(String toEmail, String subject, String plainBody) {
        log.info("[DEV EMAIL NOTIF] Para <{}> | Asunto: {} | Mensaje: {}", toEmail, subject, plainBody);
    }
}
