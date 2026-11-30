package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Cuenta bancaria / CCI del técnico.
 * El número completo se persiste cifrado con AES-GCM y nunca se expone en JSON (solo ultimosCuatro).
 */
@Entity
@Table(name = "cuentas_bancarias_tecnico")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CuentaBancariaTecnico {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tecnico_id", nullable = false)
    private Tecnico tecnico;

    @Column(nullable = false, length = 80)
    private String banco;

    @Column(nullable = false, length = 30)
    private String tipoCuenta; // AHORROS | CORRIENTE | CCI | YAPE_PLIN

    @JsonIgnore
    @Column(nullable = false, length = 512)
    private String numeroCifrado;

    @Column(nullable = false, length = 4)
    private String ultimosCuatro;

    @Column(nullable = false, length = 150)
    private String titular;

    @Column(nullable = false, length = 20)
    private String documentoTitular;

    @Column(nullable = false)
    @Builder.Default
    private boolean activa = true;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
