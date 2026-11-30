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

    @Column(name = "cancel_free_window_minutes")
    @Builder.Default
    private Integer cancelFreeWindowMinutes = 120;

    @Column(name = "cancel_partial_window_minutes")
    @Builder.Default
    private Integer cancelPartialWindowMinutes = 30;

    @Column(name = "cancel_partial_penalty_percent")
    @Builder.Default
    private Double cancelPartialPenaltyPercent = 50.0;

    @Column(name = "cancel_late_penalty_percent")
    @Builder.Default
    private Double cancelLatePenaltyPercent = 100.0;

    @Column(name = "no_show_grace_minutes")
    @Builder.Default
    private Integer noShowGraceMinutes = 30;

    @Column(name = "no_show_max_strikes")
    @Builder.Default
    private Integer noShowMaxStrikes = 3;

    @Column(name = "no_show_suspension_days")
    @Builder.Default
    private Integer noShowSuspensionDays = 7;

    @Column(name = "client_no_show_visit_fee")
    @Builder.Default
    private Double clientNoShowVisitFee = 35.0;

    @Column(name = "client_no_show_max_distance_meters")
    @Builder.Default
    private Double clientNoShowMaxDistanceMeters = 100.0;

    @Column(name = "dispute_window_hours")
    @Builder.Default
    private Integer disputeWindowHours = 48;

    @Column(length = 2000)
    private String cancellationPolicy;

    @Column(length = 2000)
    private String dataProtectionText;
}
