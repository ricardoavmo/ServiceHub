package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "disputas")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Disputa {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "solicitud_id", nullable = false, unique = true)
    private SolicitudServicio solicitud;

    @Column(nullable = false)
    private Double amountInDispute;

    @Column(nullable = false, length = 200)
    private String reason;

    @Column(length = 1500)
    private String clientStatement;

    @Column(length = 1500)
    private String proStatement;

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String status = "ABIERTA"; // ABIERTA | EN_REVISION | RESUELTA

    @Column(length = 500)
    private String resolutionNote;

    private Integer refundPercent;

    @Column(name = "resultado_resolucion", length = 30)
    private String resultadoResolucion; // FAVOR_CLIENTE | FAVOR_TECNICO | PARCIAL

    @Column(name = "monto_reembolso_cliente")
    private Double montoReembolsoCliente;

    @Column(name = "monto_liberado_tecnico")
    private Double montoLiberadoTecnico;

    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;

    @Column(name = "opened_by_role", length = 20)
    private String openedByRole;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
