package com.servicehub.service;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.AuditLog;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Rol;
import com.servicehub.model.Tecnico;
import com.servicehub.model.TecnicoVerificacion;
import com.servicehub.model.Usuario;
import com.servicehub.repository.AuditLogRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.service.storage.FileStorageService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Servicio de gestión documental para postulaciones de técnicos:
 * - Consulta de estado de postulación y observaciones administrativas.
 * - Reenvío de documentos privados para técnicos observados o rechazados.
 */
@Service
@RequiredArgsConstructor
public class AccountVerificationService {

    private final UsuarioRepository usuarioRepository;
    private final TecnicoRepository tecnicoRepository;
    private final AuditLogRepository auditLogRepository;
    private final FileStorageService fileStorageService;
    private final PasswordEncoder passwordEncoder;

    private volatile Clock clock = Clock.systemUTC();

    public void setClock(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public Clock getClock() {
        return this.clock;
    }

    private LocalDateTime now() {
        return LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
    }

    /**
     * Autentica directamente usuario + contraseña (incluso cuando Usuario.activo == false)
     * para que un técnico pendiente o rechazado pueda revisar el estado y motivo de observación.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> consultarEstadoPostulacion(String usernameRaw, String passwordRaw) {
        Usuario usuario = authenticateTecnicoCredentials(usernameRaw, passwordRaw);
        return buildEstadoPostulacionResponse(usuario.getTecnico());
    }

    /**
     * Permite que un técnico observado o rechazado reemplace sus documentos privados
     * y reingrese a la cola de validación administrativa.
     */
    @Transactional
    public Map<String, Object> reenviarDocumentos(String authenticatedUsername, ReenviarDocumentosRequest req) {
        Usuario usuario;
        if (authenticatedUsername != null && !authenticatedUsername.isBlank()) {
            usuario = usuarioRepository.findByUsername(authenticatedUsername)
                    .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
            if (usuario.getRol() != Rol.TECNICO || usuario.getTecnico() == null) {
                throw new IllegalArgumentException("Solo las cuentas de técnico pueden reenviar documentación.");
            }
        } else {
            usuario = authenticateTecnicoCredentials(req.getUsername(), req.getPassword());
        }

        boolean anyProvided = !isBlank(req.getDniUrl())
                || !isBlank(req.getDniBackUrl())
                || !isBlank(req.getSelfieUrl())
                || !isBlank(req.getPoliceRecordUrl())
                || !isBlank(req.getSpecialtyCertUrl());

        if (!anyProvided) {
            throw new IllegalArgumentException(
                    "Debes adjuntar al menos un documento actualizado para reenviar tu postulación.");
        }

        Tecnico t = usuario.getTecnico();
        if (t.getVerificacion() == null) {
            t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).build());
        }
        TecnicoVerificacion v = t.getVerificacion();

        if (!isBlank(req.getDniUrl())) {
            v.setDniUrl(normalizePrivateDocumentKey(req.getDniUrl(), "DNI frente"));
            v.setDniVerified(false);
        }
        if (!isBlank(req.getDniBackUrl())) {
            v.setDniBackUrl(normalizePrivateDocumentKey(req.getDniBackUrl(), "DNI reverso"));
            v.setDniBackVerified(false);
        }
        if (!isBlank(req.getSelfieUrl())) {
            v.setSelfieUrl(normalizePrivateDocumentKey(req.getSelfieUrl(), "Selfie con DNI"));
            v.setSelfieVerified(false);
        }
        if (!isBlank(req.getPoliceRecordUrl())) {
            v.setPoliceRecordUrl(normalizePrivateDocumentKey(req.getPoliceRecordUrl(), "Antecedentes policiales"));
            v.setPoliceRecordVerified(false);
        }
        if (!isBlank(req.getSpecialtyCertUrl())) {
            v.setSpecialtyCertUrl(normalizePrivateDocumentKey(req.getSpecialtyCertUrl(), "Certificado de especialidad"));
            v.setSpecialtyCertVerified(false);
        }

        LocalDateTime currentTime = now();
        v.setApprovalStatus("pendiente");
        v.setResubmittedAt(currentTime);
        v.setResubmissionCount(v.getResubmissionCount() + 1);

        t.setEstado(EstadoTecnico.PENDIENTE);
        t.setAccountStatus("pendiente");
        t.setAvailableNow(false);

        tecnicoRepository.save(t);

        auditLogRepository.save(AuditLog.builder()
                .actor(usuario.getUsername())
                .action("REENVIO_DOCUMENTOS_TECNICO")
                .target("Técnico #" + t.getId() + " (reenvío #" + v.getResubmissionCount() + ")")
                .timestamp(currentTime)
                .build());

        return buildEstadoPostulacionResponse(t);
    }

    private Usuario authenticateTecnicoCredentials(String usernameRaw, String passwordRaw) {
        if (isBlank(usernameRaw) || isBlank(passwordRaw)) {
            throw new BadCredentialsException("Credenciales inválidas");
        }
        String username = usernameRaw.trim().toLowerCase(Locale.ROOT);
        Usuario usuario = usuarioRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("Credenciales inválidas"));
        if (!passwordEncoder.matches(passwordRaw, usuario.getPassword())) {
            throw new BadCredentialsException("Credenciales inválidas");
        }
        if (usuario.getRol() != Rol.TECNICO || usuario.getTecnico() == null) {
            throw new IllegalArgumentException("La consulta de postulación aplica únicamente a cuentas de técnico.");
        }
        return usuario;
    }

    private Map<String, Object> buildEstadoPostulacionResponse(Tecnico t) {
        TecnicoVerificacion v = t.getVerificacion();
        Map<String, Object> docs = new LinkedHashMap<>();
        docs.put("dniUrl", signPrivateKeyOrNull(v != null ? v.getDniUrl() : null));
        docs.put("dniBackUrl", signPrivateKeyOrNull(v != null ? v.getDniBackUrl() : null));
        docs.put("selfieUrl", signPrivateKeyOrNull(v != null ? v.getSelfieUrl() : null));
        docs.put("policeRecordUrl", signPrivateKeyOrNull(v != null ? v.getPoliceRecordUrl() : null));
        docs.put("specialtyCertUrl", signPrivateKeyOrNull(v != null ? v.getSpecialtyCertUrl() : null));
        docs.put("dniVerified", v != null && v.isDniVerified());
        docs.put("dniBackVerified", v != null && v.isDniBackVerified());
        docs.put("selfieVerified", v != null && v.isSelfieVerified());
        docs.put("policeRecordVerified", v != null && v.isPoliceRecordVerified());
        docs.put("specialtyCertVerified", v != null && v.isSpecialtyCertVerified());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("tecnicoId", t.getId());
        res.put("nombre", (t.getNombre() + " " + t.getApellido()).trim());
        res.put("approvalStatus", v != null && v.getApprovalStatus() != null ? v.getApprovalStatus() : "pendiente");
        res.put("approvalNote", v != null ? v.getApprovalNote() : null);
        res.put("maskedEmail", maskEmail(t.getEmail()));
        res.put("maskedPhone", maskPhone(t.getTelefono()));
        res.put("resubmissionCount", v != null ? v.getResubmissionCount() : 0);
        res.put("resubmittedAt", v != null ? v.getResubmittedAt() : null);
        res.put("identityStatus", v != null ? v.getIdentityStatus() : null);
        res.put("documents", docs);
        return res;
    }

    private String signPrivateKeyOrNull(String key) {
        if (key == null || key.isBlank() || !key.startsWith("private/")) {
            return null;
        }
        if (fileStorageService == null) {
            return key;
        }
        return fileStorageService.generatePresignedUrl(key, Duration.ofMinutes(10));
    }

    /**
     * Normaliza y valida que cualquier documento de verificación de técnico corresponda
     * estrictamente a una clave privada ({@code private/...}), rechazando rutas públicas o externas.
     */
    public static String normalizePrivateDocumentKey(String rawInput, String fieldLabel) {
        if (rawInput == null || rawInput.isBlank()) {
            return null;
        }
        String trimmed = rawInput.trim();

        // Si el cliente pasó accidentalmente la URL local prefirmada (/api/archivos/privados?key=...), extraer key
        int idx = trimmed.indexOf("/api/archivos/privados?");
        if (idx >= 0) {
            String query = trimmed.substring(idx + "/api/archivos/privados?".length());
            for (String pair : query.split("&")) {
                if (pair.startsWith("key=")) {
                    trimmed = URLDecoder.decode(pair.substring(4), StandardCharsets.UTF_8).trim();
                    break;
                }
            }
        }

        if (!trimmed.startsWith("private/") || trimmed.contains("..") || trimmed.contains("\\")) {
            throw new IllegalArgumentException(
                    "El documento de verificación (" + fieldLabel
                            + ") debe almacenarse en almacenamiento privado (private/...), nunca en una URL pública.");
        }
        return trimmed;
    }

    public static String normalizePhoneDigits(String phone) {
        if (phone == null || phone.isBlank()) {
            return "";
        }
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() == 11 && digits.startsWith("519")) {
            return digits.substring(2);
        }
        return digits;
    }

    public static String maskEmail(String email) {
        if (email == null || email.isBlank() || !email.contains("@")) {
            return "***";
        }
        String clean = email.trim();
        int at = clean.indexOf('@');
        String local = clean.substring(0, at);
        String domain = clean.substring(at);
        String prefix = local.isEmpty() ? "*" : local.substring(0, 1);
        return prefix + "***" + domain;
    }

    public static String maskPhone(String phone) {
        if (phone == null || phone.isBlank()) {
            return "***";
        }
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() <= 4) {
            return "***" + digits;
        }
        return "***" + digits.substring(digits.length() - 4);
    }

    private boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    @Data
    public static class EstadoPostulacionRequest {
        private String username;
        private String password;
    }

    @Data
    public static class ReenviarDocumentosRequest {
        private String username;
        private String password;
        private String dniUrl;
        private String dniBackUrl;
        private String selfieUrl;
        private String policeRecordUrl;
        private String specialtyCertUrl;
    }
}
