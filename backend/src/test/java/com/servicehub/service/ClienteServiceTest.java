package com.servicehub.service;

import com.servicehub.dto.ClienteDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.SolicitudRepository;
import com.servicehub.repository.UsuarioRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ClienteServiceTest {

    @Mock
    private ClienteRepository clienteRepository;

    @Mock
    private SolicitudRepository solicitudRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private com.servicehub.repository.DistritoRepository distritoRepository;

    @InjectMocks
    private ClienteService clienteService;

    @org.junit.jupiter.api.BeforeEach
    void initDistritoMock() {
        org.mockito.Mockito.lenient().when(distritoRepository.findByNombreIgnoreCase(any()))
                .thenAnswer(inv -> Optional.of(com.servicehub.model.Distrito.builder().id(1L).nombre(inv.getArgument(0)).build()));
    }

    @Test
    @DisplayName("Crear cliente con datos válidos debe guardar correctamente")
    void crearCliente_conDatosValidos_debeGuardar() {
        ClienteDTO dto = ClienteDTO.builder().nombre("Maria").apellido("Lopez").dni("12345679")
                .email("maria@test.com")
                .direccion("Av. Arequipa 123").distrito("Lima").telefono("999888777").build();
        when(clienteRepository.existsByDni("12345679")).thenReturn(false);
        when(clienteRepository.existsByEmail("maria@test.com")).thenReturn(false);
        when(clienteRepository.save(any(Cliente.class))).thenAnswer(inv -> {
            Cliente c = inv.getArgument(0);
            c.setId(1L);
            return c;
        });

        ClienteDTO result = clienteService.crear(dto);

        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getNombre()).isEqualTo("Maria");
        verify(clienteRepository).save(any(Cliente.class));
    }

    @Test
    @DisplayName("Crear cliente con DNI duplicado debe lanzar IllegalArgumentException")
    void crearCliente_dniDuplicado_debeLanzarExcepcion() {
        ClienteDTO dto = ClienteDTO.builder().dni("12345678").email("otro@test.com").nombre("A").apellido("B")
                .direccion("D").distrito("Lima").build();
        when(clienteRepository.existsByDni("12345678")).thenReturn(true);

        assertThatThrownBy(() -> clienteService.crear(dto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Ya existe cliente con DNI");
        verify(clienteRepository, never()).save(any());
    }

    @Test
    @DisplayName("Crear cliente con email duplicado debe lanzar IllegalArgumentException")
    void crearCliente_emailDuplicado_debeLanzarExcepcion() {
        ClienteDTO dto = ClienteDTO.builder().dni("87654321").email("juan@test.com").nombre("A").apellido("B")
                .direccion("D").distrito("Lima").build();
        when(clienteRepository.existsByDni("87654321")).thenReturn(false);
        when(clienteRepository.existsByEmail("juan@test.com")).thenReturn(true);

        assertThatThrownBy(() -> clienteService.crear(dto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Ya existe cliente con email");
        verify(clienteRepository, never()).save(any());
    }

    @Test
    @DisplayName("Actualizar cliente existente debe modificar datos")
    void actualizarCliente_existente_debeModificar() {
        Cliente cliente = Cliente.builder().id(1L).nombre("Carlos").apellido("Ruiz").dni("11112222")
                .email("carlos@test.com").direccion("Av. Brasil 456")
                .distrito(com.servicehub.model.Distrito.builder().id(1L).nombre("Breña").build()).build();
        when(clienteRepository.findById(1L)).thenReturn(Optional.of(cliente));
        when(clienteRepository.save(any(Cliente.class))).thenReturn(cliente);

        ClienteDTO dto = ClienteDTO.builder().nombre("Carlos").apellido("Ruiz")
                .email("carlos.nuevo@test.com").telefono("987654321")
                .direccion("Av. Brasil 789").distrito("Jesús María").build();

        ClienteDTO result = clienteService.actualizar(1L, dto);

        assertThat(result.getEmail()).isEqualTo("carlos.nuevo@test.com");
        assertThat(result.getDistrito()).isEqualTo("Jesús María");
    }

    @Test
    @DisplayName("Desactivar (baja lógica) cliente existente sin solicitudes abiertas debe cambiar activo a false")
    void eliminarCliente_existenteSinSolicitudes_debeDesactivar() {
        Cliente cliente = Cliente.builder().id(1L).nombre("Juan").apellido("Perez").dni("12345678")
                .email("juan@test.com").activo(true).build();
        when(clienteRepository.findById(1L)).thenReturn(Optional.of(cliente));
        when(solicitudRepository.findByClienteId(1L)).thenReturn(List.of());
        when(usuarioRepository.findByClienteId(1L)).thenReturn(Optional.empty());

        clienteService.eliminar(1L);

        verify(clienteRepository).save(argThat(c -> !c.isActivo()));
    }

    @Test
    @DisplayName("Eliminar cliente inexistente debe lanzar ResourceNotFoundException")
    void eliminarCliente_inexistente_debeLanzarNotFound() {
        when(clienteRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> clienteService.eliminar(99L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Cliente no encontrado");
    }

    @Test
    @DisplayName("Desactivar cliente con solicitudes activas debe lanzar IllegalStateException")
    void eliminarCliente_conSolicitudesActivas_debeLanzarIllegalState() {
        Cliente cliente = Cliente.builder().id(1L).nombre("Juan").apellido("Perez").dni("12345678")
                .email("juan@test.com").activo(true).build();
        when(clienteRepository.findById(1L)).thenReturn(Optional.of(cliente));
        when(solicitudRepository.findByClienteId(1L)).thenReturn(List.of(
                SolicitudServicio.builder().id(10L).estado(EstadoSolicitud.SOLICITADA).build()
        ));

        assertThatThrownBy(() -> clienteService.eliminar(1L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("solicitudes en proceso o pendientes");

        verify(clienteRepository, never()).save(any());
    }
}
