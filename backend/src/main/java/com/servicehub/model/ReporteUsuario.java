package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "reportes_usuario")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReporteUsuario {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "solicitud_id", nullable = false)
    private SolicitudServicio solicitud;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reportante_usuario_id")
    private Usuario reportante;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reportado_usuario_id")
    private Usuario reportado;

    @Column(nullable = false, length = 20)
    private String reporterRole;

    @Column(nullable = false, length = 120)
    private String reporterName;

    @Column(nullable = false, length = 120)
    private String reportedName;

    @Column(nullable = false, length = 20)
    private String reportedRole;

    @Column(nullable = false, length = 150)
    private String reason;

    @Column(nullable = false, length = 1500)
    private String description;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "pendiente"; // pendiente | sancionado | advertido | descartado

    @Column(length = 500)
    private String adminResolutionNote;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
