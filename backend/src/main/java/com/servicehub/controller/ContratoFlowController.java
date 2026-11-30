package com.servicehub.controller;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.service.PagoEscrowService;
import com.servicehub.service.SolicitudService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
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
    private final PagoEscrowService pagoEscrowService;
    private final com.servicehub.service.notification.ExternalNotificationService externalNotificationService;

    @Value("${app.tracking.average-speed-kmh:22.0}")
    private double averageSpeedKmh = 22.0;

    private static final double ARRIVAL_THRESHOLD_KM = 0.05; // 50 metros
    private static final double MAX_REALISTIC_SPEED_KMH = 120.0;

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
        Map<String, String> vars = Map.of(
                "codigo", sol.getCodigo() != null ? sol.getCodigo() : "#" + id,
                "monto", String.format(java.util.Locale.US, "%.2f", req.getAmount()));
        if ("cliente".equalsIgnoreCase(req.getByRole())) {
            externalNotificationService.notifyTecnicoAsync(sol.getTecnicoAsignado(), TipoEventoNotificacion.CONTRAOFERTA, vars);
        } else {
            externalNotificationService.notifyClienteAsync(sol.getCliente(), TipoEventoNotificacion.CONTRAOFERTA, vars);
        }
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
        Map<String, String> vars = Map.of(
                "codigo", sol.getCodigo() != null ? sol.getCodigo() : "#" + id,
                "monto", String.format(java.util.Locale.US, "%.2f", sol.getMontoAcordado()));
        externalNotificationService.notifyClienteAsync(sol.getCliente(), TipoEventoNotificacion.ACEPTACION, vars);
        externalNotificationService.notifyTecnicoAsync(sol.getTecnicoAsignado(), TipoEventoNotificacion.ACEPTACION, vars);
        return ResponseEntity.ok(broadcast(solicitudService.toResponse(solicitudRepository.save(sol))));
    }

    @PutMapping("/{id}/iniciar-ruta")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> iniciarRuta(@PathVariable Long id) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        sol.setEstado(EstadoSolicitud.EN_CAMINO);
        TrackingServicio tr = obtenerOCrearTracking(sol);
        tr.setProgresoRuta(0);
        tr.setEtaMinutos(0);
        tr.setProLat(null);
        tr.setProLng(null);
        tr.setDistanciaInicialKm(null);
        tr.setUltimaActualizacion(null);
        registrarTimeline(sol, "EN_CAMINO", "Técnico en camino",
                sol.getTecnicoAsignado() != null ? sol.getTecnicoAsignado().getNombre() : "Técnico", null);
        externalNotificationService.notifyClienteAsync(
                sol.getCliente(),
                TipoEventoNotificacion.TECNICO_EN_CAMINO,
                Map.of("codigo", sol.getCodigo() != null ? sol.getCodigo() : "#" + id));
        SolicitudDTO.Response resp = solicitudService.toResponse(solicitudRepository.save(sol));
        messagingTemplate.convertAndSend("/topic/contratos/" + id + "/tracking", resp);
        return ResponseEntity.ok(broadcast(resp));
    }

    @PatchMapping("/{id}/ubicacion")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TECNICO') and @authz.canActAsTecnicoOnSolicitud(#id, authentication))")
    @Transactional(rollbackFor = Exception.class)
    public ResponseEntity<SolicitudDTO.Response> actualizarUbicacion(@PathVariable Long id,
            @Valid @RequestBody TrackingRequest req) {
        SolicitudServicio sol = solicitudService.findEntity(id);
        if (sol.getEstado() != EstadoSolicitud.EN_CAMINO) {
            throw new IllegalStateException("Solo se puede actualizar la ubicación mientras el contrato está EN_CAMINO.");
        }

        double lat = req.getLat();
        double lng = req.getLng();
        TrackingServicio tr = obtenerOCrearTracking(sol);
        LocalDateTime now = LocalDateTime.now();

        // Descartar saltos imposibles (> 120 km/h respecto a la posición anterior)
        if (tr.getProLat() != null && tr.getProLng() != null && tr.getUltimaActualizacion() != null) {
            double jumpKm = calcularDistanciaKm(tr.getProLat(), tr.getProLng(), lat, lng);
            long elapsedMillis = java.time.Duration.between(tr.getUltimaActualizacion(), now).toMillis();
            double elapsedHours = Math.max(1.0, elapsedMillis / 1000.0) / 3600.0;
            double speedKmh = jumpKm / elapsedHours;
            if (jumpKm > ARRIVAL_THRESHOLD_KM && speedKmh > MAX_REALISTIC_SPEED_KMH) {
                throw new IllegalArgumentException(
                        "Coordenada descartada: salto imposible superior a 120 km/h respecto a la última posición.");
            }
        }

        double destLat = tr.getClienteLat() != null ? tr.getClienteLat()
                : (sol.getLatitudServicio() != null ? sol.getLatitudServicio() : -12.1244);
        double destLng = tr.getClienteLng() != null ? tr.getClienteLng()
                : (sol.getLongitudServicio() != null ? sol.getLongitudServicio() : -77.0295);

        double distKm = calcularDistanciaKm(lat, lng, destLat, destLng);

        tr.setProLat(lat);
        tr.setProLng(lng);
        tr.setUltimaActualizacion(now);

        if (distKm < ARRIVAL_THRESHOLD_KM) {
            boolean wasAlreadyArrived = tr.getProgresoRuta() != null && tr.getProgresoRuta() >= 100;
            tr.setProgresoRuta(100);
            tr.setEtaMinutos(0);
            if (!wasAlreadyArrived) {
                externalNotificationService.notifyClienteAsync(
                        sol.getCliente(),
                        TipoEventoNotificacion.TECNICO_LLEGO,
                        Map.of(
                                "codigo", sol.getCodigo() != null ? sol.getCodigo() : "#" + id,
                                "codigoVerificacion", sol.getCodigoVerificacion() != null ? sol.getCodigoVerificacion() : ""));
            }
        } else {
            if (tr.getDistanciaInicialKm() == null || tr.getDistanciaInicialKm() < distKm) {
                tr.setDistanciaInicialKm(Math.max(distKm, 0.1));
            }
            double ratio = 1.0 - (distKm / tr.getDistanciaInicialKm());
            int progreso = (int) Math.round(Math.max(0.0, Math.min(99.0, ratio * 100.0)));
            double speed = averageSpeedKmh > 0 ? averageSpeedKmh : 22.0;
            int eta = Math.max(1, (int) Math.round((distKm / speed) * 60.0));
            tr.setProgresoRuta(progreso);
            tr.setEtaMinutos(eta);
        }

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
        // Privacidad: dejar de almacenar la posición GPS del técnico fuera de EN_CAMINO
        tr.setProLat(null);
        tr.setProLng(null);
        tr.setUltimaActualizacion(null);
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
    public ResponseEntity<SolicitudDTO.Response> pagar(@PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            Authentication auth) {
        String metodo = body != null ? body.getOrDefault("paymentMethod", "Yape / Plin") : "Yape / Plin";
        String token = body != null ? body.get("paymentToken") : null;
        String idempotencyKey = body != null ? body.get("idempotencyKey") : null;
        String email = body != null ? body.get("email") : null;
        String actor = auth != null ? auth.getName() : "Cliente";
        return ResponseEntity.ok(
                pagoEscrowService.pagarConEscrow(id, metodo, token, idempotencyKey, email, actor));
    }

    @PutMapping("/{id}/confirmar-liberacion")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('CLIENTE') and @authz.canActAsClienteOnSolicitud(#id, authentication))")
    public ResponseEntity<SolicitudDTO.Response> confirmarLiberacion(@PathVariable Long id, Authentication auth) {
        String actor = auth != null ? auth.getName() : "Cliente";
        return ResponseEntity.ok(pagoEscrowService.liberarFondos(id, actor));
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
            Double destLat = sol.getLatitudServicio() != null ? sol.getLatitudServicio()
                    : (sol.getCliente() != null && sol.getCliente().getLatitud() != null ? sol.getCliente().getLatitud() : -12.1244);
            Double destLng = sol.getLongitudServicio() != null ? sol.getLongitudServicio()
                    : (sol.getCliente() != null && sol.getCliente().getLongitud() != null ? sol.getCliente().getLongitud() : -77.0295);
            sol.setTracking(TrackingServicio.builder()
                    .solicitud(sol)
                    .clienteLat(destLat)
                    .clienteLng(destLng)
                    .build());
        }
        return sol.getTracking();
    }

    private double calcularDistanciaKm(double lat1, double lng1, double lat2, double lng2) {
        double earthRadiusKm = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double sinLat = Math.sin(dLat / 2.0);
        double sinLng = Math.sin(dLng / 2.0);
        double h = sinLat * sinLat
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * sinLng * sinLng;
        return 2.0 * earthRadiusKm * Math.asin(Math.min(1.0, Math.sqrt(h)));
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
        @NotNull(message = "La latitud es obligatoria")
        @DecimalMin(value = "-90.0", message = "La latitud debe estar entre -90 y 90")
        @DecimalMax(value = "90.0", message = "La latitud debe estar entre -90 y 90")
        private Double lat;
        @NotNull(message = "La longitud es obligatoria")
        @DecimalMin(value = "-180.0", message = "La longitud debe estar entre -180 y 180")
        @DecimalMax(value = "180.0", message = "La longitud debe estar entre -180 y 180")
        private Double lng;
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
