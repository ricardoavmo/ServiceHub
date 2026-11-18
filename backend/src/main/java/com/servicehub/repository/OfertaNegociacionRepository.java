package com.servicehub.repository;

import com.servicehub.model.OfertaNegociacion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OfertaNegociacionRepository extends JpaRepository<OfertaNegociacion, Long> {
    List<OfertaNegociacion> findBySolicitudIdOrderByCreatedAtAsc(Long solicitudId);
}
