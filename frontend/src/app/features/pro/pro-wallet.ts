import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-pro-wallet',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-zinc-900">Billetera y ganancias</h1>
          <p class="text-sm text-zinc-600 mt-1">
            Detalle de cobros netos, comisión ServiceHub ({{ store.config().commissionPercent }}%) y retiros.
          </p>
        </div>
        <button
          type="button"
          (click)="store.syncWalletFromBackend()"
          class="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1.5"
        >
          <app-icon name="refresh-cw" [size]="14" />
          <span>Actualizar</span>
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="sh-card p-5">
          <p class="text-xs text-zinc-500">Saldo disponible para retiro</p>
          <p class="text-3xl font-extrabold font-mono-tabular text-orange-600 mt-1">
            S/ {{ store.proWalletBalance().toFixed(2) }}
          </p>
        </div>

        <form
          [formGroup]="withdrawForm"
          (ngSubmit)="withdraw()"
          class="md:col-span-2 sh-card p-5 flex flex-col sm:flex-row items-end gap-3"
        >
          <div class="flex-1 w-full">
            <label for="wd-account" class="block text-xs font-semibold text-zinc-700 mb-1">
              Cuenta destino / Yape
            </label>
            <input
              id="wd-account"
              type="text"
              formControlName="account"
              class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 text-xs"
            />
          </div>
          <div class="w-full sm:w-36">
            <label for="wd-amount" class="block text-xs font-semibold text-zinc-700 mb-1">
              Monto (S/)
            </label>
            <input
              id="wd-amount"
              type="number"
              min="10"
              formControlName="amount"
              (keydown)="blockInvalidKeys($event)"
              class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
            />
          </div>
          <button
            type="submit"
            class="w-full sm:w-auto min-h-[42px] px-5 sh-btn-primary text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <app-icon name="wallet" [size]="15" />
            <span>Solicitar retiro</span>
          </button>
        </form>
      </div>

      <!-- Transactions table -->
      <div class="sh-card overflow-hidden">
        <div class="px-5 py-4 border-b border-zinc-200">
          <h2 class="text-sm font-bold text-zinc-900">Movimientos recientes</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-4 py-3 font-semibold">Fecha</th>
                <th class="px-4 py-3 font-semibold">Concepto</th>
                <th class="px-4 py-3 font-semibold text-right">Bruto</th>
                <th class="px-4 py-3 font-semibold text-right">Comisión</th>
                <th class="px-4 py-3 font-semibold text-right">Neto</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @if (myTransactions().length === 0) {
                <tr>
                  <td colspan="5" class="px-4 py-8 text-center text-xs text-zinc-500">
                    Aún no registras movimientos en tu billetera. Cuando un cliente confirme el pago de un servicio aparecerá aquí automáticamente.
                  </td>
                </tr>
              } @else {
                @for (tx of myTransactions(); track tx.id) {
                  <tr class="hover:bg-zinc-50">
                    <td class="px-4 py-3 font-mono-tabular text-zinc-500">{{ tx.date }}</td>
                    <td class="px-4 py-3 font-medium text-zinc-900">{{ tx.description }}</td>
                    <td class="px-4 py-3 font-mono-tabular text-right">S/ {{ tx.grossAmount.toFixed(2) }}</td>
                    <td class="px-4 py-3 font-mono-tabular text-right text-fuchsia-700">
                      -S/ {{ tx.commissionAmount.toFixed(2) }}
                    </td>
                    <td
                      class="px-4 py-3 font-mono-tabular font-bold text-right"
                      [class.text-emerald-700]="tx.netAmount >= 0"
                      [class.text-zinc-700]="tx.netAmount < 0"
                    >
                      {{ tx.netAmount >= 0 ? '+' : '' }}S/ {{ tx.netAmount.toFixed(2) }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `,
})
export class ProWallet implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);

  readonly myTransactions = computed(() => {
    const proId = this.store.activePro()?.id ?? this.store.activeProId();
    return this.store.walletTransactions().filter((w) => w.proId === proId);
  });

  readonly withdrawForm = this.fb.nonNullable.group({
    account: ['Cuenta BCP ****4821', [Validators.required]],
    amount: [50, [Validators.required, Validators.min(10)]],
  });

  ngOnInit(): void {
    this.store.syncWalletFromBackend();
  }

  blockInvalidKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  withdraw(): void {
    if (this.withdrawForm.invalid) return;
    const v = this.withdrawForm.getRawValue();
    this.store.withdrawFromWallet(Number(v.amount), v.account);
  }
}
