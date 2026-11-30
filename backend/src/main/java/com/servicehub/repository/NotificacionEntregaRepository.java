package com.servicehub.repository;

import com.servicehub.model.NotificacionEntrega;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NotificacionEntregaRepository extends JpaRepository<NotificacionEntrega, Long> {

    List<NotificacionEntrega> findTop50ByUsuarioIdOrderByCreatedAtDesc(Long usuarioId);

    List<NotificacionEntrega> findTop100ByOrderByCreatedAtDesc();
}
