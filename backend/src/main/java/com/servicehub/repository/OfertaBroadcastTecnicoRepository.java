package com.servicehub.repository;

import com.servicehub.model.EstadoBroadcastOferta;
import com.servicehub.model.OfertaBroadcastTecnico;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface OfertaBroadcastTecnicoRepository extends JpaRepository<OfertaBroadcastTecnico, Long> {

    List<OfertaBroadcastTecnico> findBySolicitudIdOrderByPuntajeDesc(Long solicitudId);

    List<OfertaBroadcastTecnico> findBySolicitudIdAndEstado(Long solicitudId, EstadoBroadcastOferta estado);

    Optional<OfertaBroadcastTecnico> findFirstBySolicitudIdAndTecnicoIdOrderByIdDesc(Long solicitudId, Long tecnicoId);

    @Query("""
            SELECT o FROM OfertaBroadcastTecnico o
            JOIN FETCH o.solicitud s
            JOIN FETCH s.cliente
            JOIN FETCH s.especialidadRequerida
            LEFT JOIN FETCH s.distrito
            WHERE o.tecnico.id = :tecnicoId
              AND o.estado = com.servicehub.model.EstadoBroadcastOferta.PENDIENTE
              AND o.expiraEn >= :now
              AND s.tecnicoAsignado IS NULL
              AND s.estado = com.servicehub.model.EstadoSolicitud.SOLICITADA
            ORDER BY o.puntaje DESC, o.enviadaEn DESC
            """)
    List<OfertaBroadcastTecnico> findInvitacionesActivasParaTecnico(
            @Param("tecnicoId") Long tecnicoId,
            @Param("now") LocalDateTime now);

    long countByTecnicoId(Long tecnicoId);

    long countByTecnicoIdAndEstado(Long tecnicoId, EstadoBroadcastOferta estado);

    boolean existsBySolicitudIdAndTecnicoId(Long solicitudId, Long tecnicoId);
}
