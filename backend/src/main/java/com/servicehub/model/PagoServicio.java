package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Datos de pago, comisión y ajustes adicionales de una solicitud (relación 1:1 normalizada). */
@Entity
@Table(name = "solicitud_pagos")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PagoServicio {

    @Id
    private Long solicitudId;

    @JsonIgnore
    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "solicitud_id")
    private SolicitudServicio solicitud;

    @Builder.Default
    private Double tasaComision = 12.0;

    @Builder.Default
    private Double ajusteExtraMonto = 0.0;

    @Builder.Default
    private boolean ajusteExtraAprobado = false;

    @Column(length = 500)
    private String ajusteExtraMotivo;

    @Column(length = 50)
    private String metodoPago;

    private LocalDateTime fechaPago;

    @Column(length = 50)
    private String numeroRecibo;

    @Column(length = 30)
    private String proveedor;

    @Column(length = 120)
    private String idTransaccionExterna;

    @Column(unique = true, length = 100)
    private String idempotencyKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private EstadoPago estadoPago = EstadoPago.PENDIENTE;

    @Builder.Default
    private Double montoRetenido = 0.0;

    @Builder.Default
    private Double montoReembolsado = 0.0;

    private LocalDateTime fechaLiberacion;
}
