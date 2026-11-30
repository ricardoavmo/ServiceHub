package com.servicehub.service.storage;

/**
 * Ámbito de visibilidad de los archivos almacenados.
 * <ul>
 *   <li>{@link #PUBLIC}: avatares, portafolio (servidos con URL pública/CDN).</li>
 *   <li>{@link #PRIVATE}: documentos de identidad, evidencias de disputas, fotos de averías
 *       (solo accesibles mediante URL prefirmada temporal de 5 a 15 minutos).</li>
 * </ul>
 */
public enum StorageScope {
    PUBLIC("public"),
    PRIVATE("private");

    private final String prefix;

    StorageScope(String prefix) {
        this.prefix = prefix;
    }

    public String getPrefix() {
        return prefix;
    }
}
