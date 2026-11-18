package com.servicehub.controller;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Tecnico;
import com.servicehub.model.TransaccionBilletera;
import com.servicehub.model.Usuario;
import com.servicehub.repository.TransaccionBilleteraRepository;
import com.servicehub.repository.UsuarioRepository;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Controlador REST para la billetera del técnico: movimientos, saldo neto y retiros. */
@RestController
@RequestMapping("/api/billetera")
@RequiredArgsConstructor
public class BilleteraController {

    private final TransaccionBilleteraRepository billeteraRepo;
    private final UsuarioRepository usuarioRepository;

    @GetMapping("/mis-movimientos")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO')")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> misMovimientos(Authentication auth) {
        Tecnico tecnico = resolverTecnico(auth);
        List<TransaccionBilletera> lista = billeteraRepo.findByTecnicoIdOrderByIdDesc(tecnico.getId());
        double balance = Math.round(lista.stream().mapToDouble(TransaccionBilletera::getNetAmount).sum() * 100.0) / 100.0;
        return ResponseEntity.ok(Map.of("balance", balance, "transactions", lista));
    }

    @PostMapping("/retirar")
    @PreAuthorize("hasRole('TECNICO')")
    @Transactional
    public ResponseEntity<TransaccionBilletera> retirar(@RequestBody RetiroRequest req, Authentication auth) {
        Tecnico tecnico = resolverTecnico(auth);
        List<TransaccionBilletera> lista = billeteraRepo.findByTecnicoIdOrderByIdDesc(tecnico.getId());
        double balance = lista.stream().mapToDouble(TransaccionBilletera::getNetAmount).sum();
        if (req.getAmount() == null || req.getAmount() <= 0 || req.getAmount() > balance) {
            throw new IllegalArgumentException("Monto de retiro inválido o saldo insuficiente");
        }
        TransaccionBilletera tx = billeteraRepo.save(TransaccionBilletera.builder()
                .tecnico(tecnico)
                .type("retiro")
                .description("Retiro a " + (req.getAccountAlias() != null ? req.getAccountAlias() : "Cuenta bancaria"))
                .grossAmount(-req.getAmount())
                .commissionAmount(0.0)
                .netAmount(-req.getAmount())
                .date(LocalDate.now().toString())
                .status("completado")
                .build());
        return ResponseEntity.ok(tx);
    }

    private Tecnico resolverTecnico(Authentication auth) {
        Usuario u = usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado"));
        if (u.getTecnico() == null) {
            throw new IllegalStateException("El usuario no tiene perfil de técnico");
        }
        return u.getTecnico();
    }

    @Data
    public static class RetiroRequest {
        private Double amount;
        private String accountAlias;
    }
}
