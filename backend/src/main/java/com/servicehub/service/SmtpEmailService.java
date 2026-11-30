package com.servicehub.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

/**
 * Implementación SMTP de EmailService usando spring-boot-starter-mail (activa cuando app.mail.enabled=true).
 */
@Service
@ConditionalOnProperty(name = "app.mail.enabled", havingValue = "true")
public class SmtpEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailService.class);

    private final JavaMailSender mailSender;
    private final String fromAddress;

    public SmtpEmailService(
            JavaMailSender mailSender,
            @Value("${app.mail.from:no-reply@servicehub.pe}") String fromAddress) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress;
    }

    @Override
    public void sendPasswordResetEmail(String toEmail, String displayName, String resetLink) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(fromAddress);
            helper.setTo(toEmail);
            helper.setSubject("Restablece tu contraseña en ServiceHub");
            String safeName = displayName != null ? displayName.replace("<", "").replace(">", "") : "Usuario";
            String html = """
                    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #18181b;">
                      <h2 style="color: #ea580c;">ServiceHub</h2>
                      <p>Hola <strong>%s</strong>,</p>
                      <p>Recibimos una solicitud para restablecer tu contraseña. Haz clic en el botón de abajo (el enlace expira en 30 minutos):</p>
                      <p style="margin: 24px 0;">
                        <a href="%s" style="background: #ea580c; color: #ffffff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: bold;">
                          Restablecer contraseña
                        </a>
                      </p>
                      <p style="font-size: 12px; color: #71717a;">Si no solicitaste este cambio, puedes ignorar este correo de forma segura.</p>
                    </div>
                    """.formatted(safeName, resetLink);
            helper.setText(html, true);
            mailSender.send(message);
        } catch (MessagingException e) {
            log.error("Error enviando correo de recuperación a {}", toEmail, e);
            throw new IllegalStateException("No se pudo enviar el correo de recuperación.");
        }
    }

    @Override
    public void sendNotificationEmail(String toEmail, String subject, String plainBody) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
            helper.setFrom(fromAddress);
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(plainBody, false);
            mailSender.send(message);
        } catch (MessagingException e) {
            log.error("Error enviando correo de notificación a {}", toEmail, e);
            throw new IllegalStateException("No se pudo enviar el correo de notificación.");
        }
    }
}
