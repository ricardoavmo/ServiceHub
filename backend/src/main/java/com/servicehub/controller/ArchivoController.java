package com.servicehub.controller;

import com.servicehub.model.AuditLog;
import com.servicehub.repository.AuditLogRepository;
import com.servicehub.security.AuthorizationService;
import com.servicehub.service.storage.FileStorageService;
import com.servicehub.service.storage.LocalFileStorageService;
import com.servicehub.service.storage.StorageScope;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Controlador de almacenamiento de archivos con separación de prefijos públicos (avatares, portafolio)
 * y privados (documentos de identidad, evidencias de disputas) servidos solo por URL prefirmada (5–15 min).
 */
@RestController
@RequestMapping("/api/archivos")
@RequiredArgsConstructor
public class ArchivoController {

    private final FileStorageService fileStorageService;
    private final AuditLogRepository auditLogRepository;
    private final AuthorizationService authorizationService;

    /** Sube archivos públicos (avatares, portafolio): valida magic bytes, elimina EXIF, comprime y genera miniatura. */
    @PostMapping(value = "/publicos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> subirPublico(
            @RequestParam("archivo") MultipartFile archivo,
            @RequestParam(value = "categoria", defaultValue = "portafolio") String categoria,
            Authentication auth) {
        FileStorageService.StoredFileResult stored =
                fileStorageService.store(archivo, StorageScope.PUBLIC, categoria, false);
        registrarAudit(auth.getName(), "ARCHIVO_PUBLICO_SUBIDO", stored.objectKey());
        return ResponseEntity.status(HttpStatus.CREATED).body(toResponse(stored, null));
    }

    /** Sube archivos privados (documentos de identidad, evidencias de disputas): devuelve objectKey + URL prefirmada. */
    @PostMapping(value = "/privados", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> subirPrivado(
            @RequestParam("archivo") MultipartFile archivo,
            @RequestParam(value = "categoria", defaultValue = "evidencias") String categoria,
            @RequestParam(value = "permitirPdf", defaultValue = "true") boolean permitirPdf,
            Authentication auth) {
        FileStorageService.StoredFileResult stored =
                fileStorageService.store(archivo, StorageScope.PRIVATE, categoria, permitirPdf);
        registrarAudit(auth.getName(), "ARCHIVO_PRIVADO_SUBIDO", stored.objectKey());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(toResponse(stored, FileStorageService.DEFAULT_PRESIGN_TTL.getSeconds()));
    }

    /** Emite una nueva URL prefirmada (5 a 15 minutos) para un objeto privado existente. */
    @GetMapping("/presign")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> presign(
            @RequestParam("key") String objectKey,
            @RequestParam(value = "ttlMinutes", defaultValue = "10") long ttlMinutes,
            Authentication auth) {
        if (objectKey == null
                || !objectKey.startsWith(StorageScope.PRIVATE.getPrefix() + "/")
                || objectKey.contains("..")
                || objectKey.contains("\\")) {
            throw new IllegalArgumentException("Solo las claves bajo prefijo private/ requieren URL prefirmada.");
        }
        if (!authorizationService.canAccessPrivateObject(objectKey, auth)) {
            throw new AccessDeniedException("No tienes permiso para acceder a este archivo privado.");
        }
        Duration ttl = fileStorageService.clampPresignTtl(Duration.ofMinutes(ttlMinutes));
        String url = fileStorageService.generatePresignedUrl(objectKey, ttl);
        registrarAudit(auth.getName(), "ARCHIVO_PRESIGN_GENERADO", objectKey);
        return ResponseEntity.ok(Map.of(
                "objectKey", objectKey,
                "url", url,
                "expiresInSeconds", ttl.getSeconds(),
                "provider", fileStorageService.getProviderName()));
    }

    /**
     * Sirve archivos públicos (avatares, portafolio) a través del backend cuando el bucket S3/B2 es privado.
     * Solo permite claves bajo el prefijo public/; cualquier intento de acceder a private/ responde 403.
     */
    @GetMapping("/publicos/ver")
    public ResponseEntity<byte[]> verPublico(@RequestParam("key") String objectKey) {
        if (objectKey == null
                || !objectKey.startsWith(StorageScope.PUBLIC.getPrefix() + "/")
                || objectKey.contains("..")
                || objectKey.contains("\\")) {
            throw new AccessDeniedException("Solo se permiten archivos bajo prefijo public/.");
        }
        byte[] bytes = fileStorageService.load(objectKey);
        String contentType = guessContentType(objectKey);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofHours(24)).cachePublic())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .contentType(MediaType.parseMediaType(contentType))
                .body(bytes);
    }

    /**
     * Descarga controlada para URLs prefirmadas locales (dev/test).
     * Exige firma HMAC-SHA256 válida y vigencia no expirada.
     */
    @GetMapping("/privados")
    public ResponseEntity<byte[]> descargarPrivadoFirmado(
            @RequestParam("key") String objectKey,
            @RequestParam("expires") long expires,
            @RequestParam("sig") String sig) {
        if (!(fileStorageService instanceof LocalFileStorageService localStorage)) {
            throw new AccessDeniedException("En producción las descargas privadas se atienden directamente vía URL prefirmada S3/R2.");
        }
        if (!localStorage.verifyLocalSignature(objectKey, expires, sig)) {
            throw new AccessDeniedException("URL prefirmada inválida o expirada.");
        }
        byte[] bytes = localStorage.load(objectKey);
        String contentType = guessContentType(objectKey);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .contentType(MediaType.parseMediaType(contentType))
                .body(bytes);
    }

    private Map<String, Object> toResponse(FileStorageService.StoredFileResult r, Long expiresInSeconds) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("objectKey", r.objectKey());
        m.put("thumbnailKey", r.thumbnailKey());
        m.put("url", r.url());
        m.put("thumbnailUrl", r.thumbnailUrl());
        m.put("contentType", r.contentType());
        m.put("sizeBytes", r.sizeBytes());
        m.put("scope", r.scope().name());
        m.put("provider", r.provider());
        if (expiresInSeconds != null) {
            m.put("expiresInSeconds", expiresInSeconds);
        }
        return m;
    }

    private String guessContentType(String key) {
        String lower = key.toLowerCase();
        if (lower.endsWith(".pdf")) return MediaType.APPLICATION_PDF_VALUE;
        if (lower.endsWith(".png")) return MediaType.IMAGE_PNG_VALUE;
        if (lower.endsWith(".webp")) return "image/webp";
        return MediaType.IMAGE_JPEG_VALUE;
    }

    private void registrarAudit(String actor, String action, String target) {
        auditLogRepository.save(AuditLog.builder()
                .actor(actor != null ? actor : "SISTEMA")
                .action(action)
                .target(target.length() > 190 ? target.substring(0, 190) : target)
                .timestamp(LocalDateTime.now())
                .build());
    }
}
