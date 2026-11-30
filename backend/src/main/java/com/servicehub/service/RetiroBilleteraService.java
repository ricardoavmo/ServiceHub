package com.servicehub.service;

import com.servicehub.exception.ResourceNotFoundException;
import com.servicehub.model.*;
import com.servicehub.repository.*;
import com.servicehub.security.AesGcmCryptoService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Servicio transaccional de cuentas bancarias cifradas (AES-GCM) y retiros de billetera
 * con reserva de saldo, control de concurrencia (PESSIMISTIC_WRITE) y auditoría en AuditLog.
 */
@Service
@RequiredArgsConstructor
public class RetiroBilleteraService {

    private final TecnicoRepository tecnicoRepository;
    private final TransaccionBilleteraRepository billeteraRepository;
    private final PagoServicioRepository pagoRepository;
    private final CuentaBancariaTecnicoRepository cuentaRepository;
    private final SolicitudRetiroRepository retiroRepository;
    private final ConfiguracionPlataformaRepository configRepository;
    private final AuditLogRepository auditLogRepository;
    private final AesGcmCryptoService cryptoService;
    private final com.servicehub.service.notification.ExternalNotificationService externalNotificationService;

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerResumenBilletera(Long tecnicoId) {
        List<TransaccionBilletera> transacciones = billeteraRepository.findByTecnicoIdOrderByIdDesc(tecnicoId);
        double disponible = round2(transacciones.stream().mapToDouble(TransaccionBilletera::getNetAmount).sum());

        double retenido = round2(
                pagoRepository.findBySolicitudTecnicoAsignadoIdAndEstadoPago(tecnicoId, EstadoPago.AUTORIZADO).stream()
                        .mapToDouble(p -> p.getMontoRetenido() != null ? p.getMontoRetenido() : 0.0).sum()
                + pagoRepository.findBySolicitudTecnicoAsignadoIdAndEstadoPago(tecnicoId, EstadoPago.REEMBOLSO_PARCIAL).stream()
                        .mapToDouble(p -> p.getMontoRetenido() != null ? p.getMontoRetenido() : 0.0).sum()
        );

        List<SolicitudRetiro> retiros = retiroRepository.findByTecnicoIdOrderByFechaSolicitudDesc(tecnicoId);
        double enRetiro = round2(retiros.stream()
                .filter(r -> r.getEstado() == EstadoRetiro.PENDIENTE || r.getEstado() == EstadoRetiro.APROBADO)
                .mapToDouble(SolicitudRetiro::getMonto).sum());

        double minWithdrawal = configRepository.findById(1L)
                .map(ConfiguracionPlataforma::getMinWithdrawalAmount)
                .filter(m -> m != null && m > 0)
                .orElse(20.0);

        List<Map<String, Object>> cuentas = cuentaRepository.findByTecnicoIdAndActivaTrueOrderByIdDesc(tecnicoId)
                .stream().map(this::toCuentaView).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("balance", disponible);
        result.put("disponible", disponible);
        result.put("retenido", retenido);
        result.put("enRetiro", enRetiro);
        result.put("minWithdrawalAmount", minWithdrawal);
        result.put("transactions", transacciones);
        result.put("withdrawals", retiros.stream().map(this::toRetiroView).toList());
        result.put("bankAccounts", cuentas);
        return result;
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> registrarCuentaBancaria(
            Long tecnicoId,
            String banco,
            String tipoCuenta,
            String numeroCuentaOCci,
            String titular,
            String documentoTitular,
            String actor) {
        Tecnico tecnico = tecnicoRepository.findById(tecnicoId)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + tecnicoId));

        if (banco == null || banco.isBlank() || numeroCuentaOCci == null || numeroCuentaOCci.isBlank()
                || titular == null || titular.isBlank() || documentoTitular == null || documentoTitular.isBlank()) {
            throw new IllegalArgumentException("Banco, número de cuenta/CCI, titular y documento son obligatorios.");
        }

        // Validación estricta: el documento del titular debe coincidir con el DNI del técnico
        if (!documentoTitular.trim().equalsIgnoreCase(tecnico.getDni().trim())) {
            throw new IllegalArgumentException(
                    "El documento del titular de la cuenta (" + documentoTitular.trim()
                            + ") debe coincidir con el DNI registrado del técnico.");
        }

        String soloDigitos = numeroCuentaOCci.replaceAll("\\s+", "");
        if (soloDigitos.length() < 9 || soloDigitos.length() > 24 || !soloDigitos.matches("^[0-9-]+$")) {
            throw new IllegalArgumentException("El número de cuenta o CCI debe tener entre 9 y 24 dígitos válidos.");
        }
        String ultimos4 = soloDigitos.substring(soloDigitos.length() - 4);
        String cifrado = cryptoService.encrypt(soloDigitos);

        CuentaBancariaTecnico saved = cuentaRepository.save(CuentaBancariaTecnico.builder()
                .tecnico(tecnico)
                .banco(banco.trim())
                .tipoCuenta(tipoCuenta != null && !tipoCuenta.isBlank() ? tipoCuenta.trim().toUpperCase() : "AHORROS")
                .numeroCifrado(cifrado)
                .ultimosCuatro(ultimos4)
                .titular(titular.trim())
                .documentoTitular(documentoTitular.trim())
                .activa(true)
                .createdAt(LocalDateTime.now())
                .build());

        registrarAudit(actor, "CUENTA_BANCARIA_REGISTRADA",
                "Técnico #" + tecnicoId + " · " + saved.getBanco() + " ****" + ultimos4);
        return toCuentaView(saved);
    }

    /**
     * Solicita un retiro reservando el saldo de inmediato (retiro_pendiente) bajo bloqueo pesimista
     * sobre la fila del técnico para evitar condiciones de carrera con retiros simultáneos.
     */
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> solicitarRetiro(Long tecnicoId, Double monto, Long cuentaBancariaId, String accountAlias, String actor) {
        // Bloqueo pesimista a nivel de fila del técnico
        Tecnico tecnico = tecnicoRepository.findByIdWithLock(tecnicoId)
                .orElseThrow(() -> new ResourceNotFoundException("Técnico no encontrado id: " + tecnicoId));

        double minAmount = configRepository.findById(1L)
                .map(ConfiguracionPlataforma::getMinWithdrawalAmount)
                .filter(m -> m != null && m > 0)
                .orElse(20.0);

        if (monto == null || monto < minAmount) {
            throw new IllegalArgumentException("El monto mínimo de retiro es S/ " + String.format("%.2f", minAmount));
        }

        double montoRedondeado = round2(monto);
        double disponible = round2(billeteraRepository.findByTecnicoIdOrderByIdDesc(tecnicoId)
                .stream().mapToDouble(TransaccionBilletera::getNetAmount).sum());

        if (montoRedondeado > disponible) {
            throw new IllegalArgumentException(
                    "Saldo disponible insuficiente para retirar S/ " + montoRedondeado
                            + " (disponible: S/ " + disponible + ").");
        }

        CuentaBancariaTecnico cuenta = null;
        if (cuentaBancariaId != null) {
            cuenta = cuentaRepository.findById(cuentaBancariaId)
                    .orElseThrow(() -> new ResourceNotFoundException("Cuenta bancaria no encontrada id: " + cuentaBancariaId));
            if (!cuenta.getTecnico().getId().equals(tecnicoId) || !cuenta.isActiva()) {
                throw new IllegalArgumentException("La cuenta bancaria seleccionada no pertenece a tu perfil.");
            }
        }

        String destinoDesc = cuenta != null
                ? cuenta.getBanco() + " (****" + cuenta.getUltimosCuatro() + ")"
                : (accountAlias != null && !accountAlias.isBlank() ? accountAlias.trim() : "Cuenta registrada");

        // Reservar saldo inmediatamente para impedir doble retiro
        TransaccionBilletera reserva = billeteraRepository.save(TransaccionBilletera.builder()
                .tecnico(tecnico)
                .type("retiro_pendiente")
                .description("Reserva de retiro a " + destinoDesc)
                .grossAmount(-montoRedondeado)
                .commissionAmount(0.0)
                .netAmount(-montoRedondeado)
                .date(LocalDate.now().toString())
                .status("pendiente")
                .build());

        SolicitudRetiro retiro = retiroRepository.save(SolicitudRetiro.builder()
                .tecnico(tecnico)
                .cuentaBancaria(cuenta)
                .monto(montoRedondeado)
                .estado(EstadoRetiro.PENDIENTE)
                .transaccionReservaId(reserva.getId())
                .fechaSolicitud(LocalDateTime.now())
                .build());

        registrarAudit(actor, "RETIRO_SOLICITADO",
                "Retiro #" + retiro.getId() + " · Técnico #" + tecnicoId + " · S/ " + montoRedondeado);
        return toRetiroView(retiro);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarRetirosAdmin(EstadoRetiro estado) {
        List<SolicitudRetiro> lista = (estado != null)
                ? retiroRepository.findByEstadoOrderByFechaSolicitudDesc(estado)
                : retiroRepository.findAllByOrderByFechaSolicitudDesc();
        return lista.stream().map(this::toRetiroView).toList();
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> aprobarRetiro(Long retiroId, String notaAdmin, String actor) {
        SolicitudRetiro retiro = retiroRepository.findById(retiroId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud de retiro no encontrada id: " + retiroId));
        if (retiro.getEstado() != EstadoRetiro.PENDIENTE) {
            throw new IllegalStateException("Solo se pueden aprobar retiros en estado PENDIENTE.");
        }
        retiro.setEstado(EstadoRetiro.APROBADO);
        retiro.setNotaAdmin(notaAdmin);
        retiro.setFechaResolucion(LocalDateTime.now());
        retiroRepository.save(retiro);
        registrarAudit(actor, "RETIRO_APROBADO", "Retiro #" + retiroId + " · S/ " + retiro.getMonto());
        externalNotificationService.notifyTecnicoAsync(
                retiro.getTecnico(),
                TipoEventoNotificacion.RETIRO_APROBADO,
                Map.of("monto", String.format(java.util.Locale.US, "%.2f", retiro.getMonto())));
        return toRetiroView(retiro);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> rechazarRetiro(Long retiroId, String notaAdmin, String actor) {
        SolicitudRetiro retiro = retiroRepository.findById(retiroId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud de retiro no encontrada id: " + retiroId));
        if (retiro.getEstado() == EstadoRetiro.PAGADO || retiro.getEstado() == EstadoRetiro.RECHAZADO) {
            throw new IllegalStateException("El retiro #" + retiroId + " ya fue resuelto (" + retiro.getEstado() + ").");
        }
        retiro.setEstado(EstadoRetiro.RECHAZADO);
        retiro.setNotaAdmin(notaAdmin != null && !notaAdmin.isBlank() ? notaAdmin.trim() : "Rechazado por administración");
        retiro.setFechaResolucion(LocalDateTime.now());
        retiroRepository.save(retiro);

        // Devolver el saldo reservado a la billetera disponible del técnico
        if (retiro.getTransaccionReservaId() != null) {
            billeteraRepository.findById(retiro.getTransaccionReservaId()).ifPresent(tx -> {
                tx.setStatus("rechazado");
                billeteraRepository.save(tx);
            });
        }
        billeteraRepository.save(TransaccionBilletera.builder()
                .tecnico(retiro.getTecnico())
                .type("reverso_retiro")
                .description("Devolución por retiro #" + retiroId + " rechazado")
                .grossAmount(retiro.getMonto())
                .commissionAmount(0.0)
                .netAmount(retiro.getMonto())
                .date(LocalDate.now().toString())
                .status("completado")
                .build());

        registrarAudit(actor, "RETIRO_RECHAZADO", "Retiro #" + retiroId + " · S/ " + retiro.getMonto() + " devueltos");
        return toRetiroView(retiro);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> marcarPagado(Long retiroId, String numeroOperacion, String notaAdmin, String actor) {
        if (numeroOperacion == null || numeroOperacion.isBlank()) {
            throw new IllegalArgumentException("El número de operación bancaria es obligatorio para marcar como pagado.");
        }
        SolicitudRetiro retiro = retiroRepository.findById(retiroId)
                .orElseThrow(() -> new ResourceNotFoundException("Solicitud de retiro no encontrada id: " + retiroId));
        if (retiro.getEstado() == EstadoRetiro.PAGADO) {
            return toRetiroView(retiro);
        }
        if (retiro.getEstado() != EstadoRetiro.APROBADO && retiro.getEstado() != EstadoRetiro.PENDIENTE) {
            throw new IllegalStateException("Solo se pueden pagar retiros APROBADOS o PENDIENTES.");
        }

        retiro.setEstado(EstadoRetiro.PAGADO);
        retiro.setNumeroOperacion(numeroOperacion.trim());
        if (notaAdmin != null && !notaAdmin.isBlank()) {
            retiro.setNotaAdmin(notaAdmin.trim());
        }
        retiro.setFechaResolucion(LocalDateTime.now());
        retiroRepository.save(retiro);

        if (retiro.getTransaccionReservaId() != null) {
            billeteraRepository.findById(retiro.getTransaccionReservaId()).ifPresent(tx -> {
                tx.setType("retiro");
                tx.setStatus("completado");
                tx.setDescription(tx.getDescription() + " · Op. " + numeroOperacion.trim());
                billeteraRepository.save(tx);
            });
        }

        registrarAudit(actor, "RETIRO_PAGADO",
                "Retiro #" + retiroId + " · S/ " + retiro.getMonto() + " · Op. " + numeroOperacion.trim());
        return toRetiroView(retiro);
    }

    /** Exporta retiros a CSV para transferencia bancaria masiva (solo ADMIN). */
    @Transactional(rollbackFor = Exception.class)
    public String exportarLoteCsv(EstadoRetiro estado, String actor) {
        List<SolicitudRetiro> retiros = (estado != null)
                ? retiroRepository.findByEstadoOrderByFechaSolicitudDesc(estado)
                : retiroRepository.findByEstadoOrderByFechaSolicitudDesc(EstadoRetiro.APROBADO);

        StringBuilder sb = new StringBuilder();
        sb.append("id,tecnico,dni,banco,tipo_cuenta,cuenta_destino,titular,monto_pen,estado,fecha_solicitud\n");
        for (SolicitudRetiro r : retiros) {
            Tecnico t = r.getTecnico();
            CuentaBancariaTecnico c = r.getCuentaBancaria();
            String cuentaPlain = c != null ? cryptoService.decrypt(c.getNumeroCifrado()) : "";
            sb.append(r.getId()).append(',')
                    .append(csvEscape(t.getNombre() + " " + t.getApellido())).append(',')
                    .append(csvEscape(t.getDni())).append(',')
                    .append(csvEscape(c != null ? c.getBanco() : "")).append(',')
                    .append(csvEscape(c != null ? c.getTipoCuenta() : "")).append(',')
                    .append(csvEscape(cuentaPlain)).append(',')
                    .append(csvEscape(c != null ? c.getTitular() : "")).append(',')
                    .append(String.format(java.util.Locale.US, "%.2f", r.getMonto())).append(',')
                    .append(r.getEstado().name()).append(',')
                    .append(r.getFechaSolicitud()).append('\n');
        }
        registrarAudit(actor, "RETIRO_EXPORT_CSV", "Exportados " + retiros.size() + " retiros");
        return sb.toString();
    }

    public Map<String, Object> toCuentaView(CuentaBancariaTecnico c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", c.getId());
        m.put("banco", c.getBanco());
        m.put("tipoCuenta", c.getTipoCuenta());
        m.put("ultimosCuatro", c.getUltimosCuatro());
        m.put("cuentaEnmascarada", "****" + c.getUltimosCuatro());
        m.put("titular", c.getTitular());
        m.put("documentoTitular", c.getDocumentoTitular());
        m.put("activa", c.isActiva());
        return m;
    }

    public Map<String, Object> toRetiroView(SolicitudRetiro r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("tecnicoId", r.getTecnico().getId());
        m.put("tecnicoNombre", r.getTecnico().getNombre() + " " + r.getTecnico().getApellido());
        m.put("tecnicoDni", r.getTecnico().getDni());
        m.put("monto", r.getMonto());
        m.put("estado", r.getEstado().name());
        m.put("notaAdmin", r.getNotaAdmin());
        m.put("numeroOperacion", r.getNumeroOperacion());
        m.put("fechaSolicitud", r.getFechaSolicitud());
        m.put("fechaResolucion", r.getFechaResolucion());
        if (r.getCuentaBancaria() != null) {
            m.put("cuentaId", r.getCuentaBancaria().getId());
            m.put("banco", r.getCuentaBancaria().getBanco());
            m.put("tipoCuenta", r.getCuentaBancaria().getTipoCuenta());
            m.put("cuentaEnmascarada", "****" + r.getCuentaBancaria().getUltimosCuatro());
            m.put("titular", r.getCuentaBancaria().getTitular());
        }
        return m;
    }

    private String csvEscape(String value) {
        if (value == null) return "";
        String clean = value.replace("\"", "\"\"");
        return clean.contains(",") || clean.contains("\n") ? "\"" + clean + "\"" : clean;
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private void registrarAudit(String actor, String action, String target) {
        auditLogRepository.save(AuditLog.builder()
                .actor(actor != null ? actor : "SISTEMA")
                .action(action)
                .target(target.length() > 195 ? target.substring(0, 195) : target)
                .build());
    }
}
