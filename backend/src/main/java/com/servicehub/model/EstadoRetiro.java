package com.servicehub.model;

/** Ciclo de estados de una solicitud de retiro de billetera. */
public enum EstadoRetiro {
    PENDIENTE,
    APROBADO,
    PAGADO,
    RECHAZADO
}
