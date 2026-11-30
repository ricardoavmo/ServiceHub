package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Entity;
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

/** Tracking geográfico y ETA de una solicitud en ruta (relación 1:1 normalizada). */
@Entity
@Table(name = "solicitud_tracking")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TrackingServicio {

    @Id
    private Long solicitudId;

    @JsonIgnore
    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "solicitud_id")
    private SolicitudServicio solicitud;

    @Builder.Default
    private Double clienteLat = -12.1244;

    @Builder.Default
    private Double clienteLng = -77.0295;

    private Double proLat;

    private Double proLng;

    private Double distanciaInicialKm;

    private LocalDateTime ultimaActualizacion;

    @Builder.Default
    private Integer progresoRuta = 0;

    @Builder.Default
    private Integer etaMinutos = 0;
}
