package com.servicehub.exception;

/** Excepción para recurso no encontrado; mapeada a HTTP 404 por GlobalExceptionHandler. */
public class ResourceNotFoundException extends RuntimeException {
    public ResourceNotFoundException(String message) {
        super(message);
    }
}
