package com.servicehub.controller;

import com.servicehub.model.Distrito;
import com.servicehub.model.PortfolioWork;
import com.servicehub.model.Tecnico;
import com.servicehub.repository.DistritoRepository;
import com.servicehub.repository.PortfolioWorkRepository;
import com.servicehub.service.TecnicoService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/** Controlador REST para el portafolio de trabajos de los técnicos. */
@RestController
@RequestMapping("/api/tecnicos/{tecnicoId}/portafolio")
@RequiredArgsConstructor
public class PortfolioController {

    private final PortfolioWorkRepository portfolioWorkRepository;
    private final DistritoRepository distritoRepository;
    private final TecnicoService tecnicoService;

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<List<PortfolioWork>> listar(@PathVariable Long tecnicoId) {
        return ResponseEntity.ok(portfolioWorkRepository.findByTecnicoIdOrderByIdDesc(tecnicoId));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.isOwnTecnico(#tecnicoId, authentication))")
    @Transactional
    public ResponseEntity<PortfolioWork> agregar(@PathVariable Long tecnicoId, @RequestBody PortfolioRequest req) {
        Tecnico tecnico = tecnicoService.findEntity(tecnicoId);
        Distrito dist = req.getDistrict() != null && !req.getDistrict().isBlank()
                ? distritoRepository.findByNombreIgnoreCase(req.getDistrict().trim())
                        .orElseGet(() -> distritoRepository.save(Distrito.builder().nombre(req.getDistrict().trim()).build()))
                : tecnico.getDistrito();
        PortfolioWork work = PortfolioWork.builder()
                .tecnico(tecnico)
                .title(req.getTitle())
                .description(req.getDescription())
                .distrito(dist)
                .imageUrl(req.getImageUrl() != null ? req.getImageUrl() : "/assets/images/work_plumbing_repair_1794952089375.jpg")
                .completedDate(LocalDate.now().toString())
                .build();
        return ResponseEntity.status(HttpStatus.CREATED).body(portfolioWorkRepository.save(work));
    }

    @Data
    public static class PortfolioRequest {
        private String title;
        private String description;
        private String district;
        private String imageUrl;
    }
}
