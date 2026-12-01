package com.servicehub.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.Especialidad;
import com.servicehub.repository.ConsentimientoDatosRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.service.AccountVerificationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class VerificacionCuentaPrivacidadIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountVerificationService verificationService;

    @Autowired
    private ConsentimientoDatosRepository consentimientoRepository;

    @Autowired
    private EspecialidadRepository especialidadRepository;

    @Autowired
    private InMemoryAuthRateLimiter rateLimiter;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setupClock() {
        verificationService.setClock(Clock.systemUTC());
        rateLimiter.clearAll();
    }

    @AfterEach
    void restoreClock() {
        verificationService.setClock(Clock.systemUTC());
        rateLimiter.clearAll();
    }

    @Test
    @DisplayName("Documentos privados, subsanación y aprobación directa del técnico por el administrador sin OTP")
    void privateDocumentsResubmissionAndDirectAdminApproval() throws Exception {
        Instant base = Instant.parse("2026-11-30T14:00:00Z");
        verificationService.setClock(Clock.fixed(base, ZoneOffset.UTC));

        Especialidad esp = especialidadRepository.findAll().stream().findFirst().orElseThrow();
        String adminToken = loginToken("admin", "admin123");

        // Subir documentos privados válidos (PDF mínimo válido %PDF-1.4)
        byte[] pdfBytes = "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF".getBytes(StandardCharsets.UTF_8);
        String dniFrontKey = uploadPrivateDoc("dni_frente.pdf", pdfBytes);
        String dniBackKey = uploadPrivateDoc("dni_reverso.pdf", pdfBytes);
        String selfieKey = uploadPrivateDoc("selfie_dni.pdf", pdfBytes);
        String policeKey = uploadPrivateDoc("antecedentes.pdf", pdfBytes);

        assertTrue(dniFrontKey.startsWith("private/documentos/"));

        // Intentar registrar con URL pública para DNI -> debe rechazarse (400)
        Map<String, Object> badDocReg = Map.ofEntries(
                Map.entry("username", "tec.bad.doc"),
                Map.entry("password", "ClaveSegura123"),
                Map.entry("rol", "TECNICO"),
                Map.entry("especialidadId", esp.getId()),
                Map.entry("nombre", "Pedro"),
                Map.entry("apellido", "Salazar"),
                Map.entry("dni", "73445561"),
                Map.entry("email", "pedro.bad@example.test"),
                Map.entry("telefono", "+51 988112233"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("dniUrl", "/uploads/public/dni.pdf"),
                Map.entry("privacyAccepted", true)
        );
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badDocReg)))
                .andExpect(status().isBadRequest());

        // Registrar técnico con claves privadas válidas
        Map<String, Object> regTec = Map.ofEntries(
                Map.entry("username", "tec.verif.uno"),
                Map.entry("password", "ClaveSegura123"),
                Map.entry("rol", "TECNICO"),
                Map.entry("especialidadId", esp.getId()),
                Map.entry("nombre", "Jorge"),
                Map.entry("apellido", "Paredes"),
                Map.entry("dni", "73445562"),
                Map.entry("email", "jorge.paredes@example.test"),
                Map.entry("telefono", "+51 988223344"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("dniUrl", dniFrontKey),
                Map.entry("dniBackUrl", dniBackKey),
                Map.entry("selfieUrl", selfieKey),
                Map.entry("policeRecordUrl", policeKey),
                Map.entry("privacyAccepted", true)
        );

        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "203.0.113.10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regTec)))
                .andExpect(status().isAccepted())
                .andReturn();
        long tecnicoId = objectMapper.readTree(regRes.getResponse().getContentAsString()).get("tecnicoId").asLong();

        // 1. Rechazo del admin sin motivo -> 400; con motivo -> 200 y el técnico puede subsanar y reenviar
        mockMvc.perform(patch("/api/admin/tecnicos/" + tecnicoId + "/validar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("decision", "rechazado", "note", ""))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/admin/tecnicos/" + tecnicoId + "/validar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "decision", "rechazado",
                                "note", "El reverso del DNI está borroso, sube una toma nítida."))))
                .andExpect(status().isOk());

        // Técnico consulta estado de postulación y ve el motivo de rechazo + URLs firmadas temporales
        MvcResult statusRes = mockMvc.perform(post("/api/auth/verificacion/estado-postulacion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "tec.verif.uno",
                                "password", "ClaveSegura123"))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode statusJson = objectMapper.readTree(statusRes.getResponse().getContentAsString());
        assertEquals("rechazado", statusJson.get("approvalStatus").asText());
        assertTrue(statusJson.get("approvalNote").asText().contains("borroso"));
        assertTrue(statusJson.path("documents").path("dniUrl").asText().contains("/api/archivos/privados?"));

        // Técnico sube nuevo reverso de DNI y reenvía postulación -> vuelve a pendiente (resubmissionCount = 1)
        String newDniBackKey = uploadPrivateDoc("dni_reverso_nitido.pdf", pdfBytes);
        MvcResult resubRes = mockMvc.perform(post("/api/auth/verificacion/reenviar-documentos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "tec.verif.uno",
                                "password", "ClaveSegura123",
                                "dniBackUrl", newDniBackKey))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode resubJson = objectMapper.readTree(resubRes.getResponse().getContentAsString());
        assertEquals("pendiente", resubJson.get("approvalStatus").asText());
        assertEquals(1, resubJson.get("resubmissionCount").asInt());

        // 4. Admin ejecuta verificación stub de identidad (RENIEC stub) y luego aprueba (correo + teléfono ya verificados)
        MvcResult idRes = mockMvc.perform(post("/api/admin/tecnicos/" + tecnicoId + "/verificar-identidad")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode idJson = objectMapper.readTree(idRes.getResponse().getContentAsString());
        assertEquals("VERIFICADO_STUB", idJson.get("identityStatus").asText());
        assertTrue(idJson.get("dniBackUrl").asText().contains("/api/archivos/privados?"));

        mockMvc.perform(patch("/api/admin/tecnicos/" + tecnicoId + "/validar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "decision", "aprobado",
                                "note", "Documentos subsanados y verificados correctamente"))))
                .andExpect(status().isOk());

        // 5. Catálogo público NUNCA expone las URLs firmadas de documentos privados del técnico
        MvcResult publicDetail = mockMvc.perform(get("/api/tecnicos/" + tecnicoId))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode pubJson = objectMapper.readTree(publicDetail.getResponse().getContentAsString());
        assertTrue(pubJson.get("dniUrl").isNull());
        assertTrue(pubJson.get("dniBackUrl").isNull());
        assertTrue(pubJson.get("selfieUrl").isNull());
        assertTrue(pubJson.get("policeRecordUrl").isNull());
        assertTrue(pubJson.get("dniVerified").asBoolean());
    }

    @Test
    @DisplayName("Cumplimiento Ley 29733: exige consentimiento al registrar, guarda versión/fecha/IP y procesa derecho ARCO de eliminación")
    void ley29733ConsentRecordingAndDataDeletionLifecycle() throws Exception {
        // 1. Registro sin privacyAccepted=true -> 400 Bad Request
        Map<String, Object> noConsent = Map.ofEntries(
                Map.entry("username", "cli.sin.consent"),
                Map.entry("password", "ClaveSegura123"),
                Map.entry("rol", "CLIENTE"),
                Map.entry("nombre", "Elena"),
                Map.entry("apellido", "Ramos"),
                Map.entry("dni", "74556671"),
                Map.entry("email", "elena.no@example.test"),
                Map.entry("telefono", "+51 977112233"),
                Map.entry("direccion", "Av. Arequipa 1200"),
                Map.entry("distrito", "Lince"),
                Map.entry("privacyAccepted", false)
        );
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(noConsent)))
                .andExpect(status().isBadRequest());

        // 2. Registro con privacyAccepted=true -> persiste ConsentimientoDatos con versión e IP
        Map<String, Object> withConsent = Map.ofEntries(
                Map.entry("username", "cli.arco.test"),
                Map.entry("password", "ClaveSegura123"),
                Map.entry("rol", "CLIENTE"),
                Map.entry("nombre", "Elena"),
                Map.entry("apellido", "Ramos"),
                Map.entry("dni", "74556672"),
                Map.entry("email", "elena.arco@example.test"),
                Map.entry("telefono", "+51 977223344"),
                Map.entry("direccion", "Av. Arequipa 1200"),
                Map.entry("distrito", "Lince"),
                Map.entry("privacyAccepted", true)
        );
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "198.51.100.77")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(withConsent)))
                .andExpect(status().isCreated())
                .andReturn();
        String cliToken = objectMapper.readTree(regRes.getResponse().getContentAsString()).get("token").asText();

        MvcResult miEstadoRes = mockMvc.perform(get("/api/privacidad/mi-estado")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode estadoJson = objectMapper.readTree(miEstadoRes.getResponse().getContentAsString());
        assertEquals("198.51.100.77", estadoJson.path("latestConsent").path("ipAddress").asText());
        assertFalse(estadoJson.path("latestConsent").path("policyVersion").asText().isBlank());
        assertFalse(consentimientoRepository.findAll().isEmpty());

        // 3. Solicitar eliminación de datos personales (ARCO) -> 201 Created; duplicado -> 409 Conflict
        MvcResult delRes = mockMvc.perform(post("/api/privacidad/solicitar-eliminacion")
                        .header("Authorization", "Bearer " + cliToken)
                        .header("X-Forwarded-For", "198.51.100.77")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("motivo", "Deseo dar de baja mis datos personales."))))
                .andExpect(status().isCreated())
                .andReturn();
        long solicitudElimId = objectMapper.readTree(delRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/privacidad/solicitar-eliminacion")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("motivo", "Segunda solicitud"))))
                .andExpect(status().isConflict());

        // 4. Admin procesa eliminación -> anonimiza PII, invalida JWT activo y bloquea login posterior
        String adminToken = loginToken("admin", "admin123");
        mockMvc.perform(patch("/api/admin/privacidad/eliminaciones/" + solicitudElimId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "decision", "PROCESADA",
                                "note", "Datos anonimizados conforme a Ley N° 29733."))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "cli.arco.test",
                                "password", "ClaveSegura123"))))
                .andExpect(status().isForbidden());
    }

    private String uploadPrivateDoc(String filename, byte[] content) throws Exception {
        MockMultipartFile file = new MockMultipartFile("archivo", filename, "application/pdf", content);
        MvcResult res = mockMvc.perform(multipart("/api/auth/documentos").file(file))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("objectKey").asText();
    }

    private String loginToken(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }
}
