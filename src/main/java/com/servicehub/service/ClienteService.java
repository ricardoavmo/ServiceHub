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

/** Servicio de negocio para clientes: CRUD con baja lógica (soft delete) y validaciones de integridad. */
@Service
@RequiredArgsConstructor
public class ClienteService {

    private final ClienteRepository clienteRepository;
    private final SolicitudRepository solicitudRepository;
    private final UsuarioRepository usuarioRepository;

    /** Lista todos los clientes activos por defecto. */
    @Transactional(readOnly = true)
    public List<ClienteDTO> listar() {
        return listar(false);
    }

    /** Lista clientes activos por defecto, o todos si se solicita incluir inactivos. */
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

    /** Registra un nuevo cliente validando unicidad de DNI y email. */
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
        return toDTO(clienteRepository.save(cliente));
    }

    /** Actualiza los datos de un cliente existente. */
    @Transactional
    public ClienteDTO actualizar(Long id, ClienteDTO dto) {
        Cliente cliente = findEntity(id);
        cliente.setNombre(dto.getNombre());
        cliente.setApellido(dto.getApellido());
        cliente.setEmail(dto.getEmail());
        cliente.setTelefono(dto.getTelefono());
        cliente.setDireccion(dto.getDireccion());
        cliente.setDistrito(dto.getDistrito());
        return toDTO(clienteRepository.save(cliente));
    }

    /** Baja lógica (Soft Delete): desactiva el cliente y revoca el acceso de su Usuario asociado. */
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
                    "No se puede desactivar el cliente id: " + id + " porque tiene solicitudes en proceso o pendientes");
        }

        cliente.setActivo(false);
        clienteRepository.save(cliente);

        // Si tiene un Usuario vinculado, revocar su acceso (activo = false)
        usuarioRepository.findAll().stream()
                .filter(u -> u.getCliente() != null && u.getCliente().getId().equals(id))
                .findFirst()
                .ifPresent(u -> {
                    u.setActivo(false);
                    usuarioRepository.save(u);
                });
    }

    /** Reactiva un cliente previamente dado de baja. */
    @Transactional
    public ClienteDTO reactivar(Long id) {
        Cliente cliente = findEntity(id);
        cliente.setActivo(true);
        return toDTO(clienteRepository.save(cliente));
    }

    /** Busca la entidad Cliente por ID o lanza ResourceNotFoundException. */
    public Cliente findEntity(Long id) {
        return clienteRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado id: " + id));
    }

    /** Convierte entidad Cliente a DTO de transferencia. */
    private ClienteDTO toDTO(Cliente c) {
        return ClienteDTO.builder()
                .id(c.getId()).nombre(c.getNombre()).apellido(c.getApellido())
                .dni(c.getDni()).email(c.getEmail()).telefono(c.getTelefono())
                .direccion(c.getDireccion()).distrito(c.getDistrito())
                .activo(c.isActivo())
                .build();
    }

    /** Convierte DTO a entidad Cliente (para creación). */
    private Cliente toEntity(ClienteDTO dto) {
        return Cliente.builder()
                .nombre(dto.getNombre()).apellido(dto.getApellido())
                .dni(dto.getDni()).email(dto.getEmail()).telefono(dto.getTelefono())
                .direccion(dto.getDireccion()).distrito(dto.getDistrito())
                .activo(true)
                .build();
    }
}
