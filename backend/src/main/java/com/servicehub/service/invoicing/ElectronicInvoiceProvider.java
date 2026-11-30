package com.servicehub.service.invoicing;

/**
 * Interfaz de integración con un Proveedor de Servicios Electrónicos (PSE) autorizado por SUNAT
 * (por ejemplo Nubefact, FacturaloPeru o Bizlinks) para emisión de boletas y facturas electrónicas (CPE).
 *
 * <p><strong>IMPORTANTE:</strong> Los comprobantes PDF autogenerados internamente por ServiceHub
 * en modo sandbox <strong>NO tienen validez tributaria ante SUNAT</strong>. Para emitir boletas o
 * facturas electrónicas válidas se debe configurar una implementación PSE productiva con credenciales
 * en variables de entorno.</p>
 */
public interface ElectronicInvoiceProvider {

    String getProviderName();

    InvoiceResult emitirComprobanteCliente(InvoiceRequest request);

    InvoiceResult emitirFacturaComision(InvoiceRequest request);

    InvoiceResult consultarEstado(String externalPseId);

    record InvoiceRequest(
            String tipoDocumento,      // BOLETA | FACTURA | COMPROBANTE_INTERNO
            String serie,
            Long correlativo,
            String numeroCompleto,
            String receptorNombre,
            String receptorDocumento,  // DNI o RUC
            String concepto,
            String moneda,
            double baseImponible,
            double igv,
            double total) {
    }

    record InvoiceResult(
            boolean accepted,
            String provider,
            String estadoSunat,        // NO_APLICA | ACEPTADO_SANDBOX | ACEPTADO_SUNAT | RECHAZADO
            String externalPseId,
            String hashCpe,
            String message) {
    }
}
