package com.servicehub;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class IdiomaPerfilIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("El usuario registra idioma por defecto 'es', puede cambiarlo a 'en' y persiste en /api/auth/me y /api/auth/login")
    void preferredLanguagePersistsInUserProfile() throws Exception {
        Map<String, Object> registerPayload = Map.ofEntries(
                Map.entry("username", "lang.cliente"),
                Map.entry("password", "ClaveSegura123!"),
                Map.entry("rol", "CLIENTE"),
                Map.entry("nombre", "Lucia"),
                Map.entry("apellido", "Paredes"),
                Map.entry("dni", "76541298"),
                Map.entry("email", "lucia.lang@servicehub.pe"),
                Map.entry("telefono", "+51 987111222"),
                Map.entry("direccion", "Av. Arequipa 1200"),
                Map.entry("distrito", "Miraflores"),
                Map.entry("privacyAccepted", true),
                Map.entry("privacyPolicyVersion", "2026.1")
        );

        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(registerPayload)))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode regJson = objectMapper.readTree(regRes.getResponse().getContentAsString());
        assertEquals("es", regJson.get("preferredLanguage").asText());
        String token = regJson.get("token").asText();

        // Sin token devuelve 401
        mockMvc.perform(patch("/api/auth/idioma")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLanguage\":\"en\"}"))
                .andExpect(status().isUnauthorized());

        // Idioma inválido devuelve 400
        mockMvc.perform(patch("/api/auth/idioma")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLanguage\":\"fr\"}"))
                .andExpect(status().isBadRequest());

        // Cambio válido a inglés ('en')
        MvcResult patchRes = mockMvc.perform(patch("/api/auth/idioma")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLanguage\":\"en\"}"))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals("en", objectMapper.readTree(patchRes.getResponse().getContentAsString())
                .get("preferredLanguage").asText());

        // Verificar persistencia en GET /api/auth/me
        MvcResult meRes = mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals("en", objectMapper.readTree(meRes.getResponse().getContentAsString())
                .get("preferredLanguage").asText());

        // Verificar persistencia al volver a iniciar sesión
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"lang.cliente\",\"password\":\"ClaveSegura123!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals("en", objectMapper.readTree(loginRes.getResponse().getContentAsString())
                .get("preferredLanguage").asText());
    }
}
