package com.servicehub.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Comprobante interno correlativo generado por cada servicio pagado.
 * NOTA LEGAL: El PDF autogenerado por ServiceHub NO tiene validez tributaria ante SUNAT
 * hasta integrarse con un PSE autorizado (ver {@link com.servicehub.service.invoicing.ElectronicInvoiceProvider}).
 */
@Entity
@Table(name = "comprobantes_servicio")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ComprobanteServicio {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "solicitud_id", nullable = false, unique = true)
    private SolicitudServicio solicitud;

    @Column(nullable = false, length = 10)
    private String serie;

    @Column(nullable = false)
    private Long correlativo;

    @Column(name = "numero_completo", nullable = false, unique = true, length = 30)
    private String numeroCompleto;

    @Column(nullable = false, length = 5)
    @Builder.Default
    private String moneda = "PEN";

    @Column(nullable = false)
    private Double subtotal;

    @Column(nullable = false)
    private Double igv;

    @Column(nullable = false)
    private Double total;

    @Column(name = "comision_plataforma", nullable = false)
    private Double comisionPlataforma;

    @Column(name = "estado_sunat", nullable = false, length = 30)
    @Builder.Default
    private String estadoSunat = "NO_APLICA";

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
