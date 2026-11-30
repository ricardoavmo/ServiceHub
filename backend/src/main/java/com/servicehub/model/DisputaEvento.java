package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Evento auditable en la línea de tiempo de una disputa (visible para cliente, técnico y admin). */
@Entity
@Table(name = "disputa_eventos")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DisputaEvento {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "disputa_id", nullable = false)
    private Disputa disputa;

    @Column(nullable = false, length = 30)
    private String estado;

    @Column(nullable = false, length = 200)
    private String etiqueta;

    @Column(nullable = false, length = 120)
    private String actor;

    @Column(length = 500)
    private String nota;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
