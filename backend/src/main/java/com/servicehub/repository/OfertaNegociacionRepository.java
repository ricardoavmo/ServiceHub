package com.servicehub.repository;

import com.servicehub.model.EstadoOferta;
import com.servicehub.model.OfertaNegociacion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface OfertaNegociacionRepository extends JpaRepository<OfertaNegociacion, Long> {

    List<OfertaNegociacion> findBySolicitudIdOrderByCreatedAtAsc(Long solicitudId);

    List<OfertaNegociacion> findBySolicitudIdOrderByIdAsc(Long solicitudId);

    Optional<OfertaNegociacion> findFirstBySolicitudIdAndEstadoOrderByIdDesc(Long solicitudId, EstadoOferta estado);

    @Query("SELECT COUNT(o) FROM OfertaNegociacion o WHERE o.solicitud.id = :solicitudId AND LOWER(o.byRole) = LOWER(:byRole) AND o.ronda > 0")
    long countCounterOffersByParty(@Param("solicitudId") Long solicitudId, @Param("byRole") String byRole);

    @Query("SELECT COALESCE(MAX(o.ronda), 0) FROM OfertaNegociacion o WHERE o.solicitud.id = :solicitudId")
    int findMaxRondaBySolicitudId(@Param("solicitudId") Long solicitudId);

    @Query("SELECT o FROM OfertaNegociacion o JOIN FETCH o.solicitud s WHERE o.estado = :estado AND o.expiresAt IS NOT NULL AND o.expiresAt < :now")
    List<OfertaNegociacion> findExpiredOffers(@Param("estado") EstadoOferta estado, @Param("now") LocalDateTime now);

    @Query("SELECT o FROM OfertaNegociacion o JOIN FETCH o.solicitud s WHERE o.estado = :estado AND o.expiryNotified = false AND o.expiresAt IS NOT NULL AND o.expiresAt > :now AND o.expiresAt <= :threshold")
    List<OfertaNegociacion> findExpiringSoonOffers(
            @Param("estado") EstadoOferta estado,
            @Param("now") LocalDateTime now,
            @Param("threshold") LocalDateTime threshold);
}
