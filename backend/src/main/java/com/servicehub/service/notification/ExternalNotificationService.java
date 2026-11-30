package com.servicehub.service.notification;

import com.servicehub.model.*;
import com.servicehub.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Orquestador asíncrono de notificaciones externas (Correo, Push Web VAPID, WhatsApp Cloud API).
 * Respeta preferencias por usuario, aplica reintentos ante fallos transitorios, persiste
 * el registro de entregas y aísla errores para nunca interrumpir el flujo principal del negocio.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExternalNotificationService {

    private final List<NotificationChannel> channels;
    private final PreferenciaNotificacionRepository preferenciaRepository;
    private final NotificacionEntregaRepository entregaRepository;
    private final WebPushSubscriptionRepository subscriptionRepository;
    private final UsuarioRepository usuarioRepository;

    @Value("${app.notifications.max-retries:3}")
    private int maxRetries;

    @Value("${app.notifications.retry-backoff-ms:250}")
    private long retryBackoffMs;

    /** Dispara de forma asíncrona la notificación para un usuario específico. */
    @Async("notificationExecutor")
    public void notifyUserAsync(Long usuarioId, TipoEventoNotificacion eventType, Map<String, String> vars) {
        try {
            Usuario user = usuarioRepository.findById(usuarioId).orElse(null);
            if (user == null) return;
            dispatchToUser(user, eventType, vars, false);
        } catch (Exception ex) {
            log.error("[NOTIF-ASYNC] Error aislado notificando usuario={} evento={}: {}", usuarioId, eventType, ex.getMessage());
        }
    }

    /** Dispara de forma asíncrona a todos los administradores (p. ej. alertas SOS). */
    @Async("notificationExecutor")
    public void notifyAdminsAsync(TipoEventoNotificacion eventType, Map<String, String> vars) {
        try {
            List<Usuario> admins = usuarioRepository.findAll().stream()
                    .filter(u -> u.getRol() == Rol.ADMIN && u.isActivo())
                    .toList();
            for (Usuario admin : admins) {
                dispatchToUser(admin, eventType, vars, eventType == TipoEventoNotificacion.SOS_ADMIN);
            }
        } catch (Exception ex) {
            log.error("[NOTIF-ASYNC] Error aislado notificando admins evento={}: {}", eventType, ex.getMessage());
        }
    }

    /** Resuelve el usuario vinculado a un Cliente y despacha de forma asíncrona. */
    public void notifyClienteAsync(Cliente cliente, TipoEventoNotificacion eventType, Map<String, String> vars) {
        if (cliente == null) return;
        usuarioRepository.findAll().stream()
                .filter(u -> u.getCliente() != null && u.getCliente().getId().equals(cliente.getId()))
                .findFirst()
                .ifPresent(u -> notifyUserAsync(u.getId(), eventType, vars));
    }

    /** Resuelve el usuario vinculado a un Técnico y despacha de forma asíncrona. */
    public void notifyTecnicoAsync(Tecnico tecnico, TipoEventoNotificacion eventType, Map<String, String> vars) {
        if (tecnico == null) return;
        usuarioRepository.findAll().stream()
                .filter(u -> u.getTecnico() != null && u.getTecnico().getId().equals(tecnico.getId()))
                .findFirst()
                .ifPresent(u -> notifyUserAsync(u.getId(), eventType, vars));
    }

    /**
     * Despacho síncrono interno con preferencias, reintentos y aislamiento de excepciones.
     * Expuesto con visibilidad pública para pruebas unitarias/integración deterministas.
     */
    public List<NotificacionEntrega> dispatchToUser(
            Usuario user,
            TipoEventoNotificacion eventType,
            Map<String, String> vars,
            boolean bypassPreferences) {
        NotificationTemplates.RenderedTemplate tpl = NotificationTemplates.render(eventType, vars);
        String email = resolveEmail(user);
        String phone = resolvePhone(user);

        NotificationChannel.NotificationPayload payload = new NotificationChannel.NotificationPayload(
                user.getId(), email, phone, eventType, tpl.subject(), tpl.body());

        List<NotificacionEntrega> results = new ArrayList<>();
        for (NotificationChannel channel : channels) {
            if (!channel.isEnabled()) {
                continue;
            }
            if (!bypassPreferences && !isEnabledForUser(user.getId(), channel.getChannel(), eventType)) {
                results.add(saveEntrega(user, channel.getChannel(), eventType, tpl.subject(),
                        resolveTarget(channel.getChannel(), email, phone), "OMITIDO", 0, "Desactivado por preferencia de usuario"));
                continue;
            }
            results.add(deliverWithRetries(user, channel, payload, resolveTarget(channel.getChannel(), email, phone)));
        }
        return results;
    }

    private NotificacionEntrega deliverWithRetries(
            Usuario user,
            NotificationChannel channel,
            NotificationChannel.NotificationPayload payload,
            String destinatario) {
        int attempts = Math.max(1, maxRetries);
        String lastError = null;
        for (int attempt = 1; attempt <= attempts; attempt++) {
            try {
                channel.send(payload);
                return saveEntrega(user, channel.getChannel(), payload.eventType(),
                        payload.subject(), destinatario, "ENVIADO", attempt, null);
            } catch (Exception ex) {
                lastError = ex.getMessage();
                log.warn("[NOTIF] Fallo en canal {} intento {}/{} para usuario {}: {}",
                        channel.getChannel(), attempt, attempts, user.getId(), lastError);
                if (attempt < attempts && retryBackoffMs > 0) {
                    try {
                        Thread.sleep(retryBackoffMs * attempt);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }
            }
        }
        return saveEntrega(user, channel.getChannel(), payload.eventType(),
                payload.subject(), destinatario, "FALLIDO", attempts,
                lastError != null && lastError.length() > 480 ? lastError.substring(0, 480) : lastError);
    }

    private NotificacionEntrega saveEntrega(
            Usuario user,
            CanalNotificacion canal,
            TipoEventoNotificacion eventType,
            String subject,
            String destinatario,
            String estado,
            int intentos,
            String error) {
        return entregaRepository.save(NotificacionEntrega.builder()
                .usuario(user)
                .destinatario(destinatario)
                .canal(canal)
                .tipoEvento(eventType)
                .asunto(subject.length() > 195 ? subject.substring(0, 195) : subject)
                .estado(estado)
                .intentos(intentos)
                .errorDetalle(error)
                .createdAt(LocalDateTime.now())
                .build());
    }

    public boolean isEnabledForUser(Long usuarioId, CanalNotificacion canal, TipoEventoNotificacion eventType) {
        return preferenciaRepository
                .findByUsuarioIdAndCanalAndTipoEvento(usuarioId, canal, eventType)
                .map(PreferenciaNotificacion::isHabilitado)
                .orElse(true); // Activado por defecto si el usuario no lo deshabilitó
    }

    /** Devuelve la matriz completa canal x evento para el usuario autenticado. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> obtenerPreferenciasUsuario(Long usuarioId) {
        Map<String, Boolean> saved = new HashMap<>();
        for (PreferenciaNotificacion p : preferenciaRepository.findByUsuarioId(usuarioId)) {
            saved.put(p.getCanal().name() + "|" + p.getTipoEvento().name(), p.isHabilitado());
        }
        List<Map<String, Object>> list = new ArrayList<>();
        for (TipoEventoNotificacion ev : TipoEventoNotificacion.values()) {
            if (ev == TipoEventoNotificacion.SOS_ADMIN) continue;
            for (CanalNotificacion canal : CanalNotificacion.values()) {
                boolean enabled = saved.getOrDefault(canal.name() + "|" + ev.name(), true);
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("canal", canal.name());
                row.put("tipoEvento", ev.name());
                row.put("habilitado", enabled);
                list.add(row);
            }
        }
        return list;
    }

    @Transactional
    public List<Map<String, Object>> actualizarPreferencias(
            Usuario usuario,
            List<PreferenciaInput> items) {
        for (PreferenciaInput item : items) {
            if (item.canal() == null || item.tipoEvento() == null) continue;
            PreferenciaNotificacion pref = preferenciaRepository
                    .findByUsuarioIdAndCanalAndTipoEvento(usuario.getId(), item.canal(), item.tipoEvento())
                    .orElseGet(() -> PreferenciaNotificacion.builder()
                            .usuario(usuario)
                            .canal(item.canal())
                            .tipoEvento(item.tipoEvento())
                            .build());
            pref.setHabilitado(item.habilitado());
            preferenciaRepository.save(pref);
        }
        return obtenerPreferenciasUsuario(usuario.getId());
    }

    @Transactional
    public WebPushSubscription registrarSuscripcionPush(
            Usuario usuario, String endpoint, String p256dh, String authSecret) {
        if (endpoint == null || endpoint.isBlank() || p256dh == null || authSecret == null) {
            throw new IllegalArgumentException("Endpoint y claves p256dh/auth son obligatorias para suscripción Web Push.");
        }
        WebPushSubscription sub = subscriptionRepository
                .findByUsuarioIdAndEndpoint(usuario.getId(), endpoint.trim())
                .orElseGet(() -> WebPushSubscription.builder()
                        .usuario(usuario)
                        .endpoint(endpoint.trim())
                        .createdAt(LocalDateTime.now())
                        .build());
        sub.setP256dh(p256dh.trim());
        sub.setAuthSecret(authSecret.trim());
        return subscriptionRepository.save(sub);
    }

    private String resolveEmail(Usuario user) {
        try {
            if (user.getCliente() != null && user.getCliente().getEmail() != null) return user.getCliente().getEmail();
        } catch (Exception ignored) {
        }
        try {
            if (user.getTecnico() != null && user.getTecnico().getEmail() != null) return user.getTecnico().getEmail();
        } catch (Exception ignored) {
        }
        if (user.getUsername() != null && user.getUsername().contains("@")) return user.getUsername();
        return user.getUsername() != null ? user.getUsername() + "@servicehub.pe" : null;
    }

    private String resolvePhone(Usuario user) {
        try {
            if (user.getCliente() != null && user.getCliente().getTelefono() != null) return user.getCliente().getTelefono();
        } catch (Exception ignored) {
        }
        try {
            if (user.getTecnico() != null && user.getTecnico().getTelefono() != null) return user.getTecnico().getTelefono();
        } catch (Exception ignored) {
        }
        return null;
    }

    private String resolveTarget(CanalNotificacion canal, String email, String phone) {
        return switch (canal) {
            case EMAIL -> email != null ? email : "(sin correo)";
            case WHATSAPP -> phone != null && phone.length() >= 4
                    ? "****" + phone.substring(phone.length() - 4) : "(sin teléfono)";
            case WEB_PUSH -> "web-push-subscriptions";
        };
    }

    public record PreferenciaInput(CanalNotificacion canal, TipoEventoNotificacion tipoEvento, boolean habilitado) {
    }
}
