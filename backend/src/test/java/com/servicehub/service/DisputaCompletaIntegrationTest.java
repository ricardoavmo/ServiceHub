package com.servicehub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Pruebas integrales del flujo de disputas:
 * plazo máximo (48 h), congelamiento del escrow en ABIERTA/EN_REVISION, evidencias privadas,
 * chat de solo texto, resolución PARCIAL / FAVOR_CLIENTE / FAVOR_TECNICO y métricas por técnico.
 */
@SpringBootTest
@AutoConfigureMockMvc
class DisputaCompletaIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private DisputaService disputaService;
    @Autowired private PagoEscrowService pagoEscrowService;
    @Autowired private SolicitudRepository solicitudRepository;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private EspecialidadRepository especialidadRepository;
    @Autowired private DistritoRepository distritoRepository;
    @Autowired private TransaccionBilleteraRepository billeteraRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private String login(String user, String pass) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", user, "password", pass))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private SolicitudServicio crearSolicitudPagada(double monto, LocalDateTime fechaCompletada) {
        Cliente cli = usuarioRepository.findByUsername("cliente").orElseThrow().getCliente();
        Tecnico tec = usuarioRepository.findByUsername("tecnico").orElseThrow().getTecnico();
        Especialidad esp = especialidadRepository.findAll().get(0);
        Distrito dist = distritoRepository.findAll().get(0);

        SolicitudServicio s = solicitudRepository.save(SolicitudServicio.builder()
                .titulo("Reparación de bomba de agua")
                .descripcion("Fuga en válvula de presión")
                .direccionServicio("Av. Pardo 550, Miraflores")
                .latitudServicio(-12.119)
                .longitudServicio(-77.031)
                .distrito(dist)
                .prioridad(Prioridad.ALTA)
                .estado(EstadoSolicitud.COMPLETADA)
                .fechaCompletada(fechaCompletada)
                .cliente(cli)
                .tecnicoAsignado(tec)
                .especialidadRequerida(esp)
                .codigo("SH-DSP-" + System.nanoTime())
                .presupuestoPropuesto(monto)
                .montoAcordado(monto)
                .fechaSolicitud(LocalDateTime.now())
                .build());

        pagoEscrowService.pagarConEscrow(
                s.getId(), "Yape", "tok_test_dsp_" + s.getId(), "idem-dsp-" + s.getId(), "cliente@servicehub.pe", "cliente");
        return solicitudRepository.findById(s.getId()).orElseThrow();
    }

    private byte[] createSimpleJpeg() throws Exception {
        BufferedImage img = new BufferedImage(120, 80, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.BLUE);
        g.fillRect(0, 0, 120, 80);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        return out.toByteArray();
    }

    @Test
    @DisplayName("Disputas: plazo vencido rechazado, congelamiento escrow, evidencias privadas, chat y resolución parcial")
    void testCicloCompletoDisputaYResolucionParcial() throws Exception {
        String clienteToken = login("cliente", "cliente123");
        String tecnicoToken = login("tecnico", "tecnico123");
        String adminToken = login("admin", "admin123");

        // 1. Servicio completado hace 72 h (> 48 h plazo máximo) -> rechaza apertura
        SolicitudServicio vencida = crearSolicitudPagada(100.0, LocalDateTime.now().minusHours(72));
        assertThrows(IllegalArgumentException.class, () -> disputaService.abrirDisputa(
                vencida.getId(), "Trabajo defectuoso", "Pasó el plazo", null, "cliente", LocalDateTime.now()));

        // 2. Servicio completado hace 4 h -> cliente abre disputa
        SolicitudServicio sol = crearSolicitudPagada(200.0, LocalDateTime.now().minusHours(4));
        long techId = sol.getTecnicoAsignado().getId();
        long txBefore = billeteraRepository.findByTecnicoIdOrderByIdDesc(techId).size();

        MvcResult openRes = mockMvc.perform(post("/api/disputas")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "solicitudId", sol.getId(),
                                "reason", "Fuga persiste tras reparación",
                                "statement", "La válvula sigue goteando 2 horas después"))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode openJson = objectMapper.readTree(openRes.getResponse().getContentAsString());
        long disputaId = openJson.get("id").asLong();
        assertEquals("ABIERTA", openJson.get("status").asText());

        // 3. Liberación de escrow debe estar CONGELADA mientras esté ABIERTA
        assertThrows(IllegalStateException.class, () -> pagoEscrowService.liberarFondos(sol.getId(), "cliente"));

        // 4. Ambas partes suben evidencias privadas (con foto JPG real guardada en private/disputas/)
        MockMultipartFile fotoCliente = new MockMultipartFile("archivo", "fuga.jpg", "image/jpeg", createSimpleJpeg());
        mockMvc.perform(multipart("/api/disputas/" + disputaId + "/evidencias")
                        .file(fotoCliente)
                        .param("texto", "Foto de la fuga actual")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isCreated());

        MockMultipartFile fotoTecnico = new MockMultipartFile("archivo", "instalacion.jpg", "image/jpeg", createSimpleJpeg());
        MvcResult evTecRes = mockMvc.perform(multipart("/api/disputas/" + disputaId + "/evidencias")
                        .file(fotoTecnico)
                        .param("texto", "Foto al terminar sin fugas")
                        .header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode evJson = objectMapper.readTree(evTecRes.getResponse().getContentAsString());
        assertTrue(evJson.get("evidencias").size() >= 3);
        assertTrue(evJson.get("evidencias").get(evJson.get("evidencias").size() - 1).get("presignedUrl").asText()
                .startsWith("/api/archivos/privados?"));

        // 5. Admin pasa a EN_REVISION -> escrow SIGUE congelado
        mockMvc.perform(patch("/api/disputas/" + disputaId + "/en-revision")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("nota", "Revisando evidencias de ambas partes"))))
                .andExpect(status().isOk());
        assertThrows(IllegalStateException.class, () -> pagoEscrowService.liberarFondos(sol.getId(), "SCHEDULER_ESCROW"));

        // 6. Chat de disputa de solo texto (cliente, técnico y admin)
        mockMvc.perform(post("/api/disputas/" + disputaId + "/mensajes")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("mensaje", "Proponemos resolución parcial 40/60"))))
                .andExpect(status().isCreated());

        // 7. Admin resuelve PARCIAL (40% cliente = S/ 80 reembolsados; 60% técnico = S/ 120 bruto liberado)
        MvcResult resolveRes = mockMvc.perform(patch("/api/disputas/" + disputaId + "/resolver")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "resultado", "PARCIAL",
                                "refundPercent", 40,
                                "nota", "Acuerdo justo 40% cliente / 60% técnico"))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode resJson = objectMapper.readTree(resolveRes.getResponse().getContentAsString());
        assertEquals("RESUELTA", resJson.get("status").asText());
        assertEquals("PARCIAL", resJson.get("resultadoResolucion").asText());
        assertEquals(80.0, resJson.get("montoReembolsoCliente").asDouble(), 0.01);
        assertEquals(120.0, resJson.get("montoLiberadoTecnico").asDouble(), 0.01);
        assertTrue(resJson.get("timeline").size() >= 4);
        assertTrue(resJson.get("mensajes").size() >= 1);

        // Verificar que la billetera del técnico recibió el ingreso por el remanente (S/ 120 bruto - 12% = S/ 105.60 neto)
        var txs = billeteraRepository.findByTecnicoIdOrderByIdDesc(techId);
        assertEquals(txBefore + 1, txs.size());
        assertEquals(120.0, txs.get(0).getGrossAmount(), 0.01);

        // 8. Métricas de disputas por técnico en panel admin
        MvcResult metricsRes = mockMvc.perform(get("/api/disputas/admin/metricas-tecnicos")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode metricsJson = objectMapper.readTree(metricsRes.getResponse().getContentAsString());
        assertTrue(metricsJson.isArray() && metricsJson.size() >= 1);
        assertTrue(metricsJson.get(0).get("totalDisputas").asInt() >= 1);
    }

    @Test
    @DisplayName("Resolución FAVOR_CLIENTE reembolsa 100% y FAVOR_TECNICO libera 100% al técnico")
    void testResolucionFavorClienteYFavorTecnico() {
        SolicitudServicio sCli = crearSolicitudPagada(150.0, LocalDateTime.now().minusHours(2));
        Map<String, Object> d1 = disputaService.abrirDisputa(sCli.getId(), "No solucionado", "Sin mejora", null, "cliente", LocalDateTime.now());
        long d1Id = ((Number) d1.get("id")).longValue();
        disputaService.resolverDisputa(d1Id, "FAVOR_CLIENTE", null, "Evidencia confirma incumplimiento", "admin");
        assertEquals(EstadoPago.REEMBOLSADO, solicitudRepository.findById(sCli.getId()).orElseThrow().getPago().getEstadoPago());

        SolicitudServicio sTec = crearSolicitudPagada(150.0, LocalDateTime.now().minusHours(2));
        Map<String, Object> d2 = disputaService.abrirDisputa(sTec.getId(), "Reclamo infundado", "Prueba", null, "cliente", LocalDateTime.now());
        long d2Id = ((Number) d2.get("id")).longValue();
        disputaService.resolverDisputa(d2Id, "FAVOR_TECNICO", null, "Trabajo ejecutado correctamente", "admin");
        assertEquals(EstadoPago.LIBERADO, solicitudRepository.findById(sTec.getId()).orElseThrow().getPago().getEstadoPago());
    }
}
