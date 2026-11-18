package com.servicehub.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "disputas")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Disputa {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long contractId;

    @Column(length = 30)
    private String contractCode;

    @Column(nullable = false, length = 120)
    private String clientName;

    @Column(nullable = false, length = 120)
    private String proName;

    @Column(nullable = false)
    private Double amountInDispute;

    @Column(nullable = false, length = 200)
    private String reason;

    @Column(length = 1500)
    private String clientStatement;

    @Column(length = 1500)
    private String proStatement;

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String status = "abierta"; // abierta | resuelta_reembolso | resuelta_tecnico | cerrada

    @Column(length = 500)
    private String resolutionNote;

    private Integer refundPercent;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
