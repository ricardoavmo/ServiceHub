package com.servicehub.service;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Servicio de exportación ejecutiva a Excel (.xlsx vía Apache POI) y PDF (.pdf vía OpenPDF)
 * para todos los reportes analíticos y listados del panel administrativo (Tarea 4).
 */
@Service
@RequiredArgsConstructor
public class AdminReportExportService {

    private final AdminAnalyticsService analyticsService;

    public record ExportFile(String filename, byte[] bytes, String contentType) {
    }

    public ExportFile exportarExcel(String tipo, LocalDate desde, LocalDate hasta) {
        TabularReport tabla = construirTablaReporte(tipo, desde, hasta);
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet(limpiarNombreHoja(tabla.title()));

            org.apache.poi.ss.usermodel.Font titleFont = wb.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 13);
            CellStyle titleStyle = wb.createCellStyle();
            titleStyle.setFont(titleFont);

            org.apache.poi.ss.usermodel.Font headerFont = wb.createFont();
            headerFont.setBold(true);
            headerFont.setColor(IndexedColors.WHITE.getIndex());
            CellStyle headerStyle = wb.createCellStyle();
            headerStyle.setFont(headerFont);
            headerStyle.setFillForegroundColor(IndexedColors.ORANGE.getIndex());
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setBorderBottom(BorderStyle.THIN);

            Row r0 = sheet.createRow(0);
            Cell c0 = r0.createCell(0);
            c0.setCellValue("ServiceHub Perú · " + tabla.title());
            c0.setCellStyle(titleStyle);

            Row r1 = sheet.createRow(1);
            r1.createCell(0).setCellValue(tabla.subtitle());

            Row hRow = sheet.createRow(3);
            for (int i = 0; i < tabla.headers().size(); i++) {
                Cell hc = hRow.createCell(i);
                hc.setCellValue(tabla.headers().get(i));
                hc.setCellStyle(headerStyle);
            }

            int rowIdx = 4;
            for (List<String> rowValues : tabla.rows()) {
                Row row = sheet.createRow(rowIdx++);
                for (int col = 0; col < rowValues.size(); col++) {
                    Cell cell = row.createCell(col);
                    String val = rowValues.get(col) != null ? rowValues.get(col) : "";
                    try {
                        double num = Double.parseDouble(val);
                        cell.setCellValue(num);
                    } catch (NumberFormatException ex) {
                        cell.setCellValue(val);
                    }
                }
            }

            for (int i = 0; i < tabla.headers().size(); i++) {
                sheet.autoSizeColumn(i);
            }

            wb.write(out);
            return new ExportFile(
                    "servicehub_reporte_" + normalizarSlug(tipo) + ".xlsx",
                    out.toByteArray(),
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        } catch (Exception ex) {
            throw new IllegalStateException("No se pudo generar el archivo Excel: " + ex.getMessage(), ex);
        }
    }

    public ExportFile exportarPdf(String tipo, LocalDate desde, LocalDate hasta) {
        TabularReport tabla = construirTablaReporte(tipo, desde, hasta);
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4.rotate(), 28, 28, 30, 28);
            PdfWriter.getInstance(doc, out);
            doc.open();

            Font titleFont = new Font(Font.HELVETICA, 15, Font.BOLD, new Color(24, 24, 27));
            Font subFont = new Font(Font.HELVETICA, 9, Font.NORMAL, new Color(82, 82, 91));
            Font headFont = new Font(Font.HELVETICA, 9, Font.BOLD, Color.WHITE);
            Font cellFont = new Font(Font.HELVETICA, 8.5f, Font.NORMAL, new Color(39, 39, 42));

            Paragraph pTitle = new Paragraph("ServiceHub Perú — " + tabla.title(), titleFont);
            pTitle.setSpacingAfter(4f);
            doc.add(pTitle);

            Paragraph pSub = new Paragraph(tabla.subtitle(), subFont);
            pSub.setSpacingAfter(14f);
            doc.add(pSub);

            PdfPTable pdfTable = new PdfPTable(Math.max(1, tabla.headers().size()));
            pdfTable.setWidthPercentage(100f);

            Color brandOrange = new Color(234, 88, 12);
            for (String h : tabla.headers()) {
                PdfPCell hc = new PdfPCell(new Phrase(h, headFont));
                hc.setBackgroundColor(brandOrange);
                hc.setPadding(6f);
                hc.setHorizontalAlignment(Element.ALIGN_LEFT);
                pdfTable.addCell(hc);
            }

            boolean alt = false;
            Color zebra = new Color(250, 250, 250);
            for (List<String> r : tabla.rows()) {
                for (String val : r) {
                    PdfPCell c = new PdfPCell(new Phrase(val != null ? val : "", cellFont));
                    c.setPadding(5f);
                    if (alt) {
                        c.setBackgroundColor(zebra);
                    }
                    pdfTable.addCell(c);
                }
                alt = !alt;
            }

            if (tabla.rows().isEmpty()) {
                PdfPCell empty = new PdfPCell(new Phrase("Sin registros en el rango seleccionado.", cellFont));
                empty.setColspan(Math.max(1, tabla.headers().size()));
                empty.setPadding(8f);
                pdfTable.addCell(empty);
            }

            doc.add(pdfTable);
            doc.close();

            return new ExportFile(
                    "servicehub_reporte_" + normalizarSlug(tipo) + ".pdf",
                    out.toByteArray(),
                    "application/pdf");
        } catch (Exception ex) {
            throw new IllegalStateException("No se pudo generar el reporte PDF: " + ex.getMessage(), ex);
        }
    }

    @SuppressWarnings("unchecked")
    private TabularReport construirTablaReporte(String tipoRaw, LocalDate desde, LocalDate hasta) {
        String tipo = tipoRaw != null ? tipoRaw.trim().toLowerCase(Locale.ROOT) : "resumen";
        Map<String, Object> dash = analyticsService.obtenerMetricasDashboard(desde, hasta, "MES");
        String subtitle = "Rango consultado: " + dash.get("desde") + " al " + dash.get("hasta");

        return switch (tipo) {
            case "ingresos" -> {
                List<Map<String, Object>> list = (List<Map<String, Object>>) dash.get("ingresosPorPeriodo");
                List<List<String>> rows = list.stream()
                        .map(m -> List.of(
                                String.valueOf(m.get("periodo")),
                                String.valueOf(m.get("pagosConfirmados")),
                                String.valueOf(m.get("ingresosBrutos")),
                                String.valueOf(m.get("comisiones"))))
                        .toList();
                yield new TabularReport(
                        "Reporte de Ingresos y Comisiones",
                        subtitle,
                        List.of("Periodo", "Pagos Confirmados", "Ingresos Brutos (S/)", "Comisiones ServiceHub (S/)"),
                        rows);
            }
            case "demanda" -> {
                List<Map<String, Object>> dist = (List<Map<String, Object>>) dash.get("demandaPorDistrito");
                List<Map<String, Object>> esp = (List<Map<String, Object>>) dash.get("demandaPorEspecialidad");
                List<List<String>> rows = new ArrayList<>();
                dist.forEach(d -> rows.add(List.of("Distrito", String.valueOf(d.get("distrito")), String.valueOf(d.get("cantidad")))));
                esp.forEach(e -> rows.add(List.of("Especialidad", String.valueOf(e.get("especialidad")), String.valueOf(e.get("cantidad")))));
                yield new TabularReport(
                        "Demanda por Distrito y Especialidad",
                        subtitle,
                        List.of("Dimensión", "Nombre", "Solicitudes"),
                        rows);
            }
            case "ranking" -> {
                List<Map<String, Object>> list = (List<Map<String, Object>>) dash.get("rankingTecnicos");
                List<List<String>> rows = list.stream()
                        .map(m -> List.of(
                                String.valueOf(m.get("posicion")),
                                String.valueOf(m.get("nombre")),
                                String.valueOf(m.get("especialidad")),
                                String.valueOf(m.get("distrito")),
                                String.valueOf(m.get("calificacion")),
                                String.valueOf(m.get("serviciosPeriodo")),
                                String.valueOf(m.get("facturacionCompletada"))))
                        .toList();
                yield new TabularReport(
                        "Ranking de Técnicos",
                        subtitle,
                        List.of("#", "Técnico", "Especialidad", "Distrito", "Calificación", "Servicios", "Facturación (S/)"),
                        rows);
            }
            case "negociaciones" -> {
                Map<String, Object> neg = (Map<String, Object>) dash.get("negociacion");
                List<List<String>> rows = List.of(
                        List.of("Promedio de rondas hasta cerrar precio", String.valueOf(neg.get("promedioRondasHastaCerrar"))),
                        List.of("Negociaciones iniciadas", String.valueOf(neg.get("totalNegociacionesIniciadas"))),
                        List.of("Negociaciones cerradas con acuerdo", String.valueOf(neg.get("negociacionesCerradasExito"))),
                        List.of("Negociaciones rechazadas", String.valueOf(neg.get("negociacionesRechazadas"))),
                        List.of("Negociaciones vencidas sin acuerdo", String.valueOf(neg.get("negociacionesVencidas"))),
                        List.of("Tasa de negociaciones rechazadas o vencidas (%)", String.valueOf(neg.get("tasaRechazadasOVencidasPct")))
                );
                yield new TabularReport(
                        "Métricas de Negociación Bilateral de Precio",
                        subtitle,
                        List.of("Indicador", "Valor"),
                        rows);
            }
            case "contratos" -> {
                Map<String, Object> page = analyticsService.listarContratosPaginados(0, 100, null, null, null, desde, hasta, null);
                List<Map<String, Object>> items = (List<Map<String, Object>>) page.get("content");
                List<List<String>> rows = items.stream()
                        .map(c -> List.of(
                                String.valueOf(c.get("codigo")),
                                String.valueOf(c.get("clienteNombre")),
                                String.valueOf(c.get("tecnicoNombre")),
                                String.valueOf(c.get("especialidad")),
                                String.valueOf(c.get("distrito")),
                                String.valueOf(c.get("estado")),
                                String.valueOf(c.get("monto"))))
                        .toList();
                yield new TabularReport(
                        "Listado Maestro de Contratos",
                        subtitle,
                        List.of("Código", "Cliente", "Técnico", "Especialidad", "Distrito", "Estado", "Monto (S/)"),
                        rows);
            }
            case "retiros" -> {
                Map<String, Object> page = analyticsService.listarRetirosPaginados(0, 100, null, desde, hasta, null);
                List<Map<String, Object>> items = (List<Map<String, Object>>) page.get("content");
                List<List<String>> rows = items.stream()
                        .map(r -> List.of(
                                String.valueOf(r.get("id")),
                                String.valueOf(r.get("tecnicoNombre")),
                                String.valueOf(r.get("tecnicoDni")),
                                String.valueOf(r.get("banco") != null ? r.get("banco") : "—"),
                                String.valueOf(r.get("estado")),
                                String.valueOf(r.get("monto"))))
                        .toList();
                yield new TabularReport(
                        "Reporte de Retiros de Técnicos",
                        subtitle,
                        List.of("ID", "Técnico", "DNI", "Banco", "Estado", "Monto (S/)"),
                        rows);
            }
            default -> {
                Map<String, Object> neg = (Map<String, Object>) dash.get("negociacion");
                List<List<String>> rows = List.of(
                        List.of("Total contratos en el periodo", String.valueOf(dash.get("totalContratosPeriodo"))),
                        List.of("Ingresos brutos confirmados (S/)", String.valueOf(dash.get("totalIngresosBrutos"))),
                        List.of("Comisiones netas ServiceHub (S/)", String.valueOf(dash.get("totalComisiones"))),
                        List.of("Tiempo medio de aceptación (min)", String.valueOf(dash.get("tiempoMedioAceptacionMinutos"))),
                        List.of("Tiempo medio de llegada (min)", String.valueOf(dash.get("tiempoMedioLlegadaMinutos"))),
                        List.of("Tasa de cancelación (%)", String.valueOf(dash.get("tasaCancelacionPct"))),
                        List.of("Tasa de disputa (%)", String.valueOf(dash.get("tasaDisputaPct"))),
                        List.of("Promedio de rondas de negociación hasta cerrar", String.valueOf(neg.get("promedioRondasHastaCerrar"))),
                        List.of("Tasa de negociaciones rechazadas o vencidas (%)", String.valueOf(neg.get("tasaRechazadasOVencidasPct")))
                );
                yield new TabularReport(
                        "Resumen Ejecutivo de Indicadores Operativos",
                        subtitle,
                        List.of("Métrica Clave (KPI)", "Valor"),
                        rows);
            }
        };
    }

    private String normalizarSlug(String raw) {
        if (raw == null || raw.isBlank()) return "resumen";
        return raw.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_-]", "");
    }

    private String limpiarNombreHoja(String raw) {
        String clean = raw.replaceAll("[\\\\/?*\\[\\]:]", " ").trim();
        return clean.length() > 30 ? clean.substring(0, 30) : clean;
    }

    private record TabularReport(String title, String subtitle, List<String> headers, List<List<String>> rows) {
    }
}
