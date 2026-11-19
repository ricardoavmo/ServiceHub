package com.servicehub.controller;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.service.SolicitudService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Controlador REST para el flujo extendido de contratos: negociación, tracking
 * WS, ejecución, pagos y reseñas.
 */
@RestController
@RequestMapping("/api/contratos")
@RequiredArgsConstructor
public class ContratoFlowController {

    private final SolicitudRepository solicitudRepository;
    private final SolicitudService solicitudService;
    private final OfertaNegociacionRepository ofertaRepo;
    private final ChecklistItemRepository checklistRepo;
    private final MaterialAdicionalRepository materialRepo;
    private final EventoTimelineRepository timelineRepo;
    private final TransaccionBilleteraRepository billeteraRepo;
    private final ResenaRepository resenaRepo;
    private final TecnicoRepository tecnicoRepo;
    private final ClienteRepository clienteRepo;
    private final NotificacionRepository notificacionRepo;
    private final SimpMessagingTemplate messagingTemplate;

    private SolicitudDTO.Response broadcast(SolicitudDTO.Response resp) {
        messagingTemplate.convertAndSend("/topic/solicitudes", resp);
        return resp;
    }

    @GetMapping("/{id}/detalle")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> detalle(@PathVariable Long id) {
        SolicitudDTO.Response contrato = solicitudService.obtenerPorId(id);
        return ResponseEntity.ok(Map.of(
                "contrato", contrato,
                "ofertas", ofertaRepo.findBySolicitudIdOrderByCreatedAtAsc(id),
                "checklist", checklistRepo.findBySolicitudIdOrderByIdAsc(id),
                "materiales", materialRepo.findBySolicitudIdOrderByIdAsc(id),
                "timeline", timelineRepo.findBySolicitudIdOrderByTimestampAsc(id),
                "resenas", resenaRepo.findBySolicitudId(id)));
    }

    @PostMapping("/{id}/contraoferta")
    @PreAuthorize("@authz.canNegotiateSolicitud(#id, authentication)")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> contraoferta(@PathVariable Long id, @RequestBody OfertaRequest req) {
        if (req.getAmount() == null || req.getAmount() <= 0) {
            throw new IllegalArgumentException("El monto de la oferta debe ser mayor a 0");
        }
        SolicitudServicio sol = solicitudService.findEntity(id);
        sol.setEstado(EstadoSolicitud.NEGOCIACION);
        sol.setMontoAcordado(req.getAmount());
        if (sol.getPresupuestoPropuesto() == null)
            sol.setPresupuestoPropuesto(req.getAmount());
        ofertaRepo.save(OfertaNegociacion.builder()
                .solicitud(sol).byRole(req.getByRole()).byName(req.getByName())
                .amount(req.getAmount()).comment(req.getComment())
                .build());
        registrarTimeline(sol, "NEGOCIACION", "Contraoferta S/ " + req.getAmount(), req.getByName(), req.getComment());
        String targetRole = "cliente".equalsIgnoreCase(req.getByRole()) ? "profesional" : "cliente";
        notificacionRepo.save(Notificacion.builder()
                .targetRole(targetRole).solicitud(sol).type("contraoferta")
                .title("Nueva contraoferta")
                .message(req.getByName() + " propuso S/ " + req.getAmount() + " para " + sol.getTitulo())
                .build());
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PutMapping("/{id}/aceptar")
    @PreAuthorize("@authz.canNegotiateSolicitud(#id, authentication)")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> aceptar(@PathVariable Long id,
            @RequestBody(required = false) Map<String, Object> body) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        sol.setEstado(EstadoSolicitud.ASIGNADA);
        sol.setFechaAsignacion(LocalDateTime.now());
        if (sol.getTecnicoAsignado() != null) {
            Tecnico tec = sol.getTecnicoAsignado();
            tec.setEstado(EstadoTecnico.OCUPADO);
            tec.setAvailableNow(false);
            tecnicoRepo.save(tec);
        }
        if (body != null && body.get("montoAcordado") != null) {
            sol.setMontoAcordado(Double.valueOf(body.get("montoAcordado").toString()));
        } else if (sol.getMontoAcordado() == null) {
            sol.setMontoAcordado(sol.getPresupuestoPropuesto() != null ? sol.getPresupuestoPropuesto() : 80.0);
        }
        String actor = body != null && body.get("actor") != null ? body.get("actor").toString() : "Sistema";
        registrarTimeline(sol, "ASIGNADA", "Oferta aceptada (S/ " + sol.getMontoAcordado() + ")", actor, null);
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PutMapping("/{id}/iniciar-ruta")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> iniciarRuta(@PathVariable Long id) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        sol.setEstado(EstadoSolicitud.EN_CAMINO);
        TrackingServicio tr = obtenerOCrearTracking(sol);
        tr.setProgresoRuta(15);
        tr.setEtaMinutos(18);
        registrarTimeline(sol, "EN_CAMINO", "Técnico en camino",
                sol.getTecnicoAsignado() != null ? sol.getTecnicoAsignado().getNombre() : "Técnico", null);
        SolicitudDTO.Response resp = solicitudService.toResponse(solicitudRepository.save(sol));
        messagingTemplate.convertAndSend("/topic/contratos/" + id + "/tracking", resp);
        return ResponseEntity.ok(broadcast(resp));
    }

    @PatchMapping("/{id}/ubicacion")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> actualizarUbicacion(@PathVariable Long id,
            @RequestBody TrackingRequest req) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        TrackingServicio tr = obtenerOCrearTracking(sol);
        if (req.getProgresoRuta() != null)
            tr.setProgresoRuta(req.getProgresoRuta());
        if (req.getEtaMinutos() != null)
            tr.setEtaMinutos(req.getEtaMinutos());
        if (req.getCoordProX() != null)
            tr.setCoordProX(req.getCoordProX());
        if (req.getCoordProY() != null)
            tr.setCoordProY(req.getCoordProY());
        SolicitudDTO.Response resp = solicitudService.toResponse(solicitudRepository.save(sol));
        messagingTemplate.convertAndSend("/topic/contratos/" + id + "/tracking", resp);
        return ResponseEntity.ok(broadcast(resp));
    }

    @PutMapping("/{id}/iniciar-ejecucion")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> iniciarEjecucion(@PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        TrackingServicio tr = obtenerOCrearTracking(sol);
        if (tr.getProgresoRuta() == null || tr.getProgresoRuta() < 100) {
            throw new IllegalArgumentException("Primero debes confirmar tu llegada al domicilio.");
        }
        String pin = body != null ? body.get("codigoVerificacion") : null;
        if (sol.getCodigoVerificacion() != null && (pin == null || !sol.getCodigoVerificacion().equals(pin.trim()))) {
            throw new IllegalArgumentException("Código de verificación incorrecto.");
        }
        sol.setEstado(EstadoSolicitud.EN_PROCESO);
        tr.setProgresoRuta(100);
        tr.setEtaMinutos(0);
        if (checklistRepo.findBySolicitudIdOrderByIdAsc(id).isEmpty()) {
            checklistRepo.save(
                    ChecklistItem.builder().solicitud(sol).label("Inspección inicial y seguridad").done(false).build());
            checklistRepo.save(
                    ChecklistItem.builder().solicitud(sol).label("Ejecución técnica principal").done(false).build());
            checklistRepo.save(ChecklistItem.builder().solicitud(sol).label("Pruebas de funcionamiento y limpieza")
                    .done(false).build());
        }
        registrarTimeline(sol, "EN_PROCESO", "Ejecución iniciada en domicilio", "Técnico", null);
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PatchMapping("/{id}/checklist/{itemId}")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<ChecklistItem> toggleChecklist(@PathVariable Long id, @PathVariable Long itemId) {
        ChecklistItem item = checklistRepo.findById(itemId)
                .orElseThrow(() -> new ResourceNotFoundException("Item de checklist no encontrado"));
        item.setDone(!item.isDone());
        return ResponseEntity.ok(checklistRepo.save(item));
    }

    @PostMapping("/{id}/materiales")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<MaterialAdicional> agregarMaterial(@PathVariable Long id, @RequestBody MaterialRequest req) {
        if (req.getName() == null || req.getName().isBlank()) {
            throw new IllegalArgumentException("El nombre del material es obligatorio");
        }
        if (req.getCost() == null || req.getCost() <= 0) {
            throw new IllegalArgumentException("El costo del material debe ser mayor a 0");
        }
        SolicitudServicio sol = solicitudService.findEntity(id);
        MaterialAdicional mat = materialRepo.save(MaterialAdicional.builder()
                .solicitud(sol).name(req.getName().trim()).cost(req.getCost()).build());
        double totalMat = materialRepo.findBySolicitudIdOrderByIdAsc(id).stream()
                .mapToDouble(MaterialAdicional::getCost).sum();
        PagoServicio pg = obtenerOCrearPago(sol);
        pg.setAjusteExtraMonto(totalMat);
        pg.setAjusteExtraMotivo(req.getReason() != null && !req.getReason().isBlank()
                ? req.getReason().trim()
                : "Materiales adicionales");
        pg.setAjusteExtraAprobado(false);
        broadcast(solicitudService.toResponse(solicitudRepository.save(sol)));
        return ResponseEntity.ok(mat);
    }

    @DeleteMapping("/{id}/materiales/{materialId}")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> eliminarMaterial(@PathVariable Long id,
            @PathVariable Long materialId) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        MaterialAdicional mat = materialRepo.findById(materialId)
                .orElseThrow(() -> new ResourceNotFoundException("Material no encontrado"));
        if (!mat.getSolicitud().getId().equals(id)) {
            throw new IllegalArgumentException("El material no pertenece a esta solicitud");
        }
        materialRepo.delete(mat);
        double totalMat = materialRepo.findBySolicitudIdOrderByIdAsc(id).stream()
                .mapToDouble(MaterialAdicional::getCost).sum();
        PagoServicio pg = obtenerOCrearPago(sol);
        pg.setAjusteExtraMonto(totalMat);
        if (totalMat <= 0) {
            pg.setAjusteExtraMotivo(null);
            pg.setAjusteExtraAprobado(false);
        }
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PutMapping("/{id}/ejecucion-detalle")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> guardarDetalleEjecucion(
            @PathVariable Long id,
            @RequestBody EjecucionDetalleRequest req) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        boolean hadDiagnostico = sol.getDiagnostico() != null && !sol.getDiagnostico().isBlank();
        if (req.getDiagnostico() != null) {
            sol.setDiagnostico(req.getDiagnostico().trim());
        }
        if (req.getNotasEjecucion() != null) {
            sol.setNotasEjecucion(req.getNotasEjecucion().trim());
        }
        if (req.getAjusteExtraMonto() != null && req.getAjusteExtraMonto() >= 0) {
            double totalMat = materialRepo.findBySolicitudIdOrderByIdAsc(id).stream()
                    .mapToDouble(MaterialAdicional::getCost).sum();
            PagoServicio pg = obtenerOCrearPago(sol);
            double nuevoTotalExtra = Math.round((totalMat + req.getAjusteExtraMonto()) * 100.0) / 100.0;
            pg.setAjusteExtraMonto(nuevoTotalExtra);
            if (req.getAjusteExtraMotivo() != null && !req.getAjusteExtraMotivo().isBlank()) {
                pg.setAjusteExtraMotivo(req.getAjusteExtraMotivo().trim());
            } else if (nuevoTotalExtra > 0
                    && (pg.getAjusteExtraMotivo() == null || pg.getAjusteExtraMotivo().isBlank())) {
                pg.setAjusteExtraMotivo("Materiales y ajuste técnico");
            }
            if (nuevoTotalExtra > 0) {
                pg.setAjusteExtraAprobado(false);
            }
        }
        if (!hadDiagnostico && sol.getDiagnostico() != null && !sol.getDiagnostico().isBlank()) {
            registrarTimeline(sol, sol.getEstado().name(), "Diagnóstico técnico registrado",
                    sol.getTecnicoAsignado() != null ? sol.getTecnicoAsignado().getNombre() : "Técnico",
                    sol.getDiagnostico());
        }
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PutMapping("/{id}/ajuste-extra/aprobar")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.canActAsClienteOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> aprobarAjusteExtra(@PathVariable Long id) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        PagoServicio pg = obtenerOCrearPago(sol);
        pg.setAjusteExtraAprobado(true);
        registrarTimeline(sol, sol.getEstado().name(), "Ajuste extra aprobado (S/ " + pg.getAjusteExtraMonto() + ")",
                "Cliente", null);
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PutMapping("/{id}/pagar")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.canActAsClienteOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> pagar(@PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        boolean yaPagada = sol.getEstado() == EstadoSolicitud.PAGADA || sol.getEstado() == EstadoSolicitud.CALIFICADA;
        if (yaPagada) {
            return ResponseEntity.ok(solicitudService.toResponse(sol));
        }

        sol.setEstado(EstadoSolicitud.PAGADA);
        PagoServicio pg = obtenerOCrearPago(sol);
        String metodo = body != null ? body.getOrDefault("paymentMethod", "Yape / Plin") : "Yape / Plin";
        pg.setMetodoPago(metodo);
        pg.setFechaPago(LocalDateTime.now());
        pg.setNumeroRecibo("REC-" + System.currentTimeMillis() % 1000000);

        double base = sol.getMontoAcordado() != null
                ? sol.getMontoAcordado()
                : (sol.getPresupuestoPropuesto() != null ? sol.getPresupuestoPropuesto() : 0.0);
        double extra = pg.getAjusteExtraMonto() != null && pg.getAjusteExtraMonto() > 0 ? pg.getAjusteExtraMonto()
                : 0.0;
        if (extra > 0) {
            pg.setAjusteExtraAprobado(true);
        }
        double gross = Math.round((base + extra) * 100.0) / 100.0;
        double rate = pg.getTasaComision() != null ? pg.getTasaComision() : 12.0;
        double commission = Math.round(gross * (rate / 100.0) * 100.0) / 100.0;
        double net = Math.round((gross - commission) * 100.0) / 100.0;

        if (sol.getTecnicoAsignado() != null) {
            billeteraRepo.save(TransaccionBilletera.builder()
                    .tecnico(sol.getTecnicoAsignado())
                    .type("ingreso")
                    .description("Pago servicio " + (sol.getCodigo() != null ? sol.getCodigo() : "#" + id) + " · "
                            + sol.getTitulo())
                    .grossAmount(gross).commissionAmount(commission).netAmount(net)
                    .date(LocalDate.now().toString()).status("completado")
                    .build());
        }
        registrarTimeline(sol, "PAGADA", "Pago confirmado vía " + pg.getMetodoPago(), "Cliente", pg.getNumeroRecibo());
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PostMapping("/{id}/resena-cliente")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.canActAsClienteOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> resenaCliente(@PathVariable Long id, @RequestBody ResenaRequest req) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        Tecnico tec = sol.getTecnicoAsignado();
        if (tec == null)
            throw new IllegalStateException("La solicitud no tiene técnico asignado");
        if (sol.getEstado() != EstadoSolicitud.COMPLETADA && sol.getEstado() != EstadoSolicitud.PAGADA) {
            throw new IllegalStateException(
                    "Solo puedes publicar una reseña cuando el servicio contratado haya sido completado o pagado");
        }
        boolean yaCalifico = resenaRepo.findBySolicitudId(id).stream()
                .anyMatch(r -> "cliente".equalsIgnoreCase(r.getAuthorRole()));
        if (yaCalifico) {
            throw new IllegalStateException("Ya publicaste una reseña para este servicio");
        }
        if (req.getRating() == null || req.getRating() < 1 || req.getRating() > 5) {
            throw new IllegalArgumentException("La calificación debe estar entre 1 y 5 estrellas");
        }

        resenaRepo.save(Resena.builder()
                .solicitud(sol).tecnico(tec).cliente(sol.getCliente())
                .authorName(sol.getCliente().getNombre() + " " + sol.getCliente().getApellido())
                .authorRole("cliente")
                .rating(req.getRating()).comment(req.getComment())
                .tags(req.getTags() != null ? String.join(",", req.getTags()) : "")
                .recommended(req.isRecommended())
                .build());

        List<Resena> resenas = resenaRepo.findByTecnicoIdAndAuthorRoleOrderByCreatedAtDesc(tec.getId(), "cliente");
        double avg = resenas.stream().mapToInt(Resena::getRating).average().orElse(5.0);
        long recCount = resenas.stream().filter(Resena::isRecommended).count();
        tec.setCalificacion(Math.round(avg * 10.0) / 10.0);
        tec.setPorcentajeRecomendacion(resenas.isEmpty() ? 100 : (int) Math.round(recCount * 100.0 / resenas.size()));
        tecnicoRepo.save(tec);

        sol.setEstado(EstadoSolicitud.CALIFICADA);
        registrarTimeline(sol, "CALIFICADA", "Servicio calificado (" + req.getRating() + "★)", "Cliente",
                req.getComment());
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PostMapping("/{id}/resena-tecnico")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<Resena> resenaTecnico(@PathVariable Long id, @RequestBody ResenaRequest req,
            Authentication auth) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        Cliente cli = sol.getCliente();
        Resena saved = resenaRepo.save(Resena.builder()
                .solicitud(sol).tecnico(sol.getTecnicoAsignado()).cliente(cli)
                .authorName(sol.getTecnicoAsignado() != null ? sol.getTecnicoAsignado().getNombre() : auth.getName())
                .authorRole("profesional")
                .rating(req.getRating()).comment(req.getComment())
                .recommended(true).build());
        int count = (cli.getReviewCount() != null ? cli.getReviewCount() : 0) + 1;
        double curr = cli.getCalificacion() != null ? cli.getCalificacion() : 5.0;
        cli.setCalificacion(Math.round(((curr * (count - 1) + req.getRating()) / count) * 10.0) / 10.0);
        cli.setReviewCount(count);
        clienteRepo.save(cli);
        return ResponseEntity.ok(saved);
    }

    private TrackingServicio obtenerOCrearTracking(SolicitudServicio sol) {
        if (sol.getTracking() == null) {
            sol.setTracking(TrackingServicio.builder().solicitud(sol).build());
        }
        return sol.getTracking();
    }

    private PagoServicio obtenerOCrearPago(SolicitudServicio sol) {
        if (sol.getPago() == null) {
            sol.setPago(PagoServicio.builder().solicitud(sol).build());
        }
        return sol.getPago();
    }

    private void registrarTimeline(SolicitudServicio sol, String status, String label, String actor, String note) {
        timelineRepo.save(EventoTimeline.builder()
                .solicitud(sol).status(status).label(label).actor(actor).note(note).build());
    }

    @Data
    public static class OfertaRequest {
        private String byRole;
        private String byName;
        private Double amount;
        private String comment;
    }

    @Data
    public static class TrackingRequest {
        private Integer progresoRuta;
        private Integer etaMinutos;
        private Double coordProX;
        private Double coordProY;
    }

    @Data
    public static class MaterialRequest {
        private String name;
        private Double cost;
        private String reason;
    }

    @Data
    public static class EjecucionDetalleRequest {
        private String diagnostico;
        private String notasEjecucion;
        private Double ajusteExtraMonto;
        private String ajusteExtraMotivo;
    }

    @Data
    public static class ResenaRequest {
        private Integer rating;
        private String comment;
        private List<String> tags;
        private boolean recommended = true;
    }
}
