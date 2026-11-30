package com.servicehub.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private JwtService jwtService;
    private UserDetails userDetails;
    private final String testSecret = "dGVzdC1vbmx5LWp3dC1zZWNyZXQtc2VydmljZWh1Yi0yMDI2LTMyYnl0ZXMh";

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(testSecret, 3600000); // 1 hora de expiración

        userDetails = new User(
                "carlos.tech",
                "password123",
                List.of(new SimpleGrantedAuthority("ROLE_TECNICO"))
        );
    }

    @Test
    @DisplayName("Debe generar y extraer el username correctamente")
    void testGenerateAndExtractUsername() {
        String token = jwtService.generateToken(userDetails);
        assertNotNull(token);
        assertFalse(token.isEmpty());

        String username = jwtService.extractUsername(token);
        assertEquals("carlos.tech", username);
    }

    @Test
    @DisplayName("Debe validar que un token generado es válido para el usuario")
    void testIsTokenValid() {
        String token = jwtService.generateToken(userDetails);
        assertTrue(jwtService.isTokenValid(token, userDetails));
    }

    @Test
    @DisplayName("Debe rechazar token si el usuario no coincide")
    void testTokenInvalidForDifferentUser() {
        String token = jwtService.generateToken(userDetails);
        UserDetails otherUser = new User("otro.usuario", "pwd", List.of());
        assertFalse(jwtService.isTokenValid(token, otherUser));
    }

    @Test
    @DisplayName("Debe fallar si el token es adulterado")
    void testTamperedTokenFails() {
        String token = jwtService.generateToken(userDetails);
        String tamperedToken = token.substring(0, token.length() - 5) + "abcde";

        assertThrows(Exception.class, () -> jwtService.extractUsername(tamperedToken));
    }

    @Test
    @DisplayName("Debe detectar token expirado")
    void testExpiredToken() {
        JwtService expiredJwtService = new JwtService(testSecret, -1000); // Expirado hace 1 segundo
        String expiredToken = expiredJwtService.generateToken(userDetails);

        assertThrows(Exception.class, () -> expiredJwtService.isTokenValid(expiredToken, userDetails));
    }
}
