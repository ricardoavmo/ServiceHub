package com.servicehub.service;

import com.servicehub.dto.ClienteDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.SolicitudRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// TDD aplicado: validación duplicados DNI/email y eliminar() siguiendo ciclo Red→Green→Refactor.

@ExtendWith(MockitoExtension.class)
class ClienteServiceTest {

        @Mock
        private ClienteRepository clienteRepository;
        @Mock
        private SolicitudRepository solicitudRepository;
        @InjectMocks
        private ClienteService clienteService;

        // ── Tests existentes: creación ──────────────────────────────────────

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

                var result = clienteService.crear(dto);

                assertThat(result.getId()).isEqualTo(1L);
                assertThat(result.getNombre()).isEqualTo("Maria");
                verify(clienteRepository).save(any());
        }

        @Test
        @DisplayName("Crear cliente con DNI duplicado debe lanzar IllegalArgumentException")
        void crearCliente_conDniDuplicado_debeLanzarIllegalArgument() {
                ClienteDTO dto = ClienteDTO.builder().nombre("Test").apellido("Test").dni("12345678")
                                .email("otro@test.com")
                                .direccion("Dir").distrito("Lima").build();
                when(clienteRepository.existsByDni("12345678")).thenReturn(true);

                assertThatThrownBy(() -> clienteService.crear(dto))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("DNI");
        }

        @Test
        @DisplayName("Crear cliente con email duplicado debe lanzar IllegalArgumentException")
        void crearCliente_conEmailDuplicado_debeLanzarIllegalArgument() {
                ClienteDTO dto = ClienteDTO.builder().nombre("Test").apellido("Test").dni("99999999")
                                .email("dup@test.com")
                                .direccion("Dir").distrito("Lima").build();
                when(clienteRepository.existsByDni("99999999")).thenReturn(false);
                when(clienteRepository.existsByEmail("dup@test.com")).thenReturn(true);

                assertThatThrownBy(() -> clienteService.crear(dto))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("email");
        }

        // ── Tests nuevos: eliminación (TDD — escritos antes de implementar eliminar())
        // ──

        @Test
        @DisplayName("Eliminar cliente existente sin solicitudes debe eliminarlo correctamente")
        void eliminarCliente_existenteSinSolicitudes_debeEliminar() {
                // Red: test falló porque eliminar() no existía en ClienteService
                // Green: se implementó eliminar() con validación de solicitudes asociadas
                Cliente cliente = Cliente.builder().id(1L).nombre("Juan").apellido("Perez").dni("12345678")
                                .email("juan@test.com").build();
                when(clienteRepository.findById(1L)).thenReturn(Optional.of(cliente));
                when(solicitudRepository.existsByClienteId(1L)).thenReturn(false);

                clienteService.eliminar(1L);

                verify(clienteRepository).delete(cliente);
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
        @DisplayName("Eliminar cliente con solicitudes asociadas debe lanzar IllegalStateException")
        void eliminarCliente_conSolicitudes_debeLanzarIllegalState() {
                // Red: test valida que no se pueda eliminar un cliente con solicitudes
                // (integridad referencial)
                Cliente cliente = Cliente.builder().id(1L).nombre("Juan").apellido("Perez").dni("12345678")
                                .email("juan@test.com").build();
                when(clienteRepository.findById(1L)).thenReturn(Optional.of(cliente));
                when(solicitudRepository.existsByClienteId(1L)).thenReturn(true);

                assertThatThrownBy(() -> clienteService.eliminar(1L))
                                .isInstanceOf(IllegalStateException.class)
                                .hasMessageContaining("solicitudes asociadas");

                verify(clienteRepository, never()).delete(any());
        }
}
