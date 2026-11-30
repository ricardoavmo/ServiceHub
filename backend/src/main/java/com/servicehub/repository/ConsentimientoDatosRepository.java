package com.servicehub.repository;

import com.servicehub.model.ConsentimientoDatos;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConsentimientoDatosRepository extends JpaRepository<ConsentimientoDatos, Long> {

    Optional<ConsentimientoDatos> findFirstByUsuarioIdOrderByAcceptedAtDesc(Long usuarioId);

    List<ConsentimientoDatos> findByUsuarioIdOrderByAcceptedAtDesc(Long usuarioId);
}
