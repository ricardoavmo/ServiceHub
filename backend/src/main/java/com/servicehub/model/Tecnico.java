package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Entidad Técnico normalizada (3FN): especialidad, distrito FK, cobertura M:N y
 * verificación 1:1.
 */
@Entity
@Table(name = "tecnicos", indexes = {
                @Index(name = "idx_tecnico_dni", columnList = "dni", unique = true),
                @Index(name = "idx_tecnico_estado", columnList = "estado")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Tecnico {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;

        @Version
        private Long version;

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

        @Column(length = 255)
        private String direccion;

        @ManyToOne(fetch = FetchType.LAZY)
        @JoinColumn(name = "especialidad_id", nullable = false)
        private Especialidad especialidad;

        @ManyToMany(fetch = FetchType.LAZY)
        @JoinTable(name = "tecnico_especialidades_adicionales", joinColumns = @JoinColumn(name = "tecnico_id"), inverseJoinColumns = @JoinColumn(name = "especialidad_id"))
        @Builder.Default
        private Set<Especialidad> especialidadesAdicionales = new HashSet<>();

        @Enumerated(EnumType.STRING)
        @Column(nullable = false, length = 20)
        @Builder.Default
        private EstadoTecnico estado = EstadoTecnico.DISPONIBLE;

        @ManyToOne(fetch = FetchType.LAZY)
        @JoinColumn(name = "distrito_id")
        private Distrito distrito;

        @ManyToMany(fetch = FetchType.LAZY)
        @JoinTable(name = "tecnico_distritos_cobertura", joinColumns = @JoinColumn(name = "tecnico_id"), inverseJoinColumns = @JoinColumn(name = "distrito_id"))
        @Builder.Default
        private Set<Distrito> distritosCobertura = new HashSet<>();

        @Builder.Default
        private Double calificacion = 5.0;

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

        @Builder.Default
        private Double latitud = -12.1143;

        @Builder.Default
        private Double longitud = -77.0295;

        @Builder.Default
        private boolean verificadoPorHub = false;

        @Builder.Default
        private Integer porcentajeRecomendacion = 100;

        @Column(name = "no_show_strikes")
        @Builder.Default
        private Integer noShowStrikes = 0;

        @Column(name = "suspended_until")
        private java.time.LocalDateTime suspendedUntil;

        @Builder.Default
        private boolean availableNow = true;

        @Column(name = "email_verified", nullable = false)
        @Builder.Default
        private boolean emailVerified = false;

        @Column(name = "phone_verified", nullable = false)
        @Builder.Default
        private boolean phoneVerified = false;

        @Column(length = 20)
        @Builder.Default
        private String accountStatus = "activo";

        @Column(length = 20)
        private String joinedAt;

        @OneToOne(mappedBy = "tecnico", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
        private TecnicoVerificacion verificacion;

        @JsonIgnore
        @OneToMany(mappedBy = "tecnicoAsignado", fetch = FetchType.LAZY)
        @Builder.Default
        private List<SolicitudServicio> solicitudesAsignadas = new ArrayList<>();
}
