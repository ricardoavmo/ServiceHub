package com.servicehub.repository;

import com.servicehub.model.EventoTimeline;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface EventoTimelineRepository extends JpaRepository<EventoTimeline, Long> {
    List<EventoTimeline> findBySolicitudIdOrderByTimestampAsc(Long solicitudId);
}
