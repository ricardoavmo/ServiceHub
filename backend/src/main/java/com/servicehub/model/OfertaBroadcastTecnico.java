package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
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

/** Invitación enviada a uno de los N técnicos mejor puntuados para una solicitud abierta. */
@Entity
@Table(name = "ofertas_broadcast_tecnico")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OfertaBroadcastTecnico {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "solicitud_id", nullable = false)
    private SolicitudServicio solicitud;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tecnico_id", nullable = false)
    private Tecnico tecnico;

    @Column(nullable = false)
    @Builder.Default
    private Double puntaje = 0.0;

    @Column(name = "distancia_km", nullable = false)
    @Builder.Default
    private Double distanciaKm = 0.0;

    @Column(nullable = false)
    @Builder.Default
    private Integer oleada = 1;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private EstadoBroadcastOferta estado = EstadoBroadcastOferta.PENDIENTE;

    @Column(name = "enviada_en", nullable = false)
    private LocalDateTime enviadaEn;

    @Column(name = "expira_en", nullable = false)
    private LocalDateTime expiraEn;

    @Column(name = "respondida_en")
    private LocalDateTime respondidaEn;

    @PrePersist
    public void prePersist() {
        if (enviadaEn == null) {
            enviadaEn = LocalDateTime.now();
        }
        if (estado == null) {
            estado = EstadoBroadcastOferta.PENDIENTE;
        }
        if (oleada == null) {
            oleada = 1;
        }
    }
}
