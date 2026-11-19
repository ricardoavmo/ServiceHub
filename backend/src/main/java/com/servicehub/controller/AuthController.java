package com.servicehub.controller;

import com.servicehub.dto.auth.AuthResponse;
import com.servicehub.dto.auth.LoginRequest;
import com.servicehub.dto.auth.RegisterRequest;
import com.servicehub.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Controlador REST que expone los endpoints públicos de registro y login. */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final Set<String> ALLOWED_EXT = Set.of(".pdf", ".jpg", ".jpeg", ".png", ".webp", ".avif");
    private final AuthService authService;

    /** Sube un documento de verificación (DNI, antecedentes, certificado o foto) para el registro de técnicos. */
    @PostMapping(value = "/documentos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, String>> subirDocumento(@RequestParam("archivo") MultipartFile archivo) {
        if (archivo == null || archivo.isEmpty()) {
            throw new IllegalArgumentException("El archivo es obligatorio");
        }
        String original = archivo.getOriginalFilename() != null ? archivo.getOriginalFilename() : "documento.pdf";
        String cleanName = original.replaceAll("[^a-zA-Z0-9._-]", "_");
        int dot = cleanName.lastIndexOf('.');
        String ext = dot >= 0 ? cleanName.substring(dot).toLowerCase() : "";
        if (!ALLOWED_EXT.contains(ext)) {
            throw new IllegalArgumentException("Formato no permitido. Usa PDF, JPG, PNG, WEBP o AVIF.");
        }
        try {
            Path dir = Paths.get("uploads", "documentos").toAbsolutePath().normalize();
            Files.createDirectories(dir);
            String storedName = UUID.randomUUID().toString().substring(0, 8) + "_" + cleanName;
            Path target = dir.resolve(storedName);
            Files.copy(archivo.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "url", "/uploads/documentos/" + storedName,
                    "fileName", original
            ));
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo guardar el archivo: " + e.getMessage());
        }
    }

    /** Endpoint público de registro de usuarios. Devuelve 201 Created para clientes y 202 Accepted para técnicos pendientes. */
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse resp = authService.register(request);
        HttpStatus status = resp.getToken() == null ? HttpStatus.ACCEPTED : HttpStatus.CREATED;
        return ResponseEntity.status(status).body(resp);
    }

    /** Endpoint público de autenticación (login). */
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    /** Endpoint para obtener el perfil del usuario autenticado actual. */
    @GetMapping("/me")
    public ResponseEntity<AuthResponse> me(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(authService.getCurrentUser(authentication.getName()));
    }

    /** Actualiza el perfil del usuario autenticado (Cliente o Técnico) sin modificar DNI ni nombre. */
    @org.springframework.web.bind.annotation.PutMapping("/mi-perfil")
    public ResponseEntity<AuthResponse> actualizarMiPerfil(
            Authentication authentication,
            @RequestBody com.servicehub.dto.auth.UpdateProfileRequest request) {
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(authService.actualizarMiPerfil(authentication.getName(), request));
    }
}
