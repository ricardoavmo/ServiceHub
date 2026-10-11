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

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;

/** Servicio de negocio para solicitudes: creación, asignación, reasignación transaccional, diagnóstico y consultas JPQL. */
@Service
@RequiredArgsConstructor
public class SolicitudService {

    private final SolicitudRepository solicitudRepository;
    private final ClienteRepository clienteRepository;
    private final EspecialidadRepository especialidadRepository;
    private final TecnicoRepository tecnicoRepository;

    /** Lista todas las solicitudes registradas. */
    @Transactional(readOnly = true)
    public List<SolicitudDTO.Response> listar() {
        return solicitudRepository.findAll().stream().map(this::toResponse).toList();
    }

    /** Obtiene una solicitud por su ID o lanza ResourceNotFoundException. */
    @Transactional(readOnly = true)
    public SolicitudDTO.Response obtenerPorId(Long id) {
        return toResponse(findEntity(id));
    }

    /** Consulta JPQL: Filtrar solicitudes por estado y distrito. */
    @Transactional(readOnly = true)
    public List<SolicitudDTO.Response> buscarPorEstadoYDistrito(EstadoSolicitud estado, String distrito) {
        return solicitudRepository.buscarPorEstadoYDistrito(estado, distrito).stream().map(this::toResponse).toList();
    }

    /** Consulta JPQL: Filtrar solicitudes por rango de fechas (intervalo semiabierto). */
    @Transactional(readOnly = true)
    public List<SolicitudDTO.Response> buscarPorRangoFechas(LocalDate desde, LocalDate hasta) {
        LocalDateTime desdeTime = desde.atStartOfDay();
        LocalDateTime hastaExcluyente = hasta.plusDays(1).atStartOfDay();
        return solicitudRepository.buscarPorRangoFechas(desdeTime, hastaExcluyente).stream().map(this::toResponse).toList();
    }

    /** Consulta JPQL: Filtrar solicitudes por especialidad requerida. */
    @Transactional(readOnly = true)
    public List<SolicitudDTO.Response> buscarPorEspecialidad(Long especialidadId) {
        return solicitudRepository.buscarPorEspecialidad(especialidadId).stream().map(this::toResponse).toList();
    }

    /** Crea una nueva solicitud en estado SOLICITADA, vinculada a un cliente y especialidad existentes. */
    @Transactional
    public SolicitudDTO.Response crear(SolicitudDTO.CreateRequest dto) {
        Cliente cliente = clienteRepository.findById(dto.getClienteId())
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado id: " + dto.getClienteId()));
        if (!cliente.isActivo()) {
            throw new IllegalStateException("El cliente id: " + dto.getClienteId() + " está inactivo y no puede crear solicitudes");
        }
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

        Long espId = sol.getEspecialidadRequerida().getId();
        String distrito = sol.getDistrito();

        List<Tecnico> candidatos = tecnicoRepository.findByEspecialidadIdAndDistritoAndEstado(
                espId, distrito, EstadoTecnico.DISPONIBLE);

        if (candidatos.isEmpty()) {
            candidatos = tecnicoRepository.findByEspecialidadIdAndEstado(espId, EstadoTecnico.DISPONIBLE);
        }

        if (candidatos.isEmpty()) {
            throw new IllegalStateException(
                    "No hay técnicos DISPONIBLES para la especialidad: " + sol.getEspecialidadRequerida().getNombre());
        }

        Tecnico elegido = candidatos.stream()
                .min(Comparator.comparingDouble((Tecnico t) -> t.getCalificacion()).reversed()
                        .thenComparingInt(t -> t.getServiciosCompletados()))
                .orElseThrow();

        return asignarTecnico(sol, elegido);
    }

    /** Asignación manual de un técnico a una solicitud en estado SOLICITADA. */
    @Transactional
    public SolicitudDTO.Response asignarManualmente(Long solicitudId, Long tecnicoId) {
        SolicitudServicio sol = findEntity(solicitudId);
        if (sol.getEstado() != EstadoSolicitud.SOLICITADA) {
            throw new IllegalStateException(
                    "Solo solicitudes SOLICITADAS pueden asignarse. Estado actual: " + sol.getEstado());
        }

        Tecnico tecnico = tecnicoRepository.findById(tecnicoId)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + tecnicoId));

        if (tecnico.getEstado() != EstadoTecnico.DISPONIBLE) {
            throw new IllegalStateException("El técnico no está DISPONIBLE. Estado actual: " + tecnico.getEstado());
        }

        if (!tecnico.getEspecialidad().getId().equals(sol.getEspecialidadRequerida().getId())) {
            throw new IllegalArgumentException("La especialidad del técnico ("
                    + tecnico.getEspecialidad().getNombre() + ") no coincide con la requerida: "
                    + sol.getEspecialidadRequerida().getNombre());
        }

        return asignarTecnico(sol, tecnico);
    }

    /**
     * Operación transaccional de reasignación: demuestra atomicidad y reversión (rollback).
     * Paso 1 (Escritura): Libera al técnico anterior (DISPONIBLE).
     * Paso 2 (Validación intencional post-escritura): Valida al nuevo técnico. Si no está disponible o no cumple,
     * lanza IllegalStateException provocando rollback automático del Paso 1.
     */
    @Transactional
    public SolicitudDTO.Response reasignarTecnico(Long solicitudId, Long nuevoTecnicoId) {
        SolicitudServicio sol = findEntity(solicitudId);
        if (sol.getEstado() != EstadoSolicitud.ASIGNADA) {
            throw new IllegalStateException("Solo solicitudes en estado ASIGNADA pueden ser reasignadas. Estado actual: " + sol.getEstado());
        }

        Tecnico tecnicoAnterior = sol.getTecnicoAsignado();
        if (tecnicoAnterior == null) {
            throw new IllegalStateException("La solicitud no cuenta con un técnico asignado actualmente");
        }

        // PASO 1 (Escritura previa): Liberar al técnico anterior
        tecnicoAnterior.setEstado(EstadoTecnico.DISPONIBLE);
        tecnicoRepository.save(tecnicoAnterior);

        // PASO 2 (Validación intencional para demostrar rollback):
        Tecnico nuevoTecnico = tecnicoRepository.findById(nuevoTecnicoId)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico nuevo no encontrado id: " + nuevoTecnicoId));

        if (nuevoTecnico.getEstado() != EstadoTecnico.DISPONIBLE) {
            // Provoca RuntimeException -> Spring hace rollback del Paso 1
            throw new IllegalStateException("El nuevo técnico no está DISPONIBLE (estado: " + nuevoTecnico.getEstado() + ")");
        }

        if (!nuevoTecnico.getEspecialidad().getId().equals(sol.getEspecialidadRequerida().getId())) {
            // Provoca RuntimeException -> Spring hace rollback del Paso 1
            throw new IllegalStateException("El nuevo técnico no cuenta con la especialidad requerida: "
                    + sol.getEspecialidadRequerida().getNombre());
        }

        // PASO 3: Asignar nuevo técnico y confirmar transacción
        nuevoTecnico.setEstado(EstadoTecnico.OCUPADO);
        tecnicoRepository.save(nuevoTecnico);

        sol.setTecnicoAsignado(nuevoTecnico);
        sol.setFechaAsignacion(LocalDateTime.now());
        return toResponse(solicitudRepository.save(sol));
    }

    /** Registra diagnóstico técnico y cambia estado ASIGNADA → EN_PROCESO. */
    @Transactional
    public SolicitudDTO.Response diagnosticar(Long id, String diagnostico) {
        return registrarDiagnostico(id, diagnostico);
    }

    /** Registra diagnóstico técnico y cambia estado ASIGNADA → EN_PROCESO. */
    @Transactional
    public SolicitudDTO.Response registrarDiagnostico(Long id, String diagnostico) {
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

    private SolicitudDTO.Response asignarTecnico(SolicitudServicio sol, Tecnico tecnico) {
        sol.setTecnicoAsignado(tecnico);
        sol.setEstado(EstadoSolicitud.ASIGNADA);
        sol.setFechaAsignacion(LocalDateTime.now());
        tecnico.setEstado(EstadoTecnico.OCUPADO);
        tecnicoRepository.save(tecnico);
        return toResponse(solicitudRepository.save(sol));
    }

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
