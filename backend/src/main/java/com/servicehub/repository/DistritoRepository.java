package com.servicehub.repository;

import com.servicehub.model.Distrito;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DistritoRepository extends JpaRepository<Distrito, Long> {
    Optional<Distrito> findByNombreIgnoreCase(String nombre);
    List<Distrito> findByActivoTrueOrderByNombreAsc();
}
