package com.servicehub.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Comprobante de comisión emitida por ServiceHub al técnico por intermediación de plataforma.
 * Incluye desglose de base imponible + IGV (18%) y campos preparados para envío a PSE SUNAT.
 */
@Entity
@Table(name = "facturas_comision")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FacturaComision {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "solicitud_id", nullable = false, unique = true)
    private SolicitudServicio solicitud;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tecnico_id", nullable = false)
    private Tecnico tecnico;

    @Column(nullable = false, length = 10)
    private String serie;

    @Column(nullable = false)
    private Long correlativo;

    @Column(name = "numero_completo", nullable = false, unique = true, length = 30)
    private String numeroCompleto;

    @Column(nullable = false, length = 5)
    @Builder.Default
    private String moneda = "PEN";

    @Column(name = "base_imponible", nullable = false)
    private Double baseImponible;

    @Column(nullable = false)
    private Double igv;

    @Column(name = "total_comision", nullable = false)
    private Double totalComision;

    @Column(name = "estado_sunat", nullable = false, length = 30)
    @Builder.Default
    private String estadoSunat = "PENDIENTE_PSE";

    @Column(name = "proveedor_pse", length = 40)
    private String proveedorPse;

    @Column(name = "external_pse_id", length = 120)
    private String externalPseId;

    @Column(name = "hash_cpe", length = 120)
    private String hashCpe;

    @Column(name = "fecha_emision", nullable = false)
    @Builder.Default
    private LocalDateTime fechaEmision = LocalDateTime.now();
}
