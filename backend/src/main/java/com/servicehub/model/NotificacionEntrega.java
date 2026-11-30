package com.servicehub.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Registro persistente de intentos y resultado de entrega de notificaciones externas. */
@Entity
@Table(name = "notificacion_entregas")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NotificacionEntrega {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id")
    private Usuario usuario;

    @Column(length = 200)
    private String destinatario;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private CanalNotificacion canal;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_evento", nullable = false, length = 50)
    private TipoEventoNotificacion tipoEvento;

    @Column(nullable = false, length = 200)
    private String asunto;

    @Column(nullable = false, length = 20)
    private String estado; // ENVIADO | FALLIDO | OMITIDO

    @Column(nullable = false)
    @Builder.Default
    private Integer intentos = 1;

    @Column(name = "error_detalle", length = 500)
    private String errorDetalle;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
