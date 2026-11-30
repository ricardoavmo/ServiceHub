import { Injectable, computed, inject, signal } from '@angular/core';
import { WalletTransaction } from '../models/servicehub.models';
import { ApiService, BackendBankAccount, BackendWithdrawalRequest } from '../services/api.service';
import { AuthStore } from './auth.store';
import { CatalogStore } from './catalog.store';
import { NotificationsStore } from './notifications.store';

const noop = (): void => undefined;

@Injectable({ providedIn: 'root' })
export class WalletStore {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogStore);
  private readonly notifications = inject(NotificationsStore);

  readonly walletTransactions = signal<WalletTransaction[]>([]);
  readonly proWalletAvailableBackend = signal<number | null>(null);
  readonly proWalletHeld = signal<number>(0);
  readonly proWalletInWithdrawal = signal<number>(0);
  readonly proMinWithdrawal = signal<number>(20);
  readonly proBankAccounts = signal<BackendBankAccount[]>([]);
  readonly proWithdrawals = signal<BackendWithdrawalRequest[]>([]);

  readonly proWalletBalance = computed(() => {
    const backendAvail = this.proWalletAvailableBackend();
    if (backendAvail !== null) {
      return Math.round(backendAvail * 100) / 100;
    }
    const proId = this.catalog.activePro()?.id ?? this.auth.activeProId();
    const total = this.walletTransactions()
      .filter((w) => w.proId === proId)
      .reduce((sum, w) => sum + w.netAmount, 0);
    return Math.round(total * 100) / 100;
  });

  syncWalletFromBackend(): void {
    if (!this.auth.getStoredToken()) return;
    if (this.auth.activeRole() !== 'profesional') return;
    this.api.getWallet().subscribe({
      next: (resp) => {
        const proId = this.auth.activeProId() || this.catalog.activePro()?.id || '';
        const mapped: WalletTransaction[] = (resp.transactions ?? []).map((tx) => ({
          id: String(tx.id),
          proId,
          type: tx.type,
          description: tx.description,
          grossAmount: Number(tx.grossAmount ?? 0),
          commissionAmount: Number(tx.commissionAmount ?? 0),
          netAmount: Number(tx.netAmount ?? 0),
          date: tx.date,
          status: tx.status,
        }));
        this.walletTransactions.set(mapped);
        this.proWalletAvailableBackend.set(Number(resp.disponible ?? resp.balance ?? 0));
        this.proWalletHeld.set(Number(resp.retenido ?? 0));
        this.proWalletInWithdrawal.set(Number(resp.enRetiro ?? 0));
        if (resp.minWithdrawalAmount != null) {
          this.proMinWithdrawal.set(Number(resp.minWithdrawalAmount));
        }
        this.proBankAccounts.set(resp.bankAccounts ?? []);
        this.proWithdrawals.set(resp.withdrawals ?? []);
      },
      error: noop,
    });
  }

  registerBankAccount(
    payload: {
      banco: string;
      tipoCuenta: string;
      numeroCuenta: string;
      titular: string;
      documentoTitular: string;
    },
    onDone?: (ok: boolean, errorMessage?: string) => void,
  ): void {
    this.api.registerBankAccount(payload).subscribe({
      next: () => {
        this.syncWalletFromBackend();
        this.notifications.pushToast(
          'success',
          'Cuenta bancaria verificada y registrada con cifrado seguro.',
        );
        onDone?.(true);
      },
      error: (err) => {
        const msg =
          err?.error?.message || err?.error?.error || 'No se pudo registrar la cuenta bancaria.';
        this.notifications.pushToast('error', msg);
        onDone?.(false, msg);
      },
    });
  }

  withdrawFromWallet(amount: number, accountAlias?: string, cuentaBancariaId?: number): boolean {
    const minAmount = this.proMinWithdrawal();
    if (!Number.isFinite(amount) || amount < minAmount || amount > this.proWalletBalance()) {
      this.notifications.pushToast(
        'error',
        `Monto inválido (mín. S/ ${minAmount.toFixed(2)}) o saldo disponible insuficiente.`,
      );
      return false;
    }

    if (this.auth.getStoredToken()) {
      this.api.withdrawWallet(amount, accountAlias, cuentaBancariaId).subscribe({
        next: () => {
          this.syncWalletFromBackend();
          this.notifications.pushToast(
            'success',
            `Solicitud de retiro de S/ ${amount.toFixed(2)} registrada. Saldo reservado mientras se procesa.`,
          );
        },
        error: (err) => {
          const msg = err?.error?.message || err?.error?.error || 'No se pudo procesar el retiro.';
          this.notifications.pushToast('error', msg);
        },
      });
      return true;
    }

    const proId = this.catalog.activePro()?.id ?? this.auth.activeProId();
    this.walletTransactions.update((list) => [
      {
        id: `wt-${Date.now()}`,
        proId,
        type: 'retiro_pendiente',
        description: `Solicitud de retiro a ${accountAlias || 'cuenta bancaria'}`,
        grossAmount: -amount,
        commissionAmount: 0,
        netAmount: -amount,
        date: new Date().toISOString().slice(0, 10),
        status: 'pendiente',
      },
      ...list,
    ]);
    this.notifications.pushToast('success', `Solicitud de retiro de S/ ${amount.toFixed(2)} registrada.`);
    return true;
  }
}
