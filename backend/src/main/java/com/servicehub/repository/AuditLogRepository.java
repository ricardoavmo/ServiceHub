package com.servicehub.repository;

import com.servicehub.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findTop100ByOrderByTimestampDesc();
    boolean existsByActorAndActionAndTarget(String actor, String action, String target);
}
