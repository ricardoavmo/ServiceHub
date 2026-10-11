package com.servicehub.service;

import com.servicehub.dto.auth.AuthResponse;
import com.servicehub.dto.auth.LoginRequest;
import com.servicehub.dto.auth.RegisterRequest;
import com.servicehub.model.Rol;
import com.servicehub.model.Usuario;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Servicio que implementa la lógica de registro y autenticación con emisión de
 * JWT.
 */
@Service
@RequiredArgsConstructor
public class AuthService {

        private final UsuarioRepository usuarioRepository;
        private final PasswordEncoder passwordEncoder;
        private final JwtService jwtService;
        private final AuthenticationManager authenticationManager;

        /**
         * Registra un nuevo usuario con rol CLIENTE por defecto y emite su token JWT
         * inicial.
         */
        @Transactional
        public AuthResponse register(RegisterRequest request) {
                if (usuarioRepository.existsByUsername(request.getUsername())) {
                        throw new IllegalStateException("El nombre de usuario '" + request.getUsername()
                                        + "' ya se encuentra registrado");
                }

                Usuario usuario = Usuario.builder()
                                .username(request.getUsername())
                                .password(passwordEncoder.encode(request.getPassword()))
                                .rol(Rol.CLIENTE) // Rol forzado de cliente por seguridad
                                .activo(true)
                                .build();

                usuarioRepository.save(usuario);

                String jwtToken = jwtService.generateToken(usuario);

                return AuthResponse.builder()
                                .token(jwtToken)
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .build();
        }

        /**
         * Valida credenciales con AuthenticationManager y emite un token JWT si son
         * correctas.
         */
        @Transactional(readOnly = true)
        public AuthResponse login(LoginRequest request) {
                // Valida credenciales contra la BD; lanza BadCredentialsException si son
                // incorrectas
                authenticationManager.authenticate(
                                new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword()));

                Usuario usuario = usuarioRepository.findByUsername(request.getUsername())
                                .orElseThrow(() -> new IllegalStateException(
                                                "Usuario no encontrado tras autenticación"));

                String jwtToken = jwtService.generateToken(usuario);

                return AuthResponse.builder()
                                .token(jwtToken)
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .build();
        }
}
