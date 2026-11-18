package com.servicehub.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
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

    @Column(nullable = false)
    private Long contractId;

    @Column(nullable = false, length = 20)
    private String reporterRole;

    @Column(nullable = false)
    private Long reporterId;

    @Column(nullable = false, length = 120)
    private String reporterName;

    @Column(nullable = false)
    private Long reportedId;

    @Column(nullable = false, length = 120)
    private String reportedName;

    @Column(nullable = false, length = 20)
    private String reportedRole;

    @Column(nullable = false, length = 150)
    private String reason;

    @Column(nullable = false, length = 1500)
    private String description;

    @Column(length = 1000)
    private String evidenceFiles; // separados por coma

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "pendiente"; // pendiente | sancionado | advertido | descartado

    @Column(length = 500)
    private String adminResolutionNote;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
