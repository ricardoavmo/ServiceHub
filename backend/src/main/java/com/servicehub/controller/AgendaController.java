package com.servicehub.controller;

import com.servicehub.service.AgendaTecnicoService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Controlador REST para la disponibilidad semanal y bloqueos de agenda del técnico. */
@RestController
@RequestMapping("/api/agenda")
@RequiredArgsConstructor
public class AgendaController {

    private final AgendaTecnicoService agendaService;

    @GetMapping("/tecnico/{tecnicoId}")
    public ResponseEntity<Map<String, Object>> obtenerAgendaTecnico(@PathVariable Long tecnicoId) {
        return ResponseEntity.ok(agendaService.obtenerAgendaCompleta(tecnicoId));
    }

    @GetMapping("/mi-agenda")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<Map<String, Object>> obtenerMiAgenda(Authentication auth) {
        return ResponseEntity.ok(agendaService.obtenerMiAgenda(auth));
    }

    @PutMapping("/mi-disponibilidad")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<List<AgendaTecnicoService.DisponibilidadSlotDTO>> actualizarDisponibilidad(
            @RequestBody List<AgendaTecnicoService.DisponibilidadSlotDTO> slots,
            Authentication auth) {
        return ResponseEntity.ok(agendaService.guardarDisponibilidadSemanal(auth, slots));
    }

    @PostMapping("/bloqueos")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<AgendaTecnicoService.BloqueoDTO> crearBloqueo(
            @Valid @RequestBody BloqueoRequest req,
            Authentication auth) {
        LocalDateTime inicio = LocalDateTime.parse(req.getFechaInicio().trim());
        LocalDateTime fin = LocalDateTime.parse(req.getFechaFin().trim());
        return ResponseEntity.ok(agendaService.crearBloqueo(
                auth,
                inicio,
                fin,
                req.getMotivo()));
    }

    @DeleteMapping("/bloqueos/{id}")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<Map<String, String>> eliminarBloqueo(@PathVariable Long id, Authentication auth) {
        agendaService.eliminarBloqueo(auth, id);
        return ResponseEntity.ok(Map.of("status", "deleted"));
    }

    @Data
    public static class BloqueoRequest {
        @NotBlank(message = "La fecha de inicio es obligatoria")
        private String fechaInicio;
        @NotBlank(message = "La fecha de fin es obligatoria")
        private String fechaFin;
        @Size(max = 250, message = "El motivo no puede superar los 250 caracteres")
        private String motivo;
    }
}
