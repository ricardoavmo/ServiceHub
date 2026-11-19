package com.servicehub.controller;

import com.servicehub.dto.ClienteDTO;
import com.servicehub.service.ClienteService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Controlador REST para clientes: CRUD con baja lógica y control de acceso por roles. */
@RestController
@RequestMapping("/api/clientes")
@RequiredArgsConstructor
public class ClienteController {

    private final ClienteService clienteService;
    private final com.servicehub.repository.UsuarioRepository usuarioRepository;

    /** GET /api/clientes/mi-perfil → devuelve el perfil del cliente autenticado. */
    @GetMapping("/mi-perfil")
    @PreAuthorize("hasRole('CLIENTE')")
    public ResponseEntity<ClienteDTO> miPerfil(org.springframework.security.core.Authentication auth) {
        com.servicehub.model.Usuario user = usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new com.servicehub.exception.ResourceNotFoundException("Usuario no encontrado"));
        if (user.getCliente() == null) {
            throw new com.servicehub.exception.ResourceNotFoundException("El usuario no tiene perfil de cliente asociado");
        }
        return ResponseEntity.ok(clienteService.obtenerPorId(user.getCliente().getId()));
    }

    /** GET /api/clientes → lista clientes activos (solo ADMIN). */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<ClienteDTO>> listar(
            @RequestParam(required = false, defaultValue = "false") boolean incluirInactivos) {
        return ResponseEntity.ok(clienteService.listar(incluirInactivos));
    }

    /** GET /api/clientes/{id} → obtiene un cliente por ID (solo ADMIN o el propio cliente). */
    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.isOwnCliente(#id, authentication))")
    public ResponseEntity<ClienteDTO> obtener(@PathVariable Long id) {
        return ResponseEntity.ok(clienteService.obtenerPorId(id));
    }

    /** POST /api/clientes → registra un nuevo perfil de cliente (solo ADMIN). */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ClienteDTO> crear(@Valid @RequestBody ClienteDTO dto) {
        ClienteDTO creado = clienteService.crear(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(creado);
    }

    /** PUT /api/clientes/{id} → actualiza datos de un cliente (solo ADMIN o el propio cliente). */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.isOwnCliente(#id, authentication))")
    public ResponseEntity<ClienteDTO> actualizar(@PathVariable Long id, @Valid @RequestBody ClienteDTO dto) {
        return ResponseEntity.ok(clienteService.actualizar(id, dto));
    }

    /** DELETE /api/clientes/{id} → baja lógica de cliente (soft delete, revoca acceso si tiene usuario). */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        clienteService.eliminar(id);
        return ResponseEntity.noContent().build();
    }

    /** PATCH /api/clientes/{id}/reactivar → reactiva un cliente dado de baja. */
    @PatchMapping("/{id}/reactivar")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ClienteDTO> reactivar(@PathVariable Long id) {
        return ResponseEntity.ok(clienteService.reactivar(id));
    }
}
