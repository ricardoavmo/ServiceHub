package com.servicehub.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AdminMetricasIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("Dashboard de métricas JPQL/SQL optimizadas, RBAC, exportes Excel (Apache POI) / PDF (OpenPDF) y listados paginados")
    void adminDashboardAggregationsExportsAndPaginatedLists() throws Exception {
        String adminToken = loginToken("admin", "admin123");
        String cliToken = loginToken("cliente", "cliente123");

        // 1. Cliente no puede acceder a métricas administrativas -> 403 Forbidden
        mockMvc.perform(get("/api/admin/metricas/dashboard")
                        .header("Authorization", "Bearer " + cliToken))
                .andExpect(status().isForbidden());

        // 2. Admin consulta dashboard con filtro por rango de fechas
        String desde = LocalDate.now().minusDays(60).toString();
        String hasta = LocalDate.now().plusDays(1).toString();

        MvcResult dashRes = mockMvc.perform(get("/api/admin/metricas/dashboard")
                        .param("desde", desde)
                        .param("hasta", hasta)
                        .param("agrupacion", "MES")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode dash = objectMapper.readTree(dashRes.getResponse().getContentAsString());
        assertTrue(dash.has("ingresosPorPeriodo"));
        assertTrue(dash.has("contratosPorEstado"));
        assertTrue(dash.has("demandaPorDistrito"));
        assertTrue(dash.has("demandaPorEspecialidad"));
        assertTrue(dash.has("tiempoMedioAceptacionMinutos"));
        assertTrue(dash.has("tiempoMedioLlegadaMinutos"));
        assertTrue(dash.has("tasaCancelacionPct"));
        assertTrue(dash.has("tasaDisputaPct"));
        assertTrue(dash.has("rankingTecnicos"));
        assertTrue(dash.path("negociacion").has("promedioRondasHastaCerrar"));
        assertTrue(dash.path("negociacion").has("tasaRechazadasOVencidasPct"));
        assertTrue(dash.has("heatmapZonas"));

        // 3. Exportar reportes a Excel (.xlsx con Apache POI) y verificar que sea un libro XLSX válido
        for (String tipo : new String[]{"resumen", "ingresos", "demanda", "ranking", "negociaciones", "contratos"}) {
            MvcResult xlsxRes = mockMvc.perform(get("/api/admin/metricas/export/excel")
                            .param("tipo", tipo)
                            .param("desde", desde)
                            .param("hasta", hasta)
                            .header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isOk())
                    .andReturn();
            byte[] xlsxBytes = xlsxRes.getResponse().getContentAsByteArray();
            assertTrue(xlsxBytes.length > 200, "El archivo Excel para " + tipo + " no debe estar vacío");
            try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(xlsxBytes))) {
                assertTrue(wb.getNumberOfSheets() >= 1);
            }
        }

        // 4. Exportar reporte a PDF (OpenPDF) y verificar cabecera %PDF-
        MvcResult pdfRes = mockMvc.perform(get("/api/admin/metricas/export/pdf")
                        .param("tipo", "negociaciones")
                        .param("desde", desde)
                        .param("hasta", hasta)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        byte[] pdfBytes = pdfRes.getResponse().getContentAsByteArray();
        assertTrue(pdfBytes.length > 200);
        String header = new String(pdfBytes, 0, 5, StandardCharsets.US_ASCII);
        assertEquals("%PDF-", header);

        // 5. Verificar paginación y filtros en usuarios, contratos, retiros y auditoría
        for (String endpoint : new String[]{
                "/api/admin/listados/usuarios?page=0&size=5&rol=TODOS&estado=ACTIVO",
                "/api/admin/listados/contratos?page=0&size=5&estado=TODOS",
                "/api/admin/listados/retiros?page=0&size=5&estado=TODOS",
                "/api/admin/listados/auditoria?page=0&size=5"
        }) {
            MvcResult pageRes = mockMvc.perform(get(endpoint)
                            .header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode pageJson = objectMapper.readTree(pageRes.getResponse().getContentAsString());
            assertTrue(pageJson.path("content").isArray(), "Debe retornar content paginado en " + endpoint);
            assertEquals(0, pageJson.path("page").asInt());
            assertEquals(5, pageJson.path("size").asInt());
            assertTrue(pageJson.has("totalElements"));
            assertTrue(pageJson.has("totalPages"));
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
}
