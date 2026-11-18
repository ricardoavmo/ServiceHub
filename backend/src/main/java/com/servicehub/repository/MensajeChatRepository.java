package com.servicehub.repository;

import com.servicehub.model.MensajeChat;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MensajeChatRepository extends JpaRepository<MensajeChat, Long> {
    List<MensajeChat> findBySolicitudIdOrderByTimestampAsc(Long solicitudId);
}
