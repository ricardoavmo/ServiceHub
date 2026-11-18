package com.servicehub.repository;

import com.servicehub.model.MaterialAdicional;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MaterialAdicionalRepository extends JpaRepository<MaterialAdicional, Long> {
    List<MaterialAdicional> findBySolicitudIdOrderByIdAsc(Long solicitudId);
}
