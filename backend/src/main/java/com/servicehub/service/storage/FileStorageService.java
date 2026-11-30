package com.servicehub.service.storage;

import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Duration;

/**
 * Contrato de almacenamiento de archivos con separación de prefijos públicos/privados,
 * validación por magic bytes, sanitización EXIF y URLs prefirmadas de corta duración (5–15 min).
 */
public interface FileStorageService {

    Duration MIN_PRESIGN_TTL = Duration.ofMinutes(5);
    Duration MAX_PRESIGN_TTL = Duration.ofMinutes(15);
    Duration DEFAULT_PRESIGN_TTL = Duration.ofMinutes(10);

    String getProviderName();

    StoredFileResult store(
            byte[] content,
            String originalFilename,
            StorageScope scope,
            String category,
            boolean allowPdf);

    default StoredFileResult store(
            MultipartFile file,
            StorageScope scope,
            String category,
            boolean allowPdf) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("El archivo es obligatorio y no puede estar vacío.");
        }
        try {
            return store(file.getBytes(), file.getOriginalFilename(), scope, category, allowPdf);
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo leer el archivo enviado: " + e.getMessage(), e);
        }
    }

    byte[] load(String objectKey);

    void delete(String objectKey);

    /**
     * Genera una URL temporal prefirmada (entre 5 y 15 minutos) para descargar un objeto privado.
     */
    String generatePresignedUrl(String objectKey, Duration ttl);

    /** Devuelve la URL pública (o relativa en local) para objetos bajo prefijo {@code public/}. */
    String getPublicUrl(String objectKey);

    default Duration clampPresignTtl(Duration requested) {
        if (requested == null) return DEFAULT_PRESIGN_TTL;
        if (requested.compareTo(MIN_PRESIGN_TTL) < 0) return MIN_PRESIGN_TTL;
        if (requested.compareTo(MAX_PRESIGN_TTL) > 0) return MAX_PRESIGN_TTL;
        return requested;
    }

    record StoredFileResult(
            String objectKey,
            String thumbnailKey,
            String url,
            String thumbnailUrl,
            String contentType,
            long sizeBytes,
            StorageScope scope,
            String provider) {
    }
}
