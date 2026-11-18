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
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;

/** Entidad Técnico: especialidad, disponibilidad, distrito y métricas de rendimiento. */
@Entity
@Table(name = "tecnicos")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Tecnico {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String nombre;

    @Column(nullable = false, length = 100)
    private String apellido;

    @Column(nullable = false, unique = true, length = 20)
    private String dni;

    @Column(length = 20)
    private String telefono;

    @Column(length = 150)
    private String email;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "especialidad_id", nullable = false)
    private Especialidad especialidad;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private EstadoTecnico estado = EstadoTecnico.DISPONIBLE;

    @Column(length = 50)
    private String distrito; // zona de cobertura para asignación por ubicación

    @Column
    @Builder.Default
    private Double calificacion = 5.0; // 0-5 para criterio satisfacción

    @Column
    @Builder.Default
    private Integer serviciosCompletados = 0;

    @Column(length = 500)
    private String avatarUrl;

    @Column(length = 1000)
    private String bio;

    @Builder.Default
    private Integer aniosExperiencia = 1;

    @Builder.Default
    private Double tarifaBase = 60.0;

    @Column(length = 120)
    @Builder.Default
    private String horario = "Lun a Sáb · 08:00 - 19:00";

    @Column(length = 500)
    private String coverageDistricts; // separados por coma

    @Column(length = 300)
    private String especialidadesAdicionales; // separados por coma

    @Builder.Default
    private Double coordX = 45.0;

    @Builder.Default
    private Double coordY = 55.0;

    @Builder.Default
    private boolean verificadoPorHub = false;

    @Builder.Default
    private Integer porcentajeRecomendacion = 100;

    @Builder.Default
    private boolean availableNow = true;

    @Column(length = 20)
    @Builder.Default
    private String approvalStatus = "aprobado"; // pendiente, aprobado, rechazado, mas_info

    @Column(length = 500)
    private String approvalNote;

    @Column(length = 20)
    @Builder.Default
    private String accountStatus = "activo"; // activo, suspendido, bloqueado

    // Documentos de verificación
    @Column(length = 300)
    private String dniUrl;
    @Builder.Default
    private boolean dniVerified = false;
    @Column(length = 300)
    private String policeRecordUrl;
    @Builder.Default
    private boolean policeRecordVerified = false;
    @Column(length = 300)
    private String specialtyCertUrl;
    @Builder.Default
    private boolean specialtyCertVerified = false;
    @Column(length = 300)
    private String selfieUrl;

    @Column(length = 20)
    private String joinedAt;

    @JsonIgnore
    @OneToMany(mappedBy = "tecnicoAsignado")
    @Builder.Default
    private List<SolicitudServicio> solicitudesAsignadas = new ArrayList<>();
}
