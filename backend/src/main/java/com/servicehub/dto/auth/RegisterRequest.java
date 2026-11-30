package com.servicehub.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** DTO para la petición de registro de nuevos usuarios en el sistema. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RegisterRequest {

    @NotBlank(message = "El nombre de usuario es obligatorio")
    @jakarta.validation.constraints.Pattern(
            regexp = "^(?!\\.)(?!.*\\.\\.)(?!.*\\.$)[A-Za-z0-9._]{3,30}$",
            message = "El usuario debe tener entre 3 y 30 caracteres: letras, números, punto y guion bajo (sin empezar ni terminar en punto)")
    private String username;

    @NotBlank(message = "La contraseña es obligatoria")
    @Size(min = 6, max = 100, message = "La contraseña debe tener al menos 6 caracteres")
    private String password;

    // Campos opcionales para registro integral de Cliente o Técnico desde el Frontend:
    private String rol; // "CLIENTE" (por defecto) o "TECNICO"
    private Long especialidadId; // Obligatorio solo si rol es TECNICO
    private String nombre;
    private String apellido;
    private String dni;
    private String email;
    private String telefono;
    private String direccion;
    private String distrito;

    // Campos adicionales del perfil técnico
    private String bio;
    private Integer aniosExperiencia;
    private Double tarifaBase;
    private String horario;
    private String dniUrl;
    private String dniBackUrl;
    private String policeRecordUrl;
    private String specialtyCertUrl;
    private String selfieUrl;

    // Cumplimiento Ley N° 29733 - Protección de Datos Personales (Perú)
    private Boolean privacyAccepted;
    private String privacyPolicyVersion;
    private String preferredLanguage;
}
