package com.servicehub.service;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.security.AuthorizationService;
import com.servicehub.security.RealtimeSolicitudPublisher;
import com.servicehub.service.notification.ExternalNotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Servicio de negociación bilateral de precio con:
 * - Confirmación explícita de la contraparte (nadie acepta su propia oferta).
 * - Identidad deducida exclusivamente desde el token JWT (anti-suplantación).
 * - Turnos alternados obligatorios y tope configurable de contraofertas por parte.
 * - Bloqueo pesimista + @Version optimista contra condiciones de carrera.
 * - Vencimiento automático de ofertas sin respuesta (@Scheduled).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NegociacionPrecioService {

    public static final String ROL_CLIENTE = "cliente";
    public static final String ROL_PROFESIONAL = "profesional";

    private final SolicitudRepository solicitudRepository;
    private final SolicitudService solicitudService;
    private final OfertaNegociacionRepository ofertaRepo;
    private final ConfiguracionPlataformaRepository configRepo;
    private final EventoTimelineRepository timelineRepo;
    private final AuditLogRepository auditRepo;
    private final NotificacionRepository notificacionRepo;
    private final TecnicoRepository tecnicoRepo;
    private final UsuarioRepository usuarioRepo;
    private final AuthorizationService authz;
    private final SimpMessagingTemplate messagingTemplate;
    private final RealtimeSolicitudPublisher realtimeSolicitudPublisher;
    private final ExternalNotificationService externalNotificationService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AgendaTecnicoService agendaTecnicoService;

    private volatile Clock clock = Clock.systemDefaultZone();

    public void setClock(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemDefaultZone();
    }

    public Clock getClock() {
        return this.clock;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    /**
     * Registra la oferta inicial (ronda 0) propuesta por el cliente cuando la solicitud nace
     * con presupuesto propuesto y técnico objetivo, evitando que el propio cliente pueda auto-aceptarla.
     */
    @Transactional
    public OfertaNegociacion registrarOfertaInicialSiAplica(SolicitudServicio sol) {
        if (sol == null || sol.getId() == null) return null;
        if (sol.getPresupuestoPropuesto() == null || sol.getPresupuestoPropuesto() <= 0) return null;
        if (sol.getTecnicoAsignado() == null) return null;

        if (ofertaRepo.findFirstBySolicitudIdAndEstadoOrderByIdDesc(sol.getId(), EstadoOferta.PENDIENTE).isPresent()) {
            return null;
        }

        ConfiguracionPlataforma cfg = obtenerConfig();
        validarRangoPresupuesto(sol.getPresupuestoPropuesto(), cfg);

        LocalDateTime currentTime = now();
        String clientName = sol.getCliente() != null
                ? (sol.getCliente().getNombre() + " " + sol.getCliente().getApellido()).trim()
                : "Cliente";

        return ofertaRepo.save(OfertaNegociacion.builder()
                .solicitud(sol)
                .byRole(ROL_CLIENTE)
                .byName(clientName)
                .amount(round2(sol.getPresupuestoPropuesto()))
                .comment("Propuesta inicial de presupuesto del cliente")
                .estado(EstadoOferta.PENDIENTE)
                .ronda(0)
                .createdAt(currentTime)
                .expiresAt(calcularVencimiento(currentTime, cfg))
                .build());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerEstadoNegociacion(Long solicitudId) {
        SolicitudServicio sol = solicitudRepository.findById(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));
        return construirEstadoMap(sol);
    }

    @Transactional(rollbackFor = Exception.class)
    public SolicitudDTO.Response enviarContraoferta(
            Long solicitudId,
            Double amount,
            String comment,
            Authentication auth) {
        SolicitudServicio sol = lockSolicitud(solicitudId);
        validarContratoEnNegociacion(sol);
        if (sol.getTecnicoAsignado() == null) {
            throw new IllegalStateException(
                    "Esta solicitud aún no tiene un técnico asignado para iniciar negociación de precio.");
        }

        PartyActor actor = resolvePartyActor(sol, auth);
        ConfiguracionPlataforma cfg = obtenerConfig();
        LocalDateTime currentTime = now();

        OfertaNegociacion vigente = obtenerOfertaPendienteVigente(sol, currentTime);

        // Regla 3: Turnos estrictos (no se permiten dos ofertas consecutivas de la misma parte)
        if (vigente != null && vigente.getByRole().equalsIgnoreCase(actor.role())) {
            throw new IllegalStateException(
                    "No puedes enviar dos ofertas seguidas; debes esperar la respuesta de la otra parte.");
        }

        // Regla 2: Límite máximo de contraofertas por parte
        int maxPorParte = cfg.getMaxContraofertasPorParte() != null ? cfg.getMaxContraofertasPorParte() : 3;
        long usadas = ofertaRepo.countCounterOffersByParty(solicitudId, actor.role());
        if (usadas >= maxPorParte) {
            throw new IllegalStateException(
                    "Alcanzaste el límite máximo de " + maxPorParte
                            + " contraofertas. Solo puedes aceptar la oferta vigente o rechazar y cerrar la negociación.");
        }

        // Regla 4: Validación del monto (rango centralizado + distinto de la oferta vigente)
        validarRangoPresupuesto(amount, cfg);
        double cleanAmount = round2(amount);
        if (vigente != null && Math.abs(cleanAmount - vigente.getAmount()) < 0.01) {
            throw new IllegalArgumentException(
                    "La contraoferta debe tener un monto distinto al de la oferta vigente (S/ "
                            + String.format(Locale.US, "%.2f", vigente.getAmount()) + ").");
        }

        if (vigente != null) {
            vigente.setEstado(EstadoOferta.REEMPLAZADA);
            vigente.setRespondedAt(currentTime);
            vigente.setRespondedByRol(actor.role());
            ofertaRepo.save(vigente);
        }

        int nextRonda = Math.max(1, ofertaRepo.findMaxRondaBySolicitudId(solicitudId) + 1);
        String cleanComment = comment != null && !comment.isBlank()
                ? (comment.trim().length() > 500 ? comment.trim().substring(0, 500) : comment.trim())
                : "Contraoferta de precio";

        OfertaNegociacion nueva = ofertaRepo.save(OfertaNegociacion.builder()
                .solicitud(sol)
                .byRole(actor.role())
                .byName(actor.displayName())
                .amount(cleanAmount)
                .comment(cleanComment)
                .estado(EstadoOferta.PENDIENTE)
                .ronda(nextRonda)
                .createdAt(currentTime)
                .expiresAt(calcularVencimiento(currentTime, cfg))
                .build());

        sol.setEstado(EstadoSolicitud.NEGOCIACION);
        SolicitudServicio savedSol = solicitudRepository.save(sol);

        long rondaDeEstaParte = usadas + 1;
        registrarTimelineYAudit(
                savedSol,
                "NEGOCIACION",
                "Contraoferta " + rondaDeEstaParte + "/" + maxPorParte + " por S/ "
                        + String.format(Locale.US, "%.2f", cleanAmount),
                actor,
                cleanComment,
                currentTime,
                "CONTRAOFERTA_ENVIADA");

        String targetRole = ROL_CLIENTE.equals(actor.role()) ? ROL_PROFESIONAL : ROL_CLIENTE;
        notificacionRepo.save(Notificacion.builder()
                .targetRole(targetRole)
                .solicitud(savedSol)
                .type("contraoferta")
                .title("Nueva contraoferta (#" + nueva.getRonda() + ")")
                .message(actor.displayName() + " propuso S/ " + String.format(Locale.US, "%.2f", cleanAmount)
                        + " para " + savedSol.getTitulo())
                .build());

        Map<String, String> vars = Map.of(
                "codigo", codigoLegible(savedSol),
                "monto", String.format(Locale.US, "%.2f", cleanAmount));
        if (ROL_CLIENTE.equals(actor.role())) {
            externalNotificationService.notifyTecnicoAsync(
                    savedSol.getTecnicoAsignado(), TipoEventoNotificacion.CONTRAOFERTA, vars);
        } else {
            externalNotificationService.notifyClienteAsync(
                    savedSol.getCliente(), TipoEventoNotificacion.CONTRAOFERTA, vars);
        }

        return emitirActualizacion(savedSol);
    }

    @Transactional(rollbackFor = Exception.class)
    public SolicitudDTO.Response aceptarOferta(
            Long solicitudId,
            Long ofertaId,
            Authentication auth) {
        SolicitudServicio sol = lockSolicitud(solicitudId);
        validarContratoEnNegociacion(sol);

        PartyActor actor = resolvePartyActor(sol, auth);
        LocalDateTime currentTime = now();

        OfertaNegociacion vigente = ofertaRepo
                .findFirstBySolicitudIdAndEstadoOrderByIdDesc(solicitudId, EstadoOferta.PENDIENTE)
                .orElseThrow(() -> new IllegalStateException(
                        "No existe una oferta pendiente para aceptar en este contrato."));

        if (vigente.getExpiresAt() != null && vigente.getExpiresAt().isBefore(currentTime)) {
            expirarOfertaInterno(vigente, sol, currentTime);
            throw new IllegalStateException(
                    "La oferta que intentas aceptar ya expiró por tiempo límite.");
        }

        if (ofertaId == null || !ofertaId.equals(vigente.getId())) {
            throw new IllegalStateException(
                    "El identificador de oferta indicado no corresponde a la oferta vigente actual. Refresca la negociación.");
        }

        if (vigente.getByRole().equalsIgnoreCase(actor.role())) {
            throw new IllegalStateException(
                    "No puedes aceptar tu propia oferta; el precio solo queda cerrado cuando la otra parte la confirma.");
        }

        if (sol.getTecnicoAsignado() != null && agendaTecnicoService != null) {
            agendaTecnicoService.validarDisponibilidadYSolapamiento(
                    sol.getTecnicoAsignado(),
                    sol.getFechaProgramada(),
                    sol.getHoraProgramada(),
                    sol.getLatitudServicio(),
                    sol.getLongitudServicio(),
                    sol.getId());
        }

        vigente.setEstado(EstadoOferta.ACEPTADA);
        vigente.setRespondedAt(currentTime);
        vigente.setRespondedByRol(actor.role());
        ofertaRepo.save(vigente);

        // Regla 1: El monto acordado es SIEMPRE el de la oferta aceptada
        double precioCerrado = round2(vigente.getAmount());
        sol.setMontoAcordado(precioCerrado);
        sol.setEstado(EstadoSolicitud.ASIGNADA);
        sol.setFechaAsignacion(currentTime);

        SolicitudServicio savedSol = solicitudRepository.save(sol);

        registrarTimelineYAudit(
                savedSol,
                "ASIGNADA",
                "Precio confirmado por ambas partes: S/ " + String.format(Locale.US, "%.2f", precioCerrado),
                actor,
                "Oferta #" + vigente.getId() + " aceptada explícitamente",
                currentTime,
                "OFERTA_ACEPTADA_PRECIO_CERRADO");

        Map<String, String> vars = Map.of(
                "codigo", codigoLegible(savedSol),
                "monto", String.format(Locale.US, "%.2f", precioCerrado));
        externalNotificationService.notifyClienteAsync(savedSol.getCliente(), TipoEventoNotificacion.ACEPTACION, vars);
        externalNotificationService.notifyTecnicoAsync(savedSol.getTecnicoAsignado(), TipoEventoNotificacion.ACEPTACION, vars);

        return emitirActualizacion(savedSol);
    }

    @Transactional(rollbackFor = Exception.class)
    public SolicitudDTO.Response rechazarYCerrar(
            Long solicitudId,
            String motivo,
            Authentication auth) {
        SolicitudServicio sol = lockSolicitud(solicitudId);
        validarContratoEnNegociacion(sol);

        PartyActor actor = resolvePartyActor(sol, auth);
        LocalDateTime currentTime = now();

        ofertaRepo.findFirstBySolicitudIdAndEstadoOrderByIdDesc(solicitudId, EstadoOferta.PENDIENTE)
                .ifPresent(vigente -> {
                    vigente.setEstado(EstadoOferta.RECHAZADA);
                    vigente.setRespondedAt(currentTime);
                    vigente.setRespondedByRol(actor.role());
                    ofertaRepo.save(vigente);
                });

        String cleanMotivo = motivo != null && !motivo.isBlank()
                ? (motivo.trim().length() > 400 ? motivo.trim().substring(0, 400) : motivo.trim())
                : "Negociación rechazada y cerrada sin acuerdo de precio";

        sol.setEstado(EstadoSolicitud.CANCELADA);
        sol.setCancelPenaltyAmount(0.0);
        sol.setCancelRefundAmount(0.0);
        sol.setNotasEjecucion(cleanMotivo);

        SolicitudServicio savedSol = solicitudRepository.save(sol);

        registrarTimelineYAudit(
                savedSol,
                "CANCELADA",
                "Negociación rechazada y cerrada sin penalidad",
                actor,
                cleanMotivo,
                currentTime,
                "NEGOCIACION_RECHAZADA_CERRADA");

        String targetRole = ROL_CLIENTE.equals(actor.role()) ? ROL_PROFESIONAL : ROL_CLIENTE;
        notificacionRepo.save(Notificacion.builder()
                .targetRole(targetRole)
                .solicitud(savedSol)
                .type("sistema")
                .title("Negociación cerrada")
                .message(actor.displayName() + " rechazó la oferta y cerró la negociación sin penalidad.")
                .build());

        Map<String, String> vars = Map.of(
                "codigo", codigoLegible(savedSol),
                "detalle", cleanMotivo);
        if (ROL_CLIENTE.equals(actor.role())) {
            externalNotificationService.notifyTecnicoAsync(
                    savedSol.getTecnicoAsignado(), TipoEventoNotificacion.OFERTA_RECHAZADA, vars);
        } else {
            externalNotificationService.notifyClienteAsync(
                    savedSol.getCliente(), TipoEventoNotificacion.OFERTA_RECHAZADA, vars);
        }

        return emitirActualizacion(savedSol);
    }

    /**
     * Tarea programada que notifica ofertas próximas a vencer (<= 10 min) y expira
     * las ofertas vencidas devolviendo la solicitud a SOLICITADA.
     */
    @Scheduled(fixedDelayString = "${app.negotiation.expiry-check-ms:30000}")
    @Transactional
    public int procesarVencimientos() {
        LocalDateTime currentTime = now();

        // 1. Aviso preventivo "por vencer" (dentro de los próximos 10 minutos)
        List<OfertaNegociacion> porVencer = ofertaRepo.findExpiringSoonOffers(
                EstadoOferta.PENDIENTE, currentTime, currentTime.plusMinutes(10));
        for (OfertaNegociacion o : porVencer) {
            o.setExpiryNotified(true);
            ofertaRepo.save(o);
            SolicitudServicio sol = o.getSolicitud();
            Map<String, String> vars = Map.of(
                    "codigo", codigoLegible(sol),
                    "monto", String.format(Locale.US, "%.2f", o.getAmount()));
            if (ROL_CLIENTE.equalsIgnoreCase(o.getByRole())) {
                externalNotificationService.notifyTecnicoAsync(
                        sol.getTecnicoAsignado(), TipoEventoNotificacion.OFERTA_POR_VENCER, vars);
            } else {
                externalNotificationService.notifyClienteAsync(
                        sol.getCliente(), TipoEventoNotificacion.OFERTA_POR_VENCER, vars);
            }
        }

        // 2. Expiración efectiva
        List<OfertaNegociacion> vencidas = ofertaRepo.findExpiredOffers(EstadoOferta.PENDIENTE, currentTime);
        for (OfertaNegociacion o : vencidas) {
            SolicitudServicio sol = o.getSolicitud();
            expirarOfertaInterno(o, sol, currentTime);
        }
        return vencidas.size();
    }

    private void expirarOfertaInterno(OfertaNegociacion oferta, SolicitudServicio sol, LocalDateTime currentTime) {
        oferta.setEstado(EstadoOferta.EXPIRADA);
        oferta.setRespondedAt(currentTime);
        ofertaRepo.save(oferta);

        if (sol.getEstado() == EstadoSolicitud.NEGOCIACION || sol.getEstado() == EstadoSolicitud.SOLICITADA) {
            sol.setEstado(EstadoSolicitud.SOLICITADA);
            sol = solicitudRepository.save(sol);
        }

        timelineRepo.save(EventoTimeline.builder()
                .solicitud(sol)
                .status("SOLICITADA")
                .label("Oferta S/ " + String.format(Locale.US, "%.2f", oferta.getAmount()) + " expirada por falta de respuesta")
                .actor("SISTEMA")
                .note("La solicitud vuelve a estado SOLICITADA")
                .timestamp(currentTime)
                .build());

        auditRepo.save(AuditLog.builder()
                .actor("SISTEMA [SCHEDULER]")
                .action("OFERTA_NEGOCIACION_EXPIRADA")
                .target(codigoLegible(sol) + " · oferta #" + oferta.getId())
                .timestamp(currentTime)
                .build());

        Map<String, String> vars = Map.of("codigo", codigoLegible(sol));
        externalNotificationService.notifyClienteAsync(sol.getCliente(), TipoEventoNotificacion.OFERTA_VENCIDA, vars);
        externalNotificationService.notifyTecnicoAsync(sol.getTecnicoAsignado(), TipoEventoNotificacion.OFERTA_VENCIDA, vars);

        emitirActualizacion(sol);
    }

    private OfertaNegociacion obtenerOfertaPendienteVigente(SolicitudServicio sol, LocalDateTime currentTime) {
        OfertaNegociacion vigente = ofertaRepo
                .findFirstBySolicitudIdAndEstadoOrderByIdDesc(sol.getId(), EstadoOferta.PENDIENTE)
                .orElse(null);
        if (vigente != null && vigente.getExpiresAt() != null && vigente.getExpiresAt().isBefore(currentTime)) {
            expirarOfertaInterno(vigente, sol, currentTime);
            return null;
        }
        return vigente;
    }

    private Map<String, Object> construirEstadoMap(SolicitudServicio sol) {
        ConfiguracionPlataforma cfg = obtenerConfig();
        LocalDateTime currentTime = now();
        int maxRondas = cfg.getMaxContraofertasPorParte() != null ? cfg.getMaxContraofertasPorParte() : 3;
        int vigenciaMin = cfg.getVigenciaOfertaMinutos() != null ? cfg.getVigenciaOfertaMinutos() : 60;
        double minPresupuesto = cfg.getMinPresupuestoPlataforma() != null ? cfg.getMinPresupuestoPlataforma() : 30.0;
        double maxPresupuesto = cfg.getMaxPresupuestoPlataforma() != null ? cfg.getMaxPresupuestoPlataforma() : 50000.0;
        double commissionPercent = cfg.getCommissionPercent() != null ? cfg.getCommissionPercent() : 12.0;

        List<OfertaNegociacion> todas = ofertaRepo.findBySolicitudIdOrderByIdAsc(sol.getId());
        OfertaNegociacion vigente = todas.stream()
                .filter(o -> o.getEstado() == EstadoOferta.PENDIENTE)
                .filter(o -> o.getExpiresAt() == null || !o.getExpiresAt().isBefore(currentTime))
                .reduce((first, second) -> second)
                .orElse(null);

        long usadasCliente = todas.stream()
                .filter(o -> o.getRonda() != null && o.getRonda() > 0 && ROL_CLIENTE.equalsIgnoreCase(o.getByRole()))
                .count();
        long usadasPro = todas.stream()
                .filter(o -> o.getRonda() != null && o.getRonda() > 0 && ROL_PROFESIONAL.equalsIgnoreCase(o.getByRole()))
                .count();

        int restantesCliente = (int) Math.max(0L, maxRondas - usadasCliente);
        int restantesPro = (int) Math.max(0L, maxRondas - usadasPro);

        boolean abierta = sol.getEstado() == EstadoSolicitud.SOLICITADA
                || sol.getEstado() == EstadoSolicitud.NEGOCIACION;
        String turnoDe;
        if (!abierta || sol.getTecnicoAsignado() == null) {
            turnoDe = "ninguno";
        } else if (vigente != null) {
            turnoDe = ROL_CLIENTE.equalsIgnoreCase(vigente.getByRole()) ? ROL_PROFESIONAL : ROL_CLIENTE;
        } else {
            turnoDe = "cualquiera";
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("solicitudId", sol.getId());
        res.put("estadoContrato", sol.getEstado().name());
        res.put("ofertaVigente", vigente != null ? toOfertaMap(vigente, currentTime) : null);
        res.put("turnoDe", turnoDe);
        res.put("maxContraofertasPorParte", maxRondas);
        res.put("vigenciaOfertaMinutos", vigenciaMin);
        res.put("minPresupuesto", minPresupuesto);
        res.put("maxPresupuesto", maxPresupuesto);
        res.put("commissionPercent", commissionPercent);
        res.put("rondasUsadasCliente", usadasCliente);
        res.put("rondasRestantesCliente", restantesCliente);
        res.put("rondasUsadasProfesional", usadasPro);
        res.put("rondasRestantesProfesional", restantesPro);
        res.put("historial", todas.stream().map(o -> toOfertaMap(o, currentTime)).toList());
        return res;
    }

    private Map<String, Object> toOfertaMap(OfertaNegociacion o, LocalDateTime currentTime) {
        Long remainingSeconds = null;
        if (o.getEstado() == EstadoOferta.PENDIENTE && o.getExpiresAt() != null) {
            remainingSeconds = Math.max(0L, Duration.between(currentTime, o.getExpiresAt()).getSeconds());
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", o.getId());
        m.put("byRole", o.getByRole());
        m.put("byName", o.getByName());
        m.put("amount", o.getAmount());
        m.put("comment", o.getComment());
        m.put("estado", o.getEstado().name());
        m.put("ronda", o.getRonda());
        m.put("createdAt", o.getCreatedAt());
        m.put("expiresAt", o.getExpiresAt());
        m.put("respondedAt", o.getRespondedAt());
        m.put("respondedByRol", o.getRespondedByRol());
        m.put("remainingSeconds", remainingSeconds);
        return m;
    }

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    private SolicitudServicio lockSolicitud(Long solicitudId) {
        SolicitudServicio sol = solicitudRepository.findByIdWithLock(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));
        if (entityManager != null && entityManager.contains(sol)) {
            entityManager.refresh(sol, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        }
        return sol;
    }

    private void validarContratoEnNegociacion(SolicitudServicio sol) {
        if (sol.getEstado() != EstadoSolicitud.SOLICITADA && sol.getEstado() != EstadoSolicitud.NEGOCIACION) {
            throw new IllegalStateException(
                    "El precio ya quedó cerrado o el contrato no admite negociación en estado " + sol.getEstado() + ".");
        }
    }

    private PartyActor resolvePartyActor(SolicitudServicio sol, Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            throw new AccessDeniedException("Autenticación requerida");
        }
        Usuario user = usuarioRepo.findByUsername(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Usuario no encontrado"));

        if (user.getRol() == Rol.ADMIN) {
            throw new IllegalStateException(
                    "El administrador no participa en la negociación ni puede aceptar ofertas en nombre de las partes.");
        }

        if (user.getRol() == Rol.CLIENTE) {
            if (user.getCliente() == null || sol.getCliente() == null
                    || !user.getCliente().getId().equals(sol.getCliente().getId())) {
                throw new AccessDeniedException("No eres el cliente titular de esta solicitud.");
            }
            String fullName = (user.getCliente().getNombre() + " " + user.getCliente().getApellido()).trim();
            return new PartyActor(ROL_CLIENTE, fullName, user.getUsername());
        }

        if (user.getRol() == Rol.TECNICO) {
            Tecnico tec = authz.resolveTecnico(user);
            if (tec == null || sol.getTecnicoAsignado() == null
                    || !tec.getId().equals(sol.getTecnicoAsignado().getId())) {
                throw new AccessDeniedException("No eres el técnico asignado a esta solicitud.");
            }
            String fullName = (tec.getNombre() + " " + tec.getApellido()).trim();
            return new PartyActor(ROL_PROFESIONAL, fullName, user.getUsername());
        }

        throw new AccessDeniedException("Rol no autorizado para negociar");
    }

    private void validarRangoPresupuesto(Double amount, ConfiguracionPlataforma cfg) {
        if (amount == null || !Double.isFinite(amount) || amount <= 0) {
            throw new IllegalArgumentException("El monto de la oferta debe ser un número positivo válido.");
        }
        double min = cfg.getMinPresupuestoPlataforma() != null ? cfg.getMinPresupuestoPlataforma() : 30.0;
        double max = cfg.getMaxPresupuestoPlataforma() != null ? cfg.getMaxPresupuestoPlataforma() : 50000.0;
        if (amount < min || amount > max) {
            throw new IllegalArgumentException(
                    String.format(Locale.US,
                            "El monto debe estar dentro de los límites de presupuesto de la plataforma (S/ %.2f a S/ %.2f).",
                            min, max));
        }
    }

    private LocalDateTime calcularVencimiento(LocalDateTime from, ConfiguracionPlataforma cfg) {
        int minutos = cfg.getVigenciaOfertaMinutos() != null ? cfg.getVigenciaOfertaMinutos() : 60;
        if (minutos <= 0) {
            return null;
        }
        return from.plusMinutes(minutos);
    }

    private ConfiguracionPlataforma obtenerConfig() {
        return configRepo.findById(1L).orElseGet(() -> ConfiguracionPlataforma.builder().id(1L).build());
    }

    private void registrarTimelineYAudit(
            SolicitudServicio sol,
            String status,
            String label,
            PartyActor actor,
            String note,
            LocalDateTime timestamp,
            String auditAction) {
        String actorWithRole = actor.displayName() + " (" + actor.role() + ")";
        timelineRepo.save(EventoTimeline.builder()
                .solicitud(sol)
                .status(status)
                .label(label)
                .actor(actorWithRole)
                .note(note)
                .timestamp(timestamp)
                .build());

        auditRepo.save(AuditLog.builder()
                .actor(actor.username() + " [" + actor.role().toUpperCase(Locale.ROOT) + "]")
                .action(auditAction)
                .target(codigoLegible(sol) + " · " + label)
                .timestamp(timestamp)
                .build());
    }

    private SolicitudDTO.Response emitirActualizacion(SolicitudServicio sol) {
        SolicitudDTO.Response resp = solicitudService.toResponse(sol);
        realtimeSolicitudPublisher.publish(resp);
        messagingTemplate.convertAndSend("/topic/contratos/" + sol.getId() + "/negociacion", (Object) construirEstadoMap(sol));
        return resp;
    }

    private String codigoLegible(SolicitudServicio sol) {
        return sol.getCodigo() != null ? sol.getCodigo() : "#" + sol.getId();
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private record PartyActor(String role, String displayName, String username) {
    }
}
