package com.servicehub.repository;

import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Tecnico;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
 * Repositorio JPA para la entidad Tecnico con consultas JPQL personalizadas.
 */
public interface TecnicoRepository extends JpaRepository<Tecnico, Long> {

        List<Tecnico> findByEstado(EstadoTecnico estado);

        List<Tecnico> findByEspecialidadIdAndEstado(Long especialidadId, EstadoTecnico estado);

        @Query("SELECT t FROM Tecnico t WHERE t.especialidad.id = :especialidadId AND LOWER(t.distrito.nombre) = LOWER(:distrito) AND t.estado = :estado")
        List<Tecnico> findByEspecialidadIdAndDistritoAndEstado(
                        @Param("especialidadId") Long especialidadId,
                        @Param("distrito") String distrito,
                        @Param("estado") EstadoTecnico estado);

        boolean existsByDni(String dni);

        java.util.Optional<Tecnico> findByDni(String dni);

        java.util.Optional<Tecnico> findByEmail(String email);

        java.util.Optional<Tecnico> findByEmailIgnoreCase(String email);

        /** Bloqueo pesimista para serializar retiros concurrentes sobre la billetera del mismo técnico. */
        @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        @Query("SELECT t FROM Tecnico t WHERE t.id = :id")
        java.util.Optional<Tecnico> findByIdWithLock(@Param("id") Long id);

        /** Consulta JPQL: Filtrar técnicos por estado y calificación mínima. */
        @Query("SELECT t FROM Tecnico t WHERE t.estado = :estado AND t.calificacion >= :minCalificacion ORDER BY t.calificacion DESC")
        List<Tecnico> buscarPorEstadoYCalificacionMinima(
                        @Param("estado") EstadoTecnico estado,
                        @Param("minCalificacion") Double minCalificacion);

        /**
         * Consulta nativa con fórmula de Haversine (compatible con MySQL y H2):
         * ordena técnicos disponibles por cercanía al domicilio del servicio y luego por calificación.
         */
        @Query(value = """
                        SELECT t.* FROM tecnicos t
                        WHERE t.especialidad_id = :especialidadId
                          AND t.estado = :estado
                          AND t.latitud IS NOT NULL
                          AND t.longitud IS NOT NULL
                        ORDER BY (
                            6371.0 * ACOS(
                                LEAST(1.0, GREATEST(-1.0,
                                    COS(RADIANS(:lat)) * COS(RADIANS(t.latitud)) *
                                    COS(RADIANS(t.longitud) - RADIANS(:lng)) +
                                    SIN(RADIANS(:lat)) * SIN(RADIANS(t.latitud))
                                ))
                            )
                        ) ASC, t.calificacion DESC, t.servicios_completados ASC
                        """, nativeQuery = true)
        List<Tecnico> findDisponiblesOrdenadosPorCercania(
                        @Param("especialidadId") Long especialidadId,
                        @Param("estado") String estado,
                        @Param("lat") Double lat,
                        @Param("lng") Double lng);
}
