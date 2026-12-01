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
    private final com.servicehub.repository.UsuarioRepository usuarioRepository;
    private final com.servicehub.repository.DistritoRepository distritoRepository;
    private final com.servicehub.service.storage.FileStorageService fileStorageService;

    /** Vigencia de las URL firmadas para documentos de identidad (corta duración). */
    private static final java.time.Duration DOC_URL_TTL = java.time.Duration.ofMinutes(10);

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
                .filter(t -> t.getEstado() != EstadoTecnico.INACTIVO && t.getEstado() != EstadoTecnico.PENDIENTE)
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

        com.servicehub.model.Distrito dist = resolverDistrito(dto.getDistrito());
        Tecnico tecnico = Tecnico.builder()
                .nombre(dto.getNombre()).apellido(dto.getApellido()).dni(dto.getDni())
                .telefono(dto.getTelefono()).email(dto.getEmail())
                .especialidad(esp).estado(EstadoTecnico.DISPONIBLE)
                .distrito(dist)
                .calificacion(dto.getCalificacion() != null ? dto.getCalificacion() : 5.0)
                .serviciosCompletados(0)
                .build();
        if (dist != null) tecnico.getDistritosCobertura().add(dist);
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
            var actual = usuarioRepository.findByUsername(auth.getName())
                    .orElseThrow(() -> new org.springframework.security.access.AccessDeniedException("Usuario no válido"));
            boolean esElMismo = actual.getTecnico() != null && actual.getTecnico().getId().equals(id);
            if (!esElMismo) {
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
        if (dto.getTelefono() != null) {
            if (!AccountVerificationService.normalizePhoneDigits(dto.getTelefono())
                    .equals(AccountVerificationService.normalizePhoneDigits(tecnico.getTelefono()))) {
                tecnico.setPhoneVerified(false);
            }
            tecnico.setTelefono(dto.getTelefono());
        }
        if (dto.getEmail() != null) {
            if (!dto.getEmail().trim().equalsIgnoreCase(tecnico.getEmail() != null ? tecnico.getEmail().trim() : "")) {
                tecnico.setEmailVerified(false);
            }
            tecnico.setEmail(dto.getEmail());
        }
        if (dto.getDistrito() != null) tecnico.setDistrito(resolverDistrito(dto.getDistrito(), dto.getCiudad()));
        if (dto.getBio() != null) tecnico.setBio(dto.getBio());
        if (dto.getHorario() != null) tecnico.setHorario(dto.getHorario());
        if (dto.getTarifaBase() != null) tecnico.setTarifaBase(dto.getTarifaBase());
        if (dto.getAniosExperiencia() != null) tecnico.setAniosExperiencia(dto.getAniosExperiencia());
        if (dto.getAvatarUrl() != null) tecnico.setAvatarUrl(dto.getAvatarUrl());
        if (dto.getLatitud() != null) tecnico.setLatitud(dto.getLatitud());
        if (dto.getLongitud() != null) tecnico.setLongitud(dto.getLongitud());
        if (dto.getCoverageDistricts() != null) {
            tecnico.getDistritosCobertura().clear();
            dto.getCoverageDistricts().forEach(dName -> {
                com.servicehub.model.Distrito d = resolverDistrito(dName);
                if (d != null) tecnico.getDistritosCobertura().add(d);
            });
        }
        if (dto.getEspecialidadesAdicionales() != null) {
            tecnico.getEspecialidadesAdicionales().clear();
            dto.getEspecialidadesAdicionales().forEach(eName ->
                    especialidadRepository.findByNombre(eName).ifPresent(tecnico.getEspecialidadesAdicionales()::add));
        }

        // Solo administradores pueden calibrar la calificación directamente
        if (esAdmin && dto.getCalificacion() != null) {
            tecnico.setCalificacion(dto.getCalificacion());
        }

        return toDTO(tecnicoRepository.save(tecnico));
    }

    /** Lista técnicos en estado PENDIENTE de aprobación. */
    @Transactional(readOnly = true)
    public List<TecnicoDTO> listarPendientes() {
        return tecnicoRepository.findByEstado(EstadoTecnico.PENDIENTE).stream().map(this::toDTO).toList();
    }

    /** Mensaje único usado cuando se intenta aprobar a un técnico sin correo y teléfono verificados. */
    public static final String MSG_APROBACION_SIN_VERIFICAR =
            "No se puede aprobar al técnico hasta que verifique su correo electrónico y su teléfono.";

    /** Lanza 409 si el técnico no tiene correo y teléfono verificados. */
    public static void exigirContactoVerificado(Tecnico t) {
        if (!t.isEmailVerified() || !t.isPhoneVerified()) {
            throw new IllegalStateException(MSG_APROBACION_SIN_VERIFICAR);
        }
    }

    /** Aprueba un técnico pendiente: pasa a DISPONIBLE y activa su cuenta de usuario. */
    @Transactional
    public TecnicoDTO aprobar(Long id) {
        Tecnico t = findEntity(id);
        if (t.getEstado() != EstadoTecnico.PENDIENTE) {
            throw new IllegalStateException("El técnico id: " + id + " no está pendiente de aprobación");
        }
        exigirContactoVerificado(t);
        t.setEstado(EstadoTecnico.DISPONIBLE);
        if (t.getVerificacion() == null) {
            t.setVerificacion(com.servicehub.model.TecnicoVerificacion.builder().tecnico(t).build());
        }
        t.getVerificacion().setApprovalStatus("aprobado");
        t.setAccountStatus("activo");
        t.setVerificadoPorHub(true);
        t.setAvailableNow(true);
        usuarioRepository.findByTecnicoId(id).ifPresent(u -> {
            u.setActivo(true);
            usuarioRepository.save(u);
        });
        return toDTO(tecnicoRepository.save(t));
    }

    /** Rechaza un técnico pendiente con motivo obligatorio: pasa a INACTIVO y mantiene la cuenta inactiva. */
    @Transactional
    public TecnicoDTO rechazar(Long id, String motivo) {
        Tecnico t = findEntity(id);
        if (t.getEstado() != EstadoTecnico.PENDIENTE) {
            throw new IllegalStateException("El técnico id: " + id + " no está pendiente de aprobación");
        }
        String nota = validarMotivoRechazo(motivo);
        t.setEstado(EstadoTecnico.INACTIVO);
        t.setAvailableNow(false);
        t.setAccountStatus("rechazado");
        if (t.getVerificacion() == null) {
            t.setVerificacion(com.servicehub.model.TecnicoVerificacion.builder().tecnico(t).build());
        }
        t.getVerificacion().setApprovalStatus("rechazado");
        t.getVerificacion().setApprovalNote(nota);
        return toDTO(tecnicoRepository.save(t));
    }

    /** El motivo de rechazo u observación es obligatorio (mínimo 5 caracteres). */
    public static String validarMotivoRechazo(String motivo) {
        if (motivo == null || motivo.trim().length() < 5) {
            throw new IllegalArgumentException(
                    "Debes indicar el motivo del rechazo u observación (mínimo 5 caracteres) para que el técnico pueda subsanarlo.");
        }
        String clean = motivo.trim();
        return clean.length() > 500 ? clean.substring(0, 500) : clean;
    }

    /** Baja lógica (Soft Delete): cambia estado a INACTIVO y desactiva su cuenta de usuario si existe. */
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
        usuarioRepository.findByTecnicoId(id).ifPresent(u -> {
            u.setActivo(false);
            usuarioRepository.save(u);
        });
        tecnicoRepository.save(tecnico);
    }

    /** Reactiva un técnico poniéndolo nuevamente en estado DISPONIBLE y activando su cuenta. */
    @Transactional
    public TecnicoDTO reactivar(Long id) {
        Tecnico tecnico = findEntity(id);
        if (tecnico.getEstado() == EstadoTecnico.PENDIENTE) {
            throw new IllegalStateException("Usa /aprobar para técnicos pendientes");
        }
        tecnico.setEstado(EstadoTecnico.DISPONIBLE);
        usuarioRepository.findByTecnicoId(id).ifPresent(u -> {
            u.setActivo(true);
            usuarioRepository.save(u);
        });
        return toDTO(tecnicoRepository.save(tecnico));
    }

    /** Cambia la disponibilidad inmediata (availableNow) del técnico. */
    @Transactional
    public TecnicoDTO toggleDisponibilidad(Long id) {
        Tecnico t = findEntity(id);
        t.setAvailableNow(!t.isAvailableNow());
        return toDTO(tecnicoRepository.save(t));
    }

    /** Busca la entidad Tecnico por ID o lanza ResourceNotFoundException. */
    public Tecnico findEntity(Long id) {
        return tecnicoRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + id));
    }

    /** Convierte entidad Tecnico a DTO de transferencia. */
    public TecnicoDTO toDTO(Tecnico t) {
        String distNombre = t.getDistrito() != null ? t.getDistrito().getNombre() : null;
        List<String> distritos = t.getDistritosCobertura() != null && !t.getDistritosCobertura().isEmpty()
                ? t.getDistritosCobertura().stream().map(com.servicehub.model.Distrito::getNombre).toList()
                : (distNombre != null ? List.of(distNombre) : List.of());
        List<String> extraEsp = t.getEspecialidadesAdicionales() != null && !t.getEspecialidadesAdicionales().isEmpty()
                ? t.getEspecialidadesAdicionales().stream().map(Especialidad::getNombre).toList()
                : List.of();
        com.servicehub.model.TecnicoVerificacion v = t.getVerificacion();
        boolean docs = v != null && puedeVerDocumentos(t);
        String username = usuarioRepository.findByTecnicoId(t.getId())
                .map(com.servicehub.model.Usuario::getUsername)
                .orElse(null);
        return TecnicoDTO.builder()
                .id(t.getId()).nombre(t.getNombre()).apellido(t.getApellido()).dni(t.getDni())
                .telefono(t.getTelefono()).email(t.getEmail()).direccion(t.getDireccion())
                .username(username)
                .especialidadId(t.getEspecialidad().getId()).especialidadNombre(t.getEspecialidad().getNombre())
                .estado(t.getEstado().name()).distrito(distNombre)
                .ciudad(t.getDistrito() != null ? t.getDistrito().getZona() : null)
                .calificacion(t.getCalificacion())
                .serviciosCompletados(t.getServiciosCompletados())
                .avatarUrl(t.getAvatarUrl()).bio(t.getBio())
                .aniosExperiencia(t.getAniosExperiencia()).tarifaBase(t.getTarifaBase())
                .horario(t.getHorario()).coverageDistricts(distritos)
                .especialidadesAdicionales(extraEsp)
                .latitud(t.getLatitud()).longitud(t.getLongitud())
                .verificadoPorHub(t.isVerificadoPorHub())
                .porcentajeRecomendacion(t.getPorcentajeRecomendacion())
                .availableNow(t.isAvailableNow())
                .approvalStatus(v != null ? v.getApprovalStatus() : (t.getEstado() == EstadoTecnico.PENDIENTE ? "pendiente" : "aprobado"))
                .approvalNote(v != null ? v.getApprovalNote() : null)
                .accountStatus(t.getAccountStatus())
                .emailVerified(t.isEmailVerified())
                .phoneVerified(t.isPhoneVerified())
                .dniUrl(docs ? firmarDocumento(v.getDniUrl()) : null).dniVerified(v != null && v.isDniVerified())
                .dniBackUrl(docs ? firmarDocumento(v.getDniBackUrl()) : null).dniBackVerified(v != null && v.isDniBackVerified())
                .policeRecordUrl(docs ? firmarDocumento(v.getPoliceRecordUrl()) : null).policeRecordVerified(v != null && v.isPoliceRecordVerified())
                .specialtyCertUrl(docs ? firmarDocumento(v.getSpecialtyCertUrl()) : null).specialtyCertVerified(v != null && v.isSpecialtyCertVerified())
                .selfieUrl(docs ? firmarDocumento(v.getSelfieUrl()) : null).selfieVerified(v != null && v.isSelfieVerified())
                .identityProvider(v != null ? v.getIdentityProvider() : null)
                .identityStatus(v != null ? v.getIdentityStatus() : null)
                .identityVerifiedName(docs ? v.getIdentityVerifiedName() : null)
                .identityCheckedAt(v != null ? v.getIdentityCheckedAt() : null)
                .resubmittedAt(v != null ? v.getResubmittedAt() : null)
                .resubmissionCount(v != null ? v.getResubmissionCount() : 0)
                .joinedAt(t.getJoinedAt())
                .build();
    }

    /**
     * Solo el ADMIN o el propio técnico pueden ver los documentos de identidad.
     * El catálogo público y los clientes únicamente ven los indicadores *Verified.
     */
    private boolean puedeVerDocumentos(Tecnico t) {
        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return false;
        }
        boolean esAdmin = auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        if (esAdmin) return true;
        boolean esTecnico = auth.getAuthorities().stream().anyMatch(a -> "ROLE_TECNICO".equals(a.getAuthority()));
        if (!esTecnico || t.getId() == null) return false;
        return usuarioRepository.findByUsername(auth.getName())
                .map(u -> u.getTecnico() != null && t.getId().equals(u.getTecnico().getId()))
                .orElse(false);
    }

    /**
     * Genera una URL firmada de corta duración para claves privadas. Nunca devuelve rutas públicas:
     * valores heredados que no sean claves {@code private/} se ocultan.
     */
    private String firmarDocumento(String key) {
        if (key == null || key.isBlank() || !key.startsWith("private/") || fileStorageService == null) {
            return null;
        }
        try {
            return fileStorageService.generatePresignedUrl(key, DOC_URL_TTL);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private com.servicehub.model.Distrito resolverDistrito(String nombre) {
        return resolverDistrito(nombre, null);
    }

    private com.servicehub.model.Distrito resolverDistrito(String nombre, String ciudad) {
        if (nombre == null || nombre.isBlank()) return null;
        String clean = nombre.trim();
        return distritoRepository.findByNombreIgnoreCase(clean)
                .map(existing -> {
                    if (ciudad != null && !ciudad.isBlank() && (existing.getZona() == null || existing.getZona().isBlank()
                            || "Lima Metropolitana".equalsIgnoreCase(existing.getZona()))) {
                        existing.setZona(ciudad.trim());
                        return distritoRepository.save(existing);
                    }
                    return existing;
                })
                .orElseGet(() -> distritoRepository.save(com.servicehub.model.Distrito.builder()
                        .nombre(clean)
                        .zona(ciudad != null && !ciudad.isBlank() ? ciudad.trim() : "Lima")
                        .build()));
    }
}
