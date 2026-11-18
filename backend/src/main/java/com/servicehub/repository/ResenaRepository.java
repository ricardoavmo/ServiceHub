package com.servicehub.repository;

import com.servicehub.model.Resena;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ResenaRepository extends JpaRepository<Resena, Long> {
    List<Resena> findByTargetTecnicoIdAndAuthorRoleOrderByCreatedAtDesc(Long tecnicoId, String authorRole);
    List<Resena> findBySolicitudId(Long solicitudId);
}
