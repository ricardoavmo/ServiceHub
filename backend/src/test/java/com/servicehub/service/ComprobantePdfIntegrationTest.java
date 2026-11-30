package com.servicehub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Pruebas de integración para comprobantes PDF por servicio pagado,
 * factura de comisión al técnico, control de acceso (RBAC) y reporte mensual admin.
 */
@SpringBootTest
@AutoConfigureMockMvc
class ComprobantePdfIntegrationTest {

    @Autowired private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();
    @Autowired private SolicitudRepository solicitudRepository;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private EspecialidadRepository especialidadRepository;
    @Autowired private DistritoRepository distritoRepository;
    @Autowired private PagoEscrowService pagoEscrowService;
    @Autowired private ComprobanteServicioRepository comprobanteRepository;
    @Autowired private FacturaComisionRepository facturaComisionRepository;

    private String loginAndGetToken(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.get("token").asText();
    }

    @Test
    void testGenerarComprobantePdfFacturaComisionYRbacYReporteMensual() throws Exception {
        String clienteToken = loginAndGetToken("cliente", "cliente123");
        String tecnicoToken = loginAndGetToken("tecnico", "tecnico123");
        String adminToken = loginAndGetToken("admin", "admin123");

        Cliente cli = usuarioRepository.findByUsername("cliente").orElseThrow().getCliente();
        Tecnico tec = usuarioRepository.findByUsername("tecnico").orElseThrow().getTecnico();
        Especialidad esp = especialidadRepository.findAll().get(0);
        Distrito dist = distritoRepository.findAll().get(0);

        SolicitudServicio s = solicitudRepository.save(SolicitudServicio.builder()
                .titulo("Instalación de tablero eléctrico")
                .descripcion("Cambio de llave diferencial y pruebas de carga")
                .direccionServicio("Av. Benavides 1234, Miraflores")
                .latitudServicio(-12.125)
                .longitudServicio(-77.028)
                .distrito(dist)
                .prioridad(Prioridad.ALTA)
                .estado(EstadoSolicitud.COMPLETADA)
                .cliente(cli)
                .tecnicoAsignado(tec)
                .especialidadRequerida(esp)
                .codigo("SH-PDF-" + System.nanoTime())
                .presupuestoPropuesto(200.0)
                .montoAcordado(200.0)
                .fechaSolicitud(LocalDateTime.now())
                .build());

        // Pagar servicio con escrow
        pagoEscrowService.pagarConEscrow(
                s.getId(), "Yape", "tok_test_pdf", "idem-pdf-" + s.getId(), "cliente@servicehub.pe", "cliente");

        // 1. Cliente descarga comprobante PDF -> empieza con %PDF- y devuelve correlativo
        MvcResult pdfCliente = mockMvc.perform(get("/api/comprobantes/solicitud/" + s.getId() + "/pdf")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().exists("X-Comprobante-Numero"))
                .andReturn();

        byte[] pdfBytes = pdfCliente.getResponse().getContentAsByteArray();
        assertTrue(pdfBytes.length > 500, "El PDF debe tener contenido real");
        assertEquals("%PDF-", new String(pdfBytes, 0, 5, StandardCharsets.US_ASCII));
        String correlativo1 = pdfCliente.getResponse().getHeader("X-Comprobante-Numero");
        assertNotNull(correlativo1);
        assertTrue(correlativo1.startsWith("SH01-"));

        // 2. Técnico también puede descargar el mismo comprobante (idempotente, mismo correlativo)
        MvcResult pdfTecnico = mockMvc.perform(get("/api/comprobantes/solicitud/" + s.getId() + "/pdf")
                        .header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals(correlativo1, pdfTecnico.getResponse().getHeader("X-Comprobante-Numero"));
        assertTrue(comprobanteRepository.findBySolicitudId(s.getId()).isPresent());

        // 3. Técnico descarga su factura de comisión (FC01-...)
        MvcResult fcRes = mockMvc.perform(get("/api/comprobantes/comision/" + s.getId() + "/pdf")
                        .header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn();
        assertEquals("%PDF-", new String(fcRes.getResponse().getContentAsByteArray(), 0, 5, StandardCharsets.US_ASCII));
        String numFc = fcRes.getResponse().getHeader("X-Comprobante-Numero");
        assertNotNull(numFc);
        assertTrue(numFc.startsWith("FC01-"));
        assertTrue(facturaComisionRepository.findBySolicitudId(s.getId()).isPresent());

        // 4. Cliente NO puede descargar la factura de comisión del técnico (403)
        mockMvc.perform(get("/api/comprobantes/comision/" + s.getId() + "/pdf")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isForbidden());

        // 5. Admin descarga el reporte mensual CSV
        LocalDate hoy = LocalDate.now();
        MvcResult repRes = mockMvc.perform(get("/api/comprobantes/admin/reporte-mensual")
                        .param("year", String.valueOf(hoy.getYear()))
                        .param("month", String.valueOf(hoy.getMonthValue()))
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String csv = repRes.getResponse().getContentAsString();
        assertTrue(csv.contains(s.getCodigo()), "El reporte mensual debe incluir el servicio pagado");
        assertTrue(csv.contains("200.00"));
        assertTrue(csv.contains(correlativo1));
        assertTrue(csv.contains(numFc));
    }
}
