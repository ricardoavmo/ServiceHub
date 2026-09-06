package com.servicehub.service;

import com.servicehub.dto.ClienteDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.SolicitudRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Servicio de negocio para clientes: CRUD completo con validaciones de unicidad (DNI, email). */
@Service
@RequiredArgsConstructor // IoC: inyección por constructor (recomendado)
public class ClienteService {

    private final ClienteRepository clienteRepository;
    private final SolicitudRepository solicitudRepository;

    /** Lista todos los clientes registrados. */
    public List<ClienteDTO> listar() {
        return clienteRepository.findAll().stream().map(this::toDTO).toList();
    }

    /** Obtiene un cliente por su ID o lanza ResourceNotFoundException. */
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

    /** Elimina un cliente; lanza IllegalStateException si tiene solicitudes asociadas. */
    @Transactional
    public void eliminar(Long id) {
        Cliente cliente = findEntity(id);
        if (solicitudRepository.existsByClienteId(id)) {
            throw new IllegalStateException(
                    "No se puede eliminar el cliente id: " + id + " porque tiene solicitudes asociadas");
        }
        clienteRepository.delete(cliente);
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
                .direccion(c.getDireccion()).distrito(c.getDistrito()).build();
    }

    /** Convierte DTO a entidad Cliente (para creación). */
    private Cliente toEntity(ClienteDTO dto) {
        return Cliente.builder()
                .nombre(dto.getNombre()).apellido(dto.getApellido())
                .dni(dto.getDni()).email(dto.getEmail()).telefono(dto.getTelefono())
                .direccion(dto.getDireccion()).distrito(dto.getDistrito()).build();
    }
}
