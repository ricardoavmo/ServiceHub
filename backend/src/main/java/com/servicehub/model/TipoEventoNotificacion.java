package com.servicehub.model;

/** Eventos de negocio que disparan notificaciones externas configurables por usuario. */
public enum TipoEventoNotificacion {
    SOLICITUD_NUEVA,
    CONTRAOFERTA,
    ACEPTACION,
    TECNICO_EN_CAMINO,
    TECNICO_LLEGO,
    SERVICIO_COMPLETADO,
    PAGO_CONFIRMADO,
    RETIRO_APROBADO,
    DISPUTA_ABIERTA,
    DISPUTA_RESUELTA,
    VALIDACION_TECNICO,
    SOS_ADMIN
}
