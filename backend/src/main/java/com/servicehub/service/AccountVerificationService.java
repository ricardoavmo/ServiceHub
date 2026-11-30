package com.servicehub.service;

import com.servicehub.exception.RateLimitExceededException;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.AuditLog;
import com.servicehub.model.Cliente;
import com.servicehub.model.CodigoVerificacionCuenta;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Rol;
import com.servicehub.model.Tecnico;
import com.servicehub.model.TecnicoVerificacion;
import com.servicehub.model.TipoEventoNotificacion;
import com.servicehub.model.Usuario;
import com.servicehub.repository.AuditLogRepository;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.CodigoVerificacionCuentaRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.service.notification.NotificationChannel;
import com.servicehub.service.notification.WhatsAppNotificationChannel;
import com.servicehub.service.storage.FileStorageService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Servicio de verificación de cuentas:
 * - Emisión y validación de códigos OTP de 6 dígitos (SHA-256, 1 solo uso, vigencia 10 min).
 * - Límite de enfriamiento entre reenvíos y tope horario por usuario y canal.
 * - Consulta de estado de postulación y reenvío de documentos privados para técnicos observados/rechazados.
 */
@Service
@RequiredArgsConstructor
public class AccountVerificationService {

    private static final Logger log = LoggerFactory.getLogger(AccountVerificationService.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    public static final String CANAL_EMAIL = "EMAIL";
    public static final String CANAL_TELEFONO = "TELEFONO";

    private final CodigoVerificacionCuentaRepository codigoRepository;
    private final UsuarioRepository usuarioRepository;
    private final ClienteRepository clienteRepository;
    private final TecnicoRepository tecnicoRepository;
    private final AuditLogRepository auditLogRepository;
    private final EmailService emailService;
    private final WhatsAppNotificationChannel whatsAppChannel;
    private final FileStorageService fileStorageService;
    private final PasswordEncoder passwordEncoder;
    private final Environment environment;

    private volatile Clock clock = Clock.systemUTC();

    @Value("${app.verification.otp-ttl-minutes:10}")
    private long otpTtlMinutes = 10;

    @Value("${app.verification.resend-cooldown-seconds:60}")
    private long resendCooldownSeconds = 60;

    @Value("${app.verification.max-resends-per-hour:5}")
    private int maxResendsPerHour = 5;

    @Value("${app.verification.max-failed-attempts:5}")
    private int maxFailedAttempts = 5;

    @Value("${app.verification.sandbox-expose-code:false}")
    private boolean sandboxExposeCode = false;

    public void setClock(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public Clock getClock() {
        return this.clock;
    }

    private LocalDateTime now() {
        return LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
    }

    @Transactional
    public Map<String, Object> enviarCodigo(Usuario usuario, String canalRaw) {
        String canal = normalizeCanal(canalRaw);
        String destino = resolveDestination(usuario, canal);
        LocalDateTime currentTime = now();

        // 1. Verificar enfriamiento entre envíos consecutivos
        codigoRepository.findFirstByUsuarioIdAndCanalOrderByCreatedAtDesc(usuario.getId(), canal)
                .ifPresent(last -> {
                    LocalDateTime unlockAt = last.getCreatedAt().plusSeconds(resendCooldownSeconds);
                    if (unlockAt.isAfter(currentTime)) {
                        long waitSeconds = Math.max(1L, Duration.between(currentTime, unlockAt).getSeconds());
                        throw new RateLimitExceededException(
                                "Debes esperar " + waitSeconds + " segundos antes de solicitar un nuevo código.",
                                waitSeconds);
                    }
                });

        // 2. Verificar tope horario de reenvíos
        long sentLastHour = codigoRepository.countByUsuarioIdAndCanalAndCreatedAtAfter(
                usuario.getId(), canal, currentTime.minusHours(1));
        if (sentLastHour >= maxResendsPerHour) {
            throw new RateLimitExceededException(
                    "Has alcanzado el límite máximo de códigos de verificación por hora. Intenta nuevamente más tarde.",
                    3600L);
        }

        // 3. Invalidar códigos anteriores no utilizados (garantía de un solo código vigente)
        List<CodigoVerificacionCuenta> unused =
                codigoRepository.findByUsuarioIdAndCanalAndUsedAtIsNull(usuario.getId(), canal);
        if (!unused.isEmpty()) {
            for (CodigoVerificacionCuenta prev : unused) {
                prev.setUsedAt(currentTime);
            }
            codigoRepository.saveAll(unused);
        }

        // 4. Generar OTP de 6 dígitos y guardar únicamente su hash SHA-256
        String rawCode = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        String codeHash = PasswordResetService.sha256Hex(rawCode);

        codigoRepository.save(CodigoVerificacionCuenta.builder()
                .usuario(usuario)
                .canal(canal)
                .destino(destino)
                .codeHash(codeHash)
                .expiresAt(currentTime.plusMinutes(otpTtlMinutes))
                .failedAttempts(0)
                .createdAt(currentTime)
                .build());

        String masked = CANAL_EMAIL.equals(canal) ? maskEmail(destino) : maskPhone(destino);

        // 5. Despacho por canal correspondiente sin registrar PII ni OTP en claro en logs propios
        if (CANAL_EMAIL.equals(canal)) {
            emailService.sendNotificationEmail(
                    destino,
                    "Código de verificación de cuenta - ServiceHub",
                    "Tu código de verificación de un solo uso para ServiceHub es: " + rawCode
                            + ". Este código vence en " + otpTtlMinutes + " minutos.");
            log.info("[VERIFICACION] Código OTP enviado por EMAIL a {}", masked);
        } else {
            whatsAppChannel.send(new NotificationChannel.NotificationPayload(
                    usuario.getId(),
                    null,
                    destino,
                    TipoEventoNotificacion.VALIDACION_TECNICO,
                    "Código de verificación ServiceHub",
                    "Tu código OTP de verificación ServiceHub es " + rawCode
                            + " (válido por " + otpTtlMinutes + " minutos)."));
            log.info("[VERIFICACION] Código OTP enviado por TELEFONO a {}", masked);
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("canal", canal);
        resp.put("maskedDestination", masked);
        resp.put("expiresInSeconds", otpTtlMinutes * 60L);
        resp.put("resendCooldownSeconds", resendCooldownSeconds);

        boolean isProd = environment != null && environment.acceptsProfiles(Profiles.of("prod"));
        if (!isProd && sandboxExposeCode) {
            resp.put("sandboxCode", rawCode);
        }
        return resp;
    }

    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public Map<String, Object> confirmarCodigo(Usuario usuario, String canalRaw, String codigoRaw) {
        String canal = normalizeCanal(canalRaw);
        if (codigoRaw == null || !codigoRaw.trim().matches("^\\d{6}$")) {
            throw new IllegalArgumentException("El código de verificación debe tener exactamente 6 dígitos numéricos.");
        }
        String currentDest = resolveDestination(usuario, canal);
        LocalDateTime currentTime = now();

        CodigoVerificacionCuenta latest = codigoRepository
                .findFirstByUsuarioIdAndCanalOrderByCreatedAtDesc(usuario.getId(), canal)
                .orElseThrow(() -> new IllegalArgumentException(
                        "No hay un código de verificación pendiente. Solicita uno nuevo."));

        if (latest.getUsedAt() != null) {
            throw new IllegalArgumentException(
                    "Este código de verificación ya fue utilizado o invalidado. Solicita uno nuevo.");
        }
        if (latest.getExpiresAt().isBefore(currentTime)) {
            throw new IllegalArgumentException(
                    "El código de verificación ha expirado. Solicita uno nuevo.");
        }

        String candidateHash = PasswordResetService.sha256Hex(codigoRaw.trim());
        boolean matches = MessageDigest.isEqual(
                latest.getCodeHash().getBytes(StandardCharsets.UTF_8),
                candidateHash.getBytes(StandardCharsets.UTF_8));

        if (!matches) {
            int attempts = latest.getFailedAttempts() + 1;
            latest.setFailedAttempts(attempts);
            if (attempts >= maxFailedAttempts) {
                latest.setUsedAt(currentTime);
                codigoRepository.save(latest);
                throw new IllegalArgumentException(
                        "Código incorrecto. Se superó el máximo de intentos permitidos; solicita un nuevo código.");
            }
            codigoRepository.save(latest);
            throw new IllegalArgumentException("El código de verificación ingresado es incorrecto.");
        }

        if (!normalizeDestinationForComparison(canal, currentDest)
                .equals(normalizeDestinationForComparison(canal, latest.getDestino()))) {
            latest.setUsedAt(currentTime);
            codigoRepository.save(latest);
            throw new IllegalArgumentException(
                    "El dato de contacto cambió desde que se emitió el código. Solicita uno nuevo.");
        }

        latest.setUsedAt(currentTime);
        codigoRepository.save(latest);

        boolean emailVerified = false;
        boolean phoneVerified = false;

        if (usuario.getCliente() != null) {
            Cliente c = usuario.getCliente();
            if (CANAL_EMAIL.equals(canal)) {
                c.setEmailVerified(true);
            } else {
                c.setPhoneVerified(true);
            }
            clienteRepository.save(c);
            emailVerified = c.isEmailVerified();
            phoneVerified = c.isPhoneVerified();
        } else if (usuario.getTecnico() != null) {
            Tecnico t = usuario.getTecnico();
            if (CANAL_EMAIL.equals(canal)) {
                t.setEmailVerified(true);
            } else {
                t.setPhoneVerified(true);
            }
            tecnicoRepository.save(t);
            emailVerified = t.isEmailVerified();
            phoneVerified = t.isPhoneVerified();
        }

        String masked = CANAL_EMAIL.equals(canal) ? maskEmail(currentDest) : maskPhone(currentDest);
        auditLogRepository.save(AuditLog.builder()
                .actor(usuario.getUsername())
                .action("VERIFICACION_" + canal + "_CONFIRMADA")
                .target(masked)
                .timestamp(currentTime)
                .build());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("verified", true);
        res.put("canal", canal);
        res.put("emailVerified", emailVerified);
        res.put("phoneVerified", phoneVerified);
        return res;
    }

    @Transactional(readOnly = true)
    public Usuario resolveTargetUsuario(String authenticatedUsername, String requestedUsername) {
        if (authenticatedUsername != null && !authenticatedUsername.isBlank()) {
            return usuarioRepository.findByUsername(authenticatedUsername)
                    .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
        }
        if (requestedUsername == null || requestedUsername.isBlank()) {
            throw new IllegalArgumentException("Debes iniciar sesión o indicar tu nombre de usuario.");
        }
        String clean = requestedUsername.trim().toLowerCase(Locale.ROOT);
        return usuarioRepository.findByUsername(clean)
                .orElseThrow(() -> new ResourceNotFoundException("Cuenta no encontrada para verificación."));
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
        res.put("emailVerified", t.isEmailVerified());
        res.put("phoneVerified", t.isPhoneVerified());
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

    private String normalizeCanal(String canalRaw) {
        if (canalRaw == null || canalRaw.isBlank()) {
            throw new IllegalArgumentException("El canal de verificación es obligatorio (EMAIL o TELEFONO).");
        }
        String upper = canalRaw.trim().toUpperCase(Locale.ROOT);
        if ("SMS".equals(upper) || "PHONE".equals(upper) || CANAL_TELEFONO.equals(upper)) {
            return CANAL_TELEFONO;
        }
        if (CANAL_EMAIL.equals(upper) || "CORREO".equals(upper)) {
            return CANAL_EMAIL;
        }
        throw new IllegalArgumentException("Canal de verificación no soportado: usa EMAIL o TELEFONO.");
    }

    private String resolveDestination(Usuario usuario, String canal) {
        if (CANAL_EMAIL.equals(canal)) {
            String email = null;
            if (usuario.getCliente() != null) {
                email = usuario.getCliente().getEmail();
            } else if (usuario.getTecnico() != null) {
                email = usuario.getTecnico().getEmail();
            }
            if (email == null || email.isBlank()) {
                throw new IllegalArgumentException("El usuario no tiene un correo electrónico registrado para verificar.");
            }
            return email.trim();
        } else {
            String phone = null;
            if (usuario.getCliente() != null) {
                phone = usuario.getCliente().getTelefono();
            } else if (usuario.getTecnico() != null) {
                phone = usuario.getTecnico().getTelefono();
            }
            if (phone == null || phone.isBlank()) {
                throw new IllegalArgumentException("El usuario no tiene un teléfono celular registrado para verificar.");
            }
            return phone.trim();
        }
    }

    private String normalizeDestinationForComparison(String canal, String dest) {
        if (dest == null) return "";
        if (CANAL_EMAIL.equals(canal)) {
            return dest.trim().toLowerCase(Locale.ROOT);
        }
        return normalizePhoneDigits(dest);
    }

    private boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    @Data
    public static class EnviarVerificacionRequest {
        private String canal;
        private String username;
    }

    @Data
    public static class ConfirmarVerificacionRequest {
        private String canal;
        private String codigo;
        private String username;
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
