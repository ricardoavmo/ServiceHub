package com.servicehub.repository;

import com.servicehub.model.FacturaComision;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface FacturaComisionRepository extends JpaRepository<FacturaComision, Long> {

    Optional<FacturaComision> findBySolicitudId(Long solicitudId);

    List<FacturaComision> findByTecnicoIdOrderByFechaEmisionDesc(Long tecnicoId);

    @Query("SELECT COALESCE(MAX(f.correlativo), 0) FROM FacturaComision f WHERE f.serie = :serie")
    Long findMaxCorrelativoBySerie(String serie);

    List<FacturaComision> findByFechaEmisionBetweenOrderByFechaEmisionAsc(LocalDateTime inicio, LocalDateTime fin);
}
