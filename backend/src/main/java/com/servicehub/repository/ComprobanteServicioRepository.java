package com.servicehub.repository;

import com.servicehub.model.ComprobanteServicio;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ComprobanteServicioRepository extends JpaRepository<ComprobanteServicio, Long> {

    Optional<ComprobanteServicio> findBySolicitudId(Long solicitudId);

    @Query("SELECT COALESCE(MAX(c.correlativo), 0) FROM ComprobanteServicio c WHERE c.serie = :serie")
    Long findMaxCorrelativoBySerie(String serie);

    List<ComprobanteServicio> findByFechaEmisionBetweenOrderByFechaEmisionAsc(LocalDateTime inicio, LocalDateTime fin);
}
