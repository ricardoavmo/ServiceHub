package com.servicehub.repository;

import com.servicehub.model.BloqueoAgenda;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface BloqueoAgendaRepository extends JpaRepository<BloqueoAgenda, Long> {

    List<BloqueoAgenda> findByTecnicoIdOrderByFechaInicioAsc(Long tecnicoId);

    @Query("""
            SELECT b FROM BloqueoAgenda b
            WHERE b.tecnico.id = :tecnicoId
              AND b.fechaInicio < :ventanaFin
              AND b.fechaFin > :ventanaInicio
            ORDER BY b.fechaInicio ASC
            """)
    List<BloqueoAgenda> findSolapados(
            @Param("tecnicoId") Long tecnicoId,
            @Param("ventanaInicio") LocalDateTime ventanaInicio,
            @Param("ventanaFin") LocalDateTime ventanaFin);
}
