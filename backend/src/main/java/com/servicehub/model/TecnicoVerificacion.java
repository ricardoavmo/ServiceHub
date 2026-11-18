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
}
