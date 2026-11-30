package com.servicehub.exception;

/** Excepción lanzada cuando la pasarela rechaza un pago; no hace rollback para persistir estado FALLIDO y AuditLog. */
public class PagoRechazadoException extends RuntimeException {
    public PagoRechazadoException(String message) {
        super(message);
    }
}
