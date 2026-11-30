package com.servicehub.payment;

import com.servicehub.model.EstadoPago;

/**
 * Interfaz de pasarela de pagos desacoplada del negocio.
 * Permite intercambiar Culqi por Niubiz o Mercado Pago mediante configuración.
 */
public interface PaymentGateway {

    record ChargeRequest(
            double amountSoles,
            String currency,
            String paymentToken,
            String paymentMethod,
            String customerEmail,
            String description,
            String idempotencyKey
    ) {}

    record ChargeResult(
            boolean success,
            EstadoPago status,
            String externalTransactionId,
            String message
    ) {}

    record RefundResult(
            boolean success,
            String externalRefundId,
            double refundedAmountSoles,
            String message
    ) {}

    String getProviderName();

    ChargeResult createCharge(ChargeRequest request);

    ChargeResult confirmCharge(String externalTransactionId);

    RefundResult refund(String externalTransactionId, double amountSoles, String reason);

    ChargeResult queryCharge(String externalTransactionId);

    boolean verifyWebhookSignature(String rawPayload, String signatureHeader);
}
