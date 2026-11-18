package com.servicehub.repository;

import com.servicehub.model.EvidenciaFoto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface EvidenciaFotoRepository extends JpaRepository<EvidenciaFoto, Long> {
    List<EvidenciaFoto> findBySolicitudIdOrderByFechaSubidaAsc(Long solicitudId);
}
