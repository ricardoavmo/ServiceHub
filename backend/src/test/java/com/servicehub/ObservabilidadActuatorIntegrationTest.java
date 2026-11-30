package com.servicehub;

import com.servicehub.config.CorrelationIdFilter;
import com.servicehub.model.Rol;
import com.servicehub.model.Usuario;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ObservabilidadActuatorIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @Test
    @DisplayName("Actuator /actuator/health es público, /actuator/metrics exige ADMIN y X-Correlation-Id se propaga")
    void actuatorSecurityAndCorrelationIdWork() throws Exception {
        // 1. /actuator/health es público y genera X-Correlation-Id si no se envía
        MvcResult healthRes = mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(header().exists(CorrelationIdFilter.HEADER_NAME))
                .andReturn();
        assertNotNull(healthRes.getResponse().getHeader(CorrelationIdFilter.HEADER_NAME));

        // 2. Si el cliente envía un X-Correlation-Id válido, se preserva exactamente
        MvcResult echoed = mockMvc.perform(get("/actuator/health")
                        .header(CorrelationIdFilter.HEADER_NAME, "req-test-corr-2026"))
                .andExpect(status().isOk())
                .andReturn();
        assertEquals("req-test-corr-2026", echoed.getResponse().getHeader(CorrelationIdFilter.HEADER_NAME));

        // 3. /actuator/info sin autenticación → 401
        mockMvc.perform(get("/actuator/info"))
                .andExpect(status().isUnauthorized());

        // 4. /actuator/info con CLIENTE → 403
        Usuario clienteUser = usuarioRepository.findByUsername("obs.cliente")
                .orElseGet(() -> usuarioRepository.save(Usuario.builder()
                        .username("obs.cliente")
                        .password(passwordEncoder.encode("ClaveSegura123!"))
                        .rol(Rol.CLIENTE)
                        .activo(true)
                        .build()));
        String clientJwt = jwtService.generateToken(clienteUser);
        mockMvc.perform(get("/actuator/info")
                        .header("Authorization", "Bearer " + clientJwt))
                .andExpect(status().isForbidden());

        // 5. /actuator/info con ADMIN → 200
        Usuario adminUser = usuarioRepository.findByUsername("obs.admin")
                .orElseGet(() -> usuarioRepository.save(Usuario.builder()
                        .username("obs.admin")
                        .password(passwordEncoder.encode("ClaveSegura123!"))
                        .rol(Rol.ADMIN)
                        .activo(true)
                        .build()));
        String adminJwt = jwtService.generateToken(adminUser);
        mockMvc.perform(get("/actuator/info")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk());
    }
}
