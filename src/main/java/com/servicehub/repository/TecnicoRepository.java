package com.servicehub.repository;

import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Tecnico;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** Repositorio JPA para la entidad Tecnico. */
public interface TecnicoRepository extends JpaRepository<Tecnico, Long> {
    List<Tecnico> findByEstado(EstadoTecnico estado);

    List<Tecnico> findByEspecialidadIdAndEstado(Long especialidadId, EstadoTecnico estado);

    List<Tecnico> findByEspecialidadIdAndDistritoAndEstado(Long especialidadId, String distrito, EstadoTecnico estado);

    boolean existsByDni(String dni);
}
