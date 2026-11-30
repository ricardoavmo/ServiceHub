package com.servicehub.repository;

import com.servicehub.model.CuentaBancariaTecnico;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CuentaBancariaTecnicoRepository extends JpaRepository<CuentaBancariaTecnico, Long> {
    List<CuentaBancariaTecnico> findByTecnicoIdAndActivaTrueOrderByIdDesc(Long tecnicoId);
}
