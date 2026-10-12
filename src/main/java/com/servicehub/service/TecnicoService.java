package com.servicehub.service;

import com.servicehub.dto.TecnicoDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Tecnico;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.TecnicoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Servicio de negocio para técnicos: CRUD con baja lógica (EstadoTecnico.INACTIVO) y consultas JPQL. */
@Service
@RequiredArgsConstructor
public class TecnicoService {

    private final TecnicoRepository tecnicoRepository;
    private final EspecialidadRepository especialidadRepository;
    private final SolicitudRepository solicitudRepository;

    /** Lista todos los técnicos activos por defecto. */
    @Transactional(readOnly = true)
    public List<TecnicoDTO> listar() {
        return listar(false);
    }

    /** Lista técnicos activos por defecto, o todos si se solicita incluir inactivos. */
    @Transactional(readOnly = true)
    public List<TecnicoDTO> listar(boolean incluirInactivos) {
        if (incluirInactivos) {
            return tecnicoRepository.findAll().stream().map(this::toDTO).toList();
        }
        return tecnicoRepository.findAll().stream()
                .filter(t -> t.getEstado() != EstadoTecnico.INACTIVO)
                .map(this::toDTO)
                .toList();
    }

    /** Lista solo los técnicos con estado DISPONIBLE. */
    @Transactional(readOnly = true)
    public List<TecnicoDTO> listarDisponibles() {
        return tecnicoRepository.findByEstado(EstadoTecnico.DISPONIBLE).stream().map(this::toDTO).toList();
    }

    /** Consulta JPQL: Filtrar técnicos disponibles por calificación mínima. */
    @Transactional(readOnly = true)
    public List<TecnicoDTO> buscarPorCalificacionMinima(Double minCalificacion) {
        return tecnicoRepository.buscarPorEstadoYCalificacionMinima(EstadoTecnico.DISPONIBLE, minCalificacion)
                .stream().map(this::toDTO).toList();
    }

    /** Obtiene un técnico por su ID o lanza ResourceNotFoundException. */
    @Transactional(readOnly = true)
    public TecnicoDTO obtenerPorId(Long id) {
        return toDTO(findEntity(id));
    }

    /** Registra un nuevo técnico validando unicidad de DNI y resolviendo la especialidad. */
    @Transactional
    public TecnicoDTO crear(TecnicoDTO dto) {
        if (tecnicoRepository.existsByDni(dto.getDni())) {
            throw new IllegalArgumentException("Ya existe técnico con DNI: " + dto.getDni());
        }
        Especialidad esp = especialidadRepository.findById(dto.getEspecialidadId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Especialidad no encontrada id: " + dto.getEspecialidadId()));

        Tecnico tecnico = Tecnico.builder()
                .nombre(dto.getNombre()).apellido(dto.getApellido()).dni(dto.getDni())
                .telefono(dto.getTelefono()).email(dto.getEmail())
                .especialidad(esp).estado(EstadoTecnico.DISPONIBLE)
                .distrito(dto.getDistrito())
                .calificacion(dto.getCalificacion() != null ? dto.getCalificacion() : 5.0)
                .serviciosCompletados(0)
                .build();
        return toDTO(tecnicoRepository.save(tecnico));
    }

    /** Actualiza datos de un técnico existente. Si quien llama es TECNICO, valida ownership y no permite alterar su propia calificación. */
    @Transactional
    public TecnicoDTO actualizar(Long id, TecnicoDTO dto) {
        Tecnico tecnico = findEntity(id);

        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        boolean esAdmin = auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));

        if (!esAdmin && auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            String username = auth.getName();
            boolean esElMismoTecnico = username.equalsIgnoreCase(tecnico.getDni()) ||
                    (tecnico.getEmail() != null && username.equalsIgnoreCase(tecnico.getEmail()));
            if (!esElMismoTecnico) {
                throw new org.springframework.security.access.AccessDeniedException(
                        "No tienes permiso para modificar el perfil de otro técnico");
            }
        }

        if (dto.getEspecialidadId() != null) {
            Especialidad esp = especialidadRepository.findById(dto.getEspecialidadId())
                    .orElseThrow(() -> new ResourceNotFoundException(
                            "Especialidad no encontrada id: " + dto.getEspecialidadId()));
            tecnico.setEspecialidad(esp);
        }

        if (dto.getNombre() != null) tecnico.setNombre(dto.getNombre());
        if (dto.getApellido() != null) tecnico.setApellido(dto.getApellido());
        if (dto.getTelefono() != null) tecnico.setTelefono(dto.getTelefono());
        if (dto.getEmail() != null) tecnico.setEmail(dto.getEmail());
        if (dto.getDistrito() != null) tecnico.setDistrito(dto.getDistrito());

        // Solo administradores pueden calibrar la calificación directamente
        if (esAdmin && dto.getCalificacion() != null) {
            tecnico.setCalificacion(dto.getCalificacion());
        }

        return toDTO(tecnicoRepository.save(tecnico));
    }

    /** Baja lógica (Soft Delete): cambia estado a INACTIVO; bloquea si está OCUPADO o con solicitudes en curso. */
    @Transactional
    public void eliminar(Long id) {
        Tecnico tecnico = findEntity(id);
        if (tecnico.getEstado() == EstadoTecnico.OCUPADO) {
            throw new IllegalStateException("No se puede desactivar el técnico id: " + id + " porque se encuentra OCUPADO en un servicio activo");
        }

        // Verificar si tiene solicitudes activas (ASIGNADA o EN_PROCESO)
        boolean tieneTrabajosPendientes = solicitudRepository.findByTecnicoAsignadoId(id).stream()
                .anyMatch(s -> s.getEstado() == com.servicehub.model.EstadoSolicitud.ASIGNADA
                        || s.getEstado() == com.servicehub.model.EstadoSolicitud.EN_PROCESO);

        if (tieneTrabajosPendientes) {
            throw new IllegalStateException("No se puede desactivar el técnico id: " + id + " porque tiene solicitudes asignadas o en proceso pendientes de completar");
        }

        tecnico.setEstado(EstadoTecnico.INACTIVO);
        tecnicoRepository.save(tecnico);
    }

    /** Reactiva un técnico poniéndolo nuevamente en estado DISPONIBLE. */
    @Transactional
    public TecnicoDTO reactivar(Long id) {
        Tecnico tecnico = findEntity(id);
        tecnico.setEstado(EstadoTecnico.DISPONIBLE);
        return toDTO(tecnicoRepository.save(tecnico));
    }

    /** Busca la entidad Tecnico por ID o lanza ResourceNotFoundException. */
    public Tecnico findEntity(Long id) {
        return tecnicoRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + id));
    }

    /** Convierte entidad Tecnico a DTO de transferencia. */
    private TecnicoDTO toDTO(Tecnico t) {
        return TecnicoDTO.builder()
                .id(t.getId()).nombre(t.getNombre()).apellido(t.getApellido()).dni(t.getDni())
                .telefono(t.getTelefono()).email(t.getEmail())
                .especialidadId(t.getEspecialidad().getId()).especialidadNombre(t.getEspecialidad().getNombre())
                .estado(t.getEstado().name()).distrito(t.getDistrito()).calificacion(t.getCalificacion())
                .build();
    }
}
