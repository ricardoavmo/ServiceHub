package com.servicehub.repository;

import com.servicehub.model.EstadoPago;
import com.servicehub.model.PagoServicio;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PagoServicioRepository extends JpaRepository<PagoServicio, Long> {

    Optional<PagoServicio> findByIdempotencyKey(String idempotencyKey);

    Optional<PagoServicio> findByIdTransaccionExterna(String idTransaccionExterna);

    List<PagoServicio> findByEstadoPagoAndFechaPagoBefore(EstadoPago estadoPago, LocalDateTime cutoff);

    List<PagoServicio> findBySolicitudTecnicoAsignadoIdAndEstadoPago(Long tecnicoId, EstadoPago estadoPago);

    List<PagoServicio> findByFechaPagoBetween(LocalDateTime desde, LocalDateTime hasta);
}
