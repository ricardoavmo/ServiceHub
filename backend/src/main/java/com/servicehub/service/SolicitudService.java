package com.servicehub.service;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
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
    private final UsuarioRepository usuarioRepository;
    private final com.servicehub.repository.DistritoRepository distritoRepository;
    private final com.servicehub.service.storage.FileStorageService fileStorageService;
    private final com.servicehub.service.notification.ExternalNotificationService externalNotificationService;
    private final com.servicehub.repository.OfertaNegociacionRepository ofertaNegociacionRepository;
    private final com.servicehub.repository.ConfiguracionPlataformaRepository configuracionPlataformaRepository;

    @org.springframework.context.annotation.Lazy
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AsignacionInteligenteService asignacionInteligenteService;

    @org.springframework.context.annotation.Lazy
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AgendaTecnicoService agendaTecnicoService;

    /** Lista todas las solicitudes registradas. */
    @Transactional(readOnly = true)
    public List<SolicitudDTO.Response> listar() {
        return solicitudRepository.findAll().stream().map(this::toResponse).toList();
    }

    /** Lista solicitudes filtradas por cliente específico (más recientes primero). */
    @Transactional(readOnly = true)
    public List<SolicitudDTO.Response> listarPorCliente(Long clienteId) {
        return solicitudRepository.findByClienteIdOrderByFechaSolicitudDesc(clienteId).stream().map(this::toResponse).toList();
    }

    /** Lista solicitudes asociadas al usuario autenticado (si es cliente, sus solicitudes; si es técnico, sus asignadas/recibidas; si es admin, todas). */
    @Transactional(readOnly = true)
    public List<SolicitudDTO.Response> listarPorUsuario(String username) {
        return usuarioRepository.findByUsername(username)
                .map(usuario -> {
                    if (usuario.getRol() == com.servicehub.model.Rol.CLIENTE && usuario.getCliente() != null) {
                        return listarPorCliente(usuario.getCliente().getId());
                    } else if (usuario.getRol() == com.servicehub.model.Rol.TECNICO) {
                        Tecnico tecnico = usuario.getTecnico();
                        if (tecnico == null) {
                            tecnico = tecnicoRepository.findAll().stream()
                                    .filter(t -> t.getDni().equalsIgnoreCase(username)
                                            || (t.getEmail() != null && t.getEmail().equalsIgnoreCase(username)))
                                    .findFirst()
                                    .orElse(null);
                        }
                        if (tecnico == null) {
                            return List.<SolicitudDTO.Response>of();
                        }
                        Long especialidadId = tecnico.getEspecialidad() != null ? tecnico.getEspecialidad().getId() : -1L;
                        return solicitudRepository.buscarVisiblesParaTecnico(tecnico.getId(), especialidadId)
                                .stream()
                                .map(this::toResponse)
                                .toList();
                    }
                    return listar();
                })
                .orElseGet(this::listar);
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

    /** Crea una nueva solicitud en estado SOLICITADA. Si el usuario es CLIENTE, infiere su clienteId de sesión. */
    @Transactional
    public SolicitudDTO.Response crear(SolicitudDTO.CreateRequest dto) {
        Long clienteId = dto.getClienteId();

        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            var optUser = usuarioRepository.findByUsername(auth.getName());
            if (optUser.isPresent() && optUser.get().getRol() == com.servicehub.model.Rol.CLIENTE) {
                if (optUser.get().getCliente() == null) {
                    throw new IllegalStateException("El usuario actual no tiene un perfil de cliente registrado");
                }
                Long miClienteId = optUser.get().getCliente().getId();
                // Si el cliente envía un clienteId en el payload y no coincide con su propio ID, se bloquea explícitamente
                if (clienteId != null && !clienteId.equals(miClienteId)) {
                    throw new IllegalArgumentException("No tienes autorización para registrar solicitudes a nombre de otro cliente (ID no coincide con tu sesión)");
                }
                // Se asigna automáticamente su propio ID
                clienteId = miClienteId;
            }
        }

        if (clienteId == null) {
            throw new IllegalArgumentException("El clienteId es obligatorio para registrar la solicitud");
        }

        final Long resolvedClienteId = clienteId;
        Cliente cliente = clienteRepository.findById(resolvedClienteId)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado id: " + resolvedClienteId));
        if (!cliente.isActivo()) {
            throw new IllegalStateException("El cliente id: " + resolvedClienteId + " está inactivo y no puede crear solicitudes");
        }
        Especialidad esp = especialidadRepository.findById(dto.getEspecialidadRequeridaId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Especialidad no encontrada id: " + dto.getEspecialidadRequeridaId()));

        if (dto.getPresupuestoPropuesto() != null && dto.getPresupuestoPropuesto() <= 0) {
            throw new IllegalArgumentException("El presupuesto propuesto debe ser un monto positivo mayor a 0");
        }
        if (dto.getPresupuestoPropuesto() != null && configuracionPlataformaRepository != null) {
            var cfg = configuracionPlataformaRepository.findById(1L).orElse(null);
            double minP = cfg != null && cfg.getMinPresupuestoPlataforma() != null ? cfg.getMinPresupuestoPlataforma() : 30.0;
            double maxP = cfg != null && cfg.getMaxPresupuestoPlataforma() != null ? cfg.getMaxPresupuestoPlataforma() : 50000.0;
            if (dto.getPresupuestoPropuesto() < minP || dto.getPresupuestoPropuesto() > maxP) {
                throw new IllegalArgumentException(
                        String.format(java.util.Locale.US,
                                "El presupuesto propuesto debe estar entre S/ %.2f y S/ %.2f.",
                                minP, maxP));
            }
        }

        if (dto.getFechaProgramada() != null && !dto.getFechaProgramada().isBlank()) {
            try {
                LocalDate fechaProg = LocalDate.parse(dto.getFechaProgramada().trim());
                if (dto.getHoraProgramada() != null && !dto.getHoraProgramada().isBlank()) {
                    LocalTime horaProg = LocalTime.parse(dto.getHoraProgramada().trim());
                    LocalDateTime fechaHoraProg = LocalDateTime.of(fechaProg, horaProg);
                    if (fechaHoraProg.isBefore(LocalDateTime.now().minusMinutes(1))) {
                        throw new IllegalArgumentException("La fecha y hora programada no puede ser anterior a la actual");
                    }
                } else if (fechaProg.isBefore(LocalDate.now())) {
                    throw new IllegalArgumentException("La fecha programada no puede ser anterior a la fecha actual");
                }
            } catch (DateTimeParseException ex) {
                throw new IllegalArgumentException("Formato de fecha u hora programada inválido");
            }
        }

        Tecnico tecnicoPreferido = dto.getTecnicoId() != null
                ? tecnicoRepository.findById(dto.getTecnicoId()).orElse(null)
                : null;

        if (tecnicoPreferido != null && dto.getDistrito() != null && !dto.getDistrito().isBlank()) {
            String distritoSolicitado = dto.getDistrito().trim();
            boolean cubreDistrito = (tecnicoPreferido.getDistritosCobertura() != null && !tecnicoPreferido.getDistritosCobertura().isEmpty())
                    ? tecnicoPreferido.getDistritosCobertura().stream()
                            .anyMatch(d -> d.getNombre().equalsIgnoreCase(distritoSolicitado))
                    : (tecnicoPreferido.getDistrito() != null
                            && tecnicoPreferido.getDistrito().getNombre().equalsIgnoreCase(distritoSolicitado));
            if (!cubreDistrito) {
                throw new IllegalArgumentException(
                        "El técnico seleccionado no brinda cobertura en el distrito: " + distritoSolicitado);
            }
        }

        Double destLat = dto.getLatitudServicio() != null ? dto.getLatitudServicio()
                : (cliente.getLatitud() != null ? cliente.getLatitud() : -12.1244);
        Double destLng = dto.getLongitudServicio() != null ? dto.getLongitudServicio()
                : (cliente.getLongitud() != null ? cliente.getLongitud() : -77.0295);

        if (tecnicoPreferido != null && agendaTecnicoService != null) {
            agendaTecnicoService.validarDisponibilidadYSolapamiento(
                    tecnicoPreferido,
                    dto.getFechaProgramada(),
                    dto.getHoraProgramada(),
                    destLat,
                    destLng,
                    null);
        }

        SolicitudServicio solicitud = SolicitudServicio.builder()
                .titulo(dto.getTitulo()).descripcion(dto.getDescripcion())
                .direccionServicio(dto.getDireccionServicio())
                .latitudServicio(destLat)
                .longitudServicio(destLng)
                .distrito(resolverDistrito(dto.getDistrito()))
                .prioridad(dto.getPrioridad()).estado(EstadoSolicitud.SOLICITADA)
                .fechaSolicitud(LocalDateTime.now())
                .cliente(cliente).especialidadRequerida(esp)
                .tecnicoAsignado(tecnicoPreferido)
                .esAbierta(tecnicoPreferido == null)
                .fechaProgramada(dto.getFechaProgramada())
                .horaProgramada(dto.getHoraProgramada())
                .presupuestoPropuesto(dto.getPresupuestoPropuesto())
                .montoAcordado(dto.getPresupuestoPropuesto())
                .codigo("SH-2026-" + String.format("%04d", (int) (System.currentTimeMillis() % 10000)))
                .build();
        solicitud.setTracking(com.servicehub.model.TrackingServicio.builder()
                .solicitud(solicitud)
                .clienteLat(destLat)
                .clienteLng(destLng)
                .build());
        solicitud.setPago(com.servicehub.model.PagoServicio.builder().solicitud(solicitud).build());
        SolicitudServicio saved = solicitudRepository.save(solicitud);
        if (saved.getTecnicoAsignado() == null && asignacionInteligenteService != null) {
            asignacionInteligenteService.difundirSolicitudAbierta(saved, 1, null);
        }
        if (saved.getTecnicoAsignado() != null
                && saved.getPresupuestoPropuesto() != null
                && saved.getPresupuestoPropuesto() > 0
                && ofertaNegociacionRepository != null) {
            int vigMin = 60;
            if (configuracionPlataformaRepository != null) {
                var cfg = configuracionPlataformaRepository.findById(1L).orElse(null);
                if (cfg != null && cfg.getVigenciaOfertaMinutos() != null) {
                    vigMin = cfg.getVigenciaOfertaMinutos();
                }
            }
            LocalDateTime now = LocalDateTime.now();
            ofertaNegociacionRepository.save(com.servicehub.model.OfertaNegociacion.builder()
                    .solicitud(saved)
                    .byRole("cliente")
                    .byName((cliente.getNombre() + " " + cliente.getApellido()).trim())
                    .amount(Math.round(saved.getPresupuestoPropuesto() * 100.0) / 100.0)
                    .comment("Propuesta inicial de presupuesto del cliente")
                    .estado(com.servicehub.model.EstadoOferta.PENDIENTE)
                    .ronda(0)
                    .createdAt(now)
                    .expiresAt(vigMin > 0 ? now.plusMinutes(vigMin) : null)
                    .build());
        }
        if (saved.getTecnicoAsignado() != null && externalNotificationService != null) {
            externalNotificationService.notifyTecnicoAsync(
                    saved.getTecnicoAsignado(),
                    com.servicehub.model.TipoEventoNotificacion.SOLICITUD_NUEVA,
                    java.util.Map.of(
                            "codigo", saved.getCodigo() != null ? saved.getCodigo() : "#" + saved.getId(),
                            "detalle", saved.getTitulo()));
        }
        return toResponse(saved);
    }

    /** Asignación automática: prioriza cercanía por Haversine (y luego calificación), con fallback a distrito. */
    @Transactional
    public SolicitudDTO.Response asignarAutomaticamente(Long solicitudId) {
        SolicitudServicio sol = findEntity(solicitudId);
        if (sol.getEstado() != EstadoSolicitud.SOLICITADA) {
            throw new IllegalStateException(
                    "Solo solicitudes SOLICITADAS pueden asignarse. Estado actual: " + sol.getEstado());
        }

        if (asignacionInteligenteService != null) {
            Tecnico mejor = asignacionInteligenteService.seleccionarMejorTecnico(sol);
            if (mejor != null) {
                return asignarTecnico(sol, mejor);
            }
        }

        Long espId = sol.getEspecialidadRequerida().getId();
        Double targetLat = sol.getLatitudServicio() != null ? sol.getLatitudServicio()
                : (sol.getCliente() != null ? sol.getCliente().getLatitud() : null);
        Double targetLng = sol.getLongitudServicio() != null ? sol.getLongitudServicio()
                : (sol.getCliente() != null ? sol.getCliente().getLongitud() : null);

        if (targetLat != null && targetLng != null) {
            List<Tecnico> cercanos = tecnicoRepository.findDisponiblesOrdenadosPorCercania(
                    espId, EstadoTecnico.DISPONIBLE.name(), targetLat, targetLng);
            if (!cercanos.isEmpty()) {
                return asignarTecnico(sol, cercanos.get(0));
            }
        }

        String distrito = sol.getDistrito() != null ? sol.getDistrito().getNombre() : "";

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
        if (sol.getTracking() != null) {
            sol.getTracking().setProLat(null);
            sol.getTracking().setProLng(null);
            sol.getTracking().setUltimaActualizacion(null);
        }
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
        validarTecnicoAsignadoEnSesion(sol);

        if (sol.getEstado() != EstadoSolicitud.ASIGNADA) {
            throw new IllegalStateException(
                    "Solo solicitudes ASIGNADAS pueden pasar a EN_PROCESO. Estado actual: " + sol.getEstado());
        }
        sol.setDiagnostico(diagnostico);
        sol.setEstado(EstadoSolicitud.EN_PROCESO);
        if (sol.getTracking() != null) {
            sol.getTracking().setProLat(null);
            sol.getTracking().setProLng(null);
            sol.getTracking().setUltimaActualizacion(null);
        }
        return toResponse(solicitudRepository.save(sol));
    }

    /** Completa solicitud EN_PROCESO → COMPLETADA, libera técnico e incrementa su contador. */
    @Transactional
    public SolicitudDTO.Response completar(Long id) {
        SolicitudServicio sol = findEntity(id);
        validarTecnicoAsignadoEnSesion(sol);

        if (sol.getEstado() != EstadoSolicitud.EN_PROCESO) {
            throw new IllegalStateException(
                    "Solo solicitudes EN_PROCESO pueden completarse. Estado actual: " + sol.getEstado());
        }
        sol.setEstado(EstadoSolicitud.COMPLETADA);
        sol.setFechaCompletada(LocalDateTime.now());

        Tecnico tecnico = sol.getTecnicoAsignado();
        tecnico.setEstado(EstadoTecnico.DISPONIBLE);
        tecnico.setAvailableNow(true);
        tecnico.setServiciosCompletados(tecnico.getServiciosCompletados() + 1);
        tecnicoRepository.save(tecnico);

        if (sol.getTracking() != null) {
            sol.getTracking().setProLat(null);
            sol.getTracking().setProLng(null);
            sol.getTracking().setUltimaActualizacion(null);
        }
        SolicitudServicio saved = solicitudRepository.save(sol);
        if (externalNotificationService != null) {
            externalNotificationService.notifyClienteAsync(
                    saved.getCliente(),
                    com.servicehub.model.TipoEventoNotificacion.SERVICIO_COMPLETADO,
                    java.util.Map.of("codigo", saved.getCodigo() != null ? saved.getCodigo() : "#" + saved.getId()));
        }
        return toResponse(saved);
    }

    private void validarTecnicoAsignadoEnSesion(SolicitudServicio sol) {
        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            var optUser = usuarioRepository.findByUsername(auth.getName());
            if (optUser.isPresent() && optUser.get().getRol() == com.servicehub.model.Rol.TECNICO) {
                Usuario usuario = optUser.get();
                Tecnico tecnicoSesion = usuario.getTecnico();
                if (tecnicoSesion == null) {
                    tecnicoSesion = tecnicoRepository.findByDni(usuario.getUsername())
                            .or(() -> tecnicoRepository.findByEmail(usuario.getUsername()))
                            .orElse(null);
                }

                boolean esElTecnicoAsignado = sol.getTecnicoAsignado() != null && tecnicoSesion != null &&
                        sol.getTecnicoAsignado().getId().equals(tecnicoSesion.getId());

                if (!esElTecnicoAsignado) {
                    throw new org.springframework.security.access.AccessDeniedException(
                            "Acceso denegado: solo el técnico asignado a esta solicitud puede diagnosticarla o completarla");
                }
            }
        }
    }

    /** Cancela una solicitud (borrado lógico → CANCELADA); no permite cancelar COMPLETADA, libera técnico si aplica. */
    @Transactional
    public SolicitudDTO.Response cancelar(Long id) {
        return cancelar(id, null);
    }

    /** Cancela o rechaza una solicitud registrando opcionalmente el motivo en notasEjecucion. */
    @Transactional
    public SolicitudDTO.Response cancelar(Long id, String motivo) {
        SolicitudServicio sol = findEntity(id);
        if (sol.getEstado() == EstadoSolicitud.COMPLETADA) {
            throw new IllegalStateException("No se puede cancelar una solicitud ya completada");
        }
        sol.setEstado(EstadoSolicitud.CANCELADA);
        if (motivo != null && !motivo.isBlank()) {
            sol.setNotasEjecucion(motivo.trim());
        }

        if (sol.getTecnicoAsignado() != null
                && sol.getTecnicoAsignado().getEstado() == EstadoTecnico.OCUPADO) {
            Tecnico tecnico = sol.getTecnicoAsignado();
            tecnico.setEstado(EstadoTecnico.DISPONIBLE);
            tecnico.setAvailableNow(true);
            tecnicoRepository.save(tecnico);
        }
        if (sol.getTracking() != null) {
            sol.getTracking().setProLat(null);
            sol.getTracking().setProLng(null);
            sol.getTracking().setUltimaActualizacion(null);
        }
        return toResponse(solicitudRepository.save(sol));
    }

    private String detectarTipoImagen(byte[] h) {
        if (h.length >= 3 && (h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8 && (h[2] & 0xFF) == 0xFF) {
            return ".jpg";
        }
        if (h.length >= 4 && (h[0] & 0xFF) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') {
            return ".png";
        }
        if (h.length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') {
            return ".webp";
        }
        return null;
    }

    private void validarAccesoFoto(SolicitudServicio sol) {
        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            throw new org.springframework.security.access.AccessDeniedException("Autenticación requerida para acceder a la foto");
        }
        boolean esAdmin = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
        if (esAdmin) return;

        var optUser = usuarioRepository.findByUsername(auth.getName());
        if (optUser.isEmpty()) {
            throw new org.springframework.security.access.AccessDeniedException("Usuario inválido");
        }
        Usuario usuario = optUser.get();
        boolean esDuenoCliente = usuario.getCliente() != null && sol.getCliente() != null
                && usuario.getCliente().getId().equals(sol.getCliente().getId());
        boolean esTecnicoAsignado = usuario.getTecnico() != null && sol.getTecnicoAsignado() != null
                && usuario.getTecnico().getId().equals(sol.getTecnicoAsignado().getId());

        if (!esDuenoCliente && !esTecnicoAsignado) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "No tienes permiso para ver o subir fotos de esta solicitud");
        }
    }

    /** Guarda la fotografía privada de avería usando FileStorageService (validación magic bytes, strip EXIF, compresión). */
    @Transactional
    public SolicitudDTO.Response guardarFoto(Long id, org.springframework.web.multipart.MultipartFile archivo) {
        SolicitudServicio sol = findEntity(id);
        validarAccesoFoto(sol);

        if (archivo == null || archivo.isEmpty()) {
            throw new IllegalArgumentException("El archivo de imagen no puede estar vacío");
        }

        if (sol.getFotoStorageKey() != null && !sol.getFotoStorageKey().isBlank()) {
            fileStorageService.delete(sol.getFotoStorageKey());
        }
        var stored = fileStorageService.store(
                archivo,
                com.servicehub.service.storage.StorageScope.PRIVATE,
                "solicitudes",
                false);
        sol.setFotoStorageKey(stored.objectKey());
        sol.setFotoUrl("/api/solicitudes/" + id + "/foto");
        return toResponse(solicitudRepository.save(sol));
    }

    /** Obtiene el recurso de la fotografía asociada a la solicitud desde FileStorageService. */
    @Transactional(readOnly = true)
    public org.springframework.core.io.Resource obtenerFoto(Long id) {
        SolicitudServicio sol = findEntity(id);
        validarAccesoFoto(sol);

        if (sol.getFotoUrl() == null && sol.getFotoStorageKey() == null) {
            throw new ResourceNotFoundException("La solicitud id: " + id + " no tiene fotografía adjunta");
        }

        if (sol.getFotoStorageKey() != null && !sol.getFotoStorageKey().isBlank()) {
            byte[] bytes = fileStorageService.load(sol.getFotoStorageKey());
            return new org.springframework.core.io.ByteArrayResource(bytes);
        }

        try {
            java.nio.file.Path carpetaUploads = java.nio.file.Paths.get("uploads", "solicitudes");
            try (java.util.stream.Stream<java.nio.file.Path> stream = java.nio.file.Files.list(carpetaUploads)) {
                java.nio.file.Path archivoFoto = stream
                        .filter(p -> p.getFileName().toString().startsWith("solicitud-" + id + "."))
                        .findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException("Archivo físico de fotografía no encontrado para solicitud id: " + id));

                return new org.springframework.core.io.UrlResource(archivoFoto.toUri());
            }
        } catch (java.io.IOException e) {
            throw new IllegalStateException("Error al leer el archivo de la imagen: " + e.getMessage());
        }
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
        if (sol.getTracking() != null) {
            sol.getTracking().setProLat(null);
            sol.getTracking().setProLng(null);
            sol.getTracking().setUltimaActualizacion(null);
        }
        return toResponse(solicitudRepository.save(sol));
    }

    public SolicitudDTO.Response toResponse(SolicitudServicio s) {
        com.servicehub.model.TrackingServicio tr = s.getTracking();
        com.servicehub.model.PagoServicio pg = s.getPago();
        boolean exponerUbicacionPro = s.getEstado() == EstadoSolicitud.EN_CAMINO;
        return SolicitudDTO.Response.builder()
                .id(s.getId()).titulo(s.getTitulo()).descripcion(s.getDescripcion())
                .direccionServicio(s.getDireccionServicio())
                .latitudServicio(s.getLatitudServicio())
                .longitudServicio(s.getLongitudServicio())
                .distrito(s.getDistrito() != null ? s.getDistrito().getNombre() : null)
                .ciudad(s.getDistrito() != null ? s.getDistrito().getZona() : null)
                .prioridad(s.getPrioridad()).estado(s.getEstado())
                .fechaSolicitud(s.getFechaSolicitud()).fechaAsignacion(s.getFechaAsignacion())
                .fechaCompletada(s.getFechaCompletada())
                .clienteId(s.getCliente().getId())
                .clienteNombre(s.getCliente().getNombre() + " " + s.getCliente().getApellido())
                .clienteTelefono(s.getCliente().getTelefono())
                .especialidadRequeridaId(s.getEspecialidadRequerida().getId())
                .especialidadNombre(s.getEspecialidadRequerida().getNombre())
                .tecnicoAsignadoId(s.getTecnicoAsignado() != null ? s.getTecnicoAsignado().getId() : null)
                .tecnicoNombre(s.getTecnicoAsignado() != null
                        ? s.getTecnicoAsignado().getNombre() + " " + s.getTecnicoAsignado().getApellido()
                        : null)
                .tecnicoTelefono(s.getTecnicoAsignado() != null ? s.getTecnicoAsignado().getTelefono() : null)
                .tecnicoAvatarUrl(s.getTecnicoAsignado() != null ? s.getTecnicoAsignado().getAvatarUrl() : null)
                .diagnostico(s.getDiagnostico())
                .fotoUrl(s.getFotoUrl())
                .codigo(s.getCodigo())
                .fechaProgramada(s.getFechaProgramada())
                .horaProgramada(s.getHoraProgramada())
                .presupuestoPropuesto(s.getPresupuestoPropuesto())
                .montoAcordado(s.getMontoAcordado())
                .esAbierta(s.isEsAbierta())
                .broadcastOleada(s.getBroadcastOleada())
                .broadcastExpiresAt(s.getBroadcastExpiresAt())
                .ajusteExtraMonto(pg != null ? pg.getAjusteExtraMonto() : 0.0)
                .ajusteExtraAprobado(pg != null && pg.isAjusteExtraAprobado())
                .ajusteExtraMotivo(pg != null ? pg.getAjusteExtraMotivo() : null)
                .tasaComision(pg != null ? pg.getTasaComision() : 12.0)
                .codigoVerificacion(s.getCodigoVerificacion())
                .notasEjecucion(s.getNotasEjecucion())
                .clienteLat(tr != null && tr.getClienteLat() != null ? tr.getClienteLat()
                        : (s.getLatitudServicio() != null ? s.getLatitudServicio() : -12.1244))
                .clienteLng(tr != null && tr.getClienteLng() != null ? tr.getClienteLng()
                        : (s.getLongitudServicio() != null ? s.getLongitudServicio() : -77.0295))
                .proLat(exponerUbicacionPro && tr != null ? tr.getProLat() : null)
                .proLng(exponerUbicacionPro && tr != null ? tr.getProLng() : null)
                .progresoRuta(tr != null ? tr.getProgresoRuta() : 0)
                .etaMinutos(tr != null ? tr.getEtaMinutos() : 0)
                .metodoPago(pg != null ? pg.getMetodoPago() : null)
                .fechaPago(pg != null ? pg.getFechaPago() : null)
                .numeroRecibo(pg != null ? pg.getNumeroRecibo() : null)
                .estadoPago(pg != null && pg.getEstadoPago() != null ? pg.getEstadoPago().name() : null)
                .proveedorPago(pg != null ? pg.getProveedor() : null)
                .montoRetenido(pg != null ? pg.getMontoRetenido() : 0.0)
                .montoReembolsado(pg != null ? pg.getMontoReembolsado() : 0.0)
                .fechaLiberacion(pg != null ? pg.getFechaLiberacion() : null)
                .build();
    }

    private com.servicehub.model.Distrito resolverDistrito(String nombre) {
        if (nombre == null || nombre.isBlank()) return null;
        String clean = nombre.trim();
        return distritoRepository.findByNombreIgnoreCase(clean)
                .orElseGet(() -> distritoRepository.save(com.servicehub.model.Distrito.builder().nombre(clean).build()));
    }
}
