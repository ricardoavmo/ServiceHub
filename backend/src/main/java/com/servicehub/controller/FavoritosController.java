package com.servicehub.controller;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Controlador REST para gestionar los técnicos favoritos del cliente autenticado. */
@RestController
@RequestMapping("/api/clientes/favoritos")
@RequiredArgsConstructor
public class FavoritosController {

    private final UsuarioRepository usuarioRepository;
    private final ClienteRepository clienteRepository;
    private final TecnicoRepository tecnicoRepository;

    @GetMapping
    @PreAuthorize("hasRole('CLIENTE')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Long>> listar(Authentication auth) {
        Cliente cliente = resolverCliente(auth);
        List<Long> ids = cliente.getFavoritos().stream().map(Tecnico::getId).toList();
        return ResponseEntity.ok(ids);
    }

    @PostMapping("/{tecnicoId}")
    @PreAuthorize("hasRole('CLIENTE')")
    @Transactional
    public ResponseEntity<List<Long>> agregar(@PathVariable Long tecnicoId, Authentication auth) {
        Cliente cliente = resolverCliente(auth);
        Tecnico tecnico = tecnicoRepository.findById(tecnicoId)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + tecnicoId));
        cliente.getFavoritos().add(tecnico);
        clienteRepository.save(cliente);
        return ResponseEntity.ok(cliente.getFavoritos().stream().map(Tecnico::getId).toList());
    }

    @DeleteMapping("/{tecnicoId}")
    @PreAuthorize("hasRole('CLIENTE')")
    @Transactional
    public ResponseEntity<List<Long>> quitar(@PathVariable Long tecnicoId, Authentication auth) {
        Cliente cliente = resolverCliente(auth);
        cliente.getFavoritos().removeIf(t -> t.getId().equals(tecnicoId));
        clienteRepository.save(cliente);
        return ResponseEntity.ok(cliente.getFavoritos().stream().map(Tecnico::getId).toList());
    }

    private Cliente resolverCliente(Authentication auth) {
        Usuario user = usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
        if (user.getCliente() == null) {
            throw new IllegalStateException("El usuario no tiene un perfil de cliente");
        }
        return clienteRepository.findById(user.getCliente().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado"));
    }
}
