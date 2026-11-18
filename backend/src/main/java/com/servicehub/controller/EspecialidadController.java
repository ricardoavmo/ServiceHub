package com.servicehub.controller;

import com.servicehub.model.Especialidad;
import com.servicehub.repository.EspecialidadRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Controlador REST para especialidades: consulta y creación en /api/especialidades. */
@RestController
@RequestMapping("/api/especialidades")
@RequiredArgsConstructor
public class EspecialidadController {

    private final EspecialidadRepository especialidadRepository;

    /** GET /api/especialidades → lista todas las especialidades. */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO', 'CLIENTE')")
    public List<Especialidad> listar() {
        return especialidadRepository.findAll();
    }

    /** POST /api/especialidades → crea una nueva especialidad (solo ADMIN). */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Especialidad> crear(@jakarta.validation.Valid @RequestBody Especialidad esp) {
        return ResponseEntity.status(HttpStatus.CREATED).body(especialidadRepository.save(esp));
    }
}
