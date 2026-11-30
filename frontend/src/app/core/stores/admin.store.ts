import { Injectable, computed, inject, signal } from '@angular/core';
import { calculateCommission, calculateTotalContractAmount } from '../logic/contract-rules';
import {
  AuditLogEntry,
  ClientReport,
  ContractStatus,
  DisputeCase,
  PlatformConfig,
  ProApprovalStatus,
} from '../models/servicehub.models';
import { ApiService } from '../services/api.service';
import { AuthStore } from './auth.store';
import { CatalogStore } from './catalog.store';
import { ContractsStore } from './contracts.store';
import { NotificationsStore } from './notifications.store';

const noop = (): void => undefined;

@Injectable({ providedIn: 'root' })
export class AdminStore {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogStore);
  private readonly contractsStore = inject(ContractsStore);
  private readonly notifications = inject(NotificationsStore);

  readonly reports = signal<ClientReport[]>([]);
  readonly disputes = signal<DisputeCase[]>([]);
  readonly auditLogs = signal<AuditLogEntry[]>([]);

  readonly adminStats = computed(() => {
    const allPros = this.catalog.professionals();
    const approvedPros = allPros.filter((p) => p.approvalStatus === 'aprobado');
    const activeTodayPros = approvedPros.filter(
      (p) => p.availableNow && p.accountStatus === 'activo',
    );
    const allContracts = this.contractsStore.contracts();
    const completed = allContracts.filter((c) =>
      ['completada', 'pagada', 'calificada'].includes(c.status),
    );
    const paid = allContracts.filter((c) => ['pagada', 'calificada'].includes(c.status));
    const grossRevenue = paid.reduce(
      (acc, c) =>
        acc +
        calculateTotalContractAmount(
          c.agreedAmount,
          c.extraAdjustmentAmount,
          c.extraAdjustmentApproved,
        ),
      0,
    );
    const totalCommissions = paid.reduce(
      (acc, c) =>
        acc +
        calculateCommission(
          calculateTotalContractAmount(
            c.agreedAmount,
            c.extraAdjustmentAmount,
            c.extraAdjustmentApproved,
          ),
          c.commissionRate,
        ),
      0,
    );
    const avgPlatformRating =
      approvedPros.length > 0
        ? Math.round(
            (approvedPros.reduce((acc, p) => acc + p.rating, 0) / approvedPros.length) * 10,
          ) / 10
        : 4.8;

    return {
      totalClients: this.catalog.clients().length,
      totalPros: approvedPros.length,
      pendingPros: this.catalog.pendingApprovalPros().length,
      activeTodayPros: activeTodayPros.length,
      completedContracts: completed.length,
      totalContracts: allContracts.length,
      grossRevenue: Math.round(grossRevenue * 100) / 100,
      totalCommissions: Math.round(totalCommissions * 100) / 100,
      avgPlatformRating,
      pendingReports: this.reports().filter((r) => r.status === 'pendiente').length,
      openDisputes: this.disputes().filter((d) => d.status === 'abierta').length,
    };
  });

  addAudit(action: string, target: string): void {
    this.auditLogs.update((list) => [
      {
        id: `aud-${Date.now()}`,
        actor: this.auth.currentUserName(),
        action,
        target,
        timestamp: '2026-11-17 Ahora',
      },
      ...list,
    ]);
  }

  syncPendingProsFromBackend(): void {
    if (!this.auth.getStoredToken()) return;
    if (this.auth.activeRole() !== 'admin') return;
    this.api.getPendingPros().subscribe({
      next: (list) => {
        const mapped = list.map((t) => ({
          ...this.catalog.mapBackendPro(t),
          approvalStatus: (t.approvalStatus as ProApprovalStatus) || 'pendiente',
        }));
        this.catalog.professionals.update((existing) => {
          const pendingIds = new Set(mapped.map((m) => m.id));
          return [...mapped, ...existing.filter((p) => !pendingIds.has(p.id))];
        });
      },
      error: noop,
    });
  }

  reviewProfessional(proId: string, decision: ProApprovalStatus, note: string): void {
    const labelMap: Record<ProApprovalStatus, string> = {
      aprobado: 'Aprobación de profesional',
      rechazado: 'Rechazo de solicitud',
      observado: 'Solicitud observada para subsanación',
      mas_info: 'Solicitud de información adicional',
      pendiente: 'Pendiente',
    };

    const numericId = this.auth.hasBackendAuth(proId);
    if (numericId !== null) {
      this.api.validatePro(numericId, decision, note).subscribe({
        next: (updated) => {
          const mapped = this.catalog.mapBackendPro(updated);
          this.catalog.professionals.update((list) =>
            decision === 'aprobado' || decision === 'rechazado'
              ? list.filter((p) => p.id !== proId).concat(decision === 'aprobado' ? [mapped] : [])
              : list.map((p) => (p.id === mapped.id ? mapped : p)),
          );
          this.syncPendingProsFromBackend();
          this.addAudit(labelMap[decision], `${mapped.name}${note ? ` (${note})` : ''}`);
          this.notifications.pushToast('success', `${mapped.name} actualizado a: ${decision}.`);
        },
        error: (err) => {
          this.notifications.pushToast(
            'error',
            err?.error?.error ||
              err?.error?.message ||
              'No se pudo actualizar la validación del técnico.',
          );
        },
      });
      return;
    }

    this.catalog.professionals.update((list) =>
      list.map((p) => {
        if (p.id !== proId) return p;
        const approved = decision === 'aprobado';
        return {
          ...p,
          approvalStatus: decision,
          verifiedByHub: approved,
          approvalNote: note,
          documents: {
            ...p.documents,
            dniVerified: approved || p.documents.dniVerified,
            policeRecordVerified: approved || p.documents.policeRecordVerified,
            specialtyCertVerified: approved || p.documents.specialtyCertVerified,
          },
        };
      }),
    );

    const pro = this.catalog.professionals().find((p) => p.id === proId);
    this.addAudit(labelMap[decision], `${pro?.name ?? proId}${note ? ` (${note})` : ''}`);
    this.notifications.pushNotification(
      'profesional',
      `Validación: ${labelMap[decision]}`,
      note || `Estado de verificación actualizado a ${decision}.`,
      'sistema',
    );
    this.notifications.pushToast(
      'success',
      `${pro?.name ?? 'Profesional'} actualizado a: ${decision}.`,
    );
  }

  verifyProIdentity(proId: string): void {
    const numericId = this.auth.hasBackendAuth(proId);
    if (numericId === null) return;
    this.api.verifyProIdentityAdmin(numericId).subscribe({
      next: (updated) => {
        const mapped = this.catalog.mapBackendPro(updated);
        this.catalog.professionals.update((list) =>
          list.map((p) => (p.id === mapped.id ? mapped : p)),
        );
        this.notifications.pushToast(
          'info',
          `Validación de DNI (${mapped.identityProvider || 'stub'}): ${mapped.identityStatus || 'COMPLETADA'}.`,
        );
      },
      error: (err) => {
        this.notifications.pushToast(
          'error',
          err?.error?.error || 'No se pudo consultar el proveedor de identidad.',
        );
      },
    });
  }

  setUserAccountStatus(
    role: 'cliente' | 'profesional',
    userId: string,
    status: 'activo' | 'suspendido' | 'bloqueado',
  ): void {
    if (role === 'cliente') {
      this.catalog.clients.update((list) =>
        list.map((c) => (c.id === userId ? { ...c, accountStatus: status } : c)),
      );
    } else {
      this.catalog.professionals.update((list) =>
        list.map((p) => (p.id === userId ? { ...p, accountStatus: status } : p)),
      );
    }
    this.addAudit(`Cuenta ${status}`, `${role} ${userId}`);
    this.notifications.pushToast('info', `Estado de cuenta actualizado a "${status}".`);
  }

  submitReport(payload: {
    contractId: string;
    reporterRole: 'cliente' | 'profesional';
    reason: string;
    description: string;
    evidenceFiles: string[];
  }): void {
    const contract = this.contractsStore.contracts().find((c) => c.id === payload.contractId);
    if (!contract) return;

    const reporterId = payload.reporterRole === 'cliente' ? contract.clientId : contract.proId;
    const reporterName =
      payload.reporterRole === 'cliente' ? contract.clientName : contract.proName;
    const reportedId = payload.reporterRole === 'cliente' ? contract.proId : contract.clientId;
    const reportedName =
      payload.reporterRole === 'cliente' ? contract.proName : contract.clientName;
    const reportedRole = payload.reporterRole === 'cliente' ? 'profesional' : 'cliente';

    const newReport: ClientReport = {
      id: `rep-${Date.now()}`,
      contractId: contract.id,
      reporterRole: payload.reporterRole,
      reporterId,
      reporterName,
      reportedId,
      reportedName,
      reportedRole,
      reason: payload.reason,
      description: payload.description,
      evidenceFiles: payload.evidenceFiles.length
        ? payload.evidenceFiles
        : ['evidencia_adjunta.jpg'],
      status: 'pendiente',
      createdAt: '2026-11-17',
    };

    this.reports.update((list) => [newReport, ...list]);
    this.notifications.pushNotification(
      'admin',
      'Nuevo reporte para revisión',
      `${reporterName} reportó a ${reportedName}: ${payload.reason}.`,
      'sistema',
      contract.id,
    );
    this.notifications.pushToast('info', 'Reporte enviado al equipo de confianza y seguridad.');
  }

  openDispute(contractId: string, reason: string, statement: string): void {
    const contract = this.contractsStore.contracts().find((c) => c.id === contractId);
    if (!contract) return;
    this.contractsStore.contracts.update((list) =>
      list.map((c) =>
        c.id === contractId
          ? {
              ...c,
              status: 'en_disputa',
              timeline: [
                ...c.timeline,
                {
                  id: `tl-${Date.now()}`,
                  status: 'en_disputa',
                  label: 'Disputa abierta',
                  actor: this.auth.currentUserName(),
                  timestamp: 'Ahora',
                  note: reason,
                },
              ],
            }
          : c,
      ),
    );
    this.disputes.update((list) => [
      {
        id: `disp-${Date.now()}`,
        contractId,
        contractCode: contract.code,
        clientName: contract.clientName,
        proName: contract.proName,
        amountInDispute: contract.agreedAmount,
        reason,
        clientStatement: statement,
        proStatement: 'Pendiente de descargo técnico.',
        status: 'abierta',
        createdAt: '2026-11-17',
      },
      ...list,
    ]);
    this.notifications.pushToast('info', `Caso de disputa abierto para ${contract.code}.`);
  }

  resolveReport(
    reportId: string,
    resolution: 'sancionado' | 'advertido' | 'descartado',
    note: string,
  ): void {
    const report = this.reports().find((r) => r.id === reportId);
    if (!report) return;

    this.reports.update((list) =>
      list.map((r) =>
        r.id === reportId ? { ...r, status: resolution, adminResolutionNote: note } : r,
      ),
    );

    if (resolution === 'sancionado') {
      this.setUserAccountStatus(report.reportedRole, report.reportedId, 'bloqueado');
    }
    this.addAudit(`Reporte ${resolution}`, `${report.reportedName} · ${note}`);
    this.notifications.pushToast('success', `Reporte resuelto: ${resolution}.`);
  }

  resolveDispute(
    disputeId: string,
    status: DisputeCase['status'],
    refundPercent: number,
    note: string,
  ): void {
    const disp = this.disputes().find((d) => d.id === disputeId);
    if (!disp) return;

    this.disputes.update((list) =>
      list.map((d) =>
        d.id === disputeId ? { ...d, status, refundPercent, resolutionNote: note } : d,
      ),
    );
    const nextContractStatus: ContractStatus =
      status === 'resuelta_reembolso' ? 'cancelada' : 'completada';
    this.contractsStore.contracts.update((list) =>
      list.map((c) =>
        c.id === disp.contractId
          ? {
              ...c,
              status: nextContractStatus,
              timeline: [
                ...c.timeline,
                {
                  id: `tl-${Date.now()}`,
                  status: nextContractStatus,
                  label: `Disputa mediada (${refundPercent}% reembolso)`,
                  actor: 'Administrador ServiceHub',
                  timestamp: 'Ahora',
                  note,
                },
              ],
            }
          : c,
      ),
    );
    this.addAudit('Mediación de disputa', `${disp.contractCode} · ${status}`);
    this.notifications.pushToast('success', `Disputa ${disp.contractCode} resuelta.`);
  }

  updatePlatformConfig(updated: PlatformConfig): void {
    this.catalog.config.set(updated);
    this.addAudit(
      'Configuración actualizada',
      `Comisión ${updated.commissionPercent}% · ${updated.categories.length} categorías`,
    );
    this.notifications.pushToast('success', 'Configuración de plataforma guardada.');
  }

  triggerSosAlert(contractId: string): void {
    const contract = this.contractsStore.contracts().find((c) => c.id === contractId);
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.triggerSos(numericId).subscribe({ error: noop });
    }
    this.addAudit(
      'Alerta SOS activada',
      `Contrato ${contract?.code ?? contractId} · Ubicación compartida con central y contacto de emergencia`,
    );
    this.notifications.pushNotification(
      'admin',
      'Alerta SOS de seguridad',
      `Se activó protocolo SOS en ${contract?.code ?? 'servicio activo'}. Ubicación en seguimiento.`,
      'sistema',
      contractId,
    );
    this.notifications.pushToast(
      'info',
      'Ubicación en vivo compartida con la central de seguridad ServiceHub y contacto de confianza.',
    );
  }
}
