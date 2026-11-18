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

        /** Consulta JPQL: Filtrar técnicos por estado y calificación mínima. */
        @Query("SELECT t FROM Tecnico t WHERE t.estado = :estado AND t.calificacion >= :minCalificacion ORDER BY t.calificacion DESC")
        List<Tecnico> buscarPorEstadoYCalificacionMinima(
                        @Param("estado") EstadoTecnico estado,
                        @Param("minCalificacion") Double minCalificacion);
}
