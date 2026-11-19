package com.servicehub.repository;

import com.servicehub.model.Especialidad;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

/** Repositorio JPA para la entidad Especialidad. */
public interface EspecialidadRepository extends JpaRepository<Especialidad, Long> {
    Optional<Especialidad> findByNombre(String nombre);
    Optional<Especialidad> findByNombreIgnoreCase(String nombre);
}
