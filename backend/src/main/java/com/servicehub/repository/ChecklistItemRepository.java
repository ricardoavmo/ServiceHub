package com.servicehub.repository;

import com.servicehub.model.ChecklistItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChecklistItemRepository extends JpaRepository<ChecklistItem, Long> {
    List<ChecklistItem> findBySolicitudIdOrderByIdAsc(Long solicitudId);
}
