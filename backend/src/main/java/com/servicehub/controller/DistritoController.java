package com.servicehub.controller;

import com.servicehub.model.Distrito;
import com.servicehub.repository.DistritoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Controlador REST para el catálogo normalizado de ciudades y distritos. */
@RestController
@RequestMapping("/api/distritos")
@RequiredArgsConstructor
public class DistritoController {

    private final DistritoRepository distritoRepository;

    @GetMapping
    public ResponseEntity<List<Distrito>> listar(@RequestParam(required = false) String ciudad) {
        if (ciudad != null && !ciudad.isBlank()) {
            return ResponseEntity.ok(distritoRepository.findByActivoTrueAndZonaIgnoreCaseOrderByNombreAsc(ciudad.trim()));
        }
        return ResponseEntity.ok(distritoRepository.findByActivoTrueOrderByNombreAsc());
    }

    @GetMapping("/ciudades")
    public ResponseEntity<List<String>> listarCiudades() {
        return ResponseEntity.ok(distritoRepository.findDistinctCiudadesActivas());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Distrito> crear(@RequestBody Distrito distrito) {
        return ResponseEntity.status(HttpStatus.CREATED).body(distritoRepository.save(distrito));
    }
}
