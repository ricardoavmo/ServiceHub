package com.servicehub.repository;

import com.servicehub.model.SolicitudEliminacionDatos;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SolicitudEliminacionDatosRepository extends JpaRepository<SolicitudEliminacionDatos, Long> {

    boolean existsByUsuarioIdAndEstado(Long usuarioId, String estado);

    List<SolicitudEliminacionDatos> findByUsuarioIdOrderByRequestedAtDesc(Long usuarioId);

    List<SolicitudEliminacionDatos> findAllByOrderByRequestedAtDesc();
}
