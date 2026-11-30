package com.servicehub.model;

/** Ciclo de estados de un pago con retención (escrow). */
public enum EstadoPago {
    PENDIENTE,
    AUTORIZADO,
    LIBERADO,
    REEMBOLSADO,
    REEMBOLSO_PARCIAL,
    FALLIDO
}
