package com.servicehub;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.Especialidad;
import com.servicehub.repository.EspecialidadRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Prueba integral End-to-End del flujo primordial de ServiceHub contra la BD y las API REST con JWT:
 * Registro de Técnico -> Registro de Cliente -> Favoritos -> Solicitud -> Contraoferta -> Aceptación
 * -> Ruta -> Ubicación -> Ejecución -> Checklist -> Material -> Chat -> Aprobación ajuste
 * -> Completar -> Pago -> Reseñas -> Billetera.
 */
@SpringBootTest
@AutoConfigureMockMvc
class FlujoPrimordialE2EIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private EspecialidadRepository especialidadRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("Flujo completo E2E: registro cliente y técnico, solicitud, ciclo de estados, pago, reseñas y billetera")
    void testFlujoPrimordialCompleto() throws Exception {
        Especialidad esp = especialidadRepository.findAll().stream().findFirst()
                .orElseGet(() -> especialidadRepository.save(Especialidad.builder()
                        .nombre("Gasfitería").descripcion("Reparaciones sanitarias").build()));

        // 1. Registrar nuevo TÉCNICO y verificar JWT + aparición en catálogo público
        Map<String, Object> regTecnico = Map.ofEntries(
                Map.entry("username", "e2e.tecnico"),
                Map.entry("password", "tecnico123"),
                Map.entry("rol", "TECNICO"),
                Map.entry("especialidadId", esp.getId()),
                Map.entry("nombre", "Carlos"),
                Map.entry("apellido", "Mendoza"),
                Map.entry("dni", "71234561"),
                Map.entry("email", "carlos.mendoza.e2e@servicehub.pe"),
                Map.entry("telefono", "+51 987654321"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("bio", "Técnico especialista en instalaciones y emergencias domiciliarias."),
                Map.entry("aniosExperiencia", 6),
                Map.entry("tarifaBase", 90.0),
                Map.entry("privacyAccepted", true)
        );

        MvcResult tecRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regTecnico)))
                .andExpect(status().isAccepted())
                .andReturn();

        JsonNode tecJson = objectMapper.readTree(tecRes.getResponse().getContentAsString());
        long tecnicoId = tecJson.get("tecnicoId").asLong();
        assertTrue(tecnicoId > 0);

        // Verificar correo y teléfono del técnico con OTP antes de aprobar
        for (String canal : List.of("EMAIL", "TELEFONO")) {
            MvcResult otpRes = mockMvc.perform(post("/api/auth/verificacion/enviar")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "canal", canal,
                                    "username", "e2e.tecnico"))))
                    .andExpect(status().isOk())
                    .andReturn();
            String otpCode = objectMapper.readTree(otpRes.getResponse().getContentAsString())
                    .get("sandboxCode").asText();
            mockMvc.perform(post("/api/auth/verificacion/confirmar")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "canal", canal,
                                    "username", "e2e.tecnico",
                                    "codigo", otpCode))))
                    .andExpect(status().isOk());
        }

        // Aprobar el técnico como ADMIN y hacer login como técnico para obtener JWT
        String adminToken = loginToken("admin", "admin123");
        mockMvc.perform(patch("/api/tecnicos/" + tecnicoId + "/aprobar")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        String tecToken = loginToken("e2e.tecnico", "tecnico123");
        assertNotNull(tecToken);
        assertFalse(tecToken.isBlank());

        // Verificar que aparece en GET /api/tecnicos/disponibles
        MvcResult dispRes = mockMvc.perform(get("/api/tecnicos/disponibles"))
                .andExpect(status().isOk())
                .andReturn();
        assertTrue(dispRes.getResponse().getContentAsString().contains("carlos.mendoza.e2e@servicehub.pe"));

        // 2. Registrar nuevo CLIENTE y verificar JWT + perfil
        Map<String, Object> regCliente = Map.ofEntries(
                Map.entry("username", "e2e.cliente"),
                Map.entry("password", "cliente123"),
                Map.entry("rol", "CLIENTE"),
                Map.entry("nombre", "Lucia"),
                Map.entry("apellido", "Vargas"),
                Map.entry("dni", "71234562"),
                Map.entry("email", "lucia.vargas.e2e@servicehub.pe"),
                Map.entry("telefono", "+51 912345678"),
                Map.entry("direccion", "Av. Larco 550, Miraflores"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("privacyAccepted", true)
        );

        MvcResult cliRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(regCliente)))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode cliJson = objectMapper.readTree(cliRes.getResponse().getContentAsString());
        String cliToken = cliJson.get("token").asText();
        long clienteId = cliJson.get("clienteId").asLong();
        assertNotNull(cliToken);
        assertTrue(clienteId > 0);

        mockMvc.perform(get("/api/clientes/" + clienteId)
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk());

        // 3. Cliente agrega técnico a favoritos
        mockMvc.perform(post("/api/clientes/favoritos/" + tecnicoId)
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk());

        // 4. Cliente crea solicitud directa al técnico recién registrado
        String fechaManana = LocalDate.now().plusDays(1).toString();
        Map<String, Object> solicitudReq = Map.ofEntries(
                Map.entry("titulo", "Reparación de fuga en cocina"),
                Map.entry("descripcion", "Tubería con filtración debajo del lavadero, requiere cambio de empaquetadura."),
                Map.entry("direccionServicio", "Av. Larco 550, Miraflores"),
                Map.entry("latitudServicio", -12.1211),
                Map.entry("longitudServicio", -77.0293),
                Map.entry("distrito", "Miraflores"),
                Map.entry("prioridad", "ALTA"),
                Map.entry("clienteId", clienteId),
                Map.entry("especialidadRequeridaId", esp.getId()),
                Map.entry("tecnicoId", tecnicoId),
                Map.entry("fechaProgramada", fechaManana),
                Map.entry("horaProgramada", "10:00"),
                Map.entry("presupuestoPropuesto", 100.0)
        );

        MvcResult solRes = mockMvc.perform(post("/api/solicitudes")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(solicitudReq)))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode solJson = objectMapper.readTree(solRes.getResponse().getContentAsString());
        long solicitudId = solJson.get("id").asLong();
        String codigoPin = solJson.get("codigoVerificacion").asText();
        assertEquals("SOLICITADA", solJson.get("estado").asText());

        // 5. Técnico envía contraoferta
        mockMvc.perform(post("/api/contratos/" + solicitudId + "/contraoferta")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "byRole", "profesional",
                                "byName", "Carlos Mendoza",
                                "amount", 120.0,
                                "comment", "Incluye sellador y prueba de presión"
                        ))))
                .andExpect(status().isOk());

        MvcResult negRes = mockMvc.perform(get("/api/contratos/" + solicitudId + "/negociacion")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk())
                .andReturn();
        long ofertaVigenteId = objectMapper.readTree(negRes.getResponse().getContentAsString())
                .path("ofertaVigente").path("id").asLong();

        // 6. Cliente acepta explícitamente la oferta vigente del técnico
        mockMvc.perform(put("/api/contratos/" + solicitudId + "/aceptar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ofertaId", ofertaVigenteId,
                                "actor", "Lucia Vargas",
                                "montoAcordado", 120.0
                        ))))
                .andExpect(status().isOk());

        // 7. Técnico inicia ruta, actualiza ubicación GPS real, valida anti-salto y privacidad, e inicia ejecución con PIN
        mockMvc.perform(put("/api/contratos/" + solicitudId + "/iniciar-ruta")
                        .header("Authorization", "Bearer " + tecToken))
                .andExpect(status().isOk());

        // Coordenada fuera de rango -> 400
        mockMvc.perform(patch("/api/contratos/" + solicitudId + "/ubicacion")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "lat", 95.0,
                                "lng", -77.0293
                        ))))
                .andExpect(status().isBadRequest());

        // Llegada real (< 50 m del destino -12.1211, -77.0293) -> backend calcula progresoRuta=100, etaMinutos=0
        MvcResult trackRes = mockMvc.perform(patch("/api/contratos/" + solicitudId + "/ubicacion")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "lat", -12.1212,
                                "lng", -77.0293
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode trackJson = objectMapper.readTree(trackRes.getResponse().getContentAsString());
        assertEquals(100, trackJson.get("progresoRuta").asInt());
        assertEquals(0, trackJson.get("etaMinutos").asInt());
        assertFalse(trackJson.get("proLat").isNull());

        // Salto imposible (> 120 km/h) -> 400
        mockMvc.perform(patch("/api/contratos/" + solicitudId + "/ubicacion")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "lat", -12.0000,
                                "lng", -77.0000
                        ))))
                .andExpect(status().isBadRequest());

        MvcResult execRes = mockMvc.perform(put("/api/contratos/" + solicitudId + "/iniciar-ejecucion")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("codigoVerificacion", codigoPin))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode execJson = objectMapper.readTree(execRes.getResponse().getContentAsString());
        // Privacidad: fuera de EN_CAMINO no se expone la ubicación del técnico
        assertTrue(execJson.get("proLat").isNull());
        assertTrue(execJson.get("proLng").isNull());

        // Enviar ubicación fuera de EN_CAMINO -> rechazado
        mockMvc.perform(patch("/api/contratos/" + solicitudId + "/ubicacion")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "lat", -12.1212,
                                "lng", -77.0293
                        ))))
                .andExpect(status().is4xxClientError());

        // 8. Técnico marca primer item del checklist, agrega material y envía chat
        MvcResult detMidRes = mockMvc.perform(get("/api/contratos/" + solicitudId + "/detalle")
                        .header("Authorization", "Bearer " + tecToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode detMid = objectMapper.readTree(detMidRes.getResponse().getContentAsString());
        long firstChecklistId = detMid.get("checklist").get(0).get("id").asLong();

        mockMvc.perform(patch("/api/contratos/" + solicitudId + "/checklist/" + firstChecklistId)
                        .header("Authorization", "Bearer " + tecToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/contratos/" + solicitudId + "/materiales")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Válvula angular 1/2",
                                "cost", 30.0,
                                "reason", "Repuesto necesario"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/contratos/" + solicitudId + "/chat")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "senderRole", "profesional",
                                "senderName", "Carlos Mendoza",
                                "text", "Trabajo casi terminado, probando presión."
                        ))))
                .andExpect(status().isOk());

        // 9. Cliente aprueba ajuste extra
        mockMvc.perform(put("/api/contratos/" + solicitudId + "/ajuste-extra/aprobar")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk());

        // 10. Técnico completa el trabajo
        mockMvc.perform(put("/api/solicitudes/" + solicitudId + "/completar")
                        .header("Authorization", "Bearer " + tecToken))
                .andExpect(status().isOk());

        // 11. Cliente paga con token Culqi en escrow (120 + 30 = 150) -> fondos retenidos, billetera aún en 0
        MvcResult payRes = mockMvc.perform(put("/api/contratos/" + solicitudId + "/pagar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "paymentMethod", "Yape / Plin",
                                "paymentToken", "yape_test_e2e_001",
                                "idempotencyKey", "idem-e2e-" + solicitudId
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode payJson = objectMapper.readTree(payRes.getResponse().getContentAsString());
        assertEquals("PAGADA", payJson.get("estado").asText());
        assertEquals("AUTORIZADO", payJson.get("estadoPago").asText());
        assertEquals(150.0, payJson.get("montoRetenido").asDouble(), 0.01);
        assertNotNull(payJson.get("numeroRecibo").asText());

        // Verificar que la billetera del técnico aún está en 0.0 mientras el dinero está retenido
        MvcResult walletBeforeRelease = mockMvc.perform(get("/api/billetera/mis-movimientos")
                        .header("Authorization", "Bearer " + tecToken))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals(0.0, objectMapper.readTree(walletBeforeRelease.getResponse().getContentAsString()).get("balance").asDouble(), 0.01);

        // Cliente confirma conformidad y libera el pago del escrow hacia la billetera del técnico
        MvcResult releaseRes = mockMvc.perform(put("/api/contratos/" + solicitudId + "/confirmar-liberacion")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode releaseJson = objectMapper.readTree(releaseRes.getResponse().getContentAsString());
        assertEquals("LIBERADO", releaseJson.get("estadoPago").asText());
        assertEquals(0.0, releaseJson.get("montoRetenido").asDouble(), 0.01);

        MvcResult revCliRes = mockMvc.perform(post("/api/contratos/" + solicitudId + "/resena-cliente")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "rating", 5,
                                "comment", "Excelente trabajo, puntual y limpio.",
                                "tags", List.of("Puntual", "Limpio"),
                                "recommended", true
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals("CALIFICADA", objectMapper.readTree(revCliRes.getResponse().getContentAsString()).get("estado").asText());

        // 12. Técnico califica al cliente y verifica saldo acreditado en billetera (150 - 12% = 132.0)
        mockMvc.perform(post("/api/contratos/" + solicitudId + "/resena-tecnico")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "rating", 5,
                                "comment", "Cliente muy amable y puntual."
                        ))))
                .andExpect(status().isOk());

        MvcResult walletRes = mockMvc.perform(get("/api/billetera/mis-movimientos")
                        .header("Authorization", "Bearer " + tecToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode walletJson = objectMapper.readTree(walletRes.getResponse().getContentAsString());
        assertEquals(132.0, walletJson.get("balance").asDouble(), 0.01);
        assertEquals(1, walletJson.get("transactions").size());

        // 13. Verificar detalle final persistido en BD
        MvcResult finalDetRes = mockMvc.perform(get("/api/contratos/" + solicitudId + "/detalle")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode finalDet = objectMapper.readTree(finalDetRes.getResponse().getContentAsString());
        assertEquals("CALIFICADA", finalDet.get("contrato").get("estado").asText());
        assertEquals(2, finalDet.get("ofertas").size());
        assertEquals(1, finalDet.get("materiales").size());
        assertEquals(2, finalDet.get("resenas").size());
        assertTrue(finalDet.get("checklist").get(0).get("done").asBoolean());
    }

    @Test
    @DisplayName("Seguridad y autorización estricta (RBAC + anti-IDOR): bloquea accesos cruzados entre roles y perfiles ajenos")
    void testAutorizacionEstrictaPorRolYPropiedad() throws Exception {
        Especialidad esp = especialidadRepository.findAll().stream().findFirst()
                .orElseGet(() -> especialidadRepository.save(Especialidad.builder()
                        .nombre("Electricidad").descripcion("Instalaciones eléctricas").build()));

        // Registrar Técnico A y Técnico B (quedan pendientes hasta aprobación del Admin)
        JsonNode tecAJson = registrarTecnicoPendiente(Map.ofEntries(
                Map.entry("username", "authz.tec.a"),
                Map.entry("password", "pass1234"),
                Map.entry("rol", "TECNICO"),
                Map.entry("especialidadId", esp.getId()),
                Map.entry("nombre", "TecA"),
                Map.entry("apellido", "Uno"),
                Map.entry("dni", "79000001"),
                Map.entry("email", "teca@servicehub.pe"),
                Map.entry("telefono", "+51 981000001"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("privacyAccepted", true)
        ));
        long tecAId = tecAJson.get("tecnicoId").asLong();

        JsonNode tecBJson = registrarTecnicoPendiente(Map.ofEntries(
                Map.entry("username", "authz.tec.b"),
                Map.entry("password", "pass1234"),
                Map.entry("rol", "TECNICO"),
                Map.entry("especialidadId", esp.getId()),
                Map.entry("nombre", "TecB"),
                Map.entry("apellido", "Dos"),
                Map.entry("dni", "79000002"),
                Map.entry("email", "tecb@servicehub.pe"),
                Map.entry("telefono", "+51 981000002"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("privacyAccepted", true)
        ));
        long tecBId = tecBJson.get("tecnicoId").asLong();

        verificarContactoOtp("authz.tec.a");
        verificarContactoOtp("authz.tec.b");

        String adminToken = loginToken("admin", "admin123");
        mockMvc.perform(patch("/api/tecnicos/" + tecAId + "/aprobar")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/tecnicos/" + tecBId + "/aprobar")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        String tecAToken = loginToken("authz.tec.a", "pass1234");

        // Registrar Cliente A y Cliente B
        JsonNode cliAJson = registrar(Map.ofEntries(
                Map.entry("username", "authz.cli.a"),
                Map.entry("password", "pass1234"),
                Map.entry("rol", "CLIENTE"),
                Map.entry("nombre", "CliA"),
                Map.entry("apellido", "Uno"),
                Map.entry("dni", "79000003"),
                Map.entry("email", "clia@servicehub.pe"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("privacyAccepted", true)
        ));
        String cliAToken = cliAJson.get("token").asText();

        JsonNode cliBJson = registrar(Map.ofEntries(
                Map.entry("username", "authz.cli.b"),
                Map.entry("password", "pass1234"),
                Map.entry("rol", "CLIENTE"),
                Map.entry("nombre", "CliB"),
                Map.entry("apellido", "Dos"),
                Map.entry("dni", "79000004"),
                Map.entry("email", "clib@servicehub.pe"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("privacyAccepted", true)
        ));
        long cliBId = cliBJson.get("clienteId").asLong();

        // 1. Cliente A NO puede acceder a endpoints de técnico, admin ni perfil de Cliente B
        mockMvc.perform(get("/api/tecnicos/mi-perfil").header("Authorization", "Bearer " + cliAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/billetera/mis-movimientos").header("Authorization", "Bearer " + cliAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/solicitudes").header("Authorization", "Bearer " + cliAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/clientes/" + cliBId).header("Authorization", "Bearer " + cliAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + cliAToken))
                .andExpect(status().isForbidden());

        // 2. Técnico A SÍ puede ver su propio perfil, pero NO modificar al Técnico B ni listar clientes
        mockMvc.perform(get("/api/tecnicos/mi-perfil").header("Authorization", "Bearer " + tecAToken))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/tecnicos/" + tecBId + "/disponibilidad")
                        .header("Authorization", "Bearer " + tecAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/clientes").header("Authorization", "Bearer " + tecAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/clientes/" + cliBId).header("Authorization", "Bearer " + tecAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/clientes/favoritos/" + tecBId).header("Authorization", "Bearer " + tecAToken))
                .andExpect(status().isForbidden());
    }

    private JsonNode registrar(Map<String, Object> payload) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private JsonNode registrarTecnicoPendiente(Map<String, Object> payload) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isAccepted())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private void verificarContactoOtp(String username) throws Exception {
        for (String canal : List.of("EMAIL", "TELEFONO")) {
            MvcResult otpRes = mockMvc.perform(post("/api/auth/verificacion/enviar")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "canal", canal,
                                    "username", username))))
                    .andExpect(status().isOk())
                    .andReturn();
            String otpCode = objectMapper.readTree(otpRes.getResponse().getContentAsString())
                    .get("sandboxCode").asText();
            mockMvc.perform(post("/api/auth/verificacion/confirmar")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "canal", canal,
                                    "username", username,
                                    "codigo", otpCode))))
                    .andExpect(status().isOk());
        }
    }

    private String loginToken(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private String registrarYExtraer(Map<String, Object> payload, String field) throws Exception {
        return registrar(payload).get(field).asText();
    }
}
