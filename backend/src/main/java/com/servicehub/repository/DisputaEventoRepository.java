package com.servicehub.repository;

import com.servicehub.model.DisputaEvento;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DisputaEventoRepository extends JpaRepository<DisputaEvento, Long> {
    List<DisputaEvento> findByDisputaIdOrderByCreatedAtAsc(Long disputaId);
}
