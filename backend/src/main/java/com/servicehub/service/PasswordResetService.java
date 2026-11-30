package com.servicehub.service;

import com.servicehub.model.PasswordResetToken;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.PasswordResetTokenRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.PasswordPolicy;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

/**
 * Servicio de recuperación de contraseña:
 * - Genera tokens de 32 bytes con SecureRandom en base64url.
 * - Almacena únicamente el hash SHA-256 en BD (nunca en claro).
 * - Vigencia de 30 minutos e invalidación de tokens previos y sesiones JWT anteriores.
 */
@Service
@RequiredArgsConstructor
public class PasswordResetService {

    private static final int TOKEN_BYTES = 32;
    private static final long EXPIRATION_MINUTES = 30;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UsuarioRepository usuarioRepository;
    private final ClienteRepository clienteRepository;
    private final TecnicoRepository tecnicoRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;

    @Value("${app.frontend.url:http://localhost:4200}")
    private String frontendUrl;

    /**
     * Inicia recuperación de contraseña para un correo.
     * No revela si el correo existe; si existe y está activo, invalida tokens previos y envía enlace.
     */
    @Transactional
    public void requestPasswordReset(String rawEmail) {
        if (rawEmail == null || rawEmail.isBlank()) {
            return;
        }
        String email = rawEmail.trim();
        Optional<Usuario> optUsuario = findUsuarioByEmail(email);
        if (optUsuario.isEmpty() || !optUsuario.get().isEnabled()) {
            return;
        }

        Usuario usuario = optUsuario.get();
        LocalDateTime now = LocalDateTime.now();

        // Invalidar tokens anteriores no usados
        List<PasswordResetToken> previous = tokenRepository.findByUsuarioIdAndUsedAtIsNull(usuario.getId());
        for (PasswordResetToken prev : previous) {
            prev.setUsedAt(now);
        }
        if (!previous.isEmpty()) {
            tokenRepository.saveAll(previous);
        }

        // Generar token en claro (32 bytes aleatorios, base64url sin padding)
        byte[] bytes = new byte[TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String tokenHash = sha256Hex(rawToken);

        tokenRepository.save(PasswordResetToken.builder()
                .usuario(usuario)
                .tokenHash(tokenHash)
                .expiresAt(now.plusMinutes(EXPIRATION_MINUTES))
                .createdAt(now)
                .build());

        String baseUrl = frontendUrl != null && frontendUrl.endsWith("/")
                ? frontendUrl.substring(0, frontendUrl.length() - 1)
                : (frontendUrl != null ? frontendUrl : "http://localhost:4200");
        String resetLink = baseUrl + "/restablecer?token=" + rawToken;

        String displayName = usuario.getCliente() != null
                ? usuario.getCliente().getNombre()
                : (usuario.getTecnico() != null ? usuario.getTecnico().getNombre() : usuario.getUsername());
        emailService.sendPasswordResetEmail(email, displayName, resetLink);
    }

    /**
     * Valida el token (hash, vigencia y un solo uso), aplica política de contraseñas,
     * actualiza el hash de contraseña e invalida JWTs previos.
     */
    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new IllegalArgumentException("El enlace de recuperación es inválido o está incompleto.");
        }
        PasswordPolicy.validate(newPassword);

        String tokenHash = sha256Hex(rawToken.trim());
        PasswordResetToken resetToken = tokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new IllegalArgumentException("El enlace de recuperación no es válido."));

        LocalDateTime now = LocalDateTime.now();
        if (resetToken.getUsedAt() != null) {
            throw new IllegalArgumentException("Este enlace de recuperación ya fue utilizado.");
        }
        if (resetToken.getExpiresAt().isBefore(now)) {
            throw new IllegalArgumentException("El enlace de recuperación ha expirado. Solicita uno nuevo.");
        }

        Usuario usuario = resetToken.getUsuario();
        usuario.setPassword(passwordEncoder.encode(newPassword));
        // Invalidar sesiones JWT emitidas antes de este instante
        usuario.setPasswordChangedAt(now);
        usuarioRepository.save(usuario);

        resetToken.setUsedAt(now);
        tokenRepository.save(resetToken);
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible en la JVM", e);
        }
    }

    private Optional<Usuario> findUsuarioByEmail(String email) {
        Optional<Usuario> fromCliente = clienteRepository.findByEmailIgnoreCase(email)
                .flatMap(c -> usuarioRepository.findByClienteId(c.getId()));
        if (fromCliente.isPresent()) {
            return fromCliente;
        }
        return tecnicoRepository.findByEmailIgnoreCase(email)
                .flatMap(t -> usuarioRepository.findByTecnicoId(t.getId()));
    }
}
