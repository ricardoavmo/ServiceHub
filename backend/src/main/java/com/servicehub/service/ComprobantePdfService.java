package com.servicehub.service;

import com.lowagie.text.*;
import com.lowagie.text.Font;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.service.invoicing.ElectronicInvoiceProvider;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/**
 * Servicio de generación de comprobantes internos en PDF (OpenPDF), facturas de comisión
 * de plataforma al técnico y reportes mensuales administrativos.
 *
 * <p><strong>AVISO TRIBUTARIO:</strong> El PDF autogenerado por ServiceHub es un comprobante
 * interno de respaldo y <strong>NO tiene validez tributaria ante SUNAT</strong> hasta que se
 * conecte una implementación productiva de {@link ElectronicInvoiceProvider} (ej. Nubefact PSE).</p>
 */
@Service
@RequiredArgsConstructor
public class ComprobantePdfService {

    private static final double IGV_RATE = 0.18;
    private static final String SERIE_COMPROBANTE = "SH01";
    private static final String SERIE_COMISION = "FC01";
    private static final DateTimeFormatter FMT_FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private static final Color BRAND_ORANGE = new Color(234, 88, 12);
    private static final Color BRAND_DARK = new Color(24, 24, 27);
    private static final Color SOFT_GRAY = new Color(244, 244, 245);
    private static final Color BORDER_GRAY = new Color(228, 228, 231);

    private final SolicitudRepository solicitudRepository;
    private final MaterialAdicionalRepository materialRepository;
    private final ComprobanteServicioRepository comprobanteRepository;
    private final FacturaComisionRepository facturaComisionRepository;
    private final PagoServicioRepository pagoRepository;
    private final UsuarioRepository usuarioRepository;
    private final AuditLogRepository auditLogRepository;
    private final ElectronicInvoiceProvider invoiceProvider;

    public record PdfDocumentResult(String filename, byte[] bytes, String numeroCorrelativo) {
    }

    /**
     * Emite (de forma idempotente) y renderiza el comprobante en PDF del servicio pagado.
     * Disponible únicamente para el cliente dueño, el técnico asignado o un ADMIN.
     */
    @Transactional(rollbackFor = Exception.class)
    public PdfDocumentResult generarComprobanteServicioPdf(Long solicitudId, String actorUsername, boolean isAdmin) {
        SolicitudServicio s = solicitudRepository.findById(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));
        validarAccesoServicio(s, actorUsername, isAdmin);

        PagoServicio pago = s.getPago();
        if (pago == null || (pago.getEstadoPago() != EstadoPago.AUTORIZADO
                && pago.getEstadoPago() != EstadoPago.LIBERADO
                && pago.getEstadoPago() != EstadoPago.REEMBOLSO_PARCIAL)) {
            throw new IllegalStateException("Solo se puede emitir comprobante para servicios con pago confirmado.");
        }

        double total = calcularTotalServicio(s);
        double tasaComision = pago.getTasaComision() != null ? pago.getTasaComision() : 0.12;
        double comision = round2(total * tasaComision);
        double subtotal = round2(total / (1.0 + IGV_RATE));
        double igv = round2(total - subtotal);

        ComprobanteServicio comp = comprobanteRepository.findBySolicitudId(solicitudId)
                .orElseGet(() -> crearComprobanteServicio(s, subtotal, igv, total, comision, actorUsername));

        List<MaterialAdicional> materiales = materialRepository.findBySolicitudIdOrderByIdAsc(solicitudId);
        byte[] pdf = renderComprobanteServicioPdf(s, comp, pago, materiales);
        return new PdfDocumentResult("comprobante_" + comp.getNumeroCompleto() + ".pdf", pdf, comp.getNumeroCompleto());
    }

    /**
     * Emite (de forma idempotente) y renderiza la factura de comisión de ServiceHub hacia el técnico.
     * Disponible únicamente para el técnico asignado o un ADMIN.
     */
    @Transactional(rollbackFor = Exception.class)
    public PdfDocumentResult generarFacturaComisionPdf(Long solicitudId, String actorUsername, boolean isAdmin) {
        SolicitudServicio s = solicitudRepository.findById(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));
        validarAccesoTecnicoOAdmin(s, actorUsername, isAdmin);

        PagoServicio pago = s.getPago();
        if (pago == null || (pago.getEstadoPago() != EstadoPago.AUTORIZADO
                && pago.getEstadoPago() != EstadoPago.LIBERADO
                && pago.getEstadoPago() != EstadoPago.REEMBOLSO_PARCIAL)) {
            throw new IllegalStateException("Solo existe factura de comisión para servicios pagados.");
        }
        if (s.getTecnicoAsignado() == null) {
            throw new IllegalStateException("La solicitud no tiene técnico asignado.");
        }

        double totalServicio = calcularTotalServicio(s);
        double tasaComision = pago.getTasaComision() != null ? pago.getTasaComision() : 0.12;
        double totalComision = round2(totalServicio * tasaComision);
        double base = round2(totalComision / (1.0 + IGV_RATE));
        double igv = round2(totalComision - base);

        FacturaComision fc = facturaComisionRepository.findBySolicitudId(solicitudId)
                .orElseGet(() -> crearFacturaComision(s, base, igv, totalComision, actorUsername));

        byte[] pdf = renderFacturaComisionPdf(s, fc, totalServicio, tasaComision);
        return new PdfDocumentResult("factura_comision_" + fc.getNumeroCompleto() + ".pdf", pdf, fc.getNumeroCompleto());
    }

    /**
     * Genera el reporte mensual descargable en CSV para administración (servicios pagados,
     * ingresos brutos, comisiones de plataforma, IGV de comisión y neto técnico).
     */
    @Transactional(rollbackFor = Exception.class)
    public String generarReporteMensualAdminCsv(int year, int month, String actorUsername) {
        YearMonth ym = YearMonth.of(year, month);
        LocalDateTime inicio = ym.atDay(1).atStartOfDay();
        LocalDateTime fin = ym.atEndOfMonth().atTime(23, 59, 59);

        List<PagoServicio> pagos = pagoRepository.findByFechaPagoBetween(inicio, fin);

        StringBuilder sb = new StringBuilder();
        sb.append("codigo_servicio,fecha_pago,cliente,tecnico,estado_pago,metodo_pago,bruto_pen,comision_pen,base_comision_pen,igv_comision_pen,neto_tecnico_pen,comprobante_interno,factura_comision\n");

        double sumBruto = 0.0;
        double sumComision = 0.0;
        double sumBaseCom = 0.0;
        double sumIgvCom = 0.0;
        double sumNeto = 0.0;

        for (PagoServicio p : pagos) {
            SolicitudServicio s = p.getSolicitud();
            if (s == null) continue;
            double bruto = calcularTotalServicio(s);
            double tasa = p.getTasaComision() != null ? p.getTasaComision() : 0.12;
            double comision = round2(bruto * tasa);
            double baseCom = round2(comision / (1.0 + IGV_RATE));
            double igvCom = round2(comision - baseCom);
            double neto = round2(bruto - comision);

            String numComp = comprobanteRepository.findBySolicitudId(s.getId())
                    .map(ComprobanteServicio::getNumeroCompleto)
                    .orElse(p.getNumeroRecibo() != null ? p.getNumeroRecibo() : "");
            String numFac = facturaComisionRepository.findBySolicitudId(s.getId())
                    .map(FacturaComision::getNumeroCompleto)
                    .orElse("");

            String cliente = s.getCliente() != null
                    ? s.getCliente().getNombre() + " " + s.getCliente().getApellido() : "";
            String tecnico = s.getTecnicoAsignado() != null
                    ? s.getTecnicoAsignado().getNombre() + " " + s.getTecnicoAsignado().getApellido() : "";

            sb.append(csv(s.getCodigo() != null ? s.getCodigo() : "SH-" + s.getId())).append(',')
                    .append(p.getFechaPago() != null ? p.getFechaPago().toString() : "").append(',')
                    .append(csv(cliente)).append(',')
                    .append(csv(tecnico)).append(',')
                    .append(p.getEstadoPago() != null ? p.getEstadoPago().name() : "").append(',')
                    .append(csv(p.getMetodoPago())).append(',')
                    .append(String.format(Locale.US, "%.2f", bruto)).append(',')
                    .append(String.format(Locale.US, "%.2f", comision)).append(',')
                    .append(String.format(Locale.US, "%.2f", baseCom)).append(',')
                    .append(String.format(Locale.US, "%.2f", igvCom)).append(',')
                    .append(String.format(Locale.US, "%.2f", neto)).append(',')
                    .append(csv(numComp)).append(',')
                    .append(csv(numFac)).append('\n');

            if (p.getEstadoPago() == EstadoPago.AUTORIZADO || p.getEstadoPago() == EstadoPago.LIBERADO) {
                sumBruto += bruto;
                sumComision += comision;
                sumBaseCom += baseCom;
                sumIgvCom += igvCom;
                sumNeto += neto;
            }
        }

        sb.append("TOTAL_PERIODO_").append(ym).append(",,,,,,")
                .append(String.format(Locale.US, "%.2f", round2(sumBruto))).append(',')
                .append(String.format(Locale.US, "%.2f", round2(sumComision))).append(',')
                .append(String.format(Locale.US, "%.2f", round2(sumBaseCom))).append(',')
                .append(String.format(Locale.US, "%.2f", round2(sumIgvCom))).append(',')
                .append(String.format(Locale.US, "%.2f", round2(sumNeto))).append(",,\n");

        registrarAudit(actorUsername, "REPORTE_MENSUAL_FACTURACION",
                "Periodo " + ym + " · " + pagos.size() + " pagos");
        return sb.toString();
    }

    private ComprobanteServicio crearComprobanteServicio(
            SolicitudServicio s, double subtotal, double igv, double total, double comision, String actor) {
        long nextCorr = comprobanteRepository.findMaxCorrelativoBySerie(SERIE_COMPROBANTE) + 1;
        String numero = String.format("%s-%06d", SERIE_COMPROBANTE, nextCorr);

        String receptorNombre = s.getCliente() != null
                ? s.getCliente().getNombre() + " " + s.getCliente().getApellido() : "Cliente ServiceHub";
        String receptorDoc = s.getCliente() != null && s.getCliente().getDni() != null
                ? s.getCliente().getDni() : "00000000";

        ElectronicInvoiceProvider.InvoiceResult pse = invoiceProvider.emitirComprobanteCliente(
                new ElectronicInvoiceProvider.InvoiceRequest(
                        "COMPROBANTE_INTERNO", SERIE_COMPROBANTE, nextCorr, numero,
                        receptorNombre, receptorDoc, s.getTitulo(), "PEN", subtotal, igv, total));

        ComprobanteServicio saved = comprobanteRepository.save(ComprobanteServicio.builder()
                .solicitud(s)
                .serie(SERIE_COMPROBANTE)
                .correlativo(nextCorr)
                .numeroCompleto(numero)
                .moneda("PEN")
                .subtotal(subtotal)
                .igv(igv)
                .total(total)
                .comisionPlataforma(comision)
                .estadoSunat(pse.estadoSunat())
                .proveedorPse(pse.provider())
                .externalPseId(pse.externalPseId())
                .hashCpe(pse.hashCpe())
                .fechaEmision(LocalDateTime.now())
                .build());

        registrarAudit(actor, "COMPROBANTE_SERVICIO_EMITIDO",
                numero + " · Solicitud #" + s.getId() + " · S/ " + String.format(Locale.US, "%.2f", total));
        return saved;
    }

    private FacturaComision crearFacturaComision(
            SolicitudServicio s, double base, double igv, double totalComision, String actor) {
        long nextCorr = facturaComisionRepository.findMaxCorrelativoBySerie(SERIE_COMISION) + 1;
        String numero = String.format("%s-%06d", SERIE_COMISION, nextCorr);
        Tecnico t = s.getTecnicoAsignado();

        ElectronicInvoiceProvider.InvoiceResult pse = invoiceProvider.emitirFacturaComision(
                new ElectronicInvoiceProvider.InvoiceRequest(
                        "FACTURA", SERIE_COMISION, nextCorr, numero,
                        t.getNombre() + " " + t.getApellido(), t.getDni(),
                        "Comisión por intermediación de plataforma - Servicio " + s.getCodigo(),
                        "PEN", base, igv, totalComision));

        FacturaComision saved = facturaComisionRepository.save(FacturaComision.builder()
                .solicitud(s)
                .tecnico(t)
                .serie(SERIE_COMISION)
                .correlativo(nextCorr)
                .numeroCompleto(numero)
                .moneda("PEN")
                .baseImponible(base)
                .igv(igv)
                .totalComision(totalComision)
                .estadoSunat(pse.estadoSunat())
                .proveedorPse(pse.provider())
                .externalPseId(pse.externalPseId())
                .hashCpe(pse.hashCpe())
                .fechaEmision(LocalDateTime.now())
                .build());

        registrarAudit(actor, "FACTURA_COMISION_EMITIDA",
                numero + " · Técnico #" + t.getId() + " · S/ " + String.format(Locale.US, "%.2f", totalComision));
        return saved;
    }

    private byte[] renderComprobanteServicioPdf(
            SolicitudServicio s, ComprobanteServicio comp, PagoServicio pago, List<MaterialAdicional> materiales) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 42, 42, 40, 40);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            addBrandHeader(doc, "COMPROBANTE DE SERVICIO", comp.getNumeroCompleto(),
                    comp.getFechaEmision().format(FMT_FECHA));

            Font labelFont = new Font(Font.HELVETICA, 9, Font.BOLD, Color.DARK_GRAY);
            Font valueFont = new Font(Font.HELVETICA, 9, Font.NORMAL, BRAND_DARK);

            PdfPTable infoTable = new PdfPTable(2);
            infoTable.setWidthPercentage(100);
            infoTable.setSpacingBefore(14);
            infoTable.setSpacingAfter(12);

            String clienteNombre = s.getCliente() != null
                    ? s.getCliente().getNombre() + " " + s.getCliente().getApellido() : "-";
            String clienteDni = s.getCliente() != null && s.getCliente().getDni() != null
                    ? s.getCliente().getDni() : "-";
            String tecnicoNombre = s.getTecnicoAsignado() != null
                    ? s.getTecnicoAsignado().getNombre() + " " + s.getTecnicoAsignado().getApellido() : "-";
            String tecnicoDni = s.getTecnicoAsignado() != null && s.getTecnicoAsignado().getDni() != null
                    ? s.getTecnicoAsignado().getDni() : "-";

            addInfoCell(infoTable, "CLIENTE", clienteNombre + "\nDNI: " + clienteDni + "\nDirección: " + safe(s.getDireccionServicio()), labelFont, valueFont);
            addInfoCell(infoTable, "TÉCNICO ASIGNADO", tecnicoNombre + "\nDNI: " + tecnicoDni + "\nCódigo servicio: " + safe(s.getCodigo()), labelFont, valueFont);
            doc.add(infoTable);

            // Detalle del servicio y materiales
            PdfPTable detailTable = new PdfPTable(new float[]{4.5f, 1.5f});
            detailTable.setWidthPercentage(100);
            detailTable.setSpacingBefore(6);
            addTableHeader(detailTable, "Concepto / Detalle", "Importe (PEN)");

            double manoObra = s.getMontoAcordado() != null ? s.getMontoAcordado() : comp.getTotal();
            addTableRow(detailTable, "Servicio: " + safe(s.getTitulo()) + "\n" + safe(s.getDescripcion()), formatMoney(manoObra));

            if (pago.getAjusteExtraMonto() != null && pago.getAjusteExtraMonto() > 0
                    && pago.isAjusteExtraAprobado()) {
                addTableRow(detailTable, "Ajuste adicional aprobado: " + safe(pago.getAjusteExtraMotivo()), formatMoney(pago.getAjusteExtraMonto()));
            }
            for (MaterialAdicional mat : materiales) {
                addTableRow(detailTable, "Material: " + safe(mat.getName()), formatMoney(mat.getCost()));
            }
            doc.add(detailTable);

            // Resumen financiero
            PdfPTable totals = new PdfPTable(new float[]{3.5f, 1.5f});
            totals.setWidthPercentage(55);
            totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
            totals.setSpacingBefore(12);
            addSummaryRow(totals, "Op. Gravada (Subtotal):", formatMoney(comp.getSubtotal()), false);
            addSummaryRow(totals, "IGV (18% referencial):", formatMoney(comp.getIgv()), false);
            addSummaryRow(totals, "TOTAL PAGADO:", formatMoney(comp.getTotal()), true);
            addSummaryRow(totals, "Comisión ServiceHub:", formatMoney(comp.getComisionPlataforma()), false);
            addSummaryRow(totals, "Método / Estado:", safe(pago.getMetodoPago()) + " · " + pago.getEstadoPago(), false);
            doc.add(totals);

            addTaxDisclaimer(doc, comp.getHashCpe(), comp.getEstadoSunat());
            doc.close();
            return baos.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Error al generar el comprobante PDF: " + ex.getMessage(), ex);
        }
    }

    private byte[] renderFacturaComisionPdf(
            SolicitudServicio s, FacturaComision fc, double totalServicio, double tasaComision) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 42, 42, 40, 40);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            addBrandHeader(doc, "FACTURA DE COMISIÓN DE PLATAFORMA", fc.getNumeroCompleto(),
                    fc.getFechaEmision().format(FMT_FECHA));

            Font labelFont = new Font(Font.HELVETICA, 9, Font.BOLD, Color.DARK_GRAY);
            Font valueFont = new Font(Font.HELVETICA, 9, Font.NORMAL, BRAND_DARK);

            Tecnico t = fc.getTecnico();
            PdfPTable infoTable = new PdfPTable(2);
            infoTable.setWidthPercentage(100);
            infoTable.setSpacingBefore(14);
            infoTable.setSpacingAfter(12);
            addInfoCell(infoTable, "EMISOR", "ServiceHub Perú S.A.C.\nLima, Perú\nIntermediación digital de servicios técnicos", labelFont, valueFont);
            addInfoCell(infoTable, "RECEPTOR (TÉCNICO)", t.getNombre() + " " + t.getApellido() + "\nDNI: " + safe(t.getDni()) + "\nServicio ref.: " + safe(s.getCodigo()), labelFont, valueFont);
            doc.add(infoTable);

            PdfPTable detailTable = new PdfPTable(new float[]{4.5f, 1.5f});
            detailTable.setWidthPercentage(100);
            addTableHeader(detailTable, "Concepto", "Importe (PEN)");
            addTableRow(detailTable,
                    String.format(Locale.US, "Comisión de intermediación (%.0f%%) sobre servicio %s (Monto bruto: S/ %.2f)",
                            tasaComision * 100.0, safe(s.getCodigo()), totalServicio),
                    formatMoney(fc.getTotalComision()));
            doc.add(detailTable);

            PdfPTable totals = new PdfPTable(new float[]{3.5f, 1.5f});
            totals.setWidthPercentage(55);
            totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
            totals.setSpacingBefore(12);
            addSummaryRow(totals, "Base imponible:", formatMoney(fc.getBaseImponible()), false);
            addSummaryRow(totals, "IGV (18%):", formatMoney(fc.getIgv()), false);
            addSummaryRow(totals, "TOTAL COMISIÓN:", formatMoney(fc.getTotalComision()), true);
            doc.add(totals);

            addTaxDisclaimer(doc, fc.getHashCpe(), fc.getEstadoSunat());
            doc.close();
            return baos.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Error al generar la factura de comisión PDF: " + ex.getMessage(), ex);
        }
    }

    private void addBrandHeader(Document doc, String titulo, String numero, String fecha) throws DocumentException {
        PdfPTable header = new PdfPTable(new float[]{3.2f, 2.3f});
        header.setWidthPercentage(100);

        PdfPCell left = new PdfPCell();
        left.setBorder(Rectangle.NO_BORDER);
        Paragraph brand = new Paragraph("SERVICEHUB", new Font(Font.HELVETICA, 20, Font.BOLD, BRAND_ORANGE));
        Paragraph sub = new Paragraph("Servicios Técnicos Verificados · Lima, Perú",
                new Font(Font.HELVETICA, 9, Font.NORMAL, Color.GRAY));
        left.addElement(brand);
        left.addElement(sub);

        PdfPCell right = new PdfPCell();
        right.setBackgroundColor(SOFT_GRAY);
        right.setBorderColor(BORDER_GRAY);
        right.setPadding(10);
        Paragraph pTit = new Paragraph(titulo, new Font(Font.HELVETICA, 9, Font.BOLD, BRAND_DARK));
        pTit.setAlignment(Element.ALIGN_RIGHT);
        Paragraph pNum = new Paragraph(numero, new Font(Font.HELVETICA, 13, Font.BOLD, BRAND_ORANGE));
        pNum.setAlignment(Element.ALIGN_RIGHT);
        Paragraph pFec = new Paragraph("Emitido: " + fecha, new Font(Font.HELVETICA, 8, Font.NORMAL, Color.GRAY));
        pFec.setAlignment(Element.ALIGN_RIGHT);
        right.addElement(pTit);
        right.addElement(pNum);
        right.addElement(pFec);

        header.addCell(left);
        header.addCell(right);
        doc.add(header);
    }

    private void addInfoCell(PdfPTable table, String title, String body, Font labelFont, Font valueFont) {
        PdfPCell cell = new PdfPCell();
        cell.setBorderColor(BORDER_GRAY);
        cell.setPadding(8);
        cell.addElement(new Paragraph(title, labelFont));
        cell.addElement(new Paragraph(body, valueFont));
        table.addCell(cell);
    }

    private void addTableHeader(PdfPTable table, String col1, String col2) {
        Font hFont = new Font(Font.HELVETICA, 9, Font.BOLD, Color.WHITE);
        PdfPCell c1 = new PdfPCell(new Phrase(col1, hFont));
        c1.setBackgroundColor(BRAND_DARK);
        c1.setPadding(7);
        PdfPCell c2 = new PdfPCell(new Phrase(col2, hFont));
        c2.setBackgroundColor(BRAND_DARK);
        c2.setHorizontalAlignment(Element.ALIGN_RIGHT);
        c2.setPadding(7);
        table.addCell(c1);
        table.addCell(c2);
    }

    private void addTableRow(PdfPTable table, String desc, String amount) {
        Font f = new Font(Font.HELVETICA, 9, Font.NORMAL, BRAND_DARK);
        PdfPCell c1 = new PdfPCell(new Phrase(desc, f));
        c1.setBorderColor(BORDER_GRAY);
        c1.setPadding(7);
        PdfPCell c2 = new PdfPCell(new Phrase(amount, f));
        c2.setBorderColor(BORDER_GRAY);
        c2.setHorizontalAlignment(Element.ALIGN_RIGHT);
        c2.setPadding(7);
        table.addCell(c1);
        table.addCell(c2);
    }

    private void addSummaryRow(PdfPTable table, String label, String value, boolean bold) {
        Font f = new Font(Font.HELVETICA, bold ? 10 : 9, bold ? Font.BOLD : Font.NORMAL,
                bold ? BRAND_ORANGE : BRAND_DARK);
        PdfPCell c1 = new PdfPCell(new Phrase(label, f));
        c1.setBorder(Rectangle.NO_BORDER);
        c1.setPadding(4);
        PdfPCell c2 = new PdfPCell(new Phrase(value, f));
        c2.setBorder(Rectangle.NO_BORDER);
        c2.setHorizontalAlignment(Element.ALIGN_RIGHT);
        c2.setPadding(4);
        table.addCell(c1);
        table.addCell(c2);
    }

    private void addTaxDisclaimer(Document doc, String hashCpe, String estadoSunat) throws DocumentException {
        PdfPTable box = new PdfPTable(1);
        box.setWidthPercentage(100);
        box.setSpacingBefore(22);
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(new Color(255, 247, 237));
        cell.setBorderColor(BRAND_ORANGE);
        cell.setPadding(8);
        Font warnFont = new Font(Font.HELVETICA, 8, Font.BOLD, BRAND_ORANGE);
        Font bodyFont = new Font(Font.HELVETICA, 8, Font.NORMAL, Color.DARK_GRAY);
        cell.addElement(new Paragraph("AVISO LEGAL — COMPROBANTE INTERNO SIN VALIDEZ TRIBUTARIA SUNAT", warnFont));
        cell.addElement(new Paragraph(
                "Este documento PDF es generado por ServiceHub únicamente como constancia interna de pago y servicio. "
                        + "No constituye boleta ni factura electrónica oficial ante SUNAT (Estado PSE: " + safe(estadoSunat)
                        + (hashCpe != null ? " · Hash ref.: " + hashCpe : "") + ").",
                bodyFont));
        box.addCell(cell);
        doc.add(box);
    }

    private void validarAccesoServicio(SolicitudServicio s, String username, boolean isAdmin) {
        if (isAdmin) return;
        Usuario u = usuarioRepository.findByUsername(username)
                .orElseThrow(() -> new AccessDeniedException("Usuario no autorizado"));
        boolean esCliente = u.getCliente() != null && s.getCliente() != null
                && u.getCliente().getId().equals(s.getCliente().getId());
        boolean esTecnico = u.getTecnico() != null && s.getTecnicoAsignado() != null
                && u.getTecnico().getId().equals(s.getTecnicoAsignado().getId());
        if (!esCliente && !esTecnico) {
            throw new AccessDeniedException("No tienes permiso para descargar el comprobante de este servicio.");
        }
    }

    private void validarAccesoTecnicoOAdmin(SolicitudServicio s, String username, boolean isAdmin) {
        if (isAdmin) return;
        Usuario u = usuarioRepository.findByUsername(username)
                .orElseThrow(() -> new AccessDeniedException("Usuario no autorizado"));
        boolean esTecnico = u.getTecnico() != null && s.getTecnicoAsignado() != null
                && u.getTecnico().getId().equals(s.getTecnicoAsignado().getId());
        if (!esTecnico) {
            throw new AccessDeniedException("Solo el técnico asignado o un administrador puede descargar esta factura de comisión.");
        }
    }

    private double calcularTotalServicio(SolicitudServicio s) {
        double base = s.getMontoAcordado() != null ? s.getMontoAcordado()
                : (s.getPresupuestoPropuesto() != null ? s.getPresupuestoPropuesto() : 0.0);
        PagoServicio p = s.getPago();
        double extra = (p != null && p.getAjusteExtraMonto() != null && p.isAjusteExtraAprobado())
                ? p.getAjusteExtraMonto() : 0.0;
        return round2(base + extra);
    }

    private String formatMoney(Double val) {
        return String.format(Locale.US, "S/ %.2f", val != null ? val : 0.0);
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private String safe(String v) {
        return v == null ? "-" : v;
    }

    private String csv(String v) {
        if (v == null) return "";
        String clean = v.replace("\"", "\"\"");
        return clean.contains(",") || clean.contains("\n") ? "\"" + clean + "\"" : clean;
    }

    private void registrarAudit(String actor, String action, String target) {
        auditLogRepository.save(AuditLog.builder()
                .actor(actor != null ? actor : "SISTEMA")
                .action(action)
                .target(target)
                .timestamp(LocalDateTime.now())
                .build());
    }
}
