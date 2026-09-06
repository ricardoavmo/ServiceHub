package com.servicehub.repository;

import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.SolicitudServicio;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** Repositorio JPA para la entidad SolicitudServicio. */
public interface SolicitudRepository extends JpaRepository<SolicitudServicio, Long> {
    List<SolicitudServicio> findByEstado(EstadoSolicitud estado);

    List<SolicitudServicio> findByClienteId(Long clienteId);

    List<SolicitudServicio> findByTecnicoAsignadoId(Long tecnicoId);

    /** Verifica si existen solicitudes asociadas a un cliente (para validar eliminación). */
    boolean existsByClienteId(Long clienteId);
}
