package com.servicehub.service;

import com.servicehub.dto.auth.AuthResponse;
import com.servicehub.dto.auth.LoginRequest;
import com.servicehub.dto.auth.RegisterRequest;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Rol;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Servicio que implementa la lógica de registro dual (Cliente o Técnico) y autenticación con emisión de JWT.
 */
@Service
@RequiredArgsConstructor
public class AuthService {

        private final UsuarioRepository usuarioRepository;
        private final ClienteRepository clienteRepository;
        private final TecnicoRepository tecnicoRepository;
        private final EspecialidadRepository especialidadRepository;
        private final PasswordEncoder passwordEncoder;
        private final JwtService jwtService;
        private final AuthenticationManager authenticationManager;

        /**
         * Registra un nuevo usuario con rol CLIENTE o TECNICO según se solicite, creando su perfil correspondiente.
         */
        @Transactional
        public AuthResponse register(RegisterRequest request) {
                if (usuarioRepository.existsByUsername(request.getUsername())) {
                        throw new IllegalStateException("El nombre de usuario '" + request.getUsername()
                                        + "' ya se encuentra registrado");
                }

                // Determinar rol: si solicita TECNICO se asigna TECNICO; de lo contrario CLIENTE por defecto
                Rol rolAsignado = Rol.CLIENTE;
                if (request.getRol() != null && "TECNICO".equalsIgnoreCase(request.getRol().trim())) {
                        rolAsignado = Rol.TECNICO;
                }

                Usuario usuario = Usuario.builder()
                                .username(request.getUsername())
                                .password(passwordEncoder.encode(request.getPassword()))
                                .rol(rolAsignado)
                                .activo(true)
                                .build();

                Long tecnicoId = null;

                if (rolAsignado == Rol.TECNICO) {
                        // Flujo de registro de TÉCNICO
                        if (request.getEspecialidadId() == null) {
                                throw new IllegalArgumentException("La especialidad es obligatoria para registrarse como técnico");
                        }
                        Especialidad esp = especialidadRepository.findById(request.getEspecialidadId())
                                        .orElseThrow(() -> new ResourceNotFoundException("Especialidad no encontrada id: " + request.getEspecialidadId()));

                        if (request.getDni() == null || request.getDni().isBlank()) {
                                throw new IllegalArgumentException("El DNI es obligatorio para registrarse como técnico");
                        }
                        if (tecnicoRepository.existsByDni(request.getDni().trim())) {
                                throw new IllegalStateException("El DNI '" + request.getDni() + "' ya se encuentra registrado");
                        }
                        if (request.getEmail() == null || request.getEmail().isBlank()) {
                                throw new IllegalArgumentException("El correo electrónico personal es obligatorio para registrarse como técnico");
                        }

                        Tecnico tecnico = Tecnico.builder()
                                        .nombre(request.getNombre() != null ? request.getNombre().trim() : request.getUsername())
                                        .apellido(request.getApellido() != null ? request.getApellido().trim() : "")
                                        .dni(request.getDni().trim())
                                        .email(request.getEmail().trim())
                                        .telefono(request.getTelefono())
                                        .distrito(request.getDistrito() != null ? request.getDistrito().trim() : null)
                                        .especialidad(esp)
                                        .estado(EstadoTecnico.DISPONIBLE)
                                        .calificacion(5.0)
                                        .serviciosCompletados(0)
                                        .build();
                        tecnico = tecnicoRepository.save(tecnico);
                        tecnicoId = tecnico.getId();
                        usuario.setTecnico(tecnico);
                } else if (request.getNombre() != null && !request.getNombre().isBlank()) {
                        // Flujo de registro integral de CLIENTE
                        if (request.getDni() == null || request.getDni().isBlank()) {
                                throw new IllegalArgumentException("El DNI es obligatorio para registrar el perfil de cliente");
                        }
                        if (clienteRepository.existsByDni(request.getDni().trim())) {
                                throw new IllegalStateException("El DNI '" + request.getDni() + "' ya se encuentra registrado");
                        }
                        if (request.getEmail() == null || request.getEmail().isBlank()) {
                                throw new IllegalArgumentException("El correo electrónico personal es obligatorio para registrar el perfil de cliente");
                        }
                        String email = request.getEmail().trim();
                        if (clienteRepository.existsByEmail(email)) {
                                throw new IllegalStateException("El correo '" + email + "' ya se encuentra registrado");
                        }

                        Cliente cliente = Cliente.builder()
                                        .nombre(request.getNombre().trim())
                                        .apellido(request.getApellido() != null ? request.getApellido().trim() : "")
                                        .dni(request.getDni().trim())
                                        .email(email)
                                        .telefono(request.getTelefono())
                                        .direccion(request.getDireccion() != null ? request.getDireccion() : "")
                                        .distrito(request.getDistrito() != null ? request.getDistrito() : "")
                                        .activo(true)
                                        .build();
                        cliente = clienteRepository.save(cliente);
                        usuario.setCliente(cliente);
                }

                usuarioRepository.save(usuario);

                String jwtToken = jwtService.generateToken(usuario);

                Long clienteId = usuario.getCliente() != null ? usuario.getCliente().getId() : null;
                String nombreCompleto = resolverNombreCompleto(usuario, tecnicoId);

                return AuthResponse.builder()
                                .token(jwtToken)
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .clienteId(clienteId)
                                .tecnicoId(tecnicoId)
                                .nombre(nombreCompleto)
                                .build();
        }

        /**
         * Valida credenciales con AuthenticationManager y emite un token JWT si son correctas.
         */
        @Transactional(readOnly = true)
        public AuthResponse login(LoginRequest request) {
                authenticationManager.authenticate(
                                new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword()));

                Usuario usuario = usuarioRepository.findByUsername(request.getUsername())
                                .orElseThrow(() -> new IllegalStateException("Usuario no encontrado tras autenticación"));

                String jwtToken = jwtService.generateToken(usuario);
                Long clienteId = usuario.getCliente() != null ? usuario.getCliente().getId() : null;
                Long tecnicoId = resolverTecnicoId(usuario);
                String nombreCompleto = resolverNombreCompleto(usuario, tecnicoId);

                return AuthResponse.builder()
                                .token(jwtToken)
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .clienteId(clienteId)
                                .tecnicoId(tecnicoId)
                                .nombre(nombreCompleto)
                                .build();
        }

        /**
         * Obtiene los datos del usuario autenticado actual (para restaurar sesión o contexto en frontend).
         */
        @Transactional(readOnly = true)
        public AuthResponse getCurrentUser(String username) {
                Usuario usuario = usuarioRepository.findByUsername(username)
                                .orElseThrow(() -> new IllegalStateException("Usuario no encontrado: " + username));

                Long clienteId = usuario.getCliente() != null ? usuario.getCliente().getId() : null;
                Long tecnicoId = resolverTecnicoId(usuario);
                String nombreCompleto = resolverNombreCompleto(usuario, tecnicoId);

                return AuthResponse.builder()
                                .username(usuario.getUsername())
                                .rol(usuario.getRol().name())
                                .clienteId(clienteId)
                                .tecnicoId(tecnicoId)
                                .nombre(nombreCompleto)
                                .build();
        }

        private Long resolverTecnicoId(Usuario usuario) {
                if (usuario.getRol() == Rol.TECNICO) {
                        if (usuario.getTecnico() != null) {
                                return usuario.getTecnico().getId();
                        }
                        return tecnicoRepository.findByDni(usuario.getUsername())
                                        .or(() -> tecnicoRepository.findByEmail(usuario.getUsername()))
                                        .map(t -> t.getId())
                                        .orElse(null);
                }
                return null;
        }

        private String resolverNombreCompleto(Usuario usuario, Long tecnicoId) {
                if (usuario.getCliente() != null) {
                        return usuario.getCliente().getNombre() + " " + usuario.getCliente().getApellido();
                }
                if (usuario.getTecnico() != null) {
                        return usuario.getTecnico().getNombre() + " " + usuario.getTecnico().getApellido();
                }
                if (tecnicoId != null) {
                        return tecnicoRepository.findById(tecnicoId)
                                        .map(t -> t.getNombre() + " " + t.getApellido())
                                        .orElse(usuario.getUsername());
                }
                return usuario.getUsername();
        }
}
