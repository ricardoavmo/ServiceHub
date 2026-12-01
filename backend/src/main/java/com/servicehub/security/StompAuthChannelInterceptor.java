package com.servicehub.security;

import com.servicehub.model.Usuario;
import com.servicehub.repository.SolicitudRepository;
import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.ZoneId;
import java.util.Date;

/**
 * Interceptor STOMP que autentica la sesión WebSocket mediante JWT en CONNECT
 * y autoriza cada SUBSCRIBE y SEND según la propiedad del recurso o rol.
 */
@Component
@RequiredArgsConstructor
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;
    private final AuthorizationService authorizationService;
    private final SolicitudRepository solicitudRepository;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();
        if (StompCommand.CONNECT.equals(command)) {
            Authentication auth = authenticateConnect(accessor);
            accessor.setUser(auth);
        } else if (StompCommand.SUBSCRIBE.equals(command)) {
            Authentication auth = requireAuthenticated(accessor);
            authorizeSubscribe(accessor.getDestination(), auth);
        } else if (StompCommand.SEND.equals(command)) {
            Authentication auth = requireAuthenticated(accessor);
            authorizeSend(accessor.getDestination(), auth);
        }

        return message;
    }

    private Authentication authenticateConnect(StompHeaderAccessor accessor) {
        String rawHeader = accessor.getFirstNativeHeader("Authorization");
        if (rawHeader == null || rawHeader.isBlank()) {
            rawHeader = accessor.getFirstNativeHeader("authorization");
        }
        if (rawHeader == null || !rawHeader.startsWith("Bearer ")) {
            throw new AccessDeniedException("Token Bearer requerido para conectar por WebSocket.");
        }

        String jwt = rawHeader.substring(7).trim();
        if (jwt.isEmpty()) {
            throw new AccessDeniedException("Token JWT vacío en conexión WebSocket.");
        }

        try {
            String username = jwtService.extractUsername(jwt);
            if (username == null || username.isBlank()) {
                throw new AccessDeniedException("Token JWT inválido para WebSockets.");
            }
            UserDetails userDetails = userDetailsService.loadUserByUsername(username);
            if (!jwtService.isTokenValid(jwt, userDetails)
                    || !userDetails.isEnabled()
                    || isIssuedBeforePasswordChange(jwt, userDetails)) {
                throw new AccessDeniedException("Token JWT inválido o expirado para WebSockets.");
            }
            return new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities());
        } catch (JwtException | IllegalArgumentException | UsernameNotFoundException ex) {
            throw new AccessDeniedException("Token JWT inválido o expirado para WebSockets.");
        }
    }

    private Authentication requireAuthenticated(StompHeaderAccessor accessor) {
        if (accessor.getUser() instanceof Authentication auth && auth.isAuthenticated()) {
            return auth;
        }
        throw new AccessDeniedException("Sesión STOMP no autenticada.");
    }

    private void authorizeSubscribe(String destination, Authentication auth) {
        if (destination == null || destination.isBlank()) {
            throw new AccessDeniedException("Destino STOMP requerido.");
        }
        if ("/topic/solicitudes".equals(destination)
                || "/topic/admin/solicitudes".equals(destination)
                || destination.startsWith("/topic/admin/")) {
            if (!hasAdminRole(auth)) {
                throw new AccessDeniedException("Solo ADMIN puede suscribirse a " + destination);
            }
            return;
        }
        if (destination.startsWith("/topic/clientes/")) {
            Long clienteId = parseLeadingLongId(destination.substring("/topic/clientes/".length()));
            if (clienteId == null || !authorizationService.isOwnCliente(clienteId, auth)) {
                throw new AccessDeniedException("No autorizado para suscribirse al canal de otro cliente.");
            }
            return;
        }
        if (destination.startsWith("/topic/tecnicos/")) {
            Long tecnicoId = parseLeadingLongId(destination.substring("/topic/tecnicos/".length()));
            if (tecnicoId == null || !authorizationService.isOwnTecnico(tecnicoId, auth)) {
                throw new AccessDeniedException("No autorizado para suscribirse al canal de otro técnico.");
            }
            return;
        }
        if (destination.startsWith("/topic/especialidades/")) {
            Long espId = parseLeadingLongId(destination.substring("/topic/especialidades/".length()));
            if (espId == null || !authorizationService.canAccessEspecialidadTopic(espId, auth)) {
                throw new AccessDeniedException("No autorizado para suscribirse a esta especialidad.");
            }
            return;
        }
        if (destination.startsWith("/topic/contratos/")) {
            Long solId = parseLeadingLongId(destination.substring("/topic/contratos/".length()));
            if (solId == null
                    || !solicitudRepository.existsById(solId)
                    || !authorizationService.canAccessSolicitud(solId, auth)) {
                throw new AccessDeniedException("No autorizado para suscribirse a este contrato.");
            }
            return;
        }
        throw new AccessDeniedException("Suscripción STOMP no autorizada: " + destination);
    }

    private void authorizeSend(String destination, Authentication auth) {
        if (destination == null || !destination.startsWith("/app/contratos/")) {
            throw new AccessDeniedException("Destino STOMP no autorizado: " + destination);
        }
        Long solId = parseLeadingLongId(destination.substring("/app/contratos/".length()));
        if (solId == null
                || !solicitudRepository.existsById(solId)
                || !authorizationService.canAccessSolicitud(solId, auth)) {
            throw new AccessDeniedException("No autorizado para enviar mensajes a este contrato.");
        }
    }

    private boolean hasAdminRole(Authentication auth) {
        return auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    private Long parseLeadingLongId(String suffix) {
        if (suffix == null || suffix.isBlank()) {
            return null;
        }
        int slashIdx = suffix.indexOf('/');
        String segment = slashIdx >= 0 ? suffix.substring(0, slashIdx) : suffix;
        try {
            long id = Long.parseLong(segment);
            return id > 0 ? id : null;
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private boolean isIssuedBeforePasswordChange(String jwt, UserDetails userDetails) {
        if (!(userDetails instanceof Usuario usuario) || usuario.getPasswordChangedAt() == null) {
            return false;
        }
        Date issuedAt = jwtService.extractIssuedAt(jwt);
        if (issuedAt == null) {
            return true;
        }
        Instant changedAt = usuario.getPasswordChangedAt().atZone(ZoneId.systemDefault()).toInstant();
        return issuedAt.toInstant().isBefore(changedAt);
    }
}
