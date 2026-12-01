package com.servicehub.controller;

import com.servicehub.model.MensajeChat;
import com.servicehub.model.Rol;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.MensajeChatRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.AuthorizationService;
import com.servicehub.service.SolicitudService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

/** Controlador REST + WebSocket STOMP para chat en tiempo real por contrato. */
@RestController
@RequiredArgsConstructor
public class ChatController {

    private final MensajeChatRepository chatRepo;
    private final SolicitudService solicitudService;
    private final SimpMessagingTemplate messagingTemplate;
    private final AuthorizationService authorizationService;
    private final UsuarioRepository usuarioRepository;

    @GetMapping("/api/contratos/{id}/chat")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<List<MensajeChat>> listar(@PathVariable Long id) {
        return ResponseEntity.ok(chatRepo.findBySolicitudIdOrderByTimestampAsc(id));
    }

    @PostMapping("/api/contratos/{id}/chat")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    @Transactional
    public ResponseEntity<MensajeChat> enviarRest(
            @PathVariable Long id,
            @RequestBody ChatMessageRequest req,
            Authentication auth) {
        MensajeChat saved = guardarYNotificar(id, req, auth);
        return ResponseEntity.ok(saved);
    }

    @MessageMapping("/contratos/{id}/chat")
    @Transactional
    public void enviarWs(
            @DestinationVariable Long id,
            ChatMessageRequest req,
            Principal principal) {
        if (!(principal instanceof Authentication auth)
                || !auth.isAuthenticated()
                || !authorizationService.canAccessSolicitud(id, auth)) {
            throw new AccessDeniedException("No autorizado para enviar mensajes en este contrato.");
        }
        guardarYNotificar(id, req, auth);
    }

    private MensajeChat guardarYNotificar(Long solicitudId, ChatMessageRequest req, Authentication auth) {
        if (req == null || req.getText() == null || req.getText().isBlank()) {
            throw new IllegalArgumentException("El mensaje no puede estar vacío.");
        }
        if (auth == null || !auth.isAuthenticated()) {
            throw new AccessDeniedException("Autenticación requerida para enviar mensajes.");
        }

        Usuario user = usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Usuario autenticado no encontrado."));

        String canonicalRole;
        String canonicalName;
        if (user.getRol() == Rol.ADMIN) {
            canonicalRole = "admin";
            canonicalName = "Mediación ServiceHub";
        } else if (user.getRol() == Rol.TECNICO) {
            canonicalRole = "profesional";
            Tecnico tec = authorizationService.resolveTecnico(user);
            canonicalName = tec != null
                    ? (tec.getNombre() + " " + tec.getApellido()).trim()
                    : user.getUsername();
        } else {
            canonicalRole = "cliente";
            canonicalName = user.getCliente() != null
                    ? (user.getCliente().getNombre() + " " + user.getCliente().getApellido()).trim()
                    : user.getUsername();
        }

        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        MensajeChat msg = chatRepo.save(MensajeChat.builder()
                .solicitud(sol)
                .senderRole(canonicalRole)
                .senderName(canonicalName)
                .text(req.getText().trim())
                .build());
        messagingTemplate.convertAndSend("/topic/contratos/" + solicitudId + "/chat", msg);
        return msg;
    }

    @Data
    public static class ChatMessageRequest {
        private String senderRole;
        private String senderName;
        private String text;
    }
}
