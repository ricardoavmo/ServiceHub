package com.servicehub.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * DTO de transferencia para Tecnico: creación (POST), actualización (PUT) y
 * respuesta (GET).
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TecnicoDTO {
    private Long id;

    @NotBlank
    private String nombre;
    @NotBlank
    private String apellido;
    @NotBlank
    @Size(min = 8, max = 20)
    private String dni;
    private String telefono;
    @Email
    private String email;
    private String direccion;
    private String username;

    @NotNull(message = "Especialidad es obligatoria")
    private Long especialidadId;
    private String especialidadNombre; // solo lectura

    private String estado; // DISPONIBLE, OCUPADO, INACTIVO, PENDIENTE

    @NotBlank
    private String distrito;
    private String ciudad;
    private Double calificacion;
    private Integer serviciosCompletados;

    // Campos extendidos para frontend
    private String avatarUrl;
    private String bio;
    private Integer aniosExperiencia;
    private Double tarifaBase;
    private String horario;
    private List<String> coverageDistricts;
    private List<String> especialidadesAdicionales;
    @DecimalMin(value = "-90.0", message = "La latitud debe estar entre -90 y 90")
    @DecimalMax(value = "90.0", message = "La latitud debe estar entre -90 y 90")
    private Double latitud;
    @DecimalMin(value = "-180.0", message = "La longitud debe estar entre -180 y 180")
    @DecimalMax(value = "180.0", message = "La longitud debe estar entre -180 y 180")
    private Double longitud;
    private boolean verificadoPorHub;
    private Integer porcentajeRecomendacion;
    private boolean availableNow;
    private String approvalStatus;
    private String approvalNote;
    private String accountStatus;
    private boolean emailVerified;
    private boolean phoneVerified;

    private String dniUrl;
    private boolean dniVerified;
    private String dniBackUrl;
    private boolean dniBackVerified;
    private String policeRecordUrl;
    private boolean policeRecordVerified;
    private String specialtyCertUrl;
    private boolean specialtyCertVerified;
    private String selfieUrl;
    private boolean selfieVerified;

    private String identityProvider;
    private String identityStatus;
    private String identityVerifiedName;
    private java.time.LocalDateTime identityCheckedAt;
    private java.time.LocalDateTime resubmittedAt;
    private Integer resubmissionCount;

    private String joinedAt;
}
