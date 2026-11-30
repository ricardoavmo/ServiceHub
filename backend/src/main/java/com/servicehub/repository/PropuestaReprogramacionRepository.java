package com.servicehub.repository;

import com.servicehub.model.EstadoOferta;
import com.servicehub.model.PropuestaReprogramacion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PropuestaReprogramacionRepository extends JpaRepository<PropuestaReprogramacion, Long> {

    List<PropuestaReprogramacion> findBySolicitudIdOrderByIdAsc(Long solicitudId);

    Optional<PropuestaReprogramacion> findFirstBySolicitudIdAndEstadoOrderByIdDesc(Long solicitudId, EstadoOferta estado);
}
