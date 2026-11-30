package com.servicehub.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.service.PagoEscrowService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class PagoEscrowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SolicitudRepository solicitudRepository;

    @Autowired
    private PagoServicioRepository pagoRepository;

    @Autowired
    private ClienteRepository clienteRepository;

    @Autowired
    private TecnicoRepository tecnicoRepository;

    @Autowired
    private EspecialidadRepository especialidadRepository;

    @Autowired
    private TransaccionBilleteraRepository billeteraRepository;

    @Autowired
    private PagoEscrowService pagoEscrowService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private String loginToken(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private SolicitudServicio crearSolicitudCompletada(double monto) {
        Cliente cli = clienteRepository.findByDni("88776655").orElseThrow();
        Tecnico tec = tecnicoRepository.findByDni("10203040").orElseThrow();
        Especialidad esp = especialidadRepository.findAll().get(0);

        SolicitudServicio sol = SolicitudServicio.builder()
                .codigo("SH-ESC-" + System.nanoTime() % 100000)
                .titulo("Servicio de prueba escrow")
                .descripcion("Descripción de servicio para prueba de escrow y pagos reales")
                .direccionServicio("Av. Larco 345, Miraflores")
                .latitudServicio(-12.1211)
                .longitudServicio(-77.0293)
                .prioridad(Prioridad.MEDIA)
                .estado(EstadoSolicitud.COMPLETADA)
                .cliente(cli)
                .tecnicoAsignado(tec)
                .especialidadRequerida(esp)
                .presupuestoPropuesto(monto)
                .montoAcordado(monto)
                .build();
        sol.setPago(PagoServicio.builder().solicitud(sol).tasaComision(12.0).build());
        return solicitudRepository.save(sol);
    }

    @Test
    @DisplayName("Escrow: pago fallido rechazado, doble envío idempotente y billetera solo sube al liberar")
    void testPagoFallidoDobleEnvioYLiberacion() throws Exception {
        SolicitudServicio sol = crearSolicitudCompletada(200.0);
        String cliToken = loginToken("cliente", "cliente123");
        int txCountBefore = billeteraRepository.findByTecnicoIdOrderByIdDesc(sol.getTecnicoAsignado().getId()).size();

        // 1. Pago fallido (token rechazado) -> 409 Conflict, estadoPago=FALLIDO
        mockMvc.perform(put("/api/contratos/" + sol.getId() + "/pagar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "paymentMethod", "Tarjeta",
                                "paymentToken", "tok_fail_insufficient",
                                "idempotencyKey", "idem-fail-" + sol.getId()
                        ))))
                .andExpect(status().isConflict());

        assertEquals(EstadoPago.FALLIDO, pagoRepository.findById(sol.getId()).orElseThrow().getEstadoPago());

        // 2. Pago exitoso con idempotencyKey -> AUTORIZADO, fondos retenidos, billetera sin cambios
        String idemKey = "idem-ok-" + sol.getId();
        MvcResult firstPay = mockMvc.perform(put("/api/contratos/" + sol.getId() + "/pagar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "paymentMethod", "Tarjeta",
                                "paymentToken", "tok_test_visa_4242",
                                "idempotencyKey", idemKey
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode firstJson = objectMapper.readTree(firstPay.getResponse().getContentAsString());
        assertEquals("AUTORIZADO", firstJson.get("estadoPago").asText());
        assertEquals(200.0, firstJson.get("montoRetenido").asDouble(), 0.01);

        // 3. Doble envío con el mismo idempotencyKey -> mismo recibo, sin cobro doble
        MvcResult secondPay = mockMvc.perform(put("/api/contratos/" + sol.getId() + "/pagar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "paymentMethod", "Tarjeta",
                                "paymentToken", "tok_test_visa_4242",
                                "idempotencyKey", idemKey
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals(
                firstJson.get("numeroRecibo").asText(),
                objectMapper.readTree(secondPay.getResponse().getContentAsString()).get("numeroRecibo").asText());

        // Billetera aún NO recibió el ingreso
        assertEquals(txCountBefore,
                billeteraRepository.findByTecnicoIdOrderByIdDesc(sol.getTecnicoAsignado().getId()).size());

        // 4. Liberar fondos -> recién ahora se crea 1 movimiento neto (200 - 12% = 176.0)
        mockMvc.perform(put("/api/contratos/" + sol.getId() + "/confirmar-liberacion")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk());

        // Doble liberación es idempotente
        mockMvc.perform(put("/api/contratos/" + sol.getId() + "/confirmar-liberacion")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isOk());

        var txListAfter = billeteraRepository.findByTecnicoIdOrderByIdDesc(sol.getTecnicoAsignado().getId());
        assertEquals(txCountBefore + 1, txListAfter.size());
        assertEquals(176.0, txListAfter.get(0).getNetAmount(), 0.01);
    }

    @Test
    @DisplayName("Webhook asíncrono Yape: valida firma HMAC, confirma pago e ignora eventos duplicados")
    void testWebhookYapeIdempotenteYFirma() throws Exception {
        SolicitudServicio sol = crearSolicitudCompletada(100.0);
        String cliToken = loginToken("cliente", "cliente123");

        mockMvc.perform(put("/api/contratos/" + sol.getId() + "/pagar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "paymentMethod", "Yape / Plin",
                                "paymentToken", "yape_async_999",
                                "idempotencyKey", "idem-yape-" + sol.getId()
                        ))))
                .andExpect(status().isOk());

        PagoServicio pg = pagoRepository.findById(sol.getId()).orElseThrow();
        assertEquals(EstadoPago.PENDIENTE, pg.getEstadoPago());
        String chargeId = pg.getIdTransaccionExterna();
        assertNotNull(chargeId);

        String webhookBody = objectMapper.writeValueAsString(Map.of(
                "id", "evt_yape_" + sol.getId(),
                "type", "charge.succeeded",
                "data", Map.of("id", chargeId)
        ));

        // Firma inválida -> 401
        mockMvc.perform(post("/api/pagos/webhook")
                        .header("X-Culqi-Signature", "firma_falsa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookBody))
                .andExpect(status().isUnauthorized());

        // Firma válida -> confirma pago a AUTORIZADO
        String validSig = CulqiPaymentGateway.computeHmacSha256Hex(webhookBody, "dev-culqi-webhook-secret");
        MvcResult firstWh = mockMvc.perform(post("/api/pagos/webhook")
                        .header("X-Culqi-Signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookBody))
                .andExpect(status().isOk())
                .andReturn();
        assertFalse(objectMapper.readTree(firstWh.getResponse().getContentAsString()).get("duplicate").asBoolean());
        assertEquals(EstadoPago.AUTORIZADO, pagoRepository.findById(sol.getId()).orElseThrow().getEstadoPago());

        // Webhook duplicado -> duplicate: true sin efectos secundarios
        MvcResult dupWh = mockMvc.perform(post("/api/pagos/webhook")
                        .header("X-Culqi-Signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookBody))
                .andExpect(status().isOk())
                .andReturn();
        assertTrue(objectMapper.readTree(dupWh.getResponse().getContentAsString()).get("duplicate").asBoolean());
    }

    @Test
    @DisplayName("Reembolso parcial por ADMIN y liberación automática por vencimiento de horas sin disputa")
    void testReembolsoParcialYAutoLiberacion() throws Exception {
        SolicitudServicio sol = crearSolicitudCompletada(100.0);
        String cliToken = loginToken("cliente", "cliente123");
        String adminToken = loginToken("admin", "admin123");

        mockMvc.perform(put("/api/contratos/" + sol.getId() + "/pagar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "paymentMethod", "Tarjeta",
                                "paymentToken", "tok_test_refund_01",
                                "idempotencyKey", "idem-ref-" + sol.getId()
                        ))))
                .andExpect(status().isOk());

        // Cliente no puede reembolsar (403)
        mockMvc.perform(post("/api/pagos/" + sol.getId() + "/reembolsar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 40.0, "reason", "Intento cliente"))))
                .andExpect(status().isForbidden());

        // Admin ejecuta reembolso parcial de S/ 40 -> quedan S/ 60 retenidos
        MvcResult refRes = mockMvc.perform(post("/api/pagos/" + sol.getId() + "/reembolsar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 40.0, "reason", "Ajuste acordado"))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode refJson = objectMapper.readTree(refRes.getResponse().getContentAsString());
        assertEquals("REEMBOLSO_PARCIAL", refJson.get("estadoPago").asText());
        assertEquals(60.0, refJson.get("montoRetenido").asDouble(), 0.01);
        assertEquals(40.0, refJson.get("montoReembolsado").asDouble(), 0.01);

        // Probar liberación automática por scheduler en otra solicitud vencida (> 48 h)
        SolicitudServicio solAuto = crearSolicitudCompletada(50.0);
        mockMvc.perform(put("/api/contratos/" + solAuto.getId() + "/pagar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "paymentMethod", "Tarjeta",
                                "paymentToken", "tok_test_auto_01",
                                "idempotencyKey", "idem-auto-" + solAuto.getId()
                        ))))
                .andExpect(status().isOk());

        PagoServicio pgAuto = pagoRepository.findById(solAuto.getId()).orElseThrow();
        pgAuto.setFechaPago(LocalDateTime.now().minusHours(72));
        pagoRepository.save(pgAuto);

        int released = pagoEscrowService.liberarFondosVencidosAutomaticamente();
        assertTrue(released >= 1);
        assertEquals(EstadoPago.LIBERADO, pagoRepository.findById(solAuto.getId()).orElseThrow().getEstadoPago());
    }
}
