package com.servicehub.service;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.Cliente;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Prioridad;
import com.servicehub.model.SolicitudServicio;
import com.servicehub.model.Tecnico;
import com.servicehub.repository.ClienteRepository;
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

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// TDD: tests escritos ANTES de implementar asignación. Ciclo Red→Green→Refactor: test fallaba → implementación mínima → extracción asignarTecnico().
@ExtendWith(MockitoExtension.class)
class SolicitudServiceTest {

        @Mock
        private SolicitudRepository solicitudRepository;
        @Mock
        private ClienteRepository clienteRepository;
        @Mock
        private EspecialidadRepository especialidadRepository;
        @Mock
        private TecnicoRepository tecnicoRepository;
        @Mock
        private UsuarioRepository usuarioRepository;
        @Mock
        private com.servicehub.repository.DistritoRepository distritoRepository;

        @InjectMocks
        private SolicitudService solicitudService;

        private Cliente cliente;
        private Especialidad informatica;
        private com.servicehub.model.Distrito distritoLima;
        private com.servicehub.model.Distrito distritoArequipa;
        private Tecnico tecnicoLima;
        private Tecnico tecnicoArequipa;

        @BeforeEach
        void setUp() {
                distritoLima = com.servicehub.model.Distrito.builder().id(1L).nombre("Lima").build();
                distritoArequipa = com.servicehub.model.Distrito.builder().id(2L).nombre("Arequipa").build();
                org.mockito.Mockito.lenient().when(distritoRepository.findByNombreIgnoreCase("Lima"))
                                .thenReturn(Optional.of(distritoLima));
                cliente = Cliente.builder().id(1L).nombre("Juan").apellido("Perez").dni("12345678")
                                .email("juan@test.com").direccion("Av. Lima 123").distrito(distritoLima).activo(true).build();
                informatica = Especialidad.builder().id(10L).nombre("INFORMATICA").descripcion("Soporte PCs").build();
                tecnicoLima = Tecnico.builder().id(100L).nombre("Carlos").apellido("Tech").dni("87654321")
                                .especialidad(informatica).estado(EstadoTecnico.DISPONIBLE).distrito(distritoLima)
                                .calificacion(4.8).serviciosCompletados(5).build();
                tecnicoArequipa = Tecnico.builder().id(101L).nombre("Ana").apellido("Redes").dni("87654322")
                                .especialidad(informatica).estado(EstadoTecnico.DISPONIBLE).distrito(distritoArequipa)
                                .calificacion(4.9).serviciosCompletados(20).build();
        }

        // ── Tests existentes ──────────────────────────────────────────────────

        @Test
        @DisplayName("Crear solicitud debe asignar estado SOLICITADA y fecha actual")
        void crearSolicitud_debeAsignarEstadoSolicitada() {
                // given
                SolicitudDTO.CreateRequest req = SolicitudDTO.CreateRequest.builder()
                                .titulo("Reparación laptop no enciende")
                                .descripcion("La laptop Dell no enciende, posible falla de placa")
                                .direccionServicio("Av. Lima 123").distrito("Lima")
                                .prioridad(Prioridad.ALTA).clienteId(1L).especialidadRequeridaId(10L).build();

                when(clienteRepository.findById(1L)).thenReturn(Optional.of(cliente));
                when(especialidadRepository.findById(10L)).thenReturn(Optional.of(informatica));
                when(solicitudRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

                // when
                var response = solicitudService.crear(req);

                // then
                assertThat(response.getEstado()).isEqualTo(EstadoSolicitud.SOLICITADA);
                assertThat(response.getPrioridad()).isEqualTo(Prioridad.ALTA);
                assertThat(response.getEspecialidadNombre()).isEqualTo("INFORMATICA");
                verify(solicitudRepository).save(any(SolicitudServicio.class));
        }

        @Test
        @DisplayName("Crear solicitud con cliente inexistente debe lanzar ResourceNotFoundException - validación de entrada")
        void crearSolicitud_conClienteInexistente_debeLanzarExcepcion() {
                SolicitudDTO.CreateRequest req = SolicitudDTO.CreateRequest.builder()
                                .titulo("Falla wifi").descripcion("No hay internet en oficina principal del cliente")
                                .direccionServicio("Av. Lima 123").distrito("Lima")
                                .prioridad(Prioridad.MEDIA).clienteId(99L).especialidadRequeridaId(10L).build();
                when(clienteRepository.findById(99L)).thenReturn(Optional.empty());

                assertThatThrownBy(() -> solicitudService.crear(req))
                                .isInstanceOf(ResourceNotFoundException.class)
                                .hasMessageContaining("Cliente no encontrado");
        }

        @Test
        @DisplayName("Crear solicitud con cliente inactivo debe lanzar IllegalStateException")
        void crearSolicitud_conClienteInactivo_debeLanzarExcepcion() {
                Cliente clienteInactivo = Cliente.builder().id(2L).nombre("Ana").activo(false).build();
                SolicitudDTO.CreateRequest req = SolicitudDTO.CreateRequest.builder()
                                .titulo("Falla wifi").descripcion("No hay internet")
                                .direccionServicio("Av. Lima 123").distrito("Lima")
                                .prioridad(Prioridad.MEDIA).clienteId(2L).especialidadRequeridaId(10L).build();
                when(clienteRepository.findById(2L)).thenReturn(Optional.of(clienteInactivo));

                assertThatThrownBy(() -> solicitudService.crear(req))
                                .isInstanceOf(IllegalStateException.class)
                                .hasMessageContaining("está inactivo");
        }

        @Test
        @DisplayName("Asignación automática debe priorizar técnico del mismo distrito y mejor calificación")
        void asignarAutomaticamente_debePriorizarDistritoYCalificacion() {
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).titulo("Formateo PC")
                                .descripcion("Formateo e instalación de Windows")
                                .direccionServicio("Av. Lima 456").distrito(distritoLima).prioridad(Prioridad.MEDIA)
                                .estado(EstadoSolicitud.SOLICITADA).cliente(cliente).especialidadRequerida(informatica)
                                .build();

                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));
                // solo Carlos está en Lima, Ana en Arequipa - debe elegir Lima aunque Ana tenga
                // mejor nota
                when(tecnicoRepository.findByEspecialidadIdAndDistritoAndEstado(10L, "Lima", EstadoTecnico.DISPONIBLE))
                                .thenReturn(List.of(tecnicoLima));
                when(solicitudRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

                var result = solicitudService.asignarAutomaticamente(1L);

                assertThat(result.getEstado()).isEqualTo(EstadoSolicitud.ASIGNADA);
                assertThat(result.getTecnicoAsignadoId()).isEqualTo(100L);
                // D.2: verificar explícitamente que NO fue el técnico de Arequipa (elimina
                // warning de campo no usado)
                assertThat(result.getTecnicoAsignadoId()).isNotEqualTo(tecnicoArequipa.getId());
                assertThat(tecnicoLima.getEstado()).isEqualTo(EstadoTecnico.OCUPADO);
        }

        @Test
        @DisplayName("Asignación automática debe priorizar técnico más cercano por Haversine cuando hay coordenadas")
        void asignarAutomaticamente_debePriorizarTecnicoMasCercanoPorHaversine() {
                SolicitudServicio solicitud = SolicitudServicio.builder().id(2L).titulo("Revisión eléctrica")
                                .descripcion("Cortocircuito en cocina")
                                .direccionServicio("Av. Larco 345, Miraflores")
                                .latitudServicio(-12.1211).longitudServicio(-77.0293)
                                .distrito(distritoLima).prioridad(Prioridad.ALTA)
                                .estado(EstadoSolicitud.SOLICITADA).cliente(cliente).especialidadRequerida(informatica)
                                .build();

                when(solicitudRepository.findById(2L)).thenReturn(Optional.of(solicitud));
                when(tecnicoRepository.findDisponiblesOrdenadosPorCercania(
                                10L, EstadoTecnico.DISPONIBLE.name(), -12.1211, -77.0293))
                                .thenReturn(List.of(tecnicoLima, tecnicoArequipa));
                when(solicitudRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

                var result = solicitudService.asignarAutomaticamente(2L);

                assertThat(result.getEstado()).isEqualTo(EstadoSolicitud.ASIGNADA);
                assertThat(result.getTecnicoAsignadoId()).isEqualTo(100L);
                verify(tecnicoRepository).findDisponiblesOrdenadosPorCercania(
                                10L, EstadoTecnico.DISPONIBLE.name(), -12.1211, -77.0293);
        }

        @Test
        @DisplayName("Asignación automática sin técnicos disponibles debe lanzar IllegalStateException")
        void asignarAutomaticamente_sinTecnicosDebeFallar() {
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).titulo("Test")
                                .descripcion("descripcion larga para validacion")
                                .distrito(distritoLima).prioridad(Prioridad.BAJA).estado(EstadoSolicitud.SOLICITADA)
                                .cliente(cliente).especialidadRequerida(informatica).build();
                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));
                when(tecnicoRepository.findByEspecialidadIdAndDistritoAndEstado(any(), any(), any()))
                                .thenReturn(List.of());
                when(tecnicoRepository.findByEspecialidadIdAndEstado(any(), any())).thenReturn(List.of());

                assertThatThrownBy(() -> solicitudService.asignarAutomaticamente(1L))
                                .isInstanceOf(IllegalStateException.class)
                                .hasMessageContaining("No hay técnicos DISPONIBLES");
        }

        @Test
        @DisplayName("Asignación manual con especialidad no coincidente debe fallar")
        void asignarManualmente_especialidadNoCoincideDebeFallar() {
                Especialidad redes = Especialidad.builder().id(11L).nombre("REDES").build();
                Tecnico tecnicoRedes = Tecnico.builder().id(102L).nombre("Luis").dni("11111111").especialidad(redes)
                                .estado(EstadoTecnico.DISPONIBLE).distrito(distritoLima).calificacion(5.0)
                                .serviciosCompletados(0).build();
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).distrito(distritoLima)
                                .estado(EstadoSolicitud.SOLICITADA).cliente(cliente).especialidadRequerida(informatica)
                                .build();

                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));
                when(tecnicoRepository.findById(102L)).thenReturn(Optional.of(tecnicoRedes));

                assertThatThrownBy(() -> solicitudService.asignarManualmente(1L, 102L))
                                .isInstanceOf(IllegalArgumentException.class)
                                .hasMessageContaining("no coincide");
        }

    // ── Tests nuevos: ciclo de estados (TDD — escritos antes de implementar diagnosticar/completar/cancelar) ──

        @Test
        @DisplayName("Diagnosticar solicitud ASIGNADA debe pasar a EN_PROCESO y guardar diagnóstico")
        void diagnosticar_solicitudAsignada_debePonerEnProceso() {
                // Red: este test falló primero porque diagnosticar() no existía
                // Green: se implementó diagnosticar() con validación de estado + setDiagnostico
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).titulo("Reparación")
                                .descripcion("Laptop no enciende").direccionServicio("Av. Lima 123").distrito(distritoLima)
                                .prioridad(Prioridad.ALTA).estado(EstadoSolicitud.ASIGNADA)
                                .cliente(cliente).especialidadRequerida(informatica).tecnicoAsignado(tecnicoLima)
                                .build();

                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));
                when(solicitudRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

                var resultado = solicitudService.diagnosticar(1L, "Falla en placa madre, requiere reemplazo");

                assertThat(resultado.getEstado()).isEqualTo(EstadoSolicitud.EN_PROCESO);
                assertThat(resultado.getDiagnostico()).isEqualTo("Falla en placa madre, requiere reemplazo");
        }

        @Test
        @DisplayName("Diagnosticar solicitud que NO está ASIGNADA debe lanzar IllegalStateException")
        void diagnosticar_solicitudNoAsignada_debeFallar() {
                // Red: este test valida que la transición inválida sea rechazada
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).titulo("Test")
                                .descripcion("Descripcion de prueba").direccionServicio("Dir").distrito(distritoLima)
                                .prioridad(Prioridad.MEDIA).estado(EstadoSolicitud.SOLICITADA)
                                .cliente(cliente).especialidadRequerida(informatica).build();

                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));

                assertThatThrownBy(() -> solicitudService.diagnosticar(1L, "Diagnóstico"))
                                .isInstanceOf(IllegalStateException.class)
                                .hasMessageContaining("Solo solicitudes ASIGNADAS pueden pasar a EN_PROCESO");
        }

        @Test
        @DisplayName("Completar solicitud EN_PROCESO debe cambiar a COMPLETADA, liberar técnico y sumar servicio")
        void completar_solicitudEnProceso_debeCompletarYLiberarTecnico() {
                // Red: test falló porque completar() no existía
                // Green: se implementó completar() con liberación del técnico y
                // ++serviciosCompletados
                Tecnico tecnico = Tecnico.builder().id(100L).nombre("Carlos").apellido("Tech").dni("87654321")
                                .especialidad(informatica).estado(EstadoTecnico.OCUPADO).distrito(distritoLima)
                                .calificacion(4.8).serviciosCompletados(5).build();
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).titulo("Reparación")
                                .descripcion("Laptop no enciende").direccionServicio("Av. Lima 123").distrito(distritoLima)
                                .prioridad(Prioridad.ALTA).estado(EstadoSolicitud.EN_PROCESO)
                                .cliente(cliente).especialidadRequerida(informatica).tecnicoAsignado(tecnico).build();

                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));
                when(solicitudRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

                var resultado = solicitudService.completar(1L);

                assertThat(resultado.getEstado()).isEqualTo(EstadoSolicitud.COMPLETADA);
                assertThat(resultado.getFechaCompletada()).isNotNull();
                // Verificar que el técnico fue liberado y su contador incrementado
                assertThat(tecnico.getEstado()).isEqualTo(EstadoTecnico.DISPONIBLE);
                assertThat(tecnico.getServiciosCompletados()).isEqualTo(6);
                verify(tecnicoRepository).save(tecnico);
        }

        @Test
        @DisplayName("Completar solicitud que NO está EN_PROCESO debe lanzar IllegalStateException")
        void completar_solicitudNoEnProceso_debeFallar() {
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).titulo("Test")
                                .descripcion("Descripcion de prueba").direccionServicio("Dir").distrito(distritoLima)
                                .prioridad(Prioridad.MEDIA).estado(EstadoSolicitud.ASIGNADA)
                                .cliente(cliente).especialidadRequerida(informatica).tecnicoAsignado(tecnicoLima)
                                .build();

                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));

                assertThatThrownBy(() -> solicitudService.completar(1L))
                                .isInstanceOf(IllegalStateException.class)
                                .hasMessageContaining("Solo solicitudes EN_PROCESO pueden completarse");
        }

        @Test
        @DisplayName("Cancelar solicitud COMPLETADA debe lanzar IllegalStateException")
        void cancelar_solicitudCompletada_debeFallar() {
                // Red: este test valida que no se pueda cancelar algo ya terminado
                SolicitudServicio solicitud = SolicitudServicio.builder().id(1L).titulo("Terminada")
                                .descripcion("Servicio ya finalizado").direccionServicio("Dir").distrito(distritoLima)
                                .prioridad(Prioridad.BAJA).estado(EstadoSolicitud.COMPLETADA)
                                .cliente(cliente).especialidadRequerida(informatica).tecnicoAsignado(tecnicoLima)
                                .build();

                when(solicitudRepository.findById(1L)).thenReturn(Optional.of(solicitud));

                assertThatThrownBy(() -> solicitudService.cancelar(1L))
                                .isInstanceOf(IllegalStateException.class)
                                .hasMessageContaining("No se puede cancelar una solicitud ya completada");
        }
}
