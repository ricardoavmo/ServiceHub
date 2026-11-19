package com.servicehub.controller;

import com.servicehub.model.MensajeChat;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.repository.MensajeChatRepository;
import com.servicehub.service.SolicitudService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Controlador REST + WebSocket STOMP para chat en tiempo real por contrato. */
@RestController
@RequiredArgsConstructor
public class ChatController {

    private final MensajeChatRepository chatRepo;
    private final SolicitudService solicitudService;
    private final SimpMessagingTemplate messagingTemplate;

    @GetMapping("/api/contratos/{id}/chat")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<List<MensajeChat>> listar(@PathVariable Long id) {
        return ResponseEntity.ok(chatRepo.findBySolicitudIdOrderByTimestampAsc(id));
    }

    @PostMapping("/api/contratos/{id}/chat")
    @PreAuthorize("@authz.canAccessSolicitud(#id, authentication)")
    public ResponseEntity<MensajeChat> enviarRest(@PathVariable Long id, @RequestBody ChatMessageRequest req) {
        MensajeChat saved = guardarYNotificar(id, req);
        return ResponseEntity.ok(saved);
    }

    @MessageMapping("/contratos/{id}/chat")
    public void enviarWs(@DestinationVariable Long id, ChatMessageRequest req) {
        guardarYNotificar(id, req);
    }

    private MensajeChat guardarYNotificar(Long solicitudId, ChatMessageRequest req) {
        SolicitudServicio sol = solicitudService.findEntity(solicitudId);
        MensajeChat msg = chatRepo.save(MensajeChat.builder()
                .solicitud(sol)
                .senderRole(req.getSenderRole())
                .senderName(req.getSenderName())
                .text(req.getText())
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
