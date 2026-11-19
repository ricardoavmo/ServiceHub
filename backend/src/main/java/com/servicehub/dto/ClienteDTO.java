package com.servicehub.dto;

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
    private Double coordX;
    private Double coordY;
    private boolean emailVerified;
    private boolean phoneVerified;
    private String joinedAt;
    private java.util.List<Long> favoriteProIds;

    public boolean isActivo() {
        return activo != null && activo;
    }
}
