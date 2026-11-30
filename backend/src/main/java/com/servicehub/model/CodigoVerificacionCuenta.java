package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Código OTP temporal (6 dígitos, almacenado únicamente como hash SHA-256)
 * para verificación de correo electrónico o teléfono celular.
 */
@Entity
@Table(name = "codigos_verificacion_cuenta", indexes = {
        @Index(name = "idx_cvc_usuario_canal_created", columnList = "usuario_id, canal, created_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CodigoVerificacionCuenta {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    /** Canal de verificación: EMAIL o TELEFONO. */
    @Column(nullable = false, length = 20)
    private String canal;

    /** Destino normalizado (correo o teléfono) vigente al momento de emitir el código. */
    @Column(nullable = false, length = 160)
    private String destino;

    /** Hash SHA-256 hexadecimal del código OTP de 6 dígitos (nunca en texto plano). */
    @Column(name = "code_hash", nullable = false, length = 64)
    private String codeHash;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "used_at")
    private LocalDateTime usedAt;

    @Column(name = "failed_attempts", nullable = false)
    @Builder.Default
    private int failedAttempts = 0;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
