package com.servicehub.controller;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.service.RetiroBilleteraService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Controlador REST para la billetera del técnico: saldos (disponible/retenido/en retiro), cuentas cifradas y retiros. */
@RestController
@RequestMapping("/api/billetera")
@RequiredArgsConstructor
public class BilleteraController {

    private final RetiroBilleteraService retiroService;
    private final UsuarioRepository usuarioRepository;

    @GetMapping("/mis-movimientos")
    @PreAuthorize("hasAnyRole('ADMIN', 'TECNICO')")
    public ResponseEntity<Map<String, Object>> misMovimientos(Authentication auth) {
        Tecnico tecnico = resolverTecnico(auth);
        return ResponseEntity.ok(retiroService.obtenerResumenBilletera(tecnico.getId()));
    }

    @PostMapping("/cuentas")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<Map<String, Object>> registrarCuenta(
            @RequestBody CuentaBancariaRequest req,
            Authentication auth) {
        Tecnico tecnico = resolverTecnico(auth);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                retiroService.registrarCuentaBancaria(
                        tecnico.getId(),
                        req.getBanco(),
                        req.getTipoCuenta(),
                        req.getNumeroCuenta(),
                        req.getTitular(),
                        req.getDocumentoTitular(),
                        auth.getName()));
    }

    @PostMapping("/retirar")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<Map<String, Object>> retirar(@RequestBody RetiroRequest req, Authentication auth) {
        Tecnico tecnico = resolverTecnico(auth);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                retiroService.solicitarRetiro(
                        tecnico.getId(),
                        req.getAmount(),
                        req.getCuentaBancariaId(),
                        req.getAccountAlias(),
                        auth.getName()));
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
    public static class CuentaBancariaRequest {
        private String banco;
        private String tipoCuenta;
        private String numeroCuenta;
        private String titular;
        private String documentoTitular;
    }

    @Data
    public static class RetiroRequest {
        private Double amount;
        private Long cuentaBancariaId;
        private String accountAlias;
    }
}
