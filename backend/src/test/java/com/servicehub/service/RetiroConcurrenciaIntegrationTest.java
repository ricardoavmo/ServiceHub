package com.servicehub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.servicehub.model.CuentaBancariaTecnico;
import com.servicehub.model.Tecnico;
import com.servicehub.model.TransaccionBilletera;
import com.servicehub.repository.CuentaBancariaTecnicoRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.TransaccionBilleteraRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.Map;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class RetiroConcurrenciaIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private RetiroBilleteraService retiroService;

    @Autowired
    private TecnicoRepository tecnicoRepository;

    @Autowired
    private TransaccionBilleteraRepository billeteraRepository;

    @Autowired
    private CuentaBancariaTecnicoRepository cuentaRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private String loginToken(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    @Test
    @DisplayName("Cuenta bancaria cifrada AES-GCM, validación de DNI y concurrencia: dos retiros simultáneos, solo uno prospera")
    void testCuentaCifradaYConcurrenciaDosRetirosSimultaneos() throws Exception {
        Tecnico tec = tecnicoRepository.findByDni("10203040").orElseThrow();

        // Limpiar movimientos previos del técnico semilla y acreditar exactamente S/ 100.00
        billeteraRepository.deleteAll(billeteraRepository.findByTecnicoIdOrderByIdDesc(tec.getId()));
        billeteraRepository.save(TransaccionBilletera.builder()
                .tecnico(tec)
                .type("ingreso")
                .description("Saldo inicial prueba concurrencia")
                .grossAmount(100.0)
                .commissionAmount(0.0)
                .netAmount(100.0)
                .date(LocalDate.now().toString())
                .status("completado")
                .build());

        String tecToken = loginToken("tecnico", "tecnico123");
        String adminToken = loginToken("admin", "admin123");

        // 1. DNI del titular distinto al del técnico -> 400 Bad Request
        mockMvc.perform(post("/api/billetera/cuentas")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "banco", "BCP",
                                "tipoCuenta", "CCI",
                                "numeroCuenta", "00219100123456789012",
                                "titular", "Carlos Soto",
                                "documentoTitular", "99999999"
                        ))))
                .andExpect(status().isBadRequest());

        // 2. Registrar cuenta válida -> cifrada en BD (AES-GCM), solo expone últimos 4 dígitos
        String rawCci = "00219100123456789012";
        MvcResult accRes = mockMvc.perform(post("/api/billetera/cuentas")
                        .header("Authorization", "Bearer " + tecToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "banco", "BCP",
                                "tipoCuenta", "CCI",
                                "numeroCuenta", rawCci,
                                "titular", "Carlos Soto",
                                "documentoTitular", "10203040"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode accJson = objectMapper.readTree(accRes.getResponse().getContentAsString());
        long cuentaId = accJson.get("id").asLong();
        assertEquals("9012", accJson.get("ultimosCuatro").asText());
        assertFalse(accRes.getResponse().getContentAsString().contains(rawCci));

        CuentaBancariaTecnico stored = cuentaRepository.findById(cuentaId).orElseThrow();
        assertNotEquals(rawCci, stored.getNumeroCifrado());
        assertFalse(stored.getNumeroCifrado().contains("9012"));

        // 3. Dos retiros simultáneos de S/ 80.00 cada uno (total S/ 160 > S/ 100): solo UNO debe prosperar
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger(0);
        AtomicInteger failed = new AtomicInteger(0);
        ConcurrentLinkedQueue<Long> createdIds = new ConcurrentLinkedQueue<>();

        Callable<Void> task = () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            try {
                Map<String, Object> r = retiroService.solicitarRetiro(tec.getId(), 80.0, cuentaId, null, "tecnico");
                succeeded.incrementAndGet();
                createdIds.add(((Number) r.get("id")).longValue());
            } catch (Exception ex) {
                failed.incrementAndGet();
            }
            return null;
        };

        Future<Void> f1 = pool.submit(task);
        Future<Void> f2 = pool.submit(task);
        assertTrue(ready.await(5, TimeUnit.SECONDS));
        start.countDown();
        f1.get(10, TimeUnit.SECONDS);
        f2.get(10, TimeUnit.SECONDS);
        pool.shutdown();

        assertEquals(1, succeeded.get(), "Exactamente uno de los dos retiros concurrentes debe prosperar");
        assertEquals(1, failed.get(), "El segundo retiro concurrente debe fallar por saldo insuficiente");

        // Verificar 3 saldos: disponible=20, enRetiro=80
        Map<String, Object> resumen = retiroService.obtenerResumenBilletera(tec.getId());
        assertEquals(20.0, ((Number) resumen.get("disponible")).doubleValue(), 0.01);
        assertEquals(80.0, ((Number) resumen.get("enRetiro")).doubleValue(), 0.01);

        // 4. Admin aprueba -> exporta CSV -> marca como pagado
        Long retiroId = createdIds.poll();
        assertNotNull(retiroId);

        mockMvc.perform(patch("/api/admin/retiros/" + retiroId + "/aprobar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("notaAdmin", "Verificado OK"))))
                .andExpect(status().isOk());

        MvcResult csvRes = mockMvc.perform(get("/api/admin/retiros/export-csv")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String csv = csvRes.getResponse().getContentAsString();
        assertTrue(csv.contains(rawCci), "El CSV administrativo para transferencia masiva debe contener la cuenta descifrada");
        assertTrue(csv.contains("80.00"));

        mockMvc.perform(patch("/api/admin/retiros/" + retiroId + "/pagar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("numeroOperacion", "OP-BCP-884422"))))
                .andExpect(status().isOk());

        // 5. Probar rechazo de un retiro de S/ 20 -> devuelve saldo disponible a S/ 20
        Map<String, Object> segundoRetiro = retiroService.solicitarRetiro(tec.getId(), 20.0, cuentaId, null, "tecnico");
        long retiroRechazarId = ((Number) segundoRetiro.get("id")).longValue();
        assertEquals(0.0, ((Number) retiroService.obtenerResumenBilletera(tec.getId()).get("disponible")).doubleValue(), 0.01);

        mockMvc.perform(patch("/api/admin/retiros/" + retiroRechazarId + "/rechazar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("notaAdmin", "Cuenta observada"))))
                .andExpect(status().isOk());

        assertEquals(20.0, ((Number) retiroService.obtenerResumenBilletera(tec.getId()).get("disponible")).doubleValue(), 0.01);
    }
}
