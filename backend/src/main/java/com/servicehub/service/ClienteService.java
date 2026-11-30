package com.servicehub.service;

import com.servicehub.dto.ClienteDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Servicio de negocio para clientes: CRUD con baja lógica (soft delete) y
 * validaciones de integridad.
 */
@Service
@RequiredArgsConstructor
public class ClienteService {

    private final ClienteRepository clienteRepository;
    private final SolicitudRepository solicitudRepository;
    private final UsuarioRepository usuarioRepository;
    private final com.servicehub.repository.DistritoRepository distritoRepository;

    /** Lista todos los clientes activos por defecto. */
    @Transactional(readOnly = true)
    public List<ClienteDTO> listar() {
        return listar(false);
    }

    /**
     * Lista clientes activos por defecto, o todos si se solicita incluir inactivos.
     */
    @Transactional(readOnly = true)
    public List<ClienteDTO> listar(boolean incluirInactivos) {
        if (incluirInactivos) {
            return clienteRepository.findAll().stream().map(this::toDTO).toList();
        }
        return clienteRepository.findByActivoTrue().stream().map(this::toDTO).toList();
    }

    /** Obtiene un cliente por su ID o lanza ResourceNotFoundException. */
    @Transactional(readOnly = true)
    public ClienteDTO obtenerPorId(Long id) {
        return toDTO(findEntity(id));
    }

    /**
     * Registra un nuevo cliente validando unicidad de DNI y email. Si el usuario
     * actual es CLIENTE, enlaza su perfil.
     */
    @Transactional
    public ClienteDTO crear(ClienteDTO dto) {
        if (clienteRepository.existsByDni(dto.getDni())) {
            throw new IllegalArgumentException("Ya existe cliente con DNI: " + dto.getDni());
        }
        if (clienteRepository.existsByEmail(dto.getEmail())) {
            throw new IllegalArgumentException("Ya existe cliente con email: " + dto.getEmail());
        }
        Cliente cliente = toEntity(dto);
        cliente.setActivo(true);
        Cliente guardado = clienteRepository.save(cliente);

        // Si la petición proviene de un usuario autenticado con rol CLIENTE, vincular
        // su perfil de usuario
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            usuarioRepository.findByUsername(auth.getName()).ifPresent(usuario -> {
                if (usuario.getRol() == com.servicehub.model.Rol.CLIENTE && usuario.getCliente() == null) {
                    usuario.setCliente(guardado);
                    usuarioRepository.save(usuario);
                }
            });
        }

        return toDTO(guardado);
    }

    /**
     * Actualiza los datos de un cliente existente. Si quien llama es CLIENTE,
     * valida que sea su propio perfil.
     */
    @Transactional
    public ClienteDTO actualizar(Long id, ClienteDTO dto) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            usuarioRepository.findByUsername(auth.getName()).ifPresent(usuario -> {
                if (usuario.getRol() == com.servicehub.model.Rol.CLIENTE) {
                    if (usuario.getCliente() == null || !usuario.getCliente().getId().equals(id)) {
                        throw new org.springframework.security.access.AccessDeniedException(
                                "No tienes permiso para modificar el perfil de otro cliente");
                    }
                }
            });
        }

        Cliente cliente = findEntity(id);
        cliente.setNombre(dto.getNombre());
        cliente.setApellido(dto.getApellido());
        cliente.setEmail(dto.getEmail());
        cliente.setTelefono(dto.getTelefono());
        cliente.setDireccion(dto.getDireccion());
        cliente.setDistrito(resolverDistrito(dto.getDistrito()));
        if (dto.getLatitud() != null) cliente.setLatitud(dto.getLatitud());
        if (dto.getLongitud() != null) cliente.setLongitud(dto.getLongitud());
        return toDTO(clienteRepository.save(cliente));
    }

    /**
     * Baja lógica (Soft Delete): desactiva el cliente y revoca el acceso de su
     * Usuario asociado.
     */
    @Transactional
    public void eliminar(Long id) {
        Cliente cliente = findEntity(id);

        // Bloquear desactivación si tiene solicitudes abiertas o en proceso
        boolean tieneSolicitudesEnProceso = solicitudRepository.findByClienteId(id).stream()
                .anyMatch(s -> s.getEstado() == EstadoSolicitud.SOLICITADA
                        || s.getEstado() == EstadoSolicitud.ASIGNADA
                        || s.getEstado() == EstadoSolicitud.EN_PROCESO);

        if (tieneSolicitudesEnProceso) {
            throw new IllegalStateException(
                    "No se puede desactivar el cliente id: " + id
                            + " porque tiene solicitudes en proceso o pendientes");
        }

        cliente.setActivo(false);
        clienteRepository.save(cliente);

        // Si tiene un Usuario vinculado, revocar su acceso (activo = false)
        usuarioRepository.findByClienteId(id).ifPresent(u -> {
            u.setActivo(false);
            usuarioRepository.save(u);
        });
    }

    /**
     * Reactiva un cliente previamente dado de baja y reactiva su Usuario vinculado
     * si existe.
     */
    @Transactional
    public ClienteDTO reactivar(Long id) {
        Cliente cliente = findEntity(id);
        cliente.setActivo(true);
        Cliente reactivado = clienteRepository.save(cliente);

        // Si tiene un Usuario vinculado, reactivar su acceso (activo = true)
        usuarioRepository.findByClienteId(id).ifPresent(u -> {
            u.setActivo(true);
            usuarioRepository.save(u);
        });

        return toDTO(reactivado);
    }

    /** Busca la entidad Cliente por ID o lanza ResourceNotFoundException. */
    public Cliente findEntity(Long id) {
        return clienteRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado id: " + id));
    }

    /** Convierte entidad Cliente a DTO de transferencia. */
    public ClienteDTO toDTO(Cliente c) {
        java.util.List<Long> favIds = c.getFavoritos() != null
                ? c.getFavoritos().stream().map(com.servicehub.model.Tecnico::getId).toList()
                : java.util.List.of();
        String username = usuarioRepository.findByClienteId(c.getId())
                .map(com.servicehub.model.Usuario::getUsername)
                .orElse(null);
        return ClienteDTO.builder()
                .id(c.getId()).nombre(c.getNombre()).apellido(c.getApellido())
                .dni(c.getDni()).email(c.getEmail()).telefono(c.getTelefono())
                .direccion(c.getDireccion()).distrito(c.getDistrito() != null ? c.getDistrito().getNombre() : null)
                .ciudad(c.getDistrito() != null ? c.getDistrito().getZona() : null)
                .avatarUrl(c.getAvatarUrl())
                .username(username)
                .activo(c.isActivo())
                .accountStatus(c.getAccountStatus())
                .calificacion(c.getCalificacion())
                .reviewCount(c.getReviewCount())
                .latitud(c.getLatitud())
                .longitud(c.getLongitud())
                .emailVerified(c.isEmailVerified())
                .phoneVerified(c.isPhoneVerified())
                .joinedAt(c.getJoinedAt())
                .favoriteProIds(favIds)
                .build();
    }

    /** Convierte DTO a entidad Cliente (para creación). */
    private Cliente toEntity(ClienteDTO dto) {
        return Cliente.builder()
                .nombre(dto.getNombre()).apellido(dto.getApellido())
                .dni(dto.getDni()).email(dto.getEmail()).telefono(dto.getTelefono())
                .direccion(dto.getDireccion()).distrito(resolverDistrito(dto.getDistrito()))
                .latitud(dto.getLatitud()).longitud(dto.getLongitud())
                .activo(true)
                .build();
    }

    private com.servicehub.model.Distrito resolverDistrito(String nombre) {
        if (nombre == null || nombre.isBlank())
            return null;
        String clean = nombre.trim();
        return distritoRepository.findByNombreIgnoreCase(clean)
                .orElseGet(
                        () -> distritoRepository.save(com.servicehub.model.Distrito.builder().nombre(clean).build()));
    }
}
