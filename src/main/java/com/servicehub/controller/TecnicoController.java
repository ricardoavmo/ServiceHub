package com.servicehub.controller;

import com.servicehub.dto.TecnicoDTO;
import com.servicehub.service.TecnicoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Controlador REST para técnicos: CRUD y filtrado por disponibilidad en /api/tecnicos. */
@RestController
@RequestMapping("/api/tecnicos")
@RequiredArgsConstructor
public class TecnicoController {

    private final TecnicoService tecnicoService;

    /** GET /api/tecnicos → lista todos los técnicos. */
    @GetMapping
    public ResponseEntity<List<TecnicoDTO>> listar() {
        return ResponseEntity.ok(tecnicoService.listar());
    }

    /** GET /api/tecnicos/disponibles → lista solo técnicos DISPONIBLE. */
    @GetMapping("/disponibles")
    public ResponseEntity<List<TecnicoDTO>> listarDisponibles() {
        return ResponseEntity.ok(tecnicoService.listarDisponibles());
    }

    /** GET /api/tecnicos/{id} → obtiene un técnico por ID. */
    @GetMapping("/{id}")
    public ResponseEntity<TecnicoDTO> obtener(@PathVariable Long id) {
        return ResponseEntity.ok(tecnicoService.obtenerPorId(id));
    }

    /** POST /api/tecnicos → registra un nuevo técnico. */
    @PostMapping
    public ResponseEntity<TecnicoDTO> crear(@Valid @RequestBody TecnicoDTO dto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(tecnicoService.crear(dto));
    }

    /** PUT /api/tecnicos/{id} → actualiza los datos de un técnico existente. */
    @PutMapping("/{id}")
    public ResponseEntity<TecnicoDTO> actualizar(@PathVariable Long id, @Valid @RequestBody TecnicoDTO dto) {
        return ResponseEntity.ok(tecnicoService.actualizar(id, dto));
    }

    /** DELETE /api/tecnicos/{id} → elimina un técnico. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        tecnicoService.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}
