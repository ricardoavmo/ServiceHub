package com.servicehub.repository;

import com.servicehub.model.Disputa;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DisputaRepository extends JpaRepository<Disputa, Long> {
    List<Disputa> findAllByOrderByCreatedAtDesc();

    Optional<Disputa> findBySolicitudId(Long solicitudId);
}
