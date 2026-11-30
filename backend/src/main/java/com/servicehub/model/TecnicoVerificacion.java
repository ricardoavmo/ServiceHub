package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Documentación y estado de verificación del técnico (relación 1:1 normalizada). */
@Entity
@Table(name = "tecnico_verificaciones")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TecnicoVerificacion {

    @Id
    private Long tecnicoId;

    @JsonIgnore
    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "tecnico_id")
    private Tecnico tecnico;

    @Column(length = 20)
    @Builder.Default
    private String approvalStatus = "pendiente"; // pendiente, aprobado, rechazado, mas_info

    @Column(length = 500)
    private String approvalNote;

    @Column(length = 300)
    private String dniUrl;

    @Builder.Default
    private boolean dniVerified = false;

    @Column(name = "dni_back_url", length = 300)
    private String dniBackUrl;

    @Column(name = "dni_back_verified", nullable = false)
    @Builder.Default
    private boolean dniBackVerified = false;

    @Column(length = 300)
    private String policeRecordUrl;

    @Builder.Default
    private boolean policeRecordVerified = false;

    @Column(length = 300)
    private String specialtyCertUrl;

    @Builder.Default
    private boolean specialtyCertVerified = false;

    @Column(length = 300)
    private String selfieUrl;

    @Column(name = "selfie_verified", nullable = false)
    @Builder.Default
    private boolean selfieVerified = false;

    @Column(name = "identity_provider", length = 50)
    private String identityProvider;

    @Column(name = "identity_status", length = 40)
    private String identityStatus;

    @Column(name = "identity_verified_name", length = 220)
    private String identityVerifiedName;

    @Column(name = "identity_checked_at")
    private java.time.LocalDateTime identityCheckedAt;

    @Column(name = "resubmitted_at")
    private java.time.LocalDateTime resubmittedAt;

    @Column(name = "resubmission_count", nullable = false)
    @Builder.Default
    private int resubmissionCount = 0;
}
