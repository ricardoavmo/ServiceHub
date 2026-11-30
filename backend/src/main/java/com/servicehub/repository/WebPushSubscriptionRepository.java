package com.servicehub.repository;

import com.servicehub.model.WebPushSubscription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WebPushSubscriptionRepository extends JpaRepository<WebPushSubscription, Long> {

    List<WebPushSubscription> findByUsuarioId(Long usuarioId);

    Optional<WebPushSubscription> findByUsuarioIdAndEndpoint(Long usuarioId, String endpoint);
}
