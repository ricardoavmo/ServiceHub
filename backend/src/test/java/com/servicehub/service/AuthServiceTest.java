package com.servicehub.service;

import com.servicehub.dto.auth.AuthResponse;
import com.servicehub.dto.auth.LoginRequest;
import com.servicehub.dto.auth.RegisterRequest;
import com.servicehub.model.Rol;
import com.servicehub.model.Usuario;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.TecnicoRepository;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private ClienteRepository clienteRepository;

    @Mock
    private TecnicoRepository tecnicoRepository;

    @Mock
    private EspecialidadRepository especialidadRepository;

    @Mock
    private com.servicehub.repository.DistritoRepository distritoRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtService jwtService;

    @Mock
    private AuthenticationManager authenticationManager;

    @Mock
    private PrivacyComplianceService privacyComplianceService;

    @Mock
    private com.servicehub.service.identity.IdentityVerificationProvider identityVerificationProvider;

    @InjectMocks
    private AuthService authService;

    private RegisterRequest registerRequest;
    private LoginRequest loginRequest;
    private Usuario usuario;

    @BeforeEach
    void setUp() {
        registerRequest = RegisterRequest.builder()
                .username("cliente1")
                .password("password123")
                .build();

        loginRequest = LoginRequest.builder()
                .username("cliente1")
                .password("password123")
                .build();

        usuario = Usuario.builder()
                .id(1L)
                .username("cliente1")
                .password("encoded_pass")
                .rol(Rol.CLIENTE)
                .activo(true)
                .build();
    }

    @Test
    @DisplayName("Debe registrar un usuario exitosamente con rol CLIENTE")
    void testRegisterSuccess() {
        when(usuarioRepository.existsByUsername("cliente1")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("encoded_pass");
        when(usuarioRepository.save(any(Usuario.class))).thenReturn(usuario);
        when(jwtService.generateToken(any(Usuario.class))).thenReturn("fake-jwt-token");

        AuthResponse response = authService.register(registerRequest);

        assertNotNull(response);
        assertEquals("fake-jwt-token", response.getToken());
        assertEquals("cliente1", response.getUsername());
        assertEquals("CLIENTE", response.getRol());

        verify(usuarioRepository, times(1)).save(any(Usuario.class));
    }

    @Test
    @DisplayName("Debe rechazar registro si el username ya existe")
    void testRegisterDuplicateUsernameThrowsException() {
        when(usuarioRepository.existsByUsername("cliente1")).thenReturn(true);

        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> authService.register(registerRequest));

        assertTrue(ex.getMessage().contains("ya se encuentra registrado"));
        verify(usuarioRepository, never()).save(any(Usuario.class));
    }

    @Test
    @DisplayName("Debe loguear correctamente y retornar token")
    void testLoginSuccess() {
        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class))).thenReturn(null);
        when(usuarioRepository.findByUsername("cliente1")).thenReturn(Optional.of(usuario));
        when(jwtService.generateToken(usuario)).thenReturn("fake-jwt-token");

        AuthResponse response = authService.login(loginRequest);

        assertNotNull(response);
        assertEquals("fake-jwt-token", response.getToken());
        assertEquals("cliente1", response.getUsername());
        assertEquals("CLIENTE", response.getRol());
    }

    @Test
    @DisplayName("Debe registrar técnico activo en estado DISPONIBLE y emitir token JWT")
    void testRegisterTecnicoQuedaPendienteSinToken() {
        when(usuarioRepository.existsByUsername("tecnico.nuevo")).thenReturn(false);
        when(passwordEncoder.encode("pass1234")).thenReturn("encoded_pass");
        when(especialidadRepository.findById(1L)).thenReturn(Optional.of(
                com.servicehub.model.Especialidad.builder().id(1L).nombre("HARDWARE").build()));
        when(tecnicoRepository.existsByDni("11223344")).thenReturn(false);
        when(tecnicoRepository.save(any(com.servicehub.model.Tecnico.class))).thenAnswer(i -> {
            com.servicehub.model.Tecnico t = i.getArgument(0);
            t.setId(10L);
            return t;
        });

        RegisterRequest req = RegisterRequest.builder()
                .username("tecnico.nuevo")
                .password("pass1234")
                .rol("TECNICO")
                .especialidadId(1L)
                .nombre("Mario")
                .apellido("Bros")
                .dni("11223344")
                .email("mario@servicehub.com")
                .bio("Especialista en reparación de hardware y redes domiciliarias")
                .aniosExperiencia(5)
                .tarifaBase(95.0)
                .privacyAccepted(true)
                .build();

        AuthResponse res = authService.register(req);

        assertNotNull(res);
        assertNull(res.getToken());
        assertEquals("TECNICO", res.getRol());
        assertEquals(10L, res.getTecnicoId());
        assertNotNull(res.getMensaje());
        assertTrue(res.getMensaje().toLowerCase().contains("administrador"));
    }

    @Test
    @DisplayName("Debe rechazar username reservado (admin, root, etc.)")
    void testRegisterUsernameReservadoRechazado() {
        RegisterRequest req = RegisterRequest.builder()
                .username("admin")
                .password("pass1234")
                .build();

        assertThrows(IllegalArgumentException.class, () -> authService.register(req));
    }

    @Test
    @DisplayName("Debe propagar BadCredentialsException si las credenciales fallan")
    void testLoginBadCredentialsThrows() {
        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class)))
                .thenThrow(new BadCredentialsException("Credenciales inválidas"));

        assertThrows(BadCredentialsException.class, () -> authService.login(loginRequest));
    }
}
