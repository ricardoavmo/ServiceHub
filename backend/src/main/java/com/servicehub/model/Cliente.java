package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Entidad Cliente normalizada (3FN): datos personales, dirección y FK a Distrito. */
@Entity
@Table(name = "clientes", indexes = {
        @Index(name = "idx_cliente_dni", columnList = "dni", unique = true),
        @Index(name = "idx_cliente_email", columnList = "email")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Cliente {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;

        @Column(nullable = false, length = 100)
        private String nombre;

        @Column(nullable = false, length = 100)
        private String apellido;

        @Column(nullable = false, unique = true, length = 20)
        private String dni;

        @Column(nullable = false, length = 150)
        private String email;

        @Column(length = 20)
        private String telefono;

    @Column(length = 255)
    private String direccion;

    @Column(length = 500)
    private String avatarUrl;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "distrito_id")
    private Distrito distrito;

        @Column(nullable = false, columnDefinition = "boolean default true")
        @Builder.Default
        private boolean activo = true;

        @Column(length = 20)
        @Builder.Default
        private String accountStatus = "activo";

        @Builder.Default
        private Double calificacion = 5.0;

        @Builder.Default
        private Integer reviewCount = 0;

        @Builder.Default
        private Double latitud = -12.1181;

        @Builder.Default
        private Double longitud = -77.0282;

        @Builder.Default
        private boolean emailVerified = false;

        @Builder.Default
        private boolean phoneVerified = false;

        @Column(length = 20)
        private String joinedAt;

    @JsonIgnore
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "cliente_favoritos",
            joinColumns = @JoinColumn(name = "cliente_id"),
            inverseJoinColumns = @JoinColumn(name = "tecnico_id")
    )
    @Builder.Default
    private Set<Tecnico> favoritos = new HashSet<>();

    @JsonIgnore
    @OneToMany(mappedBy = "cliente", fetch = FetchType.LAZY)
    @Builder.Default
    private List<SolicitudServicio> solicitudes = new ArrayList<>();
}
