package com.servicehub.service;

import com.servicehub.dto.TecnicoDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Tecnico;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.TecnicoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Servicio de negocio para técnicos: CRUD, filtrado por disponibilidad y resolución de especialidad. */
@Service
@RequiredArgsConstructor
public class TecnicoService {

    private final TecnicoRepository tecnicoRepository;
    private final EspecialidadRepository especialidadRepository;

    /** Lista todos los técnicos registrados. */
    public List<TecnicoDTO> listar() {
        return tecnicoRepository.findAll().stream().map(this::toDTO).toList();
    }

    /** Lista solo los técnicos con estado DISPONIBLE. */
    public List<TecnicoDTO> listarDisponibles() {
        return tecnicoRepository.findByEstado(EstadoTecnico.DISPONIBLE).stream().map(this::toDTO).toList();
    }

    /** Obtiene un técnico por su ID o lanza ResourceNotFoundException. */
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

    /** Actualiza datos de un técnico existente (nombre, apellido, teléfono, email, especialidad, distrito, calificación). */
    @Transactional
    public TecnicoDTO actualizar(Long id, TecnicoDTO dto) {
        Tecnico tecnico = findEntity(id);
        Especialidad esp = especialidadRepository.findById(dto.getEspecialidadId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Especialidad no encontrada id: " + dto.getEspecialidadId()));

        tecnico.setNombre(dto.getNombre());
        tecnico.setApellido(dto.getApellido());
        tecnico.setTelefono(dto.getTelefono());
        tecnico.setEmail(dto.getEmail());
        tecnico.setEspecialidad(esp);
        tecnico.setDistrito(dto.getDistrito());
        if (dto.getCalificacion() != null) {
            tecnico.setCalificacion(dto.getCalificacion());
        }
        return toDTO(tecnicoRepository.save(tecnico));
    }

    /** Elimina un técnico por su ID. */
    @Transactional
    public void eliminar(Long id) {
        Tecnico tecnico = findEntity(id);
        tecnicoRepository.delete(tecnico);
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
