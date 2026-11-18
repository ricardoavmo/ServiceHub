package com.servicehub.repository;

import com.servicehub.model.PortfolioWork;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PortfolioWorkRepository extends JpaRepository<PortfolioWork, Long> {
    List<PortfolioWork> findByTecnicoIdOrderByIdDesc(Long tecnicoId);
}
