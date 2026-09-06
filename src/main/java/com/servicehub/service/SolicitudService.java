package com.servicehub.service;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.model.Tecnico;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.TecnicoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;

/** Servicio de negocio para solicitudes: creación, asignación, diagnóstico, completado y cancelación. */
@Service
@RequiredArgsConstructor
public class SolicitudService {

    private final SolicitudRepository solicitudRepository;
    private final ClienteRepository clienteRepository;
    private final EspecialidadRepository especialidadRepository;
    private final TecnicoRepository tecnicoRepository;

    /** Lista todas las solicitudes registradas. */
    public List<SolicitudDTO.Response> listar() {
        return solicitudRepository.findAll().stream().map(this::toResponse).toList();
    }

    /** Obtiene una solicitud por su ID o lanza ResourceNotFoundException. */
    public SolicitudDTO.Response obtenerPorId(Long id) {
        return toResponse(findEntity(id));
    }

    /** Crea una nueva solicitud en estado SOLICITADA, vinculada a un cliente y especialidad existentes. */
    @Transactional
    public SolicitudDTO.Response crear(SolicitudDTO.CreateRequest dto) {
        Cliente cliente = clienteRepository.findById(dto.getClienteId())
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado id: " + dto.getClienteId()));
        Especialidad esp = especialidadRepository.findById(dto.getEspecialidadRequeridaId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Especialidad no encontrada id: " + dto.getEspecialidadRequeridaId()));

        SolicitudServicio solicitud = SolicitudServicio.builder()
                .titulo(dto.getTitulo()).descripcion(dto.getDescripcion())
                .direccionServicio(dto.getDireccionServicio()).distrito(dto.getDistrito())
                .prioridad(dto.getPrioridad()).estado(EstadoSolicitud.SOLICITADA)
                .fechaSolicitud(LocalDateTime.now())
                .cliente(cliente).especialidadRequerida(esp)
                .build();
        return toResponse(solicitudRepository.save(solicitud));
    }

    /** Asignación automática: prioriza distrito, luego cualquier ubicación; ordena por calificación y menor carga. */
    @Transactional
    public SolicitudDTO.Response asignarAutomaticamente(Long solicitudId) {
        SolicitudServicio sol = findEntity(solicitudId);
        if (sol.getEstado() != EstadoSolicitud.SOLICITADA) {
            throw new IllegalStateException(
                    "Solo solicitudes SOLICITADAS pueden asignarse. Estado actual: " + sol.getEstado());
        }

        // 1. Filtrar por especialidad + DISPONIBLE + mismo distrito (prioridad
        // ubicación)
        List<Tecnico> candidatos = tecnicoRepository
                .findByEspecialidadIdAndDistritoAndEstado(sol.getEspecialidadRequerida().getId(), sol.getDistrito(),
                        EstadoTecnico.DISPONIBLE);

        // 2. Si no hay en distrito, buscar en cualquier distrito con misma especialidad
        if (candidatos.isEmpty()) {
            candidatos = tecnicoRepository
                    .findByEspecialidadIdAndEstado(sol.getEspecialidadRequerida().getId(), EstadoTecnico.DISPONIBLE);
        }
        if (candidatos.isEmpty()) {
            throw new IllegalStateException(
                    "No hay técnicos DISPONIBLES con especialidad " + sol.getEspecialidadRequerida().getNombre());
        }

        // 3. Ordenar: mejor calificación primero, luego menor carga (lambdas explícitas
        // para null-safety)
        Tecnico mejor = candidatos.stream()
                .sorted(Comparator.comparing((Tecnico t) -> t.getCalificacion()).reversed()
                        .thenComparing((Tecnico t) -> t.getServiciosCompletados()))
                .findFirst().orElseThrow();

        return asignarTecnico(sol, mejor);
    }

    /** Asigna manualmente un técnico específico validando disponibilidad y especialidad. */
    @Transactional
    public SolicitudDTO.Response asignarManualmente(Long solicitudId, Long tecnicoId) {
        SolicitudServicio sol = findEntity(solicitudId);
        Tecnico tecnico = tecnicoRepository.findById(tecnicoId)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + tecnicoId));

        if (tecnico.getEstado() != EstadoTecnico.DISPONIBLE) {
            throw new IllegalStateException("Técnico no disponible: " + tecnico.getEstado());
        }
        if (!tecnico.getEspecialidad().getId().equals(sol.getEspecialidadRequerida().getId())) {
            throw new IllegalArgumentException("Especialidad del técnico (" + tecnico.getEspecialidad().getNombre()
                    + ") no coincide con la requerida (" + sol.getEspecialidadRequerida().getNombre() + ")");
        }
        return asignarTecnico(sol, tecnico);
    }

    /** Registra diagnóstico y pasa a EN_PROCESO; solo válido desde ASIGNADA. */
    @Transactional
    public SolicitudDTO.Response diagnosticar(Long id, String diagnostico) {
        SolicitudServicio sol = findEntity(id);
        if (sol.getEstado() != EstadoSolicitud.ASIGNADA) {
            throw new IllegalStateException(
                    "Solo solicitudes ASIGNADAS pueden pasar a EN_PROCESO. Estado actual: " + sol.getEstado());
        }
        sol.setDiagnostico(diagnostico);
        sol.setEstado(EstadoSolicitud.EN_PROCESO);
        return toResponse(solicitudRepository.save(sol));
    }

    /** Completa solicitud EN_PROCESO → COMPLETADA, libera técnico e incrementa su contador. */
    @Transactional
    public SolicitudDTO.Response completar(Long id) {
        SolicitudServicio sol = findEntity(id);
        if (sol.getEstado() != EstadoSolicitud.EN_PROCESO) {
            throw new IllegalStateException(
                    "Solo solicitudes EN_PROCESO pueden completarse. Estado actual: " + sol.getEstado());
        }
        sol.setEstado(EstadoSolicitud.COMPLETADA);
        sol.setFechaCompletada(LocalDateTime.now());

        // Liberar técnico y sumar servicio completado
        Tecnico tecnico = sol.getTecnicoAsignado();
        tecnico.setEstado(EstadoTecnico.DISPONIBLE);
        tecnico.setServiciosCompletados(tecnico.getServiciosCompletados() + 1);
        tecnicoRepository.save(tecnico);

        return toResponse(solicitudRepository.save(sol));
    }

    /** Cancela una solicitud (borrado lógico → CANCELADA); no permite cancelar COMPLETADA, libera técnico si aplica. */
    @Transactional
    public SolicitudDTO.Response cancelar(Long id) {
        SolicitudServicio sol = findEntity(id);
        if (sol.getEstado() == EstadoSolicitud.COMPLETADA) {
            throw new IllegalStateException("No se puede cancelar una solicitud ya completada");
        }
        sol.setEstado(EstadoSolicitud.CANCELADA);

        // Si tiene técnico asignado y está OCUPADO, liberarlo
        if (sol.getTecnicoAsignado() != null
                && sol.getTecnicoAsignado().getEstado() == EstadoTecnico.OCUPADO) {
            Tecnico tecnico = sol.getTecnicoAsignado();
            tecnico.setEstado(EstadoTecnico.DISPONIBLE);
            tecnicoRepository.save(tecnico);
        }
        return toResponse(solicitudRepository.save(sol));
    }

    /** Busca la entidad SolicitudServicio por ID o lanza ResourceNotFoundException. */
    public SolicitudServicio findEntity(Long id) {
        return solicitudRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + id));
    }

    // ── Métodos privados ──────────────────────────────────────────────────

    /** Ejecuta la asignación de un técnico a una solicitud (usado por asignación auto y manual). */
    private SolicitudDTO.Response asignarTecnico(SolicitudServicio sol, Tecnico tecnico) {
        sol.setTecnicoAsignado(tecnico);
        sol.setEstado(EstadoSolicitud.ASIGNADA);
        sol.setFechaAsignacion(LocalDateTime.now());
        tecnico.setEstado(EstadoTecnico.OCUPADO);
        tecnicoRepository.save(tecnico);
        return toResponse(solicitudRepository.save(sol));
    }

    /** Mapea entidad SolicitudServicio a DTO de respuesta. */
    private SolicitudDTO.Response toResponse(SolicitudServicio s) {
        return SolicitudDTO.Response.builder()
                .id(s.getId()).titulo(s.getTitulo()).descripcion(s.getDescripcion())
                .direccionServicio(s.getDireccionServicio()).distrito(s.getDistrito())
                .prioridad(s.getPrioridad()).estado(s.getEstado())
                .fechaSolicitud(s.getFechaSolicitud()).fechaAsignacion(s.getFechaAsignacion())
                .fechaCompletada(s.getFechaCompletada())
                .clienteId(s.getCliente().getId())
                .clienteNombre(s.getCliente().getNombre() + " " + s.getCliente().getApellido())
                .especialidadRequeridaId(s.getEspecialidadRequerida().getId())
                .especialidadNombre(s.getEspecialidadRequerida().getNombre())
                .tecnicoAsignadoId(s.getTecnicoAsignado() != null ? s.getTecnicoAsignado().getId() : null)
                .tecnicoNombre(s.getTecnicoAsignado() != null
                        ? s.getTecnicoAsignado().getNombre() + " " + s.getTecnicoAsignado().getApellido()
                        : null)
                .diagnostico(s.getDiagnostico())
                .build();
    }
}
