package com.servicehub.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Configuración global de la plataforma (las categorías y zonas se leen de Especialidad y Distrito). */
@Entity
@Table(name = "configuracion_plataforma")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ConfiguracionPlataforma {
    @Id
    @Builder.Default
    private Long id = 1L;

    @Builder.Default
    private Double commissionPercent = 12.0;

    @Builder.Default
    private Integer escrowReleaseHours = 48;

    @Builder.Default
    private Double minWithdrawalAmount = 20.0;

    @Column(length = 2000)
    private String cancellationPolicy;

    @Column(length = 2000)
    private String dataProtectionText;
}
