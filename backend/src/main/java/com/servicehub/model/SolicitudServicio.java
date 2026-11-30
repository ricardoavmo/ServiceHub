package com.servicehub.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Entidad SolicitudServicio normalizada (3FN): núcleo del contrato con sub-entidades 1:1 y 1:N. */
@Entity
@Table(name = "solicitudes", indexes = {
        @Index(name = "idx_solicitud_codigo", columnList = "codigo"),
        @Index(name = "idx_solicitud_estado", columnList = "estado")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SolicitudServicio {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private Long version;

    @Column(length = 30)
    private String codigo;

    @Column(nullable = false, length = 255)
    private String titulo;

    @Column(nullable = false, length = 1000)
    private String descripcion;

    @Column(nullable = false, length = 255)
    private String direccionServicio;

    private Double latitudServicio;

    private Double longitudServicio;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "distrito_id")
    private Distrito distrito;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Prioridad prioridad;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private EstadoSolicitud estado = EstadoSolicitud.SOLICITADA;

    @Column(nullable = false)
    private LocalDateTime fechaSolicitud;

    private LocalDateTime fechaAsignacion;
    private LocalDateTime fechaCompletada;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cliente_id", nullable = false)
    private Cliente cliente;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "especialidad_requerida_id", nullable = false)
    private Especialidad especialidadRequerida;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tecnico_asignado_id")
    private Tecnico tecnicoAsignado;

    @Column(length = 2000)
    private String diagnostico;

    @Column(length = 500)
    private String fotoUrl;

    @Column(name = "foto_storage_key", length = 300)
    private String fotoStorageKey;

    @Column(name = "cancel_penalty_amount")
    private Double cancelPenaltyAmount;

    @Column(name = "cancel_refund_amount")
    private Double cancelRefundAmount;

    @Column(name = "no_show_type", length = 30)
    private String noShowType;

    @Column(length = 20)
    private String fechaProgramada;

    @Column(length = 20)
    private String horaProgramada;

    private Double presupuestoPropuesto;
    private Double montoAcordado;

    @Column(name = "es_abierta", nullable = false)
    @Builder.Default
    private boolean esAbierta = false;

    @Column(name = "broadcast_oleada", nullable = false)
    @Builder.Default
    private Integer broadcastOleada = 0;

    @Column(name = "broadcast_expires_at")
    private LocalDateTime broadcastExpiresAt;

    @Column(name = "reminder_24h_sent", nullable = false)
    @Builder.Default
    private boolean reminder24hSent = false;

    @Column(name = "reminder_1h_sent", nullable = false)
    @Builder.Default
    private boolean reminder1hSent = false;

    @Column(length = 10)
    private String codigoVerificacion;

    @Column(length = 2000)
    private String notasEjecucion;

    @OneToOne(mappedBy = "solicitud", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private TrackingServicio tracking;

    @OneToOne(mappedBy = "solicitud", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private PagoServicio pago;

    @OneToMany(mappedBy = "solicitud", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<EvidenciaFoto> evidencias = new ArrayList<>();

    @PrePersist
    public void prePersist() {
        if (fechaSolicitud == null)
            fechaSolicitud = LocalDateTime.now();
        if (estado == null)
            estado = EstadoSolicitud.SOLICITADA;
        if (codigoVerificacion == null)
            codigoVerificacion = String.valueOf(1000 + new java.util.Random().nextInt(9000));
    }
}
