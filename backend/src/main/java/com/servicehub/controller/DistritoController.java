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
        String nombre = distrito.getNombre() != null ? distrito.getNombre().trim() : "";
        if (nombre.isBlank()) {
            throw new IllegalArgumentException("El nombre del distrito es obligatorio");
        }
        String zona = distrito.getZona() != null && !distrito.getZona().isBlank()
                ? distrito.getZona().trim()
                : "Lima";
        return distritoRepository.findByNombreIgnoreCase(nombre)
                .map(existing -> {
                    existing.setZona(zona);
                    existing.setActivo(true);
                    return ResponseEntity.ok(distritoRepository.save(existing));
                })
                .orElseGet(() -> {
                    Distrito nuevo = Distrito.builder()
                            .nombre(nombre)
                            .zona(zona)
                            .activo(true)
                            .build();
                    return ResponseEntity.status(HttpStatus.CREATED).body(distritoRepository.save(nuevo));
                });
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> eliminar(@org.springframework.web.bind.annotation.PathVariable Long id) {
        Distrito d = distritoRepository.findById(id)
                .orElseThrow(() -> new com.servicehub.exception.ResourceNotFoundException("Distrito no encontrado id: " + id));
        d.setActivo(false);
        distritoRepository.save(d);
        return ResponseEntity.noContent().build();
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/ciudad/{ciudad}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> eliminarCiudad(@org.springframework.web.bind.annotation.PathVariable String ciudad) {
        List<Distrito> lista = distritoRepository.findByActivoTrueAndZonaIgnoreCaseOrderByNombreAsc(ciudad.trim());
        for (Distrito d : lista) {
            d.setActivo(false);
        }
        distritoRepository.saveAll(lista);
        return ResponseEntity.noContent().build();
    }
}
