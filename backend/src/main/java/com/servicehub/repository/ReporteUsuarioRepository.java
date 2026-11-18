package com.servicehub.repository;

import com.servicehub.model.ReporteUsuario;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReporteUsuarioRepository extends JpaRepository<ReporteUsuario, Long> {
    List<ReporteUsuario> findAllByOrderByCreatedAtDesc();
}
