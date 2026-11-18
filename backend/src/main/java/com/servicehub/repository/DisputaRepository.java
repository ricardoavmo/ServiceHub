package com.servicehub.repository;

import com.servicehub.model.Disputa;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DisputaRepository extends JpaRepository<Disputa, Long> {
    List<Disputa> findAllByOrderByCreatedAtDesc();
}
