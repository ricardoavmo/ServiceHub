package com.servicehub.repository;

import com.servicehub.model.PagoWebhookEvento;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PagoWebhookEventoRepository extends JpaRepository<PagoWebhookEvento, Long> {
    boolean existsByEventId(String eventId);
}
