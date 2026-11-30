package com.servicehub.model;

import jakarta.persistence.*;
import lombok.*;

/** Preferencia de notificación por usuario: matriz canal x tipo de evento. */
@Entity
@Table(name = "preferencias_notificacion",
        uniqueConstraints = @UniqueConstraint(columnNames = {"usuario_id", "canal", "tipo_evento"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PreferenciaNotificacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private CanalNotificacion canal;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_evento", nullable = false, length = 50)
    private TipoEventoNotificacion tipoEvento;

    @Column(nullable = false)
    @Builder.Default
    private boolean habilitado = true;
}
