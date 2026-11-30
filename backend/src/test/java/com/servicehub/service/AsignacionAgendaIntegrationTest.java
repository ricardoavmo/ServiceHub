package com.servicehub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
class AsignacionAgendaIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AsignacionInteligenteService asignacionService;

    @Autowired
    private AgendaTecnicoService agendaService;

    @Autowired
    private EspecialidadRepository especialidadRepo;

    @Autowired
    private DistritoRepository distritoRepo;

    @Autowired
    private TecnicoRepository tecnicoRepo;

    @Autowired
    private UsuarioRepository usuarioRepo;

    @Autowired
    private SolicitudRepository solicitudRepo;

    @Autowired
    private OfertaBroadcastTecnicoRepository broadcastRepo;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setupClocks() {
        asignacionService.setClock(Clock.systemDefaultZone());
        agendaService.setClock(Clock.systemDefaultZone());
    }

    @AfterEach
    void restoreClocks() {
        asignacionService.setClock(Clock.systemDefaultZone());
        agendaService.setClock(Clock.systemDefaultZone());
    }

    @Test
    @DisplayName("Solicitud abierta multi-técnico: puntaje, carrera @Version (un único ganador), ampliación de radio (@Scheduled) y negociación exclusiva con el ganador")
    void openRequestBroadcastOptimisticRaceRadiusExpansionAndWinnerNegotiation() throws Exception {
        String cliToken = loginToken("cliente", "cliente123");

        Especialidad espEspecial = especialidadRepo.findByNombre("Climatización Inteligente")
                .orElseGet(() -> especialidadRepo.save(Especialidad.builder()
                        .nombre("Climatización Inteligente")
                        .descripcion("Aire acondicionado e HVAC")
                        .build()));
        Distrito dist = distritoRepo.findByNombreIgnoreCase("Miraflores")
                .orElseGet(() -> distritoRepo.findAll().get(0));

        // Técnico A: muy cercano (~0.1 km) y alta calificación
        String userA = crearTecnicoAutenticado("tec_open_a", "71001101", espEspecial, dist, -12.1185, -77.0285, 4.95);
        String tokenA = loginToken(userA, "Pass1234!");

        // Técnico B: cercano (~0.5 km) y calificación 4.7
        String userB = crearTecnicoAutenticado("tec_open_b", "71001102", espEspecial, dist, -12.1220, -77.0310, 4.70);
        String tokenB = loginToken(userB, "Pass1234!");

        // Técnico C: a ~12 km (fuera del radio inicial de 8 km, dentro del radio ampliado de 20 km)
        String userC = crearTecnicoAutenticado("tec_open_c", "71001103", espEspecial, dist, -12.2250, -77.0150, 4.85);
        String tokenC = loginToken(userC, "Pass1234!");

        LocalDate slotCarrera = proximoDiaLaborable(LocalDate.now().plusDays(3));

        // 1. Crear solicitud abierta #1 (sin tecnicoId) -> difunde oleada 1 a A y B (no a C por estar a > 8 km)
        long solAbiertaId = crearSolicitudAbierta(cliToken, espEspecial.getId(), dist.getNombre(), slotCarrera.toString(), "10:00", 130.0);

        JsonNode ranking1 = obtenerJson(cliToken, "/api/solicitudes/" + solAbiertaId + "/ranking-asignacion");
        assertEquals(2, ranking1.size(), "En oleada 1 (radio 8 km) solo deben recibir invitación los 2 técnicos cercanos");
        assertTrue(ranking1.get(0).get("puntaje").asDouble() >= ranking1.get(1).get("puntaje").asDouble(),
                "El ranking debe venir ordenado por mayor puntaje");

        // Antes de que alguien gane la solicitud abierta, nadie puede iniciar contraoferta de precio -> 409
        mockMvc.perform(post("/api/contratos/" + solAbiertaId + "/contraoferta")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 150.0, "comment", "Intento prematuro"))))
                .andExpect(status().isConflict());

        // 2. Carrera concurrente real (@Version): Técnico A y Técnico B aceptan al mismo tiempo -> un único ganador (200) y el otro 409
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);

        Callable<Integer> claimA = () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            return mockMvc.perform(post("/api/solicitudes/" + solAbiertaId + "/aceptar-abierta")
                            .header("Authorization", "Bearer " + tokenA))
                    .andReturn().getResponse().getStatus();
        };
        Callable<Integer> claimB = () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            return mockMvc.perform(post("/api/solicitudes/" + solAbiertaId + "/aceptar-abierta")
                            .header("Authorization", "Bearer " + tokenB))
                    .andReturn().getResponse().getStatus();
        };

        List<Future<Integer>> futures = new ArrayList<>();
        futures.add(pool.submit(claimA));
        futures.add(pool.submit(claimB));
        assertTrue(ready.await(5, TimeUnit.SECONDS));
        start.countDown();

        int sA = futures.get(0).get(10, TimeUnit.SECONDS);
        int sB = futures.get(1).get(10, TimeUnit.SECONDS);
        pool.shutdownNow();

        assertTrue((sA == 200 && sB == 409) || (sA == 409 && sB == 200),
                "Exactamente un técnico debe ganar la solicitud abierta (200) y el otro recibir 409, obtuvo: " + sA + " y " + sB);

        String winnerToken = (sA == 200) ? tokenA : tokenB;
        String loserToken = (sA == 200) ? tokenB : tokenA;

        // El perdedor no puede negociar precio en la solicitud adjudicada -> 403 Forbidden
        mockMvc.perform(post("/api/contratos/" + solAbiertaId + "/contraoferta")
                        .header("Authorization", "Bearer " + loserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 140.0, "comment", "Perdedor intenta"))))
                .andExpect(status().isForbidden());

        // El ganador sí inicia negociación de precio (Tarea 2) y el cliente confirma -> ASIGNADA
        mockMvc.perform(post("/api/contratos/" + solAbiertaId + "/contraoferta")
                        .header("Authorization", "Bearer " + winnerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("amount", 145.0, "comment", "Cotización del técnico ganador"))))
                .andExpect(status().isOk());

        long ofertaGanadorId = obtenerJson(cliToken, "/api/contratos/" + solAbiertaId + "/negociacion")
                .path("ofertaVigente").path("id").asLong();

        mockMvc.perform(put("/api/contratos/" + solAbiertaId + "/aceptar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ofertaId", ofertaGanadorId))))
                .andExpect(status().isOk());

        assertEquals(EstadoSolicitud.ASIGNADA, solicitudRepo.findById(solAbiertaId).orElseThrow().getEstado());

        // 3. Prueba de ampliación automática de radio (@Scheduled):
        // Bloqueamos a A y B el día siguiente para que oleada 1 quede vacía en 8 km y al vencer (6 min) amplíe a 20 km llegando a C
        LocalDate slotExpansion = proximoDiaLaborable(slotCarrera.plusDays(2));
        crearBloqueo(tokenA, slotExpansion + "T08:00:00", slotExpansion + "T18:00:00", "Descanso A");
        crearBloqueo(tokenB, slotExpansion + "T08:00:00", slotExpansion + "T18:00:00", "Descanso B");

        ZoneId zone = ZoneId.systemDefault();
        java.time.Instant t0 = java.time.Instant.now();
        asignacionService.setClock(Clock.fixed(t0, zone));

        long solExpId = crearSolicitudAbierta(cliToken, espEspecial.getId(), dist.getNombre(), slotExpansion.toString(), "11:00", 120.0);
        assertEquals(0, broadcastRepo.findBySolicitudIdOrderByPuntajeDesc(solExpId).size(),
                "En radio inicial 8 km no hay disponibles porque A y B tienen bloqueo y C está a 12 km");

        // Avanzar reloj 6 minutos (> broadcastTimeoutMinutes = 5) y correr @Scheduled
        asignacionService.setClock(Clock.fixed(t0.plus(Duration.ofMinutes(6)), zone));
        int expandidas = asignacionService.procesarVencimientosBroadcast();
        assertTrue(expandidas >= 1);

        JsonNode invC = obtenerJson(tokenC, "/api/solicitudes/abiertas-invitadas");
        assertTrue(invC.isArray() && invC.size() >= 1,
                "Al ampliar el radio a 20 km, el técnico C (~12 km) debe recibir la invitación");
    }

    @Test
    @DisplayName("Agenda semanal, bloqueos, solapamiento con tiempo de traslado, reprogramación bilateral y recordatorios 24h/1h")
    void weeklyScheduleTravelTimeOverlapBilateralRescheduleAndReminders() throws Exception {
        String cliToken = loginToken("cliente", "cliente123");

        Especialidad esp = especialidadRepo.findByNombre("Gasfitería")
                .orElseGet(() -> especialidadRepo.findAll().get(0));
        Distrito dist = distritoRepo.findByNombreIgnoreCase("Miraflores")
                .orElseGet(() -> distritoRepo.findAll().get(0));

        String userPro = crearTecnicoAutenticado("tec_agenda_pro", "72002201", esp, dist, -12.1181, -77.0334, 4.9);
        String proToken = loginToken(userPro, "Pass1234!");
        long proId = obtenerJson(proToken, "/api/tecnicos/mi-perfil").get("id").asLong();

        // 1. Configurar disponibilidad semanal Lunes..Sábado 08:00-18:00 y Domingo inactivo
        List<Map<String, Object>> dispPayload = new ArrayList<>();
        for (int dia = 1; dia <= 7; dia++) {
            dispPayload.add(Map.of(
                    "diaSemana", dia,
                    "horaInicio", "08:00",
                    "horaFin", "18:00",
                    "activo", dia <= 6
            ));
        }
        mockMvc.perform(put("/api/agenda/mi-disponibilidad")
                        .header("Authorization", "Bearer " + proToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dispPayload)))
                .andExpect(status().isOk());

        LocalDate diaLaboral = proximoDiaLaborable(LocalDate.now().plusDays(4));

        // Intentar solicitar fuera del horario semanal (19:00 > 18:00) -> 409 Conflict
        mockMvc.perform(post("/api/solicitudes")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(crearBodyDirecto(
                                esp.getId(), proId, dist.getNombre(), diaLaboral.toString(), "19:00", -12.1200, -77.0300, 100.0))))
                .andExpect(status().isConflict());

        // 2. Confirmar primera cita a las 10:00 (duración estimada 90 min -> 10:00 a 11:30)
        MvcResult sol1Res = mockMvc.perform(post("/api/solicitudes")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(crearBodyDirecto(
                                esp.getId(), proId, dist.getNombre(), diaLaboral.toString(), "10:00", -12.1200, -77.0300, 110.0))))
                .andExpect(status().isCreated())
                .andReturn();
        long sol1Id = objectMapper.readTree(sol1Res.getResponse().getContentAsString()).get("id").asLong();
        long oferta1Id = obtenerJson(proToken, "/api/contratos/" + sol1Id + "/negociacion")
                .path("ofertaVigente").path("id").asLong();

        mockMvc.perform(put("/api/contratos/" + sol1Id + "/aceptar")
                        .header("Authorization", "Bearer " + proToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("ofertaId", oferta1Id))))
                .andExpect(status().isOk());

        // 3. Intentar segunda cita a las 11:45 en otro punto a ~10 km -> solapa considerando tiempo de traslado (>= 38 min) -> 409 Conflict
        mockMvc.perform(post("/api/solicitudes")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(crearBodyDirecto(
                                esp.getId(), proId, dist.getNombre(), diaLaboral.toString(), "11:45", -12.2050, -77.0150, 120.0))))
                .andExpect(status().isConflict());

        // 4. Reprogramación bilateral en sol1:
        // Cliente propone mover a las 14:30 -> 200 OK
        MvcResult propRes = mockMvc.perform(post("/api/contratos/" + sol1Id + "/reprogramar")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "nuevaFecha", diaLaboral.toString(),
                                "nuevaHora", "14:30",
                                "motivo", "Reunión de trabajo por la mañana"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long propId = objectMapper.readTree(propRes.getResponse().getContentAsString()).get("id").asLong();

        // Cliente intenta aceptar su propia propuesta de reprogramación -> 409 Conflict
        mockMvc.perform(put("/api/contratos/" + sol1Id + "/reprogramar/" + propId + "/responder")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("aceptar", true))))
                .andExpect(status().isConflict());

        // Técnico confirma la reprogramación -> 200 OK y actualiza horaProgramada a 14:30
        mockMvc.perform(put("/api/contratos/" + sol1Id + "/reprogramar/" + propId + "/responder")
                        .header("Authorization", "Bearer " + proToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("aceptar", true, "motivo", "Horario confirmado"))))
                .andExpect(status().isOk());

        SolicitudServicio solReprog = solicitudRepo.findById(sol1Id).orElseThrow();
        assertEquals("14:30", solReprog.getHoraProgramada());

        // 5. Recordatorios automáticos (@Scheduled) 24 h y 1 h antes de la cita reprogramada (diaLaboral 14:30)
        ZoneId zone = ZoneId.systemDefault();
        LocalDateTime citaFinal = LocalDateTime.of(diaLaboral, LocalTime.of(14, 30));

        agendaService.setClock(Clock.fixed(citaFinal.minusHours(20).atZone(zone).toInstant(), zone));
        int env24 = agendaService.enviarRecordatoriosAutomaticos();
        assertTrue(env24 >= 1);
        assertTrue(solicitudRepo.findById(sol1Id).orElseThrow().isReminder24hSent());

        agendaService.setClock(Clock.fixed(citaFinal.minusMinutes(45).atZone(zone).toInstant(), zone));
        int env1 = agendaService.enviarRecordatoriosAutomaticos();
        assertTrue(env1 >= 1);
        assertTrue(solicitudRepo.findById(sol1Id).orElseThrow().isReminder1hSent());
    }

    private LocalDate proximoDiaLaborable(LocalDate base) {
        LocalDate d = base;
        while (d.getDayOfWeek() == DayOfWeek.SUNDAY) {
            d = d.plusDays(1);
        }
        return d;
    }

    private void crearBloqueo(String proToken, String inicio, String fin, String motivo) throws Exception {
        mockMvc.perform(post("/api/agenda/bloqueos")
                        .header("Authorization", "Bearer " + proToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fechaInicio", inicio,
                                "fechaFin", fin,
                                "motivo", motivo
                        ))))
                .andExpect(status().isOk());
    }

    private String crearTecnicoAutenticado(
            String username,
            String dni,
            Especialidad esp,
            Distrito dist,
            double lat,
            double lng,
            double rating) {
        return usuarioRepo.findByUsername(username).map(Usuario::getUsername).orElseGet(() -> {
            Tecnico t = Tecnico.builder()
                    .nombre("Pro " + username)
                    .apellido("Test")
                    .dni(dni)
                    .email(username + "@servicehub.test")
                    .telefono("999" + dni.substring(2))
                    .especialidad(esp)
                    .distrito(dist)
                    .distritosCobertura(Set.of(dist))
                    .latitud(lat)
                    .longitud(lng)
                    .calificacion(rating)
                    .serviciosCompletados(25)
                    .verificadoPorHub(true)
                    .emailVerified(true)
                    .phoneVerified(true)
                    .availableNow(true)
                    .accountStatus("activo")
                    .estado(EstadoTecnico.DISPONIBLE)
                    .build();
            t.setVerificacion(TecnicoVerificacion.builder()
                    .tecnico(t)
                    .approvalStatus("aprobado")
                    .dniVerified(true)
                    .build());
            Tecnico savedTec = tecnicoRepo.save(t);

            usuarioRepo.save(Usuario.builder()
                    .username(username)
                    .password(passwordEncoder.encode("Pass1234!"))
                    .rol(Rol.TECNICO)
                    .tecnico(savedTec)
                    .activo(true)
                    .build());
            return username;
        });
    }

    private long crearSolicitudAbierta(
            String cliToken,
            Long espId,
            String distrito,
            String fecha,
            String hora,
            double presupuesto) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("titulo", "Instalación climatización multi-técnico");
        body.put("descripcion", "Se requiere técnico disponible cercano para revisión e instalación completa.");
        body.put("direccionServicio", "Av. Larco 345, " + distrito);
        body.put("latitudServicio", -12.1181);
        body.put("longitudServicio", -77.0282);
        body.put("distrito", distrito);
        body.put("prioridad", "ALTA");
        body.put("especialidadRequeridaId", espId);
        body.put("fechaProgramada", fecha);
        body.put("horaProgramada", hora);
        body.put("presupuestoPropuesto", presupuesto);

        MvcResult res = mockMvc.perform(post("/api/solicitudes")
                        .header("Authorization", "Bearer " + cliToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private Map<String, Object> crearBodyDirecto(
            Long espId,
            Long proId,
            String distrito,
            String fecha,
            String hora,
            double lat,
            double lng,
            double presupuesto) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("titulo", "Servicio programado prueba agenda");
        body.put("descripcion", "Mantenimiento integral de tuberías con validación de agenda y traslado.");
        body.put("direccionServicio", "Calle Schell 200, " + distrito);
        body.put("latitudServicio", lat);
        body.put("longitudServicio", lng);
        body.put("distrito", distrito);
        body.put("prioridad", "MEDIA");
        body.put("especialidadRequeridaId", espId);
        body.put("tecnicoId", proId);
        body.put("fechaProgramada", fecha);
        body.put("horaProgramada", hora);
        body.put("presupuestoPropuesto", presupuesto);
        return body;
    }

    private JsonNode obtenerJson(String token, String path) throws Exception {
        MvcResult res = mockMvc.perform(get(path)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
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
