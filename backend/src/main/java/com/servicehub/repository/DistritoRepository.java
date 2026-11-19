package com.servicehub.repository;

import com.servicehub.model.Distrito;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface DistritoRepository extends JpaRepository<Distrito, Long> {
    Optional<Distrito> findByNombreIgnoreCase(String nombre);
    List<Distrito> findByActivoTrueOrderByNombreAsc();
    List<Distrito> findByActivoTrueAndZonaIgnoreCaseOrderByNombreAsc(String zona);

    @Query("SELECT DISTINCT d.zona FROM Distrito d WHERE d.activo = true AND d.zona IS NOT NULL ORDER BY d.zona ASC")
    List<String> findDistinctCiudadesActivas();
}
