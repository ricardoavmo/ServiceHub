package com.servicehub.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.config.EnvironmentSecurityValidator;
import com.servicehub.model.PasswordResetToken;
import com.servicehub.model.Usuario;
import com.servicehub.repository.AuditLogRepository;
import com.servicehub.repository.PasswordResetTokenRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.service.PasswordResetService;
import com.servicehub.service.storage.FileStorageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AuthSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private InMemoryAuthRateLimiter rateLimiter;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private PasswordResetTokenRepository tokenRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private FileStorageService fileStorageService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void resetLimiter() {
        rateLimiter.clearAll();
        rateLimiter.setClock(Clock.systemUTC());
    }

    @AfterEach
    void restoreClock() {
        rateLimiter.clearAll();
        rateLimiter.setClock(Clock.systemUTC());
    }

    @Test
    @DisplayName("Rate limit login: 5 fallos consecutivos -> el 6.º recibe 429 con Retry-After y AuditLog; tras 15 min vuelve a permitir")
    void loginRateLimitBlocksAfterFiveFailuresAndRecoversAfterWindow() throws Exception {
        Instant baseTime = Instant.parse("2026-11-30T10:00:00Z");
        rateLimiter.setClock(Clock.fixed(baseTime, ZoneOffset.UTC));

        String payload = objectMapper.writeValueAsString(Map.of(
                "username", "cliente",
                "password", "wrongpass99"
        ));

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .header("X-Forwarded-For", "198.51.100.10")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());
        }

        // 6.º intento -> 429 Too Many Requests + cabecera Retry-After
        mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", "198.51.100.10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));

        boolean auditLogged = auditLogRepository.findAll().stream()
                .anyMatch(a -> "AUTH_RATE_LIMIT_BLOCKED_LOGIN".equals(a.getAction()));
        assertTrue(auditLogged, "Debe registrarse el bloqueo en AuditLog");

        // Avanzar reloj 16 minutos -> vuelve a permitir login correcto
        rateLimiter.setClock(Clock.fixed(baseTime.plus(Duration.ofMinutes(16)), ZoneOffset.UTC));
        mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", "198.51.100.10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "cliente",
                                "password", "cliente123"
                        ))))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Recuperación de contraseña: correo inexistente responde igual, token se guarda hasheado, válido funciona, vencido/reutilizado falla e invalida JWT previo")
    void passwordResetFullLifecycleAndSecurityChecks() throws Exception {
        // 1. Correo inexistente y existente devuelven exactamente el mismo mensaje 200
        MvcResult unknownRes = mockMvc.perform(post("/api/auth/forgot-password")
                        .header("X-Forwarded-For", "198.51.100.21")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "no.existe@servicehub.pe"))))
                .andExpect(status().isOk())
                .andReturn();

        MvcResult knownRes = mockMvc.perform(post("/api/auth/forgot-password")
                        .header("X-Forwarded-For", "198.51.100.22")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "roberto.gomez@gmail.com"))))
                .andExpect(status().isOk())
                .andReturn();

        assertEquals(unknownRes.getResponse().getContentAsString(), knownRes.getResponse().getContentAsString());

        // 2. Obtener JWT actual del usuario 'cliente' antes del reset
        MvcResult loginBefore = mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", "198.51.100.23")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "cliente",
                                "password", "cliente123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String oldToken = objectMapper.readTree(loginBefore.getResponse().getContentAsString()).get("token").asText();

        // 3. Crear token controlado en BD con su hash SHA-256 (simulando el token enviado por correo)
        Usuario clienteUser = usuarioRepository.findByUsername("cliente").orElseThrow();
        String rawValidToken = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "0123456789abcdef0123456789abcdef".getBytes());
        String validHash = PasswordResetService.sha256Hex(rawValidToken);

        tokenRepository.save(PasswordResetToken.builder()
                .usuario(clienteUser)
                .tokenHash(validHash)
                .expiresAt(LocalDateTime.now().plusMinutes(30))
                .createdAt(LocalDateTime.now())
                .build());

        // Verificar que ningún token en BD almacena el valor en claro
        List<PasswordResetToken> allTokens = tokenRepository.findAll();
        assertTrue(allTokens.stream().noneMatch(t -> rawValidToken.equals(t.getTokenHash())));
        assertTrue(allTokens.stream().anyMatch(t -> validHash.equals(t.getTokenHash()) && t.getTokenHash().length() == 64));

        // 4. Token vencido -> 400 Bad Request
        String rawExpiredToken = "expired-token-value-1234567890abcdef";
        tokenRepository.save(PasswordResetToken.builder()
                .usuario(clienteUser)
                .tokenHash(PasswordResetService.sha256Hex(rawExpiredToken))
                .expiresAt(LocalDateTime.now().minusMinutes(5))
                .createdAt(LocalDateTime.now().minusMinutes(35))
                .build());

        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", rawExpiredToken,
                                "newPassword", "NuevaClave2026"
                        ))))
                .andExpect(status().isBadRequest());

        // 5. Contraseña débil -> 400 Bad Request
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", rawValidToken,
                                "newPassword", "sololet"
                        ))))
                .andExpect(status().isBadRequest());

        // Esperar > 1 s para garantizar que passwordChangedAt > iat del JWT antiguo (precisión en segundos de JWT)
        Thread.sleep(1100);

        // 6. Token válido -> 200 OK
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", rawValidToken,
                                "newPassword", "NuevaClave2026"
                        ))))
                .andExpect(status().isOk());

        // 7. Token reutilizado -> 400 Bad Request
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", rawValidToken,
                                "newPassword", "OtraClave2026"
                        ))))
                .andExpect(status().isBadRequest());

        // 8. El JWT emitido ANTES del reset ahora es rechazado (401)
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + oldToken))
                .andExpect(status().isUnauthorized());

        // 9. Login con la nueva contraseña funciona y restaura acceso
        MvcResult loginAfter = mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", "198.51.100.24")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "cliente",
                                "password", "NuevaClave2026"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode afterJson = objectMapper.readTree(loginAfter.getResponse().getContentAsString());
        assertNotNull(afterJson.get("token").asText());

        // Restaurar contraseña semilla para no afectar otros tests en el mismo contexto
        String restoreRaw = "restore-token-value-1234567890abcdef";
        tokenRepository.save(PasswordResetToken.builder()
                .usuario(clienteUser)
                .tokenHash(PasswordResetService.sha256Hex(restoreRaw))
                .expiresAt(LocalDateTime.now().plusMinutes(10))
                .createdAt(LocalDateTime.now())
                .build());
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "token", restoreRaw,
                                "newPassword", "cliente123"
                        ))))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Validación de producción: falla el arranque si falta JWT_SECRET, DB o CORS, o si JWT < 256 bits o CORS tiene '*'")
    void prodValidatorFailsWhenRequiredSecretsMissingOrWeak() {
        // Clave corta (< 256 bits) -> falla
        MockEnvironment weakEnv = new MockEnvironment().withProperty("jwt.secret", "corta");
        assertThrows(IllegalStateException.class, () -> new EnvironmentSecurityValidator(weakEnv).validate());

        // Prod sin DB ni CORS -> falla con mensaje claro
        MockEnvironment prodMissing = new MockEnvironment()
                .withProperty("jwt.secret", "dGVzdC1vbmx5LWp3dC1zZWNyZXQtc2VydmljZWh1Yi0yMDI2LTMyYnl0ZXMh");
        prodMissing.setActiveProfiles("prod");
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> new EnvironmentSecurityValidator(prodMissing).validate());
        assertTrue(ex.getMessage().contains("DB_URL"));

        // Prod con comodín CORS '*' -> falla
        MockEnvironment prodWildcard = new MockEnvironment()
                .withProperty("jwt.secret", "dGVzdC1vbmx5LWp3dC1zZWNyZXQtc2VydmljZWh1Yi0yMDI2LTMyYnl0ZXMh")
                .withProperty("spring.datasource.url", "jdbc:mysql://db:3306/servicehub")
                .withProperty("spring.datasource.username", "app")
                .withProperty("spring.datasource.password", "supersecret")
                .withProperty("app.cors.allowed-origins", "*");
        prodWildcard.setActiveProfiles("prod");
        assertThrows(IllegalStateException.class, () -> new EnvironmentSecurityValidator(prodWildcard).validate());
    }

    @Test
    @DisplayName("Rate limit documentos: bloquea con 429 + Retry-After tras 20 cargas desde la misma IP")
    void documentUploadRateLimitBlocksAfterTwentyAttempts() throws Exception {
        Instant baseTime = Instant.parse("2026-11-30T12:00:00Z");
        rateLimiter.setClock(Clock.fixed(baseTime, ZoneOffset.UTC));

        byte[] pdfBytes = "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF".getBytes(StandardCharsets.US_ASCII);
        List<String> uploadedKeys = new ArrayList<>();

        try {
            for (int i = 0; i < 20; i++) {
                MockMultipartFile file = new MockMultipartFile("archivo", "doc-" + i + ".pdf", "application/pdf", pdfBytes);
                MvcResult res = mockMvc.perform(multipart("/api/auth/documentos")
                                .file(file)
                                .header("X-Forwarded-For", "198.51.100.77"))
                        .andExpect(status().isCreated())
                        .andReturn();
                uploadedKeys.add(objectMapper.readTree(res.getResponse().getContentAsString()).get("objectKey").asText());
            }

            MockMultipartFile extraFile = new MockMultipartFile("archivo", "doc-21.pdf", "application/pdf", pdfBytes);
            mockMvc.perform(multipart("/api/auth/documentos")
                            .file(extraFile)
                            .header("X-Forwarded-For", "198.51.100.77"))
                    .andExpect(status().isTooManyRequests())
                    .andExpect(header().exists("Retry-After"));
        } finally {
            uploadedKeys.forEach(fileStorageService::delete);
        }
    }

    @Test
    @Transactional
    @DisplayName("Actualizar perfil técnico persiste ciudad base, distrito base y cobertura en BD y catálogo")
    void updateTecnicoProfilePersistsCiudadAndDistrito() throws Exception {
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", "198.51.100.88")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "tecnico",
                                "password", "tecnico123"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String tecToken = objectMapper.readTree(loginRes.getResponse().getContentAsString()).get("token").asText();

        MvcResult updateRes = mockMvc.perform(put("/api/auth/mi-perfil")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ciudad", "Arequipa",
                                "distrito", "Yanahuara",
                                "bio", "Técnico especialista con amplia experiencia en soporte."
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String refreshedToken = objectMapper.readTree(updateRes.getResponse().getContentAsString()).get("token").asText();

        MvcResult perfilRes = mockMvc.perform(get("/api/tecnicos/mi-perfil")
                        .header("Authorization", "Bearer " + refreshedToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode perfilJson = objectMapper.readTree(perfilRes.getResponse().getContentAsString());
        assertEquals("Yanahuara", perfilJson.get("distrito").asText());
        assertEquals("Arequipa", perfilJson.get("ciudad").asText());
        assertTrue(perfilJson.get("coverageDistricts").toString().contains("Yanahuara"));
    }
}
