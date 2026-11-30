package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Evidencia (texto y/o foto almacenada en prefijo privado) aportada por cliente, técnico o admin. */
@Entity
@Table(name = "disputa_evidencias")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DisputaEvidencia {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "disputa_id", nullable = false)
    private Disputa disputa;

    @Column(name = "author_role", nullable = false, length = 20)
    private String authorRole;

    @Column(name = "author_name", nullable = false, length = 120)
    private String authorName;

    @Column(length = 1500)
    private String texto;

    @Column(name = "archivo_storage_key", length = 300)
    private String archivoStorageKey;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
