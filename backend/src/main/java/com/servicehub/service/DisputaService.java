package com.servicehub.service;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.service.notification.ExternalNotificationService;
import com.servicehub.service.storage.FileStorageService;
import com.servicehub.service.storage.StorageScope;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Servicio completo de gestión de disputas:
 * <ul>
 *   <li>Estados: {@code ABIERTA -> EN_REVISION -> RESUELTA}.</li>
 *   <li>Plazo máximo configurable (por defecto 48 h tras completar el servicio).</li>
 *   <li>Congela automáticamente la liberación del escrow mientras esté {@code ABIERTA} o {@code EN_REVISION}.</li>
 *   <li>Evidencias privadas de ambas partes (almacenadas en {@link FileStorageService} con URLs prefirmadas de 10 min).</li>
 *   <li>Chat de disputa de solo texto y línea de tiempo visible para cliente, técnico y admin.</li>
 *   <li>Resolución del admin ({@code FAVOR_CLIENTE}, {@code FAVOR_TECNICO} o {@code PARCIAL}) con movimiento real de fondos.</li>
 *   <li>Métricas de reincidencia por técnico para el panel administrativo.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class DisputaService {

    private final DisputaRepository disputaRepository;
    private final DisputaEvidenciaRepository evidenciaRepository;
    private final DisputaMensajeRepository mensajeRepository;
    private final DisputaEventoRepository eventoRepository;
    private final SolicitudRepository solicitudRepository;
    private final ConfiguracionPlataformaRepository configRepository;
    private final UsuarioRepository usuarioRepository;
    private final AuditLogRepository auditLogRepository;
    private final PagoEscrowService pagoEscrowService;
    private final FileStorageService fileStorageService;
    private final ExternalNotificationService externalNotificationService;

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> abrirDisputa(
            Long solicitudId,
            String reason,
            String statement,
            String evidenceStorageKey,
            String actorUsername,
            LocalDateTime referenceNow) {
        if (reason == null || reason.isBlank()) {
            throw new IllegalArgumentException("El motivo de la disputa es obligatorio.");
        }
        SolicitudServicio sol = solicitudRepository.findById(solicitudId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud no encontrada id: " + solicitudId));
        Usuario actorUser = resolveUser(actorUsername);
        validarParticipanteOAdmin(sol, actorUser);

        // Idempotencia: si ya existe una disputa para esta solicitud, devolver su detalle
        Optional<Disputa> existing = disputaRepository.findBySolicitudId(solicitudId);
        if (existing.isPresent()) {
            return construirDetalle(existing.get());
        }

        // Validar plazo máximo para abrir disputa tras completar (configurable, ej. 48 h)
        int maxHours = configRepository.findById(1L)
                .map(ConfiguracionPlataforma::getDisputeWindowHours)
                .filter(h -> h != null && h > 0)
                .orElse(48);
        LocalDateTime now = referenceNow != null ? referenceNow : LocalDateTime.now();
        if (sol.getFechaCompletada() != null) {
            long hoursElapsed = ChronoUnit.HOURS.between(sol.getFechaCompletada(), now);
            if (hoursElapsed > maxHours) {
                throw new IllegalArgumentException(
                        "El plazo máximo de " + maxHours + " horas tras completar el servicio para abrir una disputa ha expirado.");
            }
        }

        double amount = resolveDisputeAmount(sol);
        String role = actorUser.getRol().name();
        String actorDisplay = resolveDisplayName(actorUser);

        sol.setEstado(EstadoSolicitud.EN_DISPUTA);
        solicitudRepository.save(sol);

        Disputa saved = disputaRepository.save(Disputa.builder()
                .solicitud(sol)
                .amountInDispute(amount)
                .reason(reason.trim())
                .clientStatement(actorUser.getRol() == Rol.CLIENTE ? safeText(statement) : null)
                .proStatement(actorUser.getRol() == Rol.TECNICO ? safeText(statement) : null)
                .status("ABIERTA")
                .openedByRole(role)
                .createdAt(now)
                .build());

        if ((statement != null && !statement.isBlank()) || (evidenceStorageKey != null && !evidenceStorageKey.isBlank())) {
            evidenciaRepository.save(DisputaEvidencia.builder()
                    .disputa(saved)
                    .authorRole(role)
                    .authorName(actorDisplay)
                    .texto(safeText(statement))
                    .archivoStorageKey(evidenceStorageKey)
                    .createdAt(now)
                    .build());
        }

        registrarEvento(saved, "ABIERTA", "Disputa abierta (" + reason.trim() + ")", actorDisplay,
                "Liberación de pago congelada mientras el equipo revisa las evidencias.");
        registrarAudit(actorUsername, "DISPUTA_ABIERTA",
                "Disputa #" + saved.getId() + " · Solicitud #" + solicitudId + " · S/ " + amount);

        String codigo = sol.getCodigo() != null ? sol.getCodigo() : "#" + solicitudId;
        externalNotificationService.notifyClienteAsync(sol.getCliente(), TipoEventoNotificacion.DISPUTA_ABIERTA, Map.of("codigo", codigo));
        externalNotificationService.notifyTecnicoAsync(sol.getTecnicoAsignado(), TipoEventoNotificacion.DISPUTA_ABIERTA, Map.of("codigo", codigo));
        return construirDetalle(saved);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> agregarEvidencia(
            Long disputaId,
            String texto,
            MultipartFile archivo,
            String actorUsername) {
        Disputa d = findEntity(disputaId);
        if ("RESUELTA".equalsIgnoreCase(d.getStatus())) {
            throw new IllegalStateException("No se pueden agregar evidencias a una disputa ya resuelta.");
        }
        Usuario actorUser = resolveUser(actorUsername);
        validarParticipanteOAdmin(d.getSolicitud(), actorUser);

        if ((texto == null || texto.isBlank()) && (archivo == null || archivo.isEmpty())) {
            throw new IllegalArgumentException("Debes enviar al menos un texto o un archivo de evidencia.");
        }

        String storageKey = null;
        if (archivo != null && !archivo.isEmpty()) {
            var stored = fileStorageService.store(archivo, StorageScope.PRIVATE, "disputas", true);
            storageKey = stored.objectKey();
        }

        String role = actorUser.getRol().name();
        String actorDisplay = resolveDisplayName(actorUser);
        if (actorUser.getRol() == Rol.CLIENTE && texto != null && !texto.isBlank()) {
            d.setClientStatement(texto.trim());
        } else if (actorUser.getRol() == Rol.TECNICO && texto != null && !texto.isBlank()) {
            d.setProStatement(texto.trim());
        }
        disputaRepository.save(d);

        DisputaEvidencia ev = evidenciaRepository.save(DisputaEvidencia.builder()
                .disputa(d)
                .authorRole(role)
                .authorName(actorDisplay)
                .texto(safeText(texto))
                .archivoStorageKey(storageKey)
                .createdAt(LocalDateTime.now())
                .build());

        registrarEvento(d, d.getStatus(), "Nueva evidencia aportada por " + role, actorDisplay,
                storageKey != null ? "Incluye archivo privado adjunto." : "Evidencia textual registrada.");
        registrarAudit(actorUsername, "DISPUTA_EVIDENCIA_AGREGADA", "Disputa #" + disputaId + " · Evidencia #" + ev.getId());
        return construirDetalle(d);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> pasarAEnRevision(Long disputaId, String nota, String adminUsername) {
        Disputa d = findEntity(disputaId);
        if ("RESUELTA".equalsIgnoreCase(d.getStatus())) {
            throw new IllegalStateException("La disputa ya fue resuelta.");
        }
        d.setStatus("EN_REVISION");
        disputaRepository.save(d);
        registrarEvento(d, "EN_REVISION", "Disputa en revisión por administración", adminUsername, nota);
        registrarAudit(adminUsername, "DISPUTA_EN_REVISION", "Disputa #" + disputaId);
        return construirDetalle(d);
    }

    /** Chat de disputa de solo texto entre cliente, técnico y administrador. */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> enviarMensajeChat(Long disputaId, String mensaje, String actorUsername) {
        if (mensaje == null || mensaje.isBlank()) {
            throw new IllegalArgumentException("El mensaje de disputa no puede estar vacío.");
        }
        Disputa d = findEntity(disputaId);
        Usuario actorUser = resolveUser(actorUsername);
        validarParticipanteOAdmin(d.getSolicitud(), actorUser);

        DisputaMensaje saved = mensajeRepository.save(DisputaMensaje.builder()
                .disputa(d)
                .senderRole(actorUser.getRol().name())
                .senderName(resolveDisplayName(actorUser))
                .mensaje(mensaje.trim())
                .createdAt(LocalDateTime.now())
                .build());

        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", saved.getId());
        dto.put("senderRole", saved.getSenderRole());
        dto.put("senderName", saved.getSenderName());
        dto.put("mensaje", saved.getMensaje());
        dto.put("createdAt", saved.getCreatedAt());
        return dto;
    }

    /**
     * Resolución definitiva del administrador con 3 resultados reales:
     * <ul>
     *   <li>{@code FAVOR_CLIENTE}: reembolso total (100%) al cliente.</li>
     *   <li>{@code FAVOR_TECNICO}: liberación total (100%) al técnico.</li>
     *   <li>{@code PARCIAL}: monto dividido según {@code refundPercent} (1..99), reembolsando
     *       la parte del cliente vía PaymentGateway y liberando el remanente al técnico.</li>
     * </ul>
     */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> resolverDisputa(
            Long disputaId,
            String resultado,
            Integer refundPercent,
            String notaResolucion,
            String adminUsername) {
        Disputa d = findEntity(disputaId);
        if ("RESUELTA".equalsIgnoreCase(d.getStatus())) {
            return construirDetalle(d); // Idempotente
        }

        String normResultado = normalizeOutcome(resultado);
        int pctCliente;
        switch (normResultado) {
            case "FAVOR_CLIENTE" -> pctCliente = 100;
            case "FAVOR_TECNICO" -> pctCliente = 0;
            case "PARCIAL" -> {
                if (refundPercent == null || refundPercent <= 0 || refundPercent >= 100) {
                    throw new IllegalArgumentException("Para resolución PARCIAL, refundPercent debe estar entre 1 y 99.");
                }
                pctCliente = refundPercent;
            }
            default -> throw new IllegalArgumentException("Resultado inválido. Usa FAVOR_CLIENTE, FAVOR_TECNICO o PARCIAL.");
        }

        SolicitudServicio sol = d.getSolicitud();
        PagoServicio pg = sol.getPago();
        double montoEnJuego = (pg != null && pg.getMontoRetenido() != null && pg.getMontoRetenido() > 0)
                ? pg.getMontoRetenido()
                : (d.getAmountInDispute() != null ? d.getAmountInDispute() : 0.0);

        double montoCliente = round2(montoEnJuego * (pctCliente / 100.0));
        double montoTecnico = round2(Math.max(0.0, montoEnJuego - montoCliente));

        // Marcar RESUELTA primero para desbloquear la liberación del escrow cuando corresponda
        d.setStatus("RESUELTA");
        d.setResultadoResolucion(normResultado);
        d.setRefundPercent(pctCliente);
        d.setMontoReembolsoCliente(montoCliente);
        d.setMontoLiberadoTecnico(montoTecnico);
        d.setResolutionNote(notaResolucion != null && !notaResolucion.isBlank()
                ? notaResolucion.trim()
                : "Resolución administrativa (" + normResultado + ")");
        d.setResolvedAt(LocalDateTime.now());
        disputaRepository.save(d);

        // Aplicar movimientos reales de dinero si hay pago retenido en escrow
        if (pg != null && pg.getEstadoPago() == EstadoPago.AUTORIZADO && pg.getMontoRetenido() != null && pg.getMontoRetenido() > 0) {
            if ("FAVOR_CLIENTE".equals(normResultado)) {
                pagoEscrowService.reembolsar(sol.getId(), null,
                        "Resolución disputa #" + disputaId + " a favor del cliente: " + d.getResolutionNote(), adminUsername);
            } else if ("FAVOR_TECNICO".equals(normResultado)) {
                pagoEscrowService.liberarFondos(sol.getId(), adminUsername);
            } else {
                // PARCIAL: reembolsar porción del cliente y liberar el saldo restante al técnico
                if (montoCliente > 0) {
                    pagoEscrowService.reembolsar(sol.getId(), montoCliente,
                            "Resolución parcial disputa #" + disputaId + " (" + pctCliente + "% cliente)", adminUsername);
                }
                if (montoTecnico > 0) {
                    pagoEscrowService.liberarFondos(sol.getId(), adminUsername);
                }
            }
        }

        sol.setEstado("FAVOR_CLIENTE".equals(normResultado) ? EstadoSolicitud.CANCELADA : EstadoSolicitud.PAGADA);
        solicitudRepository.save(sol);

        String resumenDinero = String.format(Locale.US,
                "Cliente reembolso: S/ %.2f (%d%%) · Técnico liberado: S/ %.2f",
                montoCliente, pctCliente, montoTecnico);
        registrarEvento(d, "RESUELTA", "Disputa resuelta: " + normResultado, adminUsername,
                d.getResolutionNote() + " | " + resumenDinero);
        registrarAudit(adminUsername, "DISPUTA_RESUELTA_" + normResultado,
                "Disputa #" + disputaId + " · " + resumenDinero);

        // Notificar a ambas partes
        String codigo = sol.getCodigo() != null ? sol.getCodigo() : "#" + sol.getId();
        Map<String, String> notifVars = Map.of(
                "codigo", codigo,
                "estado", normResultado,
                "detalle", resumenDinero);
        externalNotificationService.notifyClienteAsync(sol.getCliente(), TipoEventoNotificacion.DISPUTA_RESUELTA, notifVars);
        externalNotificationService.notifyTecnicoAsync(sol.getTecnicoAsignado(), TipoEventoNotificacion.DISPUTA_RESUELTA, notifVars);

        return construirDetalle(d);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarParaUsuario(String username) {
        Usuario user = resolveUser(username);
        List<Disputa> todas = disputaRepository.findAllByOrderByCreatedAtDesc();
        return todas.stream()
                .filter(d -> {
                    if (user.getRol() == Rol.ADMIN) return true;
                    SolicitudServicio s = d.getSolicitud();
                    boolean isCli = user.getCliente() != null && s.getCliente() != null
                            && user.getCliente().getId().equals(s.getCliente().getId());
                    boolean isTec = user.getTecnico() != null && s.getTecnicoAsignado() != null
                            && user.getTecnico().getId().equals(s.getTecnicoAsignado().getId());
                    return isCli || isTec;
                })
                .map(this::construirDetalle)
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerDetalle(Long disputaId, String username) {
        Disputa d = findEntity(disputaId);
        validarParticipanteOAdmin(d.getSolicitud(), resolveUser(username));
        return construirDetalle(d);
    }

    /** Métricas de disputas por técnico para detectar reincidentes en el panel de administración. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> obtenerMetricasPorTecnico() {
        List<Disputa> todas = disputaRepository.findAllByOrderByCreatedAtDesc();
        Map<Long, List<Disputa>> porTecnico = new LinkedHashMap<>();
        for (Disputa d : todas) {
            if (d.getSolicitud() != null && d.getSolicitud().getTecnicoAsignado() != null) {
                porTecnico.computeIfAbsent(d.getSolicitud().getTecnicoAsignado().getId(), k -> new ArrayList<>()).add(d);
            }
        }

        List<Map<String, Object>> metrics = new ArrayList<>();
        for (var entry : porTecnico.entrySet()) {
            List<Disputa> list = entry.getValue();
            Tecnico t = list.get(0).getSolicitud().getTecnicoAsignado();
            long abiertas = list.stream().filter(d -> "ABIERTA".equalsIgnoreCase(d.getStatus()) || "EN_REVISION".equalsIgnoreCase(d.getStatus())).count();
            long contraTecnico = list.stream().filter(d -> "FAVOR_CLIENTE".equalsIgnoreCase(d.getResultadoResolucion())).count();
            long parciales = list.stream().filter(d -> "PARCIAL".equalsIgnoreCase(d.getResultadoResolucion())).count();
            long favorTecnico = list.stream().filter(d -> "FAVOR_TECNICO".equalsIgnoreCase(d.getResultadoResolucion())).count();
            double totalReembolsado = round2(list.stream()
                    .mapToDouble(d -> d.getMontoReembolsoCliente() != null ? d.getMontoReembolsoCliente() : 0.0)
                    .sum());
            String riesgo = (contraTecnico >= 2 || list.size() >= 3) ? "ALTO_REINCIDENTE"
                    : (contraTecnico >= 1 || parciales >= 1) ? "MEDIO" : "BAJO";

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("tecnicoId", t.getId());
            row.put("tecnicoNombre", t.getNombre() + " " + t.getApellido());
            row.put("tecnicoDni", t.getDni());
            row.put("totalDisputas", list.size());
            row.put("abiertas", abiertas);
            row.put("resueltasContraTecnico", contraTecnico);
            row.put("resueltasParcial", parciales);
            row.put("resueltasFavorTecnico", favorTecnico);
            row.put("totalReembolsadoClientes", totalReembolsado);
            row.put("noShowStrikes", t.getNoShowStrikes() != null ? t.getNoShowStrikes() : 0);
            row.put("riesgoReincidencia", riesgo);
            metrics.add(row);
        }
        metrics.sort((a, b) -> Integer.compare(((Number) b.get("totalDisputas")).intValue(), ((Number) a.get("totalDisputas")).intValue()));
        return metrics;
    }

    private Map<String, Object> construirDetalle(Disputa d) {
        SolicitudServicio s = d.getSolicitud();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", d.getId());
        m.put("solicitudId", s.getId());
        m.put("contractCode", s.getCodigo() != null ? s.getCodigo() : "#" + s.getId());
        m.put("clientName", s.getCliente() != null ? s.getCliente().getNombre() + " " + s.getCliente().getApellido() : "-");
        m.put("proName", s.getTecnicoAsignado() != null ? s.getTecnicoAsignado().getNombre() + " " + s.getTecnicoAsignado().getApellido() : "-");
        m.put("amountInDispute", d.getAmountInDispute());
        m.put("reason", d.getReason());
        m.put("clientStatement", d.getClientStatement());
        m.put("proStatement", d.getProStatement());
        m.put("status", d.getStatus());
        m.put("openedByRole", d.getOpenedByRole());
        m.put("resultadoResolucion", d.getResultadoResolucion());
        m.put("refundPercent", d.getRefundPercent());
        m.put("montoReembolsoCliente", d.getMontoReembolsoCliente());
        m.put("montoLiberadoTecnico", d.getMontoLiberadoTecnico());
        m.put("resolutionNote", d.getResolutionNote());
        m.put("createdAt", d.getCreatedAt());
        m.put("resolvedAt", d.getResolvedAt());

        List<Map<String, Object>> evidencias = evidenciaRepository.findByDisputaIdOrderByCreatedAtAsc(d.getId())
                .stream()
                .map(ev -> {
                    Map<String, Object> eMap = new LinkedHashMap<>();
                    eMap.put("id", ev.getId());
                    eMap.put("authorRole", ev.getAuthorRole());
                    eMap.put("authorName", ev.getAuthorName());
                    eMap.put("texto", ev.getTexto());
                    eMap.put("archivoStorageKey", ev.getArchivoStorageKey());
                    if (ev.getArchivoStorageKey() != null && !ev.getArchivoStorageKey().isBlank()) {
                        eMap.put("presignedUrl", fileStorageService.generatePresignedUrl(
                                ev.getArchivoStorageKey(), Duration.ofMinutes(10)));
                    }
                    eMap.put("createdAt", ev.getCreatedAt());
                    return eMap;
                })
                .toList();
        m.put("evidencias", evidencias);
        m.put("mensajes", mensajeRepository.findByDisputaIdOrderByCreatedAtAsc(d.getId()));
        m.put("timeline", eventoRepository.findByDisputaIdOrderByCreatedAtAsc(d.getId()));
        return m;
    }

    private Disputa findEntity(Long id) {
        return disputaRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Disputa no encontrada id: " + id));
    }

    private Usuario resolveUser(String username) {
        return usuarioRepository.findByUsername(username)
                .orElseThrow(() -> new AccessDeniedException("Usuario no autenticado."));
    }

    private void validarParticipanteOAdmin(SolicitudServicio s, Usuario user) {
        if (user.getRol() == Rol.ADMIN) return;
        boolean esCli = user.getCliente() != null && s.getCliente() != null
                && user.getCliente().getId().equals(s.getCliente().getId());
        boolean esTec = user.getTecnico() != null && s.getTecnicoAsignado() != null
                && user.getTecnico().getId().equals(s.getTecnicoAsignado().getId());
        if (!esCli && !esTec) {
            throw new AccessDeniedException("No tienes permiso para acceder o participar en esta disputa.");
        }
    }

    private String resolveDisplayName(Usuario u) {
        if (u.getCliente() != null) return u.getCliente().getNombre() + " " + u.getCliente().getApellido();
        if (u.getTecnico() != null) return u.getTecnico().getNombre() + " " + u.getTecnico().getApellido();
        return "Administración (" + u.getUsername() + ")";
    }

    private double resolveDisputeAmount(SolicitudServicio sol) {
        PagoServicio pg = sol.getPago();
        if (pg != null && pg.getMontoRetenido() != null && pg.getMontoRetenido() > 0) {
            return round2(pg.getMontoRetenido());
        }
        return round2(sol.getMontoAcordado() != null ? sol.getMontoAcordado()
                : (sol.getPresupuestoPropuesto() != null ? sol.getPresupuestoPropuesto() : 0.0));
    }

    private String normalizeOutcome(String raw) {
        if (raw == null) return "";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if ("RESUELTA_REEMBOLSO".equals(up) || "FAVOR_CLIENTE".equals(up)) return "FAVOR_CLIENTE";
        if ("RESUELTA_TECNICO".equals(up) || "FAVOR_TECNICO".equals(up)) return "FAVOR_TECNICO";
        if ("CERRADA".equals(up) || "PARCIAL".equals(up)) return "PARCIAL";
        return up;
    }

    private void registrarEvento(Disputa d, String estado, String etiqueta, String actor, String nota) {
        eventoRepository.save(DisputaEvento.builder()
                .disputa(d)
                .estado(estado)
                .etiqueta(etiqueta.length() > 195 ? etiqueta.substring(0, 195) : etiqueta)
                .actor(actor)
                .nota(nota != null && nota.length() > 490 ? nota.substring(0, 490) : nota)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private void registrarAudit(String actor, String action, String target) {
        auditLogRepository.save(AuditLog.builder()
                .actor(actor != null ? actor : "SISTEMA")
                .action(action)
                .target(target.length() > 190 ? target.substring(0, 190) : target)
                .timestamp(LocalDateTime.now())
                .build());
    }

    private String safeText(String t) {
        return (t == null || t.isBlank()) ? null : t.trim();
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
