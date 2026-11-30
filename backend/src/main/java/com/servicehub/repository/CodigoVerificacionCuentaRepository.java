package com.servicehub.repository;

import com.servicehub.model.CodigoVerificacionCuenta;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface CodigoVerificacionCuentaRepository extends JpaRepository<CodigoVerificacionCuenta, Long> {

    List<CodigoVerificacionCuenta> findByUsuarioIdAndCanalAndUsedAtIsNull(Long usuarioId, String canal);

    Optional<CodigoVerificacionCuenta> findFirstByUsuarioIdAndCanalOrderByCreatedAtDesc(Long usuarioId, String canal);

    Optional<CodigoVerificacionCuenta> findFirstByUsuarioIdAndCanalAndUsedAtIsNullOrderByCreatedAtDesc(Long usuarioId, String canal);

    long countByUsuarioIdAndCanalAndCreatedAtAfter(Long usuarioId, String canal, LocalDateTime since);
}
