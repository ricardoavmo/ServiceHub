package com.servicehub.repository;

import com.servicehub.model.DisponibilidadTecnico;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DisponibilidadTecnicoRepository extends JpaRepository<DisponibilidadTecnico, Long> {

    List<DisponibilidadTecnico> findByTecnicoIdOrderByDiaSemanaAscHoraInicioAsc(Long tecnicoId);

    List<DisponibilidadTecnico> findByTecnicoIdAndDiaSemanaAndActivoTrue(Long tecnicoId, Integer diaSemana);

    long countByTecnicoId(Long tecnicoId);

    void deleteByTecnicoId(Long tecnicoId);
}
