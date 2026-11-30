package com.servicehub.dto.auth;

import lombok.Data;

import java.util.List;

/**
 * Solicitud de actualización del propio perfil (Cliente o Técnico).
 * Nota de seguridad: nunca incluye DNI, nombre ni apellido (son inmutables para el usuario).
 */
@Data
public class UpdateProfileRequest {
    private String username;
    private String email;
    private String telefono;
    private String direccion;
    private String ciudad;
    private String distrito;
    private String avatarUrl;
    private String preferredLanguage;

    // Campos exclusivos de perfil técnico
    private String bio;
    private Double tarifaBase;
    private String horario;
    private Integer aniosExperiencia;
    private List<String> specialties;
    private List<String> coverageDistricts;
}
