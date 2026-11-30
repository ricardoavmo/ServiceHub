package com.servicehub.service.notification;

import com.servicehub.model.TipoEventoNotificacion;

import java.util.Map;

/**
 * Plantillas en español para todos los eventos de notificación externa.
 * Regla de privacidad: nunca incluye contraseñas, DNI completo, números de tarjeta ni cuentas bancarias.
 */
public final class NotificationTemplates {

    private NotificationTemplates() {
    }

    public record RenderedTemplate(String subject, String body) {
    }

    public static RenderedTemplate render(TipoEventoNotificacion event, Map<String, String> vars) {
        String codigo = v(vars, "codigo", "tu servicio");
        String detalle = v(vars, "detalle", "");
        String monto = v(vars, "monto", "");
        String codigoVerif = v(vars, "codigoVerificacion", "");
        String estado = v(vars, "estado", "");

        return switch (event) {
            case SOLICITUD_NUEVA -> new RenderedTemplate(
                    "Nueva solicitud de servicio " + codigo,
                    "Tienes una nueva solicitud en ServiceHub (" + codigo + "). " + detalle + " Ingresa a tu panel para aceptar o contraofertar.");
            case CONTRAOFERTA -> new RenderedTemplate(
                    "Nueva contraoferta en " + codigo,
                    "Se registró una contraoferta" + (!monto.isBlank() ? " por S/ " + monto : "") + " en la solicitud " + codigo + ". Revisa la app para responder.");
            case ACEPTACION -> new RenderedTemplate(
                    "Servicio " + codigo + " confirmado",
                    "La propuesta para el servicio " + codigo + " fue aceptada" + (!monto.isBlank() ? " (S/ " + monto + ")" : "") + ".");
            case OFERTA_RECHAZADA -> new RenderedTemplate(
                    "Negociación cerrada en " + codigo,
                    "La negociación de precio para la solicitud " + codigo + " fue rechazada y cerrada sin penalidad. " + detalle);
            case OFERTA_POR_VENCER -> new RenderedTemplate(
                    "La oferta de " + codigo + " está por vencer",
                    "Tienes una oferta pendiente" + (!monto.isBlank() ? " por S/ " + monto : "") + " en " + codigo + " que vencerá en pocos minutos. Ingresa para responder.");
            case OFERTA_VENCIDA -> new RenderedTemplate(
                    "Oferta expirada en " + codigo,
                    "La oferta pendiente en " + codigo + " venció por falta de respuesta. La solicitud volvió a estado SOLICITADA.");
            case REPROGRAMACION_PROPUESTA -> new RenderedTemplate(
                    "Propuesta de reprogramación en " + codigo,
                    "Se propuso un nuevo horario para el servicio " + codigo + ". " + detalle + " Ingresa a la app para aceptar o rechazar.");
            case REPROGRAMACION_CONFIRMADA -> new RenderedTemplate(
                    "Nuevo horario confirmado en " + codigo,
                    "Ambas partes confirmaron la reprogramación de " + codigo + ". " + detalle);
            case REPROGRAMACION_RECHAZADA -> new RenderedTemplate(
                    "Reprogramación rechazada en " + codigo,
                    "La propuesta de cambio de horario en " + codigo + " fue rechazada. Se mantiene la cita original. " + detalle);
            case RECORDATORIO_CITA -> new RenderedTemplate(
                    "Recordatorio de cita próxima (" + codigo + ")",
                    "Recordatorio automático para tu servicio " + codigo + ". " + detalle);
            case TECNICO_EN_CAMINO -> new RenderedTemplate(
                    "Tu técnico está en camino (" + codigo + ")",
                    "El técnico inició la ruta hacia tu domicilio para el servicio " + codigo + ". Puedes seguir su llegada en vivo en el mapa.");
            case TECNICO_LLEGO -> new RenderedTemplate(
                    "Tu técnico llegó al domicilio (" + codigo + ")",
                    "El técnico ya se encuentra en tu dirección para " + codigo + "."
                            + (!codigoVerif.isBlank() ? " Código de verificación de inicio: " + codigoVerif + "." : ""));
            case SERVICIO_COMPLETADO -> new RenderedTemplate(
                    "Servicio " + codigo + " completado",
                    "El técnico marcó como completado el servicio " + codigo + ". Verifica el trabajo y realiza el pago protegido desde la app.");
            case PAGO_CONFIRMADO -> new RenderedTemplate(
                    "Pago confirmado para " + codigo,
                    "Registramos el pago" + (!monto.isBlank() ? " de S/ " + monto : "") + " para " + codigo + ". " + detalle);
            case RETIRO_APROBADO -> new RenderedTemplate(
                    "Tu solicitud de retiro fue aprobada",
                    "Tu retiro" + (!monto.isBlank() ? " por S/ " + monto : "") + " fue aprobado por administración y pasará a transferencia bancaria.");
            case DISPUTA_ABIERTA -> new RenderedTemplate(
                    "Disputa abierta en el servicio " + codigo,
                    "Se abrió una disputa sobre el servicio " + codigo + ". La liberación del pago quedó congelada mientras el equipo revisa las evidencias.");
            case DISPUTA_RESUELTA -> new RenderedTemplate(
                    "Disputa resuelta en el servicio " + codigo,
                    "Administración resolvió la disputa de " + codigo + (!estado.isBlank() ? " (" + estado + ")" : "") + ". " + detalle);
            case VALIDACION_TECNICO -> new RenderedTemplate(
                    "Resultado de validación de perfil técnico",
                    "Tu postulación como técnico en ServiceHub fue " + (!estado.isBlank() ? estado : "actualizada") + ". " + detalle);
            case SOS_ADMIN -> new RenderedTemplate(
                    "[URGENTE SOS] Alerta de seguridad en " + codigo,
                    "Se activó una alerta SOS en el servicio " + codigo + ". " + detalle + " Revisa el panel administrativo inmediatamente.");
        };
    }

    private static String v(Map<String, String> vars, String key, String fallback) {
        if (vars == null) return fallback;
        String val = vars.get(key);
        return (val == null || val.isBlank()) ? fallback : val.trim();
    }
}
