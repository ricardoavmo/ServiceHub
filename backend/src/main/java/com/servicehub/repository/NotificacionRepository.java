package com.servicehub.repository;

import com.servicehub.model.Notificacion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NotificacionRepository extends JpaRepository<Notificacion, Long> {
    List<Notificacion> findByTargetRoleOrderByCreatedAtDesc(String targetRole);
}
