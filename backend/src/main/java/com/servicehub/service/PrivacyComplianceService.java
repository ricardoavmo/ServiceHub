package com.servicehub.service;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.AuditLog;
import com.servicehub.model.Cliente;
import com.servicehub.model.ConfiguracionPlataforma;
import com.servicehub.model.ConsentimientoDatos;
import com.servicehub.model.Disputa;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.SolicitudEliminacionDatos;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.model.Tecnico;
import com.servicehub.model.TecnicoVerificacion;
import com.servicehub.model.Usuario;
import com.servicehub.repository.AuditLogRepository;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.ConfiguracionPlataformaRepository;
import com.servicehub.repository.ConsentimientoDatosRepository;
import com.servicehub.repository.DisputaRepository;
import com.servicehub.repository.SolicitudEliminacionDatosRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.service.storage.FileStorageService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Servicio de cumplimiento de la Ley N° 29733 (Ley de Protección de Datos Personales del Perú)
 * y su Reglamento aprobado por D.S. N° 003-2013-JUS:
 * - Política de privacidad versionada y texto legal informativo.
 * - Registro auditable de consentimiento expreso (fecha, versión e IP).
 * - Ejercicio del derecho ARCO de Cancelación/Supresión con anonimización irreversible.
 */
@Service
@RequiredArgsConstructor
public class PrivacyComplianceService {

    public static final String DEFAULT_POLICY_VERSION = "v1.0-2026";
    public static final String LAW_REFERENCE =
            "Ley N° 29733 - Ley de Protección de Datos Personales (Perú) y su Reglamento (D.S. N° 003-2013-JUS)";

    public static final String DEFAULT_DATA_PROTECTION_TEXT =
            "En cumplimiento de la Ley N° 29733 (Ley de Protección de Datos Personales del Perú) y su Reglamento "
                    + "(D.S. N° 003-2013-JUS), ServiceHub informa que los datos personales recopilados serán incorporados "
                    + "al banco de datos «Usuarios y Profesionales ServiceHub» con la finalidad estricta de validar la "
                    + "identidad de las partes, gestionar solicitudes y contratos de servicios técnicos a domicilio, "
                    + "procesar pagos protegidos en custodia (escrow), emitir comprobantes y resguardar la seguridad "
                    + "ciudadana. No transferimos ni comercializamos datos personales a terceros sin autorización expresa, "
                    + "salvo encargados tecnológicos necesarios para la prestación del servicio o mandato legal competente. "
                    + "Los datos se conservarán mientras se mantenga la relación contractual y durante los plazos legales "
                    + "aplicables. El titular puede ejercer gratuitamente sus derechos ARCO (Acceso, Rectificación, "
                    + "Cancelación/Supresión y Oposición) desde la sección «Privacidad y Datos Personales» de su perfil "
                    + "o ante la Autoridad Nacional de Protección de Datos Personales (ANPDP - MINJUSDH).";

    private static final Set<EstadoSolicitud> ACTIVE_OBLIGATION_STATES = EnumSet.of(
            EstadoSolicitud.ASIGNADA,
            EstadoSolicitud.EN_CAMINO,
            EstadoSolicitud.EN_PROCESO,
            EstadoSolicitud.EN_DISPUTA
    );

    private final ConfiguracionPlataformaRepository configRepository;
    private final ConsentimientoDatosRepository consentimientoRepository;
    private final SolicitudEliminacionDatosRepository eliminacionRepository;
    private final UsuarioRepository usuarioRepository;
    private final ClienteRepository clienteRepository;
    private final TecnicoRepository tecnicoRepository;
    private final SolicitudRepository solicitudRepository;
    private final DisputaRepository disputaRepository;
    private final AuditLogRepository auditLogRepository;
    private final FileStorageService fileStorageService;

    @Transactional(readOnly = true)
    public String resolveCurrentPolicyVersion() {
        return configRepository.findById(1L)
                .map(ConfiguracionPlataforma::getPrivacyPolicyVersion)
                .filter(v -> v != null && !v.isBlank())
                .orElse(DEFAULT_POLICY_VERSION);
    }

    @Transactional(readOnly = true)
    public String resolveCurrentPolicyText() {
        return configRepository.findById(1L)
                .map(ConfiguracionPlataforma::getDataProtectionText)
                .filter(t -> t != null && !t.isBlank())
                .orElse(DEFAULT_DATA_PROTECTION_TEXT);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerPoliticaPublica() {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("policyVersion", resolveCurrentPolicyVersion());
        res.put("dataProtectionText", resolveCurrentPolicyText());
        res.put("lawReference", LAW_REFERENCE);
        return res;
    }

    @Transactional
    public ConsentimientoDatos registrarConsentimiento(
            Usuario usuario,
            String ipAddress,
            String userAgent) {
        String version = resolveCurrentPolicyVersion();
        String safeIp = sanitizeIp(ipAddress);
        String safeUa = userAgent != null && userAgent.length() > 250
                ? userAgent.substring(0, 250)
                : userAgent;
        LocalDateTime now = LocalDateTime.now();

        ConsentimientoDatos saved = consentimientoRepository.save(ConsentimientoDatos.builder()
                .usuario(usuario)
                .accepted(true)
                .policyVersion(version)
                .ipAddress(safeIp)
                .userAgent(safeUa)
                .acceptedAt(now)
                .build());

        auditLogRepository.save(AuditLog.builder()
                .actor(usuario.getUsername())
                .action("CONSENTIMIENTO_DATOS_LEY_29733")
                .target("Política " + version)
                .timestamp(now)
                .build());

        return saved;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerMiEstado(Usuario usuario) {
        String currentVersion = resolveCurrentPolicyVersion();
        Optional<ConsentimientoDatos> latestOpt =
                consentimientoRepository.findFirstByUsuarioIdOrderByAcceptedAtDesc(usuario.getId());

        boolean requiresReconsent = latestOpt.isEmpty()
                || !latestOpt.get().isAccepted()
                || !currentVersion.equals(latestOpt.get().getPolicyVersion());

        Map<String, Object> latestConsentMap = null;
        if (latestOpt.isPresent()) {
            ConsentimientoDatos c = latestOpt.get();
            latestConsentMap = new LinkedHashMap<>();
            latestConsentMap.put("id", c.getId());
            latestConsentMap.put("accepted", c.isAccepted());
            latestConsentMap.put("policyVersion", c.getPolicyVersion());
            latestConsentMap.put("ipAddress", c.getIpAddress());
            latestConsentMap.put("acceptedAt", c.getAcceptedAt());
        }

        List<Map<String, Object>> requests = eliminacionRepository
                .findByUsuarioIdOrderByRequestedAtDesc(usuario.getId())
                .stream()
                .map(this::toDeletionDto)
                .toList();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("currentPolicyVersion", currentVersion);
        res.put("lawReference", LAW_REFERENCE);
        res.put("latestConsent", latestConsentMap);
        res.put("requiresReconsent", requiresReconsent);
        res.put("deletionRequests", requests);
        return res;
    }

    @Transactional
    public Map<String, Object> solicitarEliminacion(Usuario usuario, String motivo, String ipAddress) {
        if (eliminacionRepository.existsByUsuarioIdAndEstado(usuario.getId(), "PENDIENTE")) {
            throw new IllegalStateException(
                    "Ya existe una solicitud de eliminación de datos personales pendiente para tu cuenta.");
        }

        String cleanMotivo = motivo != null && !motivo.isBlank()
                ? motivo.trim()
                : "Ejercicio del derecho ARCO de cancelación/supresión (Ley N° 29733)";
        if (cleanMotivo.length() > 500) {
            cleanMotivo = cleanMotivo.substring(0, 500);
        }

        LocalDateTime now = LocalDateTime.now();
        SolicitudEliminacionDatos saved = eliminacionRepository.save(SolicitudEliminacionDatos.builder()
                .usuario(usuario)
                .motivo(cleanMotivo)
                .estado("PENDIENTE")
                .ipAddress(sanitizeIp(ipAddress))
                .requestedAt(now)
                .build());

        auditLogRepository.save(AuditLog.builder()
                .actor(usuario.getUsername())
                .action("SOLICITUD_ELIMINACION_DATOS_ARCO")
                .target("Solicitud #" + saved.getId())
                .timestamp(now)
                .build());

        return toDeletionDto(saved);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarSolicitudesEliminacion() {
        return eliminacionRepository.findAllByOrderByRequestedAtDesc()
                .stream()
                .map(this::toDeletionDto)
                .toList();
    }

    @Transactional
    public Map<String, Object> procesarEliminacion(
            Long id,
            String decisionRaw,
            String note,
            String adminUsername) {
        SolicitudEliminacionDatos sol = eliminacionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud de eliminación no encontrada id: " + id));

        if (!"PENDIENTE".equalsIgnoreCase(sol.getEstado())) {
            throw new IllegalStateException("La solicitud de eliminación #" + id + " ya fue resuelta previamente.");
        }

        String decision = decisionRaw != null ? decisionRaw.trim().toUpperCase(Locale.ROOT) : "";
        if (!"PROCESADA".equals(decision) && !"RECHAZADA".equals(decision)) {
            throw new IllegalArgumentException("La decisión debe ser PROCESADA o RECHAZADA.");
        }

        Usuario targetUser = sol.getUsuario();
        LocalDateTime now = LocalDateTime.now();

        if ("PROCESADA".equals(decision)) {
            verificarSinObligacionesActivas(targetUser);
            anonimizarCuenta(targetUser, now);
        }

        sol.setEstado(decision);
        sol.setProcessedAt(now);
        sol.setProcessedBy(adminUsername);
        sol.setResolutionNote(note != null ? note.trim() : null);
        SolicitudEliminacionDatos saved = eliminacionRepository.save(sol);

        auditLogRepository.save(AuditLog.builder()
                .actor(adminUsername)
                .action("RESOLUCION_ELIMINACION_DATOS_ARCO")
                .target("Solicitud #" + id + " -> " + decision + " (usuario #" + targetUser.getId() + ")")
                .timestamp(now)
                .build());

        return toDeletionDto(saved);
    }

    private void verificarSinObligacionesActivas(Usuario usuario) {
        List<SolicitudServicio> contratos = List.of();
        if (usuario.getCliente() != null) {
            contratos = solicitudRepository.findByClienteId(usuario.getCliente().getId());
        } else if (usuario.getTecnico() != null) {
            contratos = solicitudRepository.findByTecnicoAsignadoId(usuario.getTecnico().getId());
        }

        boolean tieneContratoActivo = contratos.stream()
                .anyMatch(s -> ACTIVE_OBLIGATION_STATES.contains(s.getEstado()));
        if (tieneContratoActivo) {
            throw new IllegalStateException(
                    "No se puede procesar la eliminación de datos mientras el usuario tenga contratos en curso o en disputa.");
        }

        for (SolicitudServicio s : contratos) {
            Optional<Disputa> disp = disputaRepository.findBySolicitudId(s.getId());
            if (disp.isPresent() && !"RESUELTA".equalsIgnoreCase(disp.get().getStatus())) {
                throw new IllegalStateException(
                        "No se puede procesar la eliminación de datos mientras exista una disputa abierta o en revisión.");
            }
        }
    }

    private void anonimizarCuenta(Usuario usuario, LocalDateTime now) {
        String anonDni = "DEL-" + usuario.getId();
        String anonEmail = "deleted+" + usuario.getId() + "@anon.servicehub.local";

        if (usuario.getCliente() != null) {
            Cliente c = usuario.getCliente();
            c.setNombre("Usuario");
            c.setApellido("Eliminado");
            c.setDni(anonDni);
            c.setEmail(anonEmail);
            c.setTelefono(null);
            c.setDireccion(null);
            c.setAvatarUrl(null);
            c.setActivo(false);
            c.setAccountStatus("eliminado");
            c.setEmailVerified(false);
            c.setPhoneVerified(false);
            clienteRepository.save(c);
        }

        if (usuario.getTecnico() != null) {
            Tecnico t = usuario.getTecnico();
            t.setNombre("Usuario");
            t.setApellido("Eliminado");
            t.setDni(anonDni);
            t.setEmail(anonEmail);
            t.setTelefono(null);
            t.setDireccion(null);
            t.setAvatarUrl(null);
            t.setBio("Datos personales anonimizados por solicitud ARCO.");
            t.setAvailableNow(false);
            t.setEstado(EstadoTecnico.INACTIVO);
            t.setAccountStatus("eliminado");
            t.setEmailVerified(false);
            t.setPhoneVerified(false);

            TecnicoVerificacion v = t.getVerificacion();
            if (v != null) {
                deletePrivateIfPresent(v.getDniUrl());
                deletePrivateIfPresent(v.getDniBackUrl());
                deletePrivateIfPresent(v.getSelfieUrl());
                deletePrivateIfPresent(v.getPoliceRecordUrl());
                deletePrivateIfPresent(v.getSpecialtyCertUrl());
                v.setDniUrl(null);
                v.setDniBackUrl(null);
                v.setSelfieUrl(null);
                v.setPoliceRecordUrl(null);
                v.setSpecialtyCertUrl(null);
                v.setIdentityVerifiedName(null);
            }
            tecnicoRepository.save(t);
        }

        usuario.setActivo(false);
        usuario.setPasswordChangedAt(now);
        usuarioRepository.save(usuario);
    }

    private void deletePrivateIfPresent(String key) {
        if (fileStorageService != null && key != null && key.startsWith("private/")) {
            fileStorageService.delete(key);
        }
    }

    private Map<String, Object> toDeletionDto(SolicitudEliminacionDatos s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("usuarioId", s.getUsuario().getId());
        m.put("username", s.getUsuario().getUsername());
        m.put("rol", s.getUsuario().getRol().name());
        m.put("motivo", s.getMotivo());
        m.put("estado", s.getEstado());
        m.put("requestedAt", s.getRequestedAt());
        m.put("processedAt", s.getProcessedAt());
        m.put("processedBy", s.getProcessedBy());
        m.put("resolutionNote", s.getResolutionNote());
        return m;
    }

    private String sanitizeIp(String ip) {
        if (ip == null || ip.isBlank()) {
            return "unknown";
        }
        String clean = ip.trim();
        return clean.length() > 64 ? clean.substring(0, 64) : clean;
    }
}
