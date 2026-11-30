package com.servicehub.repository;

import com.servicehub.model.EstadoRetiro;
import com.servicehub.model.SolicitudRetiro;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SolicitudRetiroRepository extends JpaRepository<SolicitudRetiro, Long> {
    List<SolicitudRetiro> findByTecnicoIdOrderByFechaSolicitudDesc(Long tecnicoId);

    List<SolicitudRetiro> findAllByOrderByFechaSolicitudDesc();

    List<SolicitudRetiro> findByEstadoOrderByFechaSolicitudDesc(EstadoRetiro estado);
}
