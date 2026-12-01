package com.servicehub.security;

import com.servicehub.dto.SolicitudDTO;
import com.servicehub.model.EstadoSolicitud;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

/**
 * Publicador seguro de eventos de solicitudes por WebSocket STOMP.
 * Segmenta los envíos por destinatario autorizado y redacta el código PIN/PII según el rol.
 */
@Component
@RequiredArgsConstructor
public class RealtimeSolicitudPublisher {

    private final SimpMessagingTemplate messagingTemplate;

    public SolicitudDTO.Response publish(SolicitudDTO.Response resp) {
        if (resp == null) {
            return null;
        }
        messagingTemplate.convertAndSend("/topic/admin/solicitudes", (Object) resp);

        if (resp.getClienteId() != null) {
            messagingTemplate.convertAndSend(
                    "/topic/clientes/" + resp.getClienteId() + "/solicitudes",
                    (Object) resp);
        }

        if (resp.getTecnicoAsignadoId() != null) {
            messagingTemplate.convertAndSend(
                    "/topic/tecnicos/" + resp.getTecnicoAsignadoId() + "/solicitudes",
                    (Object) copyWithoutPin(resp));
        } else if (resp.getEstado() == EstadoSolicitud.SOLICITADA
                && resp.getEspecialidadRequeridaId() != null) {
            messagingTemplate.convertAndSend(
                    "/topic/especialidades/" + resp.getEspecialidadRequeridaId() + "/solicitudes",
                    (Object) copyRedactedForOpenBroadcast(resp));
        }
        return resp;
    }

    public SolicitudDTO.Response copyWithoutPin(SolicitudDTO.Response r) {
        if (r == null) {
            return null;
        }
        return toBuilderFrom(r)
                .codigoVerificacion(null)
                .build();
    }

    public SolicitudDTO.Response copyRedactedForOpenBroadcast(SolicitudDTO.Response r) {
        if (r == null) {
            return null;
        }
        return toBuilderFrom(r)
                .codigoVerificacion(null)
                .clienteTelefono(null)
                .direccionServicio(r.getDistrito())
                .latitudServicio(null)
                .longitudServicio(null)
                .clienteLat(null)
                .clienteLng(null)
                .build();
    }

    private SolicitudDTO.Response.ResponseBuilder toBuilderFrom(SolicitudDTO.Response r) {
        return SolicitudDTO.Response.builder()
                .id(r.getId())
                .titulo(r.getTitulo())
                .descripcion(r.getDescripcion())
                .direccionServicio(r.getDireccionServicio())
                .latitudServicio(r.getLatitudServicio())
                .longitudServicio(r.getLongitudServicio())
                .distrito(r.getDistrito())
                .ciudad(r.getCiudad())
                .prioridad(r.getPrioridad())
                .estado(r.getEstado())
                .fechaSolicitud(r.getFechaSolicitud())
                .fechaAsignacion(r.getFechaAsignacion())
                .fechaCompletada(r.getFechaCompletada())
                .clienteId(r.getClienteId())
                .clienteNombre(r.getClienteNombre())
                .clienteTelefono(r.getClienteTelefono())
                .especialidadRequeridaId(r.getEspecialidadRequeridaId())
                .especialidadNombre(r.getEspecialidadNombre())
                .tecnicoAsignadoId(r.getTecnicoAsignadoId())
                .tecnicoNombre(r.getTecnicoNombre())
                .tecnicoTelefono(r.getTecnicoTelefono())
                .tecnicoAvatarUrl(r.getTecnicoAvatarUrl())
                .diagnostico(r.getDiagnostico())
                .fotoUrl(r.getFotoUrl())
                .codigo(r.getCodigo())
                .fechaProgramada(r.getFechaProgramada())
                .horaProgramada(r.getHoraProgramada())
                .presupuestoPropuesto(r.getPresupuestoPropuesto())
                .montoAcordado(r.getMontoAcordado())
                .esAbierta(r.isEsAbierta())
                .broadcastOleada(r.getBroadcastOleada())
                .broadcastExpiresAt(r.getBroadcastExpiresAt())
                .ajusteExtraMonto(r.getAjusteExtraMonto())
                .ajusteExtraAprobado(r.isAjusteExtraAprobado())
                .ajusteExtraMotivo(r.getAjusteExtraMotivo())
                .tasaComision(r.getTasaComision())
                .codigoVerificacion(r.getCodigoVerificacion())
                .notasEjecucion(r.getNotasEjecucion())
                .clienteLat(r.getClienteLat())
                .clienteLng(r.getClienteLng())
                .proLat(r.getProLat())
                .proLng(r.getProLng())
                .progresoRuta(r.getProgresoRuta())
                .etaMinutos(r.getEtaMinutos())
                .metodoPago(r.getMetodoPago())
                .fechaPago(r.getFechaPago())
                .numeroRecibo(r.getNumeroRecibo())
                .estadoPago(r.getEstadoPago())
                .proveedorPago(r.getProveedorPago())
                .montoRetenido(r.getMontoRetenido())
                .montoReembolsado(r.getMontoReembolsado())
                .fechaLiberacion(r.getFechaLiberacion());
    }
}
