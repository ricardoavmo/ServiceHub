package com.servicehub.service;

import com.servicehub.dto.TecnicoDTO;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TecnicoServiceTest {

    @Mock
    private TecnicoRepository tecnicoRepository;

    @Mock
    private EspecialidadRepository especialidadRepository;

    @Mock
    private SolicitudRepository solicitudRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private com.servicehub.repository.DistritoRepository distritoRepository;

    @Mock
    private com.servicehub.service.storage.FileStorageService fileStorageService;

    @Mock
    private SecurityContext securityContext;

    @Mock
    private Authentication authentication;

    @InjectMocks
    private TecnicoService tecnicoService;

    private Especialidad especialidad;
    private Tecnico tecnicoPendiente;
    private Tecnico tecnicoDisponible;
    private Usuario usuarioTecnico;

    @BeforeEach
    void setUp() {
        especialidad = Especialidad.builder().id(1L).nombre("HARDWARE").build();

        tecnicoPendiente = Tecnico.builder()
                .id(1L)
                .nombre("Carlos")
                .apellido("Soto")
                .dni("10203040")
                .email("carlos@servicehub.com")
                .especialidad(especialidad)
                .estado(EstadoTecnico.PENDIENTE)
                .build();

        tecnicoDisponible = Tecnico.builder()
                .id(2L)
                .nombre("Andres")
                .apellido("Mendoza")
                .dni("20304050")
                .email("andres@servicehub.com")
                .especialidad(especialidad)
                .estado(EstadoTecnico.DISPONIBLE)
                .build();

        usuarioTecnico = Usuario.builder()
                .id(1L)
                .username("carlos.soto")
                .tecnico(tecnicoPendiente)
                .activo(false)
                .build();
    }

    @Test
    @DisplayName("Debe listar los técnicos en estado PENDIENTE")
    void testListarPendientes() {
        when(tecnicoRepository.findByEstado(EstadoTecnico.PENDIENTE)).thenReturn(List.of(tecnicoPendiente));

        List<TecnicoDTO> pendientes = tecnicoService.listarPendientes();

        assertEquals(1, pendientes.size());
        assertEquals("Carlos", pendientes.get(0).getNombre());
        assertEquals(EstadoTecnico.PENDIENTE.name(), pendientes.get(0).getEstado());
    }

    @Test
    @DisplayName("Aprobar técnico debe cambiar estado a DISPONIBLE y activar la cuenta del usuario")
    void testAprobarTecnicoExitoso() {
        tecnicoPendiente.setEmailVerified(true);
        tecnicoPendiente.setPhoneVerified(true);
        when(tecnicoRepository.findById(1L)).thenReturn(Optional.of(tecnicoPendiente));
        when(usuarioRepository.findByTecnicoId(1L)).thenReturn(Optional.of(usuarioTecnico));
        when(tecnicoRepository.save(any(Tecnico.class))).thenAnswer(i -> i.getArgument(0));

        TecnicoDTO dto = tecnicoService.aprobar(1L);

        assertEquals(EstadoTecnico.DISPONIBLE.name(), dto.getEstado());
        assertTrue(usuarioTecnico.isActivo());
        verify(usuarioRepository, times(1)).save(usuarioTecnico);
    }

    @Test
    @DisplayName("Aprobar técnico sin correo o teléfono verificado debe lanzar IllegalStateException")
    void testAprobarTecnicoSinVerificarLanzaExcepcion() {
        tecnicoPendiente.setEmailVerified(true);
        tecnicoPendiente.setPhoneVerified(false);
        when(tecnicoRepository.findById(1L)).thenReturn(Optional.of(tecnicoPendiente));

        assertThrows(IllegalStateException.class, () -> tecnicoService.aprobar(1L));
    }

    @Test
    @DisplayName("Aprobar técnico que no está PENDIENTE debe lanzar IllegalStateException")
    void testAprobarTecnicoNoPendienteLanzaExcepcion() {
        when(tecnicoRepository.findById(2L)).thenReturn(Optional.of(tecnicoDisponible));

        assertThrows(IllegalStateException.class, () -> tecnicoService.aprobar(2L));
    }

    @Test
    @DisplayName("Rechazar técnico debe exigir motivo y cambiar estado a INACTIVO")
    void testRechazarTecnicoExitoso() {
        when(tecnicoRepository.findById(1L)).thenReturn(Optional.of(tecnicoPendiente));
        when(tecnicoRepository.save(any(Tecnico.class))).thenAnswer(i -> i.getArgument(0));

        assertThrows(IllegalArgumentException.class, () -> tecnicoService.rechazar(1L, ""));

        TecnicoDTO dto = tecnicoService.rechazar(1L, "Documento DNI ilegible en el reverso");

        assertEquals(EstadoTecnico.INACTIVO.name(), dto.getEstado());
        assertEquals("Documento DNI ilegible en el reverso", dto.getApprovalNote());
    }

    @Test
    @DisplayName("Desactivar técnico debe desactivar su usuario asociado")
    void testEliminarDesactivaUsuario() {
        when(tecnicoRepository.findById(2L)).thenReturn(Optional.of(tecnicoDisponible));
        when(solicitudRepository.findByTecnicoAsignadoId(2L)).thenReturn(List.of());
        when(usuarioRepository.findByTecnicoId(2L)).thenReturn(Optional.of(usuarioTecnico));
        when(tecnicoRepository.save(any(Tecnico.class))).thenAnswer(i -> i.getArgument(0));

        tecnicoService.eliminar(2L);

        assertEquals(EstadoTecnico.INACTIVO, tecnicoDisponible.getEstado());
        assertFalse(usuarioTecnico.isActivo());
        verify(usuarioRepository, times(1)).save(usuarioTecnico);
    }

    @Test
    @DisplayName("Técnico no puede modificar el perfil de otro técnico (AccessDeniedException)")
    void testActualizarPerfilOtroTecnicoLanzaAccessDenied() {
        SecurityContextHolder.setContext(securityContext);
        when(securityContext.getAuthentication()).thenReturn(authentication);
        doReturn(List.of(new SimpleGrantedAuthority("ROLE_TECNICO"))).when(authentication).getAuthorities();
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getPrincipal()).thenReturn("otro.tecnico");
        when(authentication.getName()).thenReturn("otro.tecnico");

        Tecnico otroTecnico = Tecnico.builder().id(99L).build();
        Usuario usuarioActual = Usuario.builder().username("otro.tecnico").tecnico(otroTecnico).build();

        when(tecnicoRepository.findById(2L)).thenReturn(Optional.of(tecnicoDisponible));
        when(usuarioRepository.findByUsername("otro.tecnico")).thenReturn(Optional.of(usuarioActual));

        TecnicoDTO updateDto = TecnicoDTO.builder().nombre("Nombre Modificado").build();

        assertThrows(AccessDeniedException.class, () -> tecnicoService.actualizar(2L, updateDto));
    }
}
