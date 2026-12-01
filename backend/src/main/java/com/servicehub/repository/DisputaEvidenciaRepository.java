package com.servicehub.repository;

import com.servicehub.model.DisputaEvidencia;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DisputaEvidenciaRepository extends JpaRepository<DisputaEvidencia, Long> {
    List<DisputaEvidencia> findByDisputaIdOrderByCreatedAtAsc(Long disputaId);
    List<DisputaEvidencia> findByArchivoStorageKey(String archivoStorageKey);
}
