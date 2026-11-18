package com.servicehub.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "billetera_transacciones")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TransaccionBilletera {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tecnico_id", nullable = false)
    private Tecnico tecnico;

    @Column(nullable = false, length = 20)
    private String type; // ingreso | comision | retiro

    @Column(nullable = false, length = 250)
    private String description;

    @Column(nullable = false)
    private Double grossAmount;

    @Column(nullable = false)
    private Double commissionAmount;

    @Column(nullable = false)
    private Double netAmount;

    @Column(nullable = false, length = 30)
    private String date;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "completado"; // completado | pendiente
}
