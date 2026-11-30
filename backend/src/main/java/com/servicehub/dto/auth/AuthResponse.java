package com.servicehub.dto.auth;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** DTO de respuesta con el token JWT emitido y datos informativos del usuario autenticado. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuthResponse {

    private String token;

    @Builder.Default
    private String type = "Bearer";

    private String username;
    private String rol;
    private Long clienteId;
    private Long tecnicoId;
    private String nombre;
    private String mensaje;
    private Boolean emailVerified;
    private Boolean phoneVerified;
    private String preferredLanguage;
}
