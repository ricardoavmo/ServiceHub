package com.servicehub.service.notification;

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
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ExternalNotificationIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private PreferenciaNotificacionRepository preferenciaRepository;
    @Autowired private NotificacionEntregaRepository entregaRepository;
    @Autowired private WebPushSubscriptionRepository subscriptionRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private String login(String user, String pass) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", user, "password", pass))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    @Test
    @DisplayName("Notificaciones externas: reintentos, aislamiento de fallos, preferencias y plantillas en español")
    void testRetriesFaultIsolationPreferencesAndTemplates() {
        Usuario cliente = usuarioRepository.findByUsername("cliente").orElseThrow();

        // Canal simulado que falla 2 veces y logra enviar al 3er intento
        AtomicInteger flakyCounter = new AtomicInteger(0);
        NotificationChannel flakyEmail = new NotificationChannel() {
            @Override public CanalNotificacion getChannel() { return CanalNotificacion.EMAIL; }
            @Override public boolean isEnabled() { return true; }
            @Override public void send(NotificationPayload payload) {
                if (flakyCounter.incrementAndGet() < 3) {
                    throw new RuntimeException("SMTP temporalmente caído");
                }
            }
        };

        // Canal simulado que falla siempre -> NO debe romper el flujo principal
        NotificationChannel brokenWhatsapp = new NotificationChannel() {
            @Override public CanalNotificacion getChannel() { return CanalNotificacion.WHATSAPP; }
            @Override public boolean isEnabled() { return true; }
            @Override public void send(NotificationPayload payload) {
                throw new RuntimeException("WhatsApp timeout");
            }
        };

        // Canal WebPush desactivado por preferencia del usuario para TECNICO_LLEGO
        AtomicInteger pushCalls = new AtomicInteger(0);
        NotificationChannel mockPush = new NotificationChannel() {
            @Override public CanalNotificacion getChannel() { return CanalNotificacion.WEB_PUSH; }
            @Override public boolean isEnabled() { return true; }
            @Override public void send(NotificationPayload payload) {
                pushCalls.incrementAndGet();
            }
        };

        ExternalNotificationService service = new ExternalNotificationService(
                List.of(flakyEmail, brokenWhatsapp, mockPush),
                preferenciaRepository,
                entregaRepository,
                subscriptionRepository,
                usuarioRepository);
        ReflectionTestUtils.setField(service, "maxRetries", 3);
        ReflectionTestUtils.setField(service, "retryBackoffMs", 1L);

        // Desactivar WEB_PUSH para TECNICO_LLEGO
        service.actualizarPreferencias(cliente, List.of(
                new ExternalNotificationService.PreferenciaInput(CanalNotificacion.WEB_PUSH, TipoEventoNotificacion.TECNICO_LLEGO, false)));

        List<NotificacionEntrega> entregas = assertDoesNotThrow(() -> service.dispatchToUser(
                cliente,
                TipoEventoNotificacion.TECNICO_LLEGO,
                Map.of("codigo", "SH-2026-8899", "codigoVerificacion", "4821"),
                false));

        assertEquals(3, entregas.size());

        NotificacionEntrega emailRes = entregas.stream()
                .filter(e -> e.getCanal() == CanalNotificacion.EMAIL).findFirst().orElseThrow();
        assertEquals("ENVIADO", emailRes.getEstado());
        assertEquals(3, emailRes.getIntentos());

        NotificacionEntrega waRes = entregas.stream()
                .filter(e -> e.getCanal() == CanalNotificacion.WHATSAPP).findFirst().orElseThrow();
        assertEquals("FALLIDO", waRes.getEstado());
        assertEquals(3, waRes.getIntentos());
        assertTrue(waRes.getErrorDetalle().contains("WhatsApp timeout"));

        NotificacionEntrega pushRes = entregas.stream()
                .filter(e -> e.getCanal() == CanalNotificacion.WEB_PUSH).findFirst().orElseThrow();
        assertEquals("OMITIDO", pushRes.getEstado());
        assertEquals(0, pushCalls.get());

        // Verificar plantilla en español con código de verificación y sin datos sensibles
        NotificationTemplates.RenderedTemplate tpl = NotificationTemplates.render(
                TipoEventoNotificacion.TECNICO_LLEGO,
                Map.of("codigo", "SH-2026-8899", "codigoVerificacion", "4821"));
        assertTrue(tpl.body().contains("4821"));
        assertFalse(tpl.body().toLowerCase().contains("password"));
    }

    @Test
    @DisplayName("API preferencias y suscripción Web Push funcionan para usuario autenticado")
    void testPreferencesAndPushSubscriptionApi() throws Exception {
        String token = login("tecnico", "tecnico123");

        MvcResult getRes = mockMvc.perform(get("/api/notificaciones/preferencias")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(getRes.getResponse().getContentAsString());
        assertTrue(json.get("preferencias").isArray());
        assertTrue(json.get("preferencias").size() >= 30);

        mockMvc.perform(put("/api/notificaciones/preferencias")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(List.of(Map.of(
                                "canal", "WHATSAPP",
                                "tipoEvento", "SOLICITUD_NUEVA",
                                "habilitado", false)))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/notificaciones/push-subscription")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "endpoint", "https://fcm.googleapis.com/fcm/send/test-sub-1",
                                "p256dh", "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
                                "authSecret", "tBHItJI5svbpez7KI4CCXg"))))
                .andExpect(status().isCreated());
    }
}
