package com.servicehub.service.storage;

import com.servicehub.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;

/**
 * Implementación local de {@link FileStorageService} para desarrollo y pruebas.
 * Separa físicamente {@code uploads/public/} y {@code uploads/private/}, y firma URLs
 * temporales con HMAC-SHA256 para archivos privados.
 */
@Service
@ConditionalOnProperty(name = "app.storage.provider", havingValue = "local", matchIfMissing = true)
public class LocalFileStorageService implements FileStorageService {

    private final Path rootDir;
    private final String signingSecret;
    private final ImageSanitizerAndValidator validator;

    public LocalFileStorageService(
            @Value("${app.storage.local-dir:uploads}") String localDir,
            @Value("${app.storage.signing-secret:${jwt.secret:servicehub-dev-local-signing-secret-2026}}") String signingSecret,
            ImageSanitizerAndValidator validator) {
        this.rootDir = Paths.get(localDir).toAbsolutePath().normalize();
        this.signingSecret = signingSecret;
        this.validator = validator;
    }

    @Override
    public String getProviderName() {
        return "local";
    }

    @Override
    public StoredFileResult store(
            byte[] content,
            String originalFilename,
            StorageScope scope,
            String category,
            boolean allowPdf) {
        ImageSanitizerAndValidator.ProcessedFile processed = validator.validateAndProcess(content, allowPdf);
        String safeCategory = sanitizeCategory(category);
        String objectKey = scope.getPrefix() + "/" + safeCategory + "/" + processed.randomFilename();
        writeSafe(objectKey, processed.bytes());

        String thumbKey = null;
        String thumbUrl = null;
        if (processed.thumbnailBytes() != null && processed.thumbnailFilename() != null) {
            thumbKey = scope.getPrefix() + "/" + safeCategory + "/thumbs/" + processed.thumbnailFilename();
            writeSafe(thumbKey, processed.thumbnailBytes());
            thumbUrl = scope == StorageScope.PUBLIC
                    ? getPublicUrl(thumbKey)
                    : generatePresignedUrl(thumbKey, DEFAULT_PRESIGN_TTL);
        }

        String url = scope == StorageScope.PUBLIC
                ? getPublicUrl(objectKey)
                : generatePresignedUrl(objectKey, DEFAULT_PRESIGN_TTL);

        return new StoredFileResult(
                objectKey,
                thumbKey,
                url,
                thumbUrl,
                processed.contentType(),
                processed.bytes().length,
                scope,
                getProviderName());
    }

    @Override
    public byte[] load(String objectKey) {
        Path path = resolveSafe(objectKey);
        if (!Files.exists(path) || Files.isDirectory(path)) {
            throw new ResourceNotFoundException("Archivo no encontrado: " + objectKey);
        }
        try {
            return Files.readAllBytes(path);
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo leer el archivo almacenado: " + e.getMessage(), e);
        }
    }

    @Override
    public void delete(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) return;
        try {
            Path path = resolveSafe(objectKey);
            Files.deleteIfExists(path);
        } catch (Exception ignored) {
        }
    }

    @Override
    public String generatePresignedUrl(String objectKey, Duration ttl) {
        validateKey(objectKey);
        Duration effectiveTtl = clampPresignTtl(ttl);
        long expiresAt = Instant.now().plus(effectiveTtl).getEpochSecond();
        String sig = computeHmac(objectKey + "|" + expiresAt);
        String encodedKey = URLEncoder.encode(objectKey, StandardCharsets.UTF_8);
        return "/api/archivos/privados?key=" + encodedKey + "&expires=" + expiresAt + "&sig=" + sig;
    }

    @Override
    public String getPublicUrl(String objectKey) {
        validateKey(objectKey);
        if (!objectKey.startsWith(StorageScope.PUBLIC.getPrefix() + "/")) {
            throw new IllegalArgumentException("Solo objetos bajo prefijo public/ tienen URL pública directa.");
        }
        return "/api/archivos/publicos/ver?key=" + URLEncoder.encode(objectKey, StandardCharsets.UTF_8);
    }

    /** Verifica firma HMAC y expiración de una URL prefirmada local. */
    public boolean verifyLocalSignature(String objectKey, long expiresAtEpochSec, String providedSig) {
        if (objectKey == null || providedSig == null || providedSig.isBlank()) {
            return false;
        }
        if (Instant.now().getEpochSecond() > expiresAtEpochSec) {
            return false;
        }
        String expected = computeHmac(objectKey + "|" + expiresAtEpochSec);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                providedSig.trim().getBytes(StandardCharsets.UTF_8));
    }

    private void writeSafe(String objectKey, byte[] data) {
        try {
            Path target = resolveSafe(objectKey);
            Files.createDirectories(target.getParent());
            Files.write(target, data);
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo guardar el archivo localmente: " + e.getMessage(), e);
        }
    }

    private Path resolveSafe(String objectKey) {
        validateKey(objectKey);
        Path resolved = rootDir.resolve(objectKey).normalize();
        if (!resolved.startsWith(rootDir)) {
            throw new IllegalArgumentException("Ruta de archivo inválida.");
        }
        return resolved;
    }

    private void validateKey(String key) {
        if (key == null || key.isBlank() || key.contains("..") || key.startsWith("/") || key.contains("\\")) {
            throw new IllegalArgumentException("Clave de objeto inválida.");
        }
    }

    private String sanitizeCategory(String category) {
        if (category == null || category.isBlank()) return "general";
        String clean = category.toLowerCase().replaceAll("[^a-z0-9_-]", "");
        return clean.isBlank() ? "general" : clean;
    }

    private String computeHmac(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("Error firmando URL temporal", e);
        }
    }
}
