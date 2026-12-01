package com.servicehub.security;

import com.servicehub.model.DisputaEvidencia;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.Rol;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.model.Tecnico;
import com.servicehub.model.TecnicoVerificacion;
import com.servicehub.model.Usuario;
import com.servicehub.repository.AuditLogRepository;
import com.servicehub.repository.DisputaEvidenciaRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.TecnicoVerificacionRepository;
import com.servicehub.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Servicio central de autorización por propiedad de recursos (anti-IDOR) para Spring Security (@PreAuthorize).
 * Garantiza que cada cliente y técnico solo pueda leer o modificar sus propios recursos y solicitudes.
 */
@Component("authz")
@RequiredArgsConstructor
public class AuthorizationService {

    private final UsuarioRepository usuarioRepository;
    private final TecnicoRepository tecnicoRepository;
    private final SolicitudRepository solicitudRepository;
    private final AuditLogRepository auditLogRepository;
    private final DisputaEvidenciaRepository disputaEvidenciaRepository;
    private final TecnicoVerificacionRepository tecnicoVerificacionRepository;

    @Transactional(readOnly = true)
    public boolean isOwnCliente(Long clienteId, Authentication auth) {
        if (auth == null || clienteId == null) return false;
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;
        return user.getRol() == Rol.CLIENTE
                && user.getCliente() != null
                && clienteId.equals(user.getCliente().getId());
    }

    @Transactional(readOnly = true)
    public boolean canCreateSolicitudForCliente(Long clienteId, Authentication auth) {
        if (auth == null) return false;
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;
        if (user.getRol() != Rol.CLIENTE || user.getCliente() == null) return false;
        return clienteId == null || clienteId.equals(user.getCliente().getId());
    }

    @Transactional(readOnly = true)
    public boolean isOwnTecnico(Long tecnicoId, Authentication auth) {
        if (auth == null || tecnicoId == null) return false;
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;
        if (user.getRol() != Rol.TECNICO) return false;
        Tecnico tec = resolveTecnico(user);
        return tec != null && tecnicoId.equals(tec.getId());
    }

    @Transactional(readOnly = true)
    public boolean canAccessSolicitud(Long solicitudId, Authentication auth) {
        if (auth == null || solicitudId == null) return false;
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;

        SolicitudServicio sol = solicitudRepository.findById(solicitudId).orElse(null);
        if (sol == null) return true; // Permitir que el servicio devuelva 404 en lugar de 403 falso

        if (user.getRol() == Rol.CLIENTE) {
            return user.getCliente() != null
                    && sol.getCliente() != null
                    && user.getCliente().getId().equals(sol.getCliente().getId());
        }
        if (user.getRol() == Rol.TECNICO) {
            Tecnico tec = resolveTecnico(user);
            if (tec == null) return false;
            if (sol.getTecnicoAsignado() != null) {
                return tec.getId().equals(sol.getTecnicoAsignado().getId());
            }
            return sol.getEstado() == EstadoSolicitud.SOLICITADA
                    && sol.getEspecialidadRequerida() != null
                    && tec.getEspecialidad() != null
                    && sol.getEspecialidadRequerida().getId().equals(tec.getEspecialidad().getId());
        }
        return false;
    }

    @Transactional(readOnly = true)
    public boolean canActAsClienteOnSolicitud(Long solicitudId, Authentication auth) {
        if (auth == null || solicitudId == null) return false;
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;
        if (user.getRol() != Rol.CLIENTE || user.getCliente() == null) return false;

        SolicitudServicio sol = solicitudRepository.findById(solicitudId).orElse(null);
        if (sol == null) return true;
        return sol.getCliente() != null && user.getCliente().getId().equals(sol.getCliente().getId());
    }

    @Transactional(readOnly = true)
    public boolean canActAsTecnicoOnSolicitud(Long solicitudId, Authentication auth) {
        if (auth == null || solicitudId == null) return false;
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;
        if (user.getRol() != Rol.TECNICO) return false;

        Tecnico tec = resolveTecnico(user);
        if (tec == null) return false;

        SolicitudServicio sol = solicitudRepository.findById(solicitudId).orElse(null);
        if (sol == null) return true;
        return sol.getTecnicoAsignado() != null && tec.getId().equals(sol.getTecnicoAsignado().getId());
    }

    @Transactional(readOnly = true)
    public boolean canNegotiateSolicitud(Long solicitudId, Authentication auth) {
        return canAccessSolicitud(solicitudId, auth);
    }

    @Transactional(readOnly = true)
    public String resolveRoleForUser(Authentication auth) {
        if (auth == null) return "cliente";
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return "cliente";
        return switch (user.getRol()) {
            case ADMIN -> "admin";
            case TECNICO -> "profesional";
            case CLIENTE -> "cliente";
        };
    }

    @Transactional(readOnly = true)
    public boolean canAccessEspecialidadTopic(Long especialidadId, Authentication auth) {
        if (auth == null || especialidadId == null) return false;
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;
        if (user.getRol() != Rol.TECNICO) return false;
        Tecnico tec = resolveTecnico(user);
        if (tec == null) return false;
        return (tec.getEspecialidad() != null && especialidadId.equals(tec.getEspecialidad().getId()))
                || (tec.getEspecialidadesAdicionales() != null
                        && tec.getEspecialidadesAdicionales().stream().anyMatch(e -> especialidadId.equals(e.getId())));
    }

    @Transactional(readOnly = true)
    public boolean canAccessPrivateObject(String objectKey, Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())
                || objectKey == null || objectKey.isBlank()) {
            return false;
        }
        Usuario user = usuarioRepository.findByUsername(auth.getName()).orElse(null);
        if (user == null) return false;
        if (user.getRol() == Rol.ADMIN) return true;

        String cleanKey = objectKey.trim();
        Set<String> candidateKeys = new LinkedHashSet<>();
        candidateKeys.add(cleanKey);
        if (cleanKey.contains("/thumbs/") && cleanKey.contains("_thumb.")) {
            candidateKeys.add(cleanKey.replace("/thumbs/", "/").replace("_thumb.", "."));
        }

        for (String candidate : candidateKeys) {
            String auditTarget = candidate.length() > 190 ? candidate.substring(0, 190) : candidate;
            if (auditLogRepository.existsByActorAndActionAndTarget(user.getUsername(), "ARCHIVO_PRIVADO_SUBIDO", auditTarget)) {
                return true;
            }
            if (user.getRol() == Rol.TECNICO) {
                Tecnico ownTec = resolveTecnico(user);
                if (ownTec != null) {
                    for (TecnicoVerificacion tv : tecnicoVerificacionRepository.findByAnyDocumentKey(candidate)) {
                        if (ownTec.getId().equals(tv.getTecnicoId())) {
                            return true;
                        }
                    }
                }
            }
            for (DisputaEvidencia ev : disputaEvidenciaRepository.findByArchivoStorageKey(candidate)) {
                SolicitudServicio sol = ev.getDisputa() != null ? ev.getDisputa().getSolicitud() : null;
                if (sol != null && isDirectPartyOfSolicitud(user, sol)) {
                    return true;
                }
            }
            for (SolicitudServicio sol : solicitudRepository.findByFotoStorageKey(candidate)) {
                if (isDirectPartyOfSolicitud(user, sol)) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean isDirectPartyOfSolicitud(Usuario user, SolicitudServicio sol) {
        if (user.getRol() == Rol.CLIENTE) {
            return user.getCliente() != null
                    && sol.getCliente() != null
                    && user.getCliente().getId().equals(sol.getCliente().getId());
        }
        if (user.getRol() == Rol.TECNICO) {
            Tecnico tec = resolveTecnico(user);
            return tec != null
                    && sol.getTecnicoAsignado() != null
                    && tec.getId().equals(sol.getTecnicoAsignado().getId());
        }
        return false;
    }

    @Transactional(readOnly = true)
    public Tecnico resolveTecnico(Usuario user) {
        if (user.getTecnico() != null) {
            return user.getTecnico();
        }
        String username = user.getUsername();
        return tecnicoRepository.findAll().stream()
                .filter(t -> t.getDni().equalsIgnoreCase(username)
                        || (t.getEmail() != null && t.getEmail().equalsIgnoreCase(username)))
                .findFirst()
                .orElse(null);
    }
}
