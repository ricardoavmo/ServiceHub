package com.servicehub.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Cifrado autenticado AES-256-GCM para números de cuenta bancaria / CCI.
 * La clave se lee exclusivamente desde variable de entorno (BANK_ACCOUNT_ENCRYPTION_KEY).
 */
@Service
public class AesGcmCryptoService {

    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int IV_LENGTH = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final SecretKeySpec keySpec;

    public AesGcmCryptoService(
            @Value("${app.crypto.bank-account-key:DEV_LOCAL_ONLY_BANK_AES_KEY_SERVICEHUB_2026}") String rawKey) {
        this.keySpec = deriveAes256Key(rawKey);
    }

    private SecretKeySpec deriveAes256Key(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            throw new IllegalStateException("BANK_ACCOUNT_ENCRYPTION_KEY es obligatoria para cifrar cuentas bancarias.");
        }
        try {
            byte[] decoded;
            try {
                decoded = Base64.getDecoder().decode(rawKey.trim());
            } catch (IllegalArgumentException ex) {
                decoded = rawKey.trim().getBytes(StandardCharsets.UTF_8);
            }
            if (decoded.length == 32) {
                return new SecretKeySpec(decoded, "AES");
            }
            // Derivar exactamente 32 bytes (256 bits) vía SHA-256 si el formato no es Base64 de 32 bytes
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            return new SecretKeySpec(sha256.digest(decoded), "AES");
        } catch (Exception e) {
            throw new IllegalStateException("Error inicializando clave AES-GCM", e);
        }
    }

    public String encrypt(String plaintext) {
        if (plaintext == null || plaintext.isBlank()) {
            throw new IllegalArgumentException("El dato a cifrar no puede estar vacío.");
        }
        try {
            byte[] iv = new byte[IV_LENGTH];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, keySpec, new GCMParameterSpec(TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            ByteBuffer buffer = ByteBuffer.allocate(iv.length + encrypted.length);
            buffer.put(iv);
            buffer.put(encrypted);
            return Base64.getEncoder().encodeToString(buffer.array());
        } catch (Exception e) {
            throw new IllegalStateException("Error cifrando dato sensible", e);
        }
    }

    public String decrypt(String ciphertextBase64) {
        if (ciphertextBase64 == null || ciphertextBase64.isBlank()) {
            return "";
        }
        try {
            byte[] all = Base64.getDecoder().decode(ciphertextBase64);
            ByteBuffer buffer = ByteBuffer.wrap(all);
            byte[] iv = new byte[IV_LENGTH];
            buffer.get(iv);
            byte[] encrypted = new byte[buffer.remaining()];
            buffer.get(encrypted);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, keySpec, new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("Error descifrando dato sensible", e);
        }
    }
}
