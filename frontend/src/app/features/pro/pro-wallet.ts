import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

type WithdrawChannel = 'yape_plin' | 'banco';
type TxFilter = 'todos' | 'ingreso' | 'retiro';

@Component({
  selector: 'app-pro-wallet',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-zinc-900">Billetera y ganancias</h1>
          <p class="text-sm text-zinc-600 mt-1">
            Administra tus ingresos netos, comisiones de plataforma ({{ store.config().commissionPercent }}%) y retiros a Yape, Plin o cuenta bancaria.
          </p>
        </div>
      </div>

      <!-- Financial KPI Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="sh-card p-5 border-orange-200 bg-orange-50/40">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-orange-900/80">Saldo disponible</span>
            <span class="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
              <app-icon name="wallet" [size]="16" />
            </span>
          </div>
          <p class="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-orange-600 mt-2">
            S/ {{ store.proWalletBalance().toFixed(2) }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">Listo para retirar</p>
        </div>

        <div class="sh-card p-5">
          <span class="text-xs font-medium text-zinc-500">Ingresos brutos</span>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-2">
            S/ {{ totalGross().toFixed(2) }}
          </p>
          <p class="text-[11px] text-orange-700 font-medium mt-1">
            {{ incomeCount() }} servicio(s) pagados
          </p>
        </div>

        <div class="sh-card p-5">
          <span class="text-xs font-medium text-zinc-500">
            Comisiones ({{ store.config().commissionPercent }}%)
          </span>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-800 mt-2">
            S/ {{ totalCommission().toFixed(2) }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">Descontado automáticamente</p>
        </div>

        <div class="sh-card p-5">
          <span class="text-xs font-medium text-zinc-500">Total retirado</span>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-2">
            S/ {{ totalWithdrawn().toFixed(2) }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">
            {{ withdrawalCount() }} retiro(s) realizados
          </p>
        </div>
      </div>

      <!-- Main Grid: Withdraw Form + Movements -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- Withdraw Form Card -->
        <form
          [formGroup]="withdrawForm"
          (ngSubmit)="withdraw()"
          class="lg:col-span-5 sh-card p-5 sm:p-6 space-y-5"
        >
          <div class="space-y-1">
            <h2 class="text-base font-bold text-zinc-900">Solicitar retiro</h2>
            <p class="text-xs text-zinc-500">
              Elige a dónde deseas recibir tu dinero. Monto mínimo de retiro: S/ 10.00.
            </p>
          </div>

          <!-- Channel selector -->
          <div class="space-y-1.5">
            <span class="block text-xs font-semibold text-zinc-700">Medio de destino</span>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                (click)="setChannel('yape_plin')"
                class="min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                [class.bg-orange-600]="channel() === 'yape_plin'"
                [class.text-white]="channel() === 'yape_plin'"
                [class.border-orange-600]="channel() === 'yape_plin'"
                [class.bg-white]="channel() !== 'yape_plin'"
                [class.text-zinc-700]="channel() !== 'yape_plin'"
                [class.border-zinc-200]="channel() !== 'yape_plin'"
              >
                <app-icon name="phone" [size]="14" />
                <span>Yape / Plin</span>
              </button>
              <button
                type="button"
                (click)="setChannel('banco')"
                class="min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                [class.bg-orange-600]="channel() === 'banco'"
                [class.text-white]="channel() === 'banco'"
                [class.border-orange-600]="channel() === 'banco'"
                [class.bg-white]="channel() !== 'banco'"
                [class.text-zinc-700]="channel() !== 'banco'"
                [class.border-zinc-200]="channel() !== 'banco'"
              >
                <app-icon name="credit-card" [size]="14" />
                <span>Cuenta bancaria</span>
              </button>
            </div>
          </div>

          @if (channel() === 'yape_plin') {
            <div class="space-y-3">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="wd-yape" class="text-xs font-semibold text-zinc-700">
                    Número de celular (Yape / Plin)
                  </label>
                  @if (store.activePro()?.phone) {
                    <button
                      type="button"
                      (click)="useRegisteredPhone()"
                      class="text-[11px] font-semibold text-orange-700 hover:underline cursor-pointer"
                    >
                      Usar mi celular
                    </button>
                  }
                </div>
                <input
                  id="wd-yape"
                  type="tel"
                  inputmode="numeric"
                  maxlength="9"
                  formControlName="yapePhone"
                  (input)="onDigitsOnly($event, 'yapePhone', 9)"
                  placeholder="Ej. 987654321"
                  class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm font-mono-tabular focus:outline-none focus:border-orange-500"
                />
                <p class="text-[11px] text-zinc-500 mt-1">
                  Ingresa los 9 dígitos de tu número afiliado a Yape o Plin.
                </p>
              </div>
            </div>
          } @else {
            <div class="space-y-3">
              <div>
                <label for="wd-bank" class="block text-xs font-semibold text-zinc-700 mb-1">
                  Entidad bancaria
                </label>
                <select
                  id="wd-bank"
                  formControlName="bankName"
                  class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
                >
                  <option value="">Selecciona tu banco</option>
                  @for (bank of banks; track bank) {
                    <option [value]="bank">{{ bank }}</option>
                  }
                </select>
              </div>

              <div>
                <label for="wd-account-num" class="block text-xs font-semibold text-zinc-700 mb-1">
                  Número de cuenta o CCI
                </label>
                <input
                  id="wd-account-num"
                  type="text"
                  inputmode="numeric"
                  maxlength="20"
                  formControlName="accountNumber"
                  (input)="onDigitsOnly($event, 'accountNumber', 20)"
                  placeholder="Ingresa entre 10 y 20 dígitos"
                  class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm font-mono-tabular focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>
          }

          <!-- Amount + Quick percentage buttons -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label for="wd-amount" class="text-xs font-semibold text-zinc-700">
                Monto a retirar (S/)
              </label>
              <span class="text-[11px] text-zinc-500 font-mono-tabular">
                Máx: S/ {{ store.proWalletBalance().toFixed(2) }}
              </span>
            </div>

            <input
              id="wd-amount"
              type="number"
              min="10"
              step="1"
              formControlName="amount"
              (keydown)="blockInvalidKeys($event)"
              placeholder="Ej. 50.00"
              class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-base font-bold font-mono-tabular focus:outline-none focus:border-orange-500"
            />

            @if (store.proWalletBalance() >= 10) {
              <div class="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  (click)="setAmountFraction(0.25)"
                  class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
                >
                  25%
                </button>
                <button
                  type="button"
                  (click)="setAmountFraction(0.5)"
                  class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
                >
                  50%
                </button>
                <button
                  type="button"
                  (click)="setAmountFraction(1)"
                  class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
                >
                  Retirar todo
                </button>
              </div>
            }
          </div>

          @if (formError()) {
            <p class="text-xs text-rose-600 font-medium">{{ formError() }}</p>
          }

          <button
            type="submit"
            [disabled]="store.proWalletBalance() < 10"
            class="w-full min-h-[44px] px-5 sh-btn-primary text-xs inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <app-icon name="wallet" [size]="15" />
            <span>Solicitar retiro</span>
          </button>
        </form>

        <!-- Transactions table -->
        <div class="lg:col-span-7 sh-card overflow-hidden">
          <div class="px-5 py-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-bold text-zinc-900">Movimientos recientes</h2>
              <p class="text-[11px] text-zinc-500">{{ filteredTransactions().length }} registro(s)</p>
            </div>
            <div class="flex items-center gap-1.5">
              @for (f of filterTabs; track f.key) {
                <button
                  type="button"
                  (click)="txFilter.set(f.key)"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer"
                  [class.bg-zinc-900]="txFilter() === f.key"
                  [class.text-white]="txFilter() === f.key"
                  [class.border-zinc-900]="txFilter() === f.key"
                  [class.bg-white]="txFilter() !== f.key"
                  [class.text-zinc-600]="txFilter() !== f.key"
                  [class.border-zinc-200]="txFilter() !== f.key"
                >
                  {{ f.label }}
                </button>
              }
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                <tr>
                  <th class="px-4 py-3 font-semibold">Fecha</th>
                  <th class="px-4 py-3 font-semibold">Detalle</th>
                  <th class="px-4 py-3 font-semibold text-right">Bruto</th>
                  <th class="px-4 py-3 font-semibold text-right">Comisión</th>
                  <th class="px-4 py-3 font-semibold text-right">Neto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-zinc-100">
                @if (filteredTransactions().length === 0) {
                  <tr>
                    <td colspan="5" class="px-4 py-10 text-center text-xs text-zinc-500">
                      No hay movimientos registrados para este filtro.
                    </td>
                  </tr>
                } @else {
                  @for (tx of filteredTransactions(); track tx.id) {
                    <tr class="hover:bg-zinc-50/70">
                      <td class="px-4 py-3 font-mono-tabular text-zinc-500 whitespace-nowrap">
                        {{ tx.date }}
                      </td>
                      <td class="px-4 py-3">
                        <div class="flex items-center gap-2">
                          <span
                            class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0"
                            [class.bg-orange-50]="tx.type === 'ingreso'"
                            [class.text-orange-700]="tx.type === 'ingreso'"
                            [class.bg-zinc-50]="tx.type === 'retiro'"
                            [class.text-zinc-700]="tx.type === 'retiro'"
                          >
                            {{ tx.type === 'ingreso' ? 'Ingreso' : 'Retiro' }}
                          </span>
                          <span class="font-medium text-zinc-900">{{ tx.description }}</span>
                        </div>
                      </td>
                      <td class="px-4 py-3 font-mono-tabular text-right text-zinc-700 whitespace-nowrap">
                        S/ {{ tx.grossAmount.toFixed(2) }}
                      </td>
                      <td class="px-4 py-3 font-mono-tabular text-right text-zinc-500 whitespace-nowrap">
                        {{ tx.commissionAmount > 0 ? '-S/ ' + tx.commissionAmount.toFixed(2) : '—' }}
                      </td>
                      <td
                        class="px-4 py-3 font-mono-tabular font-bold text-right whitespace-nowrap"
                        [class.text-orange-700]="tx.netAmount >= 0"
                        [class.text-zinc-800]="tx.netAmount < 0"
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
      </div>
    </section>
  `,
})
export class ProWallet implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);

  readonly channel = signal<WithdrawChannel>('yape_plin');
  readonly txFilter = signal<TxFilter>('todos');
  readonly formError = signal('');

  readonly banks = ['BCP', 'Interbank', 'BBVA', 'Scotiabank', 'Banco de la Nación', 'BanBif', 'Otro'];

  readonly filterTabs: { key: TxFilter; label: string }[] = [
    { key: 'todos', label: 'Todos' },
    { key: 'ingreso', label: 'Ingresos' },
    { key: 'retiro', label: 'Retiros' },
  ];

  readonly myTransactions = computed(() => {
    const proId = this.store.activePro()?.id ?? this.store.activeProId();
    return this.store.walletTransactions().filter((w) => w.proId === proId);
  });

  readonly filteredTransactions = computed(() => {
    const f = this.txFilter();
    const list = this.myTransactions();
    if (f === 'todos') return list;
    return list.filter((t) => t.type === f);
  });

  readonly incomeCount = computed(
    () => this.myTransactions().filter((t) => t.type === 'ingreso').length,
  );

  readonly withdrawalCount = computed(
    () => this.myTransactions().filter((t) => t.type === 'retiro').length,
  );

  readonly totalGross = computed(() =>
    this.myTransactions()
      .filter((t) => t.type === 'ingreso')
      .reduce((acc, t) => acc + t.grossAmount, 0),
  );

  readonly totalCommission = computed(() =>
    this.myTransactions().reduce((acc, t) => acc + (t.commissionAmount || 0), 0),
  );

  readonly totalWithdrawn = computed(() =>
    this.myTransactions()
      .filter((t) => t.type === 'retiro')
      .reduce((acc, t) => acc + Math.abs(t.netAmount), 0),
  );

  readonly withdrawForm = this.fb.nonNullable.group({
    yapePhone: [''],
    bankName: [''],
    accountNumber: [''],
    amount: [null as number | null, [Validators.required, Validators.min(10)]],
  });

  ngOnInit(): void {
    this.store.syncOwnProFromBackend();
    this.store.syncWalletFromBackend();
  }

  setChannel(ch: WithdrawChannel): void {
    this.channel.set(ch);
    this.formError.set('');
  }

  useRegisteredPhone(): void {
    const phone = (this.store.activePro()?.phone ?? '').replace(/\D/g, '').slice(-9);
    if (phone) {
      this.withdrawForm.controls.yapePhone.setValue(phone);
      this.formError.set('');
    }
  }

  onDigitsOnly(event: Event, controlName: 'yapePhone' | 'accountNumber', maxLen: number): void {
    const input = event.target as HTMLInputElement;
    const clean = input.value.replace(/\D/g, '').slice(0, maxLen);
    input.value = clean;
    this.withdrawForm.controls[controlName].setValue(clean);
    this.formError.set('');
  }

  setAmountFraction(fraction: number): void {
    const balance = this.store.proWalletBalance();
    const val = Math.floor(balance * fraction * 100) / 100;
    this.withdrawForm.controls.amount.setValue(Math.max(10, val));
    this.formError.set('');
  }

  blockInvalidKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  withdraw(): void {
    this.formError.set('');
    const v = this.withdrawForm.getRawValue();
    const amount = Number(v.amount);
    const balance = this.store.proWalletBalance();

    if (!Number.isFinite(amount) || amount < 10) {
      this.formError.set('Ingresa un monto mínimo de S/ 10.00.');
      return;
    }
    if (amount > balance) {
      this.formError.set(`El monto supera tu saldo disponible (S/ ${balance.toFixed(2)}).`);
      return;
    }

    let destination = '';
    if (this.channel() === 'yape_plin') {
      const phone = v.yapePhone.replace(/\D/g, '');
      if (phone.length !== 9) {
        this.formError.set('Ingresa un número de celular válido de 9 dígitos para Yape / Plin.');
        return;
      }
      destination = `Yape/Plin ${phone}`;
    } else {
      const bank = v.bankName.trim();
      const acc = v.accountNumber.replace(/\D/g, '');
      if (!bank) {
        this.formError.set('Selecciona tu entidad bancaria.');
        return;
      }
      if (acc.length < 10) {
        this.formError.set('Ingresa un número de cuenta o CCI válido (mínimo 10 dígitos).');
        return;
      }
      const masked = acc.length > 4 ? `****${acc.slice(-4)}` : acc;
      destination = `${bank} ${masked}`;
    }

    this.store.withdrawFromWallet(amount, destination);
    this.withdrawForm.controls.amount.setValue(null);
  }
}
