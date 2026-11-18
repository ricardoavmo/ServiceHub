package com.servicehub.exception;

/**
 * Excepción lanzada cuando una cuenta existe y las credenciales son válidas pero la cuenta no está activa (ej: pendiente de aprobación o desactivada).
 */
public class CuentaNoActivaException extends RuntimeException {
    public CuentaNoActivaException(String mensaje) {
        super(mensaje);
    }
}
