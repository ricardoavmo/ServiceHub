package com.servicehub.dto;

import com.servicehub.model.EstadoSolicitud;
import com.servicehub.model.Prioridad;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** DTOs de transferencia para SolicitudServicio: creación, respuesta, asignación y diagnóstico. */
public class SolicitudDTO {

    /** Datos requeridos para crear una nueva solicitud de servicio. */
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateRequest {
        @NotBlank
        @Size(min = 5, max = 255, message = "El título debe tener entre 5 y 255 caracteres")
        private String titulo;
        @NotBlank
        @Size(min = 10, max = 1000, message = "La descripción debe tener entre 10 y 1000 caracteres")
        private String descripcion;
        @NotBlank
        private String direccionServicio;
        @DecimalMin(value = "-90.0", message = "La latitud del servicio debe estar entre -90 y 90")
        @DecimalMax(value = "90.0", message = "La latitud del servicio debe estar entre -90 y 90")
        private Double latitudServicio;
        @DecimalMin(value = "-180.0", message = "La longitud del servicio debe estar entre -180 y 180")
        @DecimalMax(value = "180.0", message = "La longitud del servicio debe estar entre -180 y 180")
        private Double longitudServicio;
        @NotBlank
        private String distrito;
        @NotNull
        private Prioridad prioridad;
        // Opcional en el JSON si el usuario autenticado es CLIENTE (se infiere del token)
        private Long clienteId;
        @NotNull
        private Long especialidadRequeridaId;

        // Campos opcionales para flujo extendido desde frontend
        private Long tecnicoId;
        private String fechaProgramada;
        private String horaProgramada;
        @Positive(message = "El presupuesto propuesto debe ser mayor a 0")
        private Double presupuestoPropuesto;
    }

    /** Respuesta completa de una solicitud (lectura). */
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class Response {
        private Long id;
        private String titulo;
        private String descripcion;
        private String direccionServicio;
        private Double latitudServicio;
        private Double longitudServicio;
        private String distrito;
        private String ciudad;
        private Prioridad prioridad;
        private EstadoSolicitud estado;
        private LocalDateTime fechaSolicitud;
        private LocalDateTime fechaAsignacion;
        private LocalDateTime fechaCompletada;
        private Long clienteId;
        private String clienteNombre;
        private String clienteTelefono;
        private Long especialidadRequeridaId;
        private String especialidadNombre;
        private Long tecnicoAsignadoId;
        private String tecnicoNombre;
        private String tecnicoTelefono;
        private String tecnicoAvatarUrl;
        private String diagnostico;
        private String fotoUrl;

        // Campos extendidos de Contrato
        private String codigo;
        private String fechaProgramada;
        private String horaProgramada;
        private Double presupuestoPropuesto;
        private Double montoAcordado;
        private boolean esAbierta;
        private Integer broadcastOleada;
        private LocalDateTime broadcastExpiresAt;
        private Double ajusteExtraMonto;
        private boolean ajusteExtraAprobado;
        private String ajusteExtraMotivo;
        private Double tasaComision;
        private String codigoVerificacion;
        private String notasEjecucion;
        private Double clienteLat;
        private Double clienteLng;
        private Double proLat;
        private Double proLng;
        private Integer progresoRuta;
        private Integer etaMinutos;
        private String metodoPago;
        private LocalDateTime fechaPago;
        private String numeroRecibo;
        private String estadoPago;
        private String proveedorPago;
        private Double montoRetenido;
        private Double montoReembolsado;
        private LocalDateTime fechaLiberacion;
    }

    /** Datos para asignación manual de un técnico a una solicitud. */
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AsignacionRequest {
        @NotNull
        private Long tecnicoId;
    }

    /** Datos para registrar el diagnóstico de una solicitud asignada. */
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class DiagnosticoRequest {
        @NotBlank(message = "El diagnóstico es obligatorio")
        @Size(min = 10, max = 2000, message = "El diagnóstico debe tener entre 10 y 2000 caracteres")
        private String diagnostico;
    }
}
