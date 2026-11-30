package com.servicehub.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** DTO de transferencia para Cliente: creación (POST), respuesta (GET) y actualización (PUT). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ClienteDTO {
    private Long id;

    @NotBlank(message = "Nombre es obligatorio")
    @Size(min = 2, max = 100)
    private String nombre;

    @NotBlank(message = "Apellido es obligatorio")
    private String apellido;

    @NotBlank
    @Size(min = 8, max = 20)
    private String dni;

    @NotBlank
    @Email(message = "Email inválido")
    private String email;

    @Size(max = 20)
    private String telefono;

    @NotBlank(message = "Dirección es obligatoria")
    private String direccion;

    @NotBlank(message = "Distrito es obligatorio")
    private String distrito;

    private String ciudad;
    private String avatarUrl;
    private String username;

    @Builder.Default
    private Boolean activo = true;

    private String accountStatus;
    private Double calificacion;
    private Integer reviewCount;
    @DecimalMin(value = "-90.0", message = "La latitud debe estar entre -90 y 90")
    @DecimalMax(value = "90.0", message = "La latitud debe estar entre -90 y 90")
    private Double latitud;
    @DecimalMin(value = "-180.0", message = "La longitud debe estar entre -180 y 180")
    @DecimalMax(value = "180.0", message = "La longitud debe estar entre -180 y 180")
    private Double longitud;
    private boolean emailVerified;
    private boolean phoneVerified;
    private String joinedAt;
    private java.util.List<Long> favoriteProIds;

    public boolean isActivo() {
        return activo != null && activo;
    }
}
