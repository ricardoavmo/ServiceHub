package com.servicehub.security;

import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.Rol;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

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
