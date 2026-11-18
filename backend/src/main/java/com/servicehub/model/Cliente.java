package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;

/** Entidad Cliente: datos personales, dirección y distrito para asignación. */
@Entity
@Table(name = "clientes")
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
    private String direccion; // domicilio para servicio

    @Column(length = 50)
    private String distrito; // para criterio ubicación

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
    private Double coordX = 46.0;

    @Builder.Default
    private Double coordY = 58.0;

    @Builder.Default
    private boolean emailVerified = true;

    @Builder.Default
    private boolean phoneVerified = true;

    @Column(length = 20)
    private String joinedAt;

    @JsonIgnore
    @jakarta.persistence.ManyToMany
    @jakarta.persistence.JoinTable(
            name = "cliente_favoritos",
            joinColumns = @jakarta.persistence.JoinColumn(name = "cliente_id"),
            inverseJoinColumns = @jakarta.persistence.JoinColumn(name = "tecnico_id")
    )
    @Builder.Default
    private java.util.Set<Tecnico> favoritos = new java.util.HashSet<>();

    @JsonIgnore
    @OneToMany(mappedBy = "cliente")
    @Builder.Default
    private List<SolicitudServicio> solicitudes = new ArrayList<>();
}
