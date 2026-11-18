package com.servicehub.model;

/** Estados del ciclo de vida de una solicitud de servicio. */
public enum EstadoSolicitud {
    SOLICITADA, // recién creada
    ASIGNADA, // técnico asignado
    EN_PROCESO, // diagnóstico / reparación en curso
    COMPLETADA, // servicio finalizado
    CANCELADA // cancelada (borrado lógico)
}
