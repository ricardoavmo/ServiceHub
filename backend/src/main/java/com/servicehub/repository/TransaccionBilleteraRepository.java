package com.servicehub.repository;

import com.servicehub.model.TransaccionBilletera;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TransaccionBilleteraRepository extends JpaRepository<TransaccionBilletera, Long> {
    List<TransaccionBilletera> findByTecnicoIdOrderByIdDesc(Long tecnicoId);
}
