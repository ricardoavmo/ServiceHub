package com.servicehub.repository;

import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.SolicitudServicio;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Repositorio JPA para la entidad SolicitudServicio con consultas JPQL
 * personalizadas.
 */
public interface SolicitudRepository extends JpaRepository<SolicitudServicio, Long> {

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("SELECT s FROM SolicitudServicio s WHERE s.id = :id")
        Optional<SolicitudServicio> findByIdWithLock(@Param("id") Long id);

        List<SolicitudServicio> findByEstado(EstadoSolicitud estado);

        List<SolicitudServicio> findByClienteId(Long clienteId);

        List<SolicitudServicio> findByClienteIdOrderByFechaSolicitudDesc(Long clienteId);

        List<SolicitudServicio> findByTecnicoAsignadoId(Long tecnicoId);

        /**
         * Solicitudes visibles para un técnico: todas las dirigidas/asignadas a él
         * más las solicitudes abiertas sin técnico asignado de su especialidad.
         */
        @Query("SELECT s FROM SolicitudServicio s " +
                        "WHERE s.tecnicoAsignado.id = :tecnicoId " +
                        "OR (s.tecnicoAsignado IS NULL AND s.estado = com.servicehub.model.EstadoSolicitud.SOLICITADA AND s.especialidadRequerida.id = :especialidadId) " +
                        "ORDER BY s.fechaSolicitud DESC")
        List<SolicitudServicio> buscarVisiblesParaTecnico(
                        @Param("tecnicoId") Long tecnicoId,
                        @Param("especialidadId") Long especialidadId);

        /**
         * Verifica si existen solicitudes asociadas a un cliente (para validar
         * eliminación).
         */
        boolean existsByClienteId(Long clienteId);

        /** Consulta JPQL: Filtrar solicitudes por estado y distrito. */
        @Query("SELECT s FROM SolicitudServicio s WHERE s.estado = :estado AND LOWER(s.distrito.nombre) = LOWER(:distrito) ORDER BY s.fechaSolicitud DESC")
        List<SolicitudServicio> buscarPorEstadoYDistrito(
                        @Param("estado") EstadoSolicitud estado,
                        @Param("distrito") String distrito);

        /**
         * Consulta JPQL: Filtrar solicitudes por rango de fechas (intervalo semiabierto
         * robusto para MySQL).
         */
        @Query("SELECT s FROM SolicitudServicio s WHERE s.fechaSolicitud >= :desde AND s.fechaSolicitud < :hasta ORDER BY s.fechaSolicitud DESC")
        List<SolicitudServicio> buscarPorRangoFechas(
                        @Param("desde") LocalDateTime desde,
                        @Param("hasta") LocalDateTime hasta);

        /** Consulta JPQL: Filtrar solicitudes por ID de especialidad requerida. */
        @Query("SELECT s FROM SolicitudServicio s WHERE s.especialidadRequerida.id = :especialidadId ORDER BY s.fechaSolicitud DESC")
        List<SolicitudServicio> buscarPorEspecialidad(@Param("especialidadId") Long especialidadId);

        List<SolicitudServicio> findByFotoStorageKey(String fotoStorageKey);
}
