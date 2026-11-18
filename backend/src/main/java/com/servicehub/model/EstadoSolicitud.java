package com.servicehub.model;

/** Estados del ciclo de vida completo de una solicitud/contrato de servicio. */
public enum EstadoSolicitud {
    SOLICITADA,  // recién creada / enviada
    NEGOCIACION, // contraoferta activa
    ASIGNADA,    // aceptada / técnico asignado
    EN_CAMINO,   // técnico desplazándose hacia el cliente
    EN_PROCESO,  // diagnóstico / ejecución en curso
    COMPLETADA,  // trabajo finalizado
    PAGADA,      // pago registrado
    CALIFICADA,  // reseña completada
    CANCELADA,   // cancelada (borrado lógico)
    EN_DISPUTA   // caso en disputa
}
