package com.servicehub.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** DTO de transferencia para Tecnico: creación (POST), actualización (PUT) y respuesta (GET). */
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

    @NotNull(message = "Especialidad es obligatoria")
    private Long especialidadId;
    private String especialidadNombre; // solo lectura

    private String estado; // DISPONIBLE, OCUPADO, INACTIVO

    @NotBlank
    private String distrito;
    private Double calificacion;
}
