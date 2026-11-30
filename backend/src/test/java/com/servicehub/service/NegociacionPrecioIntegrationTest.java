package com.servicehub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoOferta;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.OfertaNegociacion;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.OfertaNegociacionRepository;
import com.servicehub.repository.SolicitudRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class NegociacionPrecioIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private NegociacionPrecioService negociacionService;

    @Autowired
    private EspecialidadRepository especialidadRepository;

    @Autowired
    private SolicitudRepository solicitudRepository;

    @Autowired
    private OfertaNegociacionRepository ofertaRepository;

    @Autowired
    private com.servicehub.repository.TecnicoRepository tecnicoRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void resetClock() {
        negociacionService.setClock(Clock.systemDefaultZone());
        tecnicoRepository.findAll().forEach(t -> {
            if (t.getEstado() == com.servicehub.model.EstadoTecnico.OCUPADO) {
                t.setEstado(com.servicehub.model.EstadoTecnico.DISPONIBLE);
                t.setAvailableNow(true);
                tecnicoRepository.save(t);
            }
        });
    }

    @AfterEach
    void cleanupClock() {
        negociacionService.setClock(Clock.systemDefaultZone());
        tecnicoRepository.findAll().forEach(t -> {
            if (t.getEstado() == com.servicehub.model.EstadoTecnico.OCUPADO) {
                t.setEstado(com.servicehub.model.EstadoTecnico.DISPONIBLE);
                t.setAvailableNow(true);
                tecnicoRepository.save(t);
            }
        });
    }

    @Test
    @DisplayName("Reglas completas de negociación: auto-aceptación 409, ofertaId obsoleto 409, turnos, límite de rondas, anti-suplantación y monto inmutable")
    void fullNegotiationRulesTurnsLimitsAndAntiSpoofing() throws Exception {
        String cliToken = loginToken("cliente", "cliente123");
        String tecToken = loginToken("tecnico", "tecnico123");
        String adminToken = loginToken("admin", "admin123");

        Especialidad esp = especialidadRepository.findByNombre("INFORMATICA")
                .orElseGet(() -> especialidadRepository.findAll().get(0));
        long tecnicoId = obtenerTecnicoSemillaId(tecToken);

        // 1. Solicitud SIN presupuesto inicial -> no hay oferta pendiente -> aceptar devuelve 409
        long solSinOfertaId = crearSolicitud(cliToken, esp.getId(), tecnicoId, null);
        mockMvc.perform(put("/api/contratos/" + solSinOfertaId + "/aceptar")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict());

        // 2. Solicitud CON presupuesto inicial S/ 100 -> crea oferta ronda 0 del cliente
        long solId = crearSolicitud(cliToken, esp.getId(), tecnicoId, 100.0);
        JsonNode neg0 = obtenerNegociacion(cliToken, solId);
        long ofertaInicialId = neg0.path("ofertaVigente").path("id").asLong();
        assertEquals("profesional", neg0.path("turnoDe").asText());

        // Cliente intenta aceptar su propia oferta inicial -> 409
        mockMvc.perform(put("/api/contratos/" + solId + "/aceptar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ofertaId", ofertaInicialId))))
                .andExpect(status().isConflict());

        // Admin intenta aceptar por las partes -> 409
        mockMvc.perform(put("/api/contratos/" + solId + "/aceptar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ofertaId", ofertaInicialId))))
                .andExpect(status().isConflict());

        // Cliente intenta enviar otra oferta seguida fuera de turno -> 409
        mockMvc.perform(post("/api/contratos/" + solId + "/contraoferta")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 110.0, "comment", "Doble turno"))))
                .andExpect(status().isConflict());

        // Técnico envía contraoferta #1 intentando suplantar byRole="cliente" y byName="Falso" -> se ignora y usa token
        mockMvc.perform(post("/api/contratos/" + solId + "/contraoferta")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "byRole", "cliente",
                                "byName", "Impostor Falso",
                                "amount", 140.0,
                                "comment", "Contraoferta 1 técnico"
                        ))))
                .andExpect(status().isOk());

        JsonNode neg1 = obtenerNegociacion(cliToken, solId);
        long ofertaTec1Id = neg1.path("ofertaVigente").path("id").asLong();
        assertEquals("profesional", neg1.path("ofertaVigente").path("byRole").asText());
        assertNotEquals("Impostor Falso", neg1.path("ofertaVigente").path("byName").asText());
        assertEquals(1, neg1.path("rondasUsadasProfesional").asInt());
        assertEquals("cliente", neg1.path("turnoDe").asText());

        // Técnico intenta enviar dos contraofertas seguidas -> 409
        mockMvc.perform(post("/api/contratos/" + solId + "/contraoferta")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 150.0, "comment", "Repetida"))))
                .andExpect(status().isConflict());

        // Técnico intenta aceptar su propia contraoferta -> 409
        mockMvc.perform(put("/api/contratos/" + solId + "/aceptar")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ofertaId", ofertaTec1Id))))
                .andExpect(status().isConflict());

        // Cliente intenta aceptar con ofertaId desactualizado (ofertaInicialId reemplazada) -> 409 y sigue en NEGOCIACION
        mockMvc.perform(put("/api/contratos/" + solId + "/aceptar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ofertaId", ofertaInicialId))))
                .andExpect(status().isConflict());
        assertEquals(EstadoSolicitud.NEGOCIACION, solicitudRepository.findById(solId).orElseThrow().getEstado());

        // Completar las rondas restantes hasta agotar el límite por defecto (max = 3 por parte):
        // Cliente #1 (S/ 115) -> Técnico #2 (S/ 135) -> Cliente #2 (S/ 120) -> Técnico #3 (S/ 130) -> Cliente #3 (S/ 125)
        enviarContraofertaOk(cliToken, solId, 115.0, "Cliente 1/3");
        enviarContraofertaOk(tecToken, solId, 135.0, "Técnico 2/3");
        enviarContraofertaOk(cliToken, solId, 120.0, "Cliente 2/3");
        enviarContraofertaOk(tecToken, solId, 130.0, "Técnico 3/3");
        enviarContraofertaOk(cliToken, solId, 125.0, "Cliente 3/3");

        JsonNode negMax = obtenerNegociacion(tecToken, solId);
        assertEquals(3, negMax.path("rondasUsadasProfesional").asInt());
        assertEquals(0, negMax.path("rondasRestantesProfesional").asInt());
        assertEquals(3, negMax.path("rondasUsadasCliente").asInt());
        assertEquals(0, negMax.path("rondasRestantesCliente").asInt());
        long ofertaClienteFinalId = negMax.path("ofertaVigente").path("id").asLong();

        // Contraoferta N+1 (4.ª del técnico) -> 409 Conflict
        mockMvc.perform(post("/api/contratos/" + solId + "/contraoferta")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 128.0, "comment", "Técnico 4/3 ilegal"))))
                .andExpect(status().isConflict());

        // Técnico acepta la oferta vigente de S/ 125 enviando montoAcordado adulterado (S/ 9999) -> se ignora, queda S/ 125.00
        MvcResult acceptRes = mockMvc.perform(put("/api/contratos/" + solId + "/aceptar")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "ofertaId", ofertaClienteFinalId,
                                "montoAcordado", 9999.0
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode acceptedContract = objectMapper.readTree(acceptRes.getResponse().getContentAsString());
        assertEquals("ASIGNADA", acceptedContract.get("estado").asText());
        assertEquals(125.0, acceptedContract.get("montoAcordado").asDouble(), 0.001);
    }

    @Test
    @DisplayName("Vencimiento automático (@Scheduled -> EXPIRADA y vuelve a SOLICITADA) y rechazo con cierre sin penalidad")
    void offerExpirationAndRejectCloseWithoutPenalty() throws Exception {
        Instant t0 = Instant.now();
        java.time.ZoneId zone = java.time.ZoneId.systemDefault();
        negociacionService.setClock(Clock.fixed(t0, zone));

        String cliToken = loginToken("cliente", "cliente123");
        String tecToken = loginToken("tecnico", "tecnico123");
        Especialidad esp = especialidadRepository.findByNombre("INFORMATICA")
                .orElseGet(() -> especialidadRepository.findAll().get(0));
        long tecnicoId = obtenerTecnicoSemillaId(tecToken);

        long solId = crearSolicitud(cliToken, esp.getId(), tecnicoId, 90.0);
        enviarContraofertaOk(tecToken, solId, 130.0, "Oferta con vencimiento");
        assertEquals(EstadoSolicitud.NEGOCIACION, solicitudRepository.findById(solId).orElseThrow().getEstado());

        // Avanzar reloj 65 minutos (> vigencia por defecto 60 min) y ejecutar tarea programada
        negociacionService.setClock(Clock.fixed(t0.plus(Duration.ofMinutes(65)), zone));
        int expiradas = negociacionService.procesarVencimientos();
        assertTrue(expiradas >= 1);

        assertEquals(EstadoSolicitud.SOLICITADA, solicitudRepository.findById(solId).orElseThrow().getEstado());
        List<OfertaNegociacion> historial = ofertaRepository.findBySolicitudIdOrderByIdAsc(solId);
        assertEquals(EstadoOferta.EXPIRADA, historial.get(historial.size() - 1).getEstado());

        // Reanudar con nueva oferta y luego rechazar y cerrar -> CANCELADA sin penalidad
        enviarContraofertaOk(cliToken, solId, 105.0, "Última oferta antes de rechazar");
        MvcResult rejRes = mockMvc.perform(put("/api/contratos/" + solId + "/rechazar")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("motivo", "No llegamos a un acuerdo en costos"))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode rejJson = objectMapper.readTree(rejRes.getResponse().getContentAsString());
        assertEquals("CANCELADA", rejJson.get("estado").asText());
        var closedSol = solicitudRepository.findById(solId).orElseThrow();
        assertEquals(0.0, closedSol.getCancelPenaltyAmount(), 0.001);
    }

    @Test
    @DisplayName("Concurrencia real: aceptar y contraofertar al mismo tiempo -> un único ganador (200) y el otro recibe 409")
    void concurrentAcceptAndCounterOfferProducesSingleConsistentWinner() throws Exception {
        String cliToken = loginToken("cliente", "cliente123");
        String tecToken = loginToken("tecnico", "tecnico123");
        Especialidad esp = especialidadRepository.findByNombre("INFORMATICA")
                .orElseGet(() -> especialidadRepository.findAll().get(0));
        long tecnicoId = obtenerTecnicoSemillaId(tecToken);

        long solId = crearSolicitud(cliToken, esp.getId(), tecnicoId, 100.0);
        enviarContraofertaOk(tecToken, solId, 145.0, "Oferta para prueba concurrente");
        long ofertaVigenteId = obtenerNegociacion(cliToken, solId).path("ofertaVigente").path("id").asLong();

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);

        Callable<Integer> acceptTask = () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            return mockMvc.perform(put("/api/contratos/" + solId + "/aceptar")
                            .header("Authorization", "Bearer " + cliToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("ofertaId", ofertaVigenteId))))
                    .andReturn().getResponse().getStatus();
        };

        Callable<Integer> counterTask = () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            return mockMvc.perform(post("/api/contratos/" + solId + "/contraoferta")
                            .header("Authorization", "Bearer " + cliToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("amount", 120.0, "comment", "Simultánea"))))
                    .andReturn().getResponse().getStatus();
        };

        List<Future<Integer>> futures = new ArrayList<>();
        futures.add(pool.submit(acceptTask));
        futures.add(pool.submit(counterTask));

        assertTrue(ready.await(5, TimeUnit.SECONDS));
        start.countDown();

        int s1 = futures.get(0).get(10, TimeUnit.SECONDS);
        int s2 = futures.get(1).get(10, TimeUnit.SECONDS);
        pool.shutdownNow();

        assertTrue((s1 == 200 && s2 == 409) || (s1 == 409 && s2 == 200),
                "Exactamente una operación debe triunfar (200) y la otra fallar con 409, pero se obtuvo: " + s1 + " y " + s2);
    }

    private void enviarContraofertaOk(String token, long solId, double amount, String comment) throws Exception {
        mockMvc.perform(post("/api/contratos/" + solId + "/contraoferta")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", amount, "comment", comment))))
                .andExpect(status().isOk());
    }

    private JsonNode obtenerNegociacion(String token, long solId) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/contratos/" + solId + "/negociacion")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private static final java.util.concurrent.atomic.AtomicInteger DAY_SEQ = new java.util.concurrent.atomic.AtomicInteger(2);

    private long crearSolicitud(String cliToken, Long espId, long tecnicoId, Double presupuesto) throws Exception {
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("titulo", "Servicio prueba negociación");
        body.put("descripcion", "Instalación y revisión completa de red estructurada en domicilio.");
        body.put("direccionServicio", "Av. Las Camelias 450, Lima");
        body.put("latitudServicio", -12.1181);
        body.put("longitudServicio", -77.0282);
        body.put("distrito", "Lima");
        body.put("prioridad", "MEDIA");
        body.put("especialidadRequeridaId", espId);
        body.put("tecnicoId", tecnicoId);
        body.put("fechaProgramada", LocalDate.now().plusDays(DAY_SEQ.getAndIncrement()).toString());
        body.put("horaProgramada", "11:00");
        if (presupuesto != null) {
            body.put("presupuestoPropuesto", presupuesto);
        }

        MvcResult res = mockMvc.perform(post("/api/solicitudes")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long obtenerTecnicoSemillaId(String tecToken) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/tecnicos/mi-perfil")
                        .header("Authorization", "Bearer " + tecToken))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private String loginToken(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }
}
