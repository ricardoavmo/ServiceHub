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

    @Column(length = 1000)
    private String categories; // separadas por coma

    @Column(length = 1000)
    private String coverageZones; // separadas por coma

    @Column(length = 2000)
    private String cancellationPolicy;

    @Column(length = 2000)
    private String dataProtectionText;
}
