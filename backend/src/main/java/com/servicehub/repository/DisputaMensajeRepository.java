package com.servicehub.repository;

import com.servicehub.model.DisputaMensaje;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DisputaMensajeRepository extends JpaRepository<DisputaMensaje, Long> {
    List<DisputaMensaje> findByDisputaIdOrderByCreatedAtAsc(Long disputaId);
}
