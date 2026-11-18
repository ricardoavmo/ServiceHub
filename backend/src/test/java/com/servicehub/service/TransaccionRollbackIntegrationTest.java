package com.servicehub.service;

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
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Prueba de integración para demostrar @Transactional y rollback atómico en la
 * base de datos.
 * NOTA: Esta clase intencionalmente NO lleva @Transactional a nivel de clase
 * para que cada
 * llamada al servicio ejecute su propia transacción real y las consultas
 * posteriores verifiquen
 * el estado persistido en BD.
 */
@SpringBootTest
class TransaccionRollbackIntegrationTest {

        @Autowired
        private SolicitudService solicitudService;

        @Autowired
        private SolicitudRepository solicitudRepository;

        @Autowired
        private TecnicoRepository tecnicoRepository;

        @Autowired
        private ClienteRepository clienteRepository;

        @Autowired
        private EspecialidadRepository especialidadRepository;

        @Autowired
        private com.servicehub.repository.DistritoRepository distritoRepository;

        @Test
        @DisplayName("Debe hacer rollback de la liberación del técnico anterior si el nuevo técnico falla la validación")
        void testReasignarTecnicoRollbackDemostrable() {
                // 1. Preparar datos base
                Especialidad esp = especialidadRepository.findAll().stream().findFirst()
                                .orElseGet(() -> especialidadRepository.save(Especialidad.builder()
                                                .nombre("TEST_ESP")
                                                .descripcion("Prueba")
                                                .build()));

                com.servicehub.model.Distrito distLima = distritoRepository.findByNombreIgnoreCase("Lima")
                                .orElseGet(() -> distritoRepository.save(com.servicehub.model.Distrito.builder().nombre("Lima").build()));

                Cliente cliente = clienteRepository.save(Cliente.builder()
                                .nombre("Cliente").apellido("Test")
                                .dni("11223344").email("clientetest@test.com")
                                .direccion("Calle 1").distrito(distLima)
                                .activo(true)
                                .build());

                // 2. Crear técnico 1 en estado OCUPADO
                Tecnico tecnico1 = tecnicoRepository.save(Tecnico.builder()
                                .nombre("Tecnico1").apellido("Original")
                                .dni("99887766").email("tec1@test.com")
                                .especialidad(esp).estado(EstadoTecnico.OCUPADO)
                                .distrito(distLima)
                                .build());

                // 3. Crear técnico 2 también en estado OCUPADO (para provocar fallo al
                // reasignar)
                Tecnico tecnico2 = tecnicoRepository.save(Tecnico.builder()
                                .nombre("Tecnico2").apellido("Invalido")
                                .dni("55443322").email("tec2@test.com")
                                .especialidad(esp).estado(EstadoTecnico.OCUPADO) // NO está DISPONIBLE
                                .distrito(distLima)
                                .build());

                // 4. Crear solicitud asignada al técnico 1
                SolicitudServicio solicitud = solicitudRepository.save(SolicitudServicio.builder()
                                .titulo("Soporte urgente").descripcion("Falla en PC")
                                .direccionServicio("Calle 1").distrito(distLima)
                                .prioridad(Prioridad.ALTA).estado(EstadoSolicitud.ASIGNADA)
                                .fechaSolicitud(LocalDateTime.now())
                                .fechaAsignacion(LocalDateTime.now())
                                .cliente(cliente).especialidadRequerida(esp)
                                .tecnicoAsignado(tecnico1)
                                .build());

                // 5. Ejecutar reasignarTecnico hacia tecnico2 (debe lanzar
                // IllegalStateException)
                IllegalStateException ex = assertThrows(IllegalStateException.class,
                                () -> solicitudService.reasignarTecnico(solicitud.getId(), tecnico2.getId()));

                assertTrue(ex.getMessage().contains("no está DISPONIBLE"));

                // 6. Verificar que la transacción se revirtió (Rollback real):
                // En reasignarTecnico se ejecutó primero:
                // tecnicoAnterior.setEstado(DISPONIBLE).
                // Sin embargo, tras la excepción, en la BD el técnico 1 DEBE seguir en estado
                // OCUPADO.
                Tecnico tecnico1Releido = tecnicoRepository.findById(tecnico1.getId()).orElseThrow();
                assertEquals(EstadoTecnico.OCUPADO, tecnico1Releido.getEstado(),
                                "El técnico anterior debe continuar OCUPADO gracias al rollback de @Transactional");
        }
}
