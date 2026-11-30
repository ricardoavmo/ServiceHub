package com.servicehub.service;

import com.servicehub.model.*;
import com.servicehub.repository.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDateTime;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Pruebas por franja horaria de cancelaciones (gratis >2h, 50% 30-120m, 100% <30m, 100% EN_CAMINO),
 * no-show de técnico (reembolso + strikes + suspensión automática) y no-show de cliente (evidencia GPS < 100 m).
 */
@SpringBootTest
class CancelacionNoShowIntegrationTest {

    @Autowired private CancelacionNoShowService cancelacionService;
    @Autowired private PagoEscrowService pagoEscrowService;
    @Autowired private SolicitudRepository solicitudRepository;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private TecnicoRepository tecnicoRepository;
    @Autowired private EspecialidadRepository especialidadRepository;
    @Autowired private DistritoRepository distritoRepository;
    @Autowired private TransaccionBilleteraRepository billeteraRepository;

    private SolicitudServicio crearSolicitudPagada(EstadoSolicitud estado, LocalDateTime cita, double monto) {
        Cliente cli = usuarioRepository.findByUsername("cliente").orElseThrow().getCliente();
        Tecnico tec = usuarioRepository.findByUsername("tecnico").orElseThrow().getTecnico();
        Especialidad esp = especialidadRepository.findAll().get(0);
        Distrito dist = distritoRepository.findAll().get(0);

        SolicitudServicio s = solicitudRepository.save(SolicitudServicio.builder()
                .titulo("Servicio prueba cancelación")
                .descripcion("Descripción de prueba")
                .direccionServicio("Av. Larco 400, Miraflores")
                .latitudServicio(-12.1210)
                .longitudServicio(-77.0290)
                .distrito(dist)
                .prioridad(Prioridad.MEDIA)
                .estado(EstadoSolicitud.COMPLETADA)
                .cliente(cli)
                .tecnicoAsignado(tec)
                .especialidadRequerida(esp)
                .codigo("SH-CAN-" + System.nanoTime())
                .fechaProgramada(cita.toLocalDate().toString())
                .horaProgramada(String.format("%02d:%02d", cita.getHour(), cita.getMinute()))
                .presupuestoPropuesto(monto)
                .montoAcordado(monto)
                .fechaSolicitud(LocalDateTime.now())
                .build());

        pagoEscrowService.pagarConEscrow(
                s.getId(), "Yape", "tok_test_can_" + s.getId(), "idem-can-" + s.getId(), "cliente@servicehub.pe", "cliente");

        SolicitudServicio reloaded = solicitudRepository.findById(s.getId()).orElseThrow();
        reloaded.setEstado(estado);
        return solicitudRepository.save(reloaded);
    }

    @Test
    @DisplayName("Franja > 2h antes: cancelación gratuita (0% penalidad, 100% reembolso)")
    void testFranjaGratuitaMasDeDosHoras() {
        LocalDateTime cita = LocalDateTime.of(2026, 12, 10, 15, 0);
        SolicitudServicio s = crearSolicitudPagada(EstadoSolicitud.ASIGNADA, cita, 200.0);

        // 3 horas antes (12:00) -> 0% penalidad, S/ 200 reembolsados
        var preview = cancelacionService.simularCancelacion(s.getId(), cita.minusHours(3));
        assertEquals("GRATIS", preview.window());
        assertEquals(0.0, preview.penaltyPercent(), 0.01);
        assertEquals(0.0, preview.penaltyAmount(), 0.01);
        assertEquals(200.0, preview.refundAmount(), 0.01);

        Map<String, Object> res = cancelacionService.aplicarCancelacionConReglas(s.getId(), "Cambio de planes", "cliente", cita.minusHours(3));
        assertEquals(0.0, ((Number) res.get("penaltyAmount")).doubleValue(), 0.01);
        assertEquals(200.0, ((Number) res.get("refundAmount")).doubleValue(), 0.01);
        assertEquals(EstadoPago.REEMBOLSADO, solicitudRepository.findById(s.getId()).orElseThrow().getPago().getEstadoPago());
    }

    @Test
    @DisplayName("Franja entre 2h y 30min antes: penalidad 50%, reembolso 50% y compensación al técnico")
    void testFranjaParcial50Porciento() {
        LocalDateTime cita = LocalDateTime.of(2026, 12, 10, 15, 0);
        SolicitudServicio s = crearSolicitudPagada(EstadoSolicitud.ASIGNADA, cita, 200.0);
        long techId = s.getTecnicoAsignado().getId();
        long txBefore = billeteraRepository.findByTecnicoIdOrderByIdDesc(techId).size();

        // 1 hora antes (14:00) -> 50% penalidad (S/ 100), S/ 100 reembolsados, técnico recibe S/ 88 neto
        var preview = cancelacionService.simularCancelacion(s.getId(), cita.minusMinutes(60));
        assertEquals("PENALIDAD_PARCIAL", preview.window());
        assertEquals(50.0, preview.penaltyPercent(), 0.01);
        assertEquals(100.0, preview.penaltyAmount(), 0.01);
        assertEquals(100.0, preview.refundAmount(), 0.01);
        assertEquals(88.0, preview.technicianCompensation(), 0.01);

        cancelacionService.aplicarCancelacionConReglas(s.getId(), "Emergencia", "cliente", cita.minusMinutes(60));
        SolicitudServicio after = solicitudRepository.findById(s.getId()).orElseThrow();
        assertEquals(EstadoPago.REEMBOLSO_PARCIAL, after.getPago().getEstadoPago());
        assertEquals(100.0, after.getPago().getMontoReembolsado(), 0.01);
        assertEquals(txBefore + 1, billeteraRepository.findByTecnicoIdOrderByIdDesc(techId).size());
    }

    @Test
    @DisplayName("Franja < 30min antes y estado EN_CAMINO: penalidad 100%, reembolso 0%")
    void testFranjaTardiaYEnCamino100Porciento() {
        LocalDateTime cita = LocalDateTime.of(2026, 12, 10, 15, 0);
        SolicitudServicio sLate = crearSolicitudPagada(EstadoSolicitud.ASIGNADA, cita, 150.0);

        // 15 min antes -> 100%
        var previewLate = cancelacionService.simularCancelacion(sLate.getId(), cita.minusMinutes(15));
        assertEquals("PENALIDAD_TOTAL", previewLate.window());
        assertEquals(100.0, previewLate.penaltyPercent(), 0.01);
        assertEquals(150.0, previewLate.penaltyAmount(), 0.01);
        assertEquals(0.0, previewLate.refundAmount(), 0.01);

        // Estado EN_CAMINO incluso 3 horas antes -> 100%
        SolicitudServicio sEnCamino = crearSolicitudPagada(EstadoSolicitud.EN_CAMINO, cita, 150.0);
        var previewEnCamino = cancelacionService.simularCancelacion(sEnCamino.getId(), cita.minusHours(3));
        assertEquals("TECNICO_EN_CAMINO", previewEnCamino.window());
        assertEquals(100.0, previewEnCamino.penaltyPercent(), 0.01);
        assertEquals(0.0, previewEnCamino.refundAmount(), 0.01);
    }

    @Test
    @DisplayName("No-show técnico: exige tolerancia de 30 min, reembolsa 100% y suspende al alcanzar 3 strikes")
    void testNoShowTecnicoStrikesYSuspension() {
        LocalDateTime cita = LocalDateTime.of(2026, 12, 11, 10, 0);
        SolicitudServicio s = crearSolicitudPagada(EstadoSolicitud.ASIGNADA, cita, 120.0);
        Tecnico tec = tecnicoRepository.findById(s.getTecnicoAsignado().getId()).orElseThrow();
        int strikesIniciales = tec.getNoShowStrikes() != null ? tec.getNoShowStrikes() : 0;
        tec.setNoShowStrikes(2); // próximo strike (3) debe suspender el perfil
        tecnicoRepository.save(tec);

        // 10 min de retraso -> rechazado por no cumplir tolerancia de 30 min
        assertThrows(IllegalArgumentException.class,
                () -> cancelacionService.reportarNoShowTecnico(s.getId(), "Aún no llega", "cliente", cita.plusMinutes(10)));

        // 35 min de retraso -> reembolso total + strike #3 + suspensión
        Map<String, Object> res = cancelacionService.reportarNoShowTecnico(s.getId(), "No llegó", "cliente", cita.plusMinutes(35));
        assertEquals(true, res.get("technicianSuspended"));
        assertEquals(3, res.get("technicianStrikes"));

        Tecnico suspendedTec = tecnicoRepository.findById(tec.getId()).orElseThrow();
        assertEquals("suspendido", suspendedTec.getAccountStatus());
        assertNotNull(suspendedTec.getSuspendedUntil());

        // Restaurar técnico semilla para no afectar otras pruebas
        suspendedTec.setNoShowStrikes(strikesIniciales);
        suspendedTec.setAccountStatus("activo");
        suspendedTec.setEstado(EstadoTecnico.DISPONIBLE);
        suspendedTec.setAvailableNow(true);
        suspendedTec.setSuspendedUntil(null);
        tecnicoRepository.save(suspendedTec);
        usuarioRepository.findByTecnicoId(tec.getId()).ifPresent(u -> {
            u.setActivo(true);
            usuarioRepository.save(u);
        });
    }

    @Test
    @DisplayName("No-show cliente: rechaza GPS > 100 m y cobra tarifa de visita cuando GPS < 100 m")
    void testNoShowClienteEvidenciaGpsYTarifaVisita() {
        LocalDateTime cita = LocalDateTime.of(2026, 12, 12, 10, 0);
        SolicitudServicio s = crearSolicitudPagada(EstadoSolicitud.EN_CAMINO, cita, 100.0);

        // Coordenada a ~1.5 km -> rechazada (400)
        assertThrows(IllegalArgumentException.class,
                () -> cancelacionService.reportarNoShowCliente(s.getId(), -12.1350, -77.0290, "No abre", "tecnico"));

        // Coordenada a ~25 metros del domicilio (-12.1210, -77.0290) -> aceptada, tarifa visita S/ 35, reembolso S/ 65
        Map<String, Object> res = cancelacionService.reportarNoShowCliente(
                s.getId(), -12.1212, -77.0290, "Cliente ausente tras esperar 15 min", "tecnico");
        assertEquals(35.0, ((Number) res.get("visitFee")).doubleValue(), 0.01);
        assertEquals(65.0, ((Number) res.get("refundAmount")).doubleValue(), 0.01);
        assertTrue(((Number) res.get("distanceMeters")).doubleValue() < 100.0);
    }
}
