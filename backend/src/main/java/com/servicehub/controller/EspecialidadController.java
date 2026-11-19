package com.servicehub.controller;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Especialidad;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.SolicitudRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Controlador REST para especialidades: CRUD completo (GET, POST, PUT, DELETE) en
 * /api/especialidades.
 */
@RestController
@RequestMapping("/api/especialidades")
@RequiredArgsConstructor
public class EspecialidadController {

    private final EspecialidadRepository especialidadRepository;
    private final SolicitudRepository solicitudRepository;

    /**
     * GET /api/especialidades → lista todas las especialidades (público para
     * catálogo).
     */
    @GetMapping
    @Transactional(readOnly = true)
    public List<Especialidad> listar() {
        return especialidadRepository.findAll();
    }

    /** POST /api/especialidades → crea una nueva especialidad (solo ADMIN). */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<Especialidad> crear(@Valid @RequestBody Especialidad esp) {
        String nombreLimpio = esp.getNombre().trim();
        especialidadRepository.findByNombre(nombreLimpio).ifPresent(e -> {
            throw new IllegalStateException("Ya existe una especialidad con el nombre: " + nombreLimpio);
        });
        esp.setId(null);
        esp.setNombre(nombreLimpio);
        if (esp.getDescripcion() != null) {
            esp.setDescripcion(esp.getDescripcion().trim());
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(especialidadRepository.save(esp));
    }

    /** PUT /api/especialidades/{id} → actualiza una especialidad existente (solo ADMIN). */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<Especialidad> actualizar(@PathVariable Long id, @Valid @RequestBody Especialidad req) {
        Especialidad existente = especialidadRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Especialidad no encontrada id: " + id));
        String nombreLimpio = req.getNombre().trim();
        especialidadRepository.findByNombre(nombreLimpio)
                .filter(otra -> !otra.getId().equals(id))
                .ifPresent(otra -> {
                    throw new IllegalStateException("Ya existe otra especialidad con el nombre: " + nombreLimpio);
                });
        existente.setNombre(nombreLimpio);
        existente.setDescripcion(req.getDescripcion() != null ? req.getDescripcion().trim() : null);
        return ResponseEntity.ok(especialidadRepository.save(existente));
    }

    /**
     * DELETE /api/especialidades/{id} → eliminación física de especialidad si no tiene
     * técnicos ni solicitudes asociadas (solo ADMIN).
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        Especialidad existente = especialidadRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Especialidad no encontrada id: " + id));
        if (existente.getTecnicos() != null && !existente.getTecnicos().isEmpty()) {
            throw new IllegalStateException(
                    "No se puede eliminar la especialidad '" + existente.getNombre()
                            + "' porque tiene técnicos asociados");
        }
        if (!solicitudRepository.buscarPorEspecialidad(id).isEmpty()) {
            throw new IllegalStateException(
                    "No se puede eliminar la especialidad '" + existente.getNombre()
                            + "' porque tiene solicitudes históricas asociadas");
        }
        especialidadRepository.delete(existente);
        return ResponseEntity.noContent().build();
    }
}
