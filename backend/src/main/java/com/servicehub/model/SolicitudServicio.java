package com.servicehub.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Entidad SolicitudServicio: ciclo SOLICITADA → ASIGNADA → EN_PROCESO → COMPLETADA/CANCELADA. */
@Entity
@Table(name = "solicitudes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SolicitudServicio {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String titulo; // Ej: "Reparación laptop no enciende"

    @Column(nullable = false, length = 1000)
    private String descripcion;

    @Column(nullable = false, length = 255)
    private String direccionServicio;

    @Column(length = 50)
    private String distrito;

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

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "cliente_id", nullable = false)
    private Cliente cliente;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "especialidad_requerida_id", nullable = false)
    private Especialidad especialidadRequerida;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "tecnico_asignado_id")
    private Tecnico tecnicoAsignado;

    @Column(length = 2000)
    private String diagnostico;

    @Column(length = 500)
    private String fotoUrl;

    // --- Campos extendidos de Contrato (Frontend ServiceContract) ---
    @Column(length = 30)
    private String codigo; // ej. SH-2026-001

    @Column(length = 20)
    private String fechaProgramada;

    @Column(length = 20)
    private String horaProgramada;

    private Double presupuestoPropuesto;
    private Double montoAcordado;
    @Builder.Default
    private Double ajusteExtraMonto = 0.0;
    @Builder.Default
    private boolean ajusteExtraAprobado = false;
    @Column(length = 500)
    private String ajusteExtraMotivo;

    @Builder.Default
    private Double tasaComision = 12.0;

    @Column(length = 10)
    private String codigoVerificacion; // PIN 4 dígitos

    @Column(length = 2000)
    private String notasEjecucion;

    // Tracking en ruta
    @Builder.Default
    private Double coordClienteX = 45.0;
    @Builder.Default
    private Double coordClienteY = 63.0;
    @Builder.Default
    private Double coordProX = 42.0;
    @Builder.Default
    private Double coordProY = 58.0;
    @Builder.Default
    private Integer progresoRuta = 0;
    @Builder.Default
    private Integer etaMinutos = 0;

    // Pago
    @Column(length = 50)
    private String metodoPago;
    private LocalDateTime fechaPago;
    @Column(length = 50)
    private String numeroRecibo;

    // Fotos múltiples separadas por coma o JSON simple
    @Column(length = 2000)
    private String fotosAntes;
    @Column(length = 2000)
    private String fotosDespues;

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
