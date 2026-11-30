import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

type TxFilter = 'todos' | 'ingreso' | 'retiro' | 'pendiente';

@Component({
  selector: 'app-pro-wallet',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-zinc-900">Billetera y retiros</h1>
          <p class="text-sm text-zinc-600 mt-1">
            Controla tu saldo disponible, fondos retenidos en garantía (escrow), retiros en curso y cuentas bancarias verificadas.
          </p>
        </div>
        <button
          type="button"
          (click)="exportMovementsCsv()"
          class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <app-icon name="file-text" [size]="14" />
          <span>Exportar historial CSV</span>
        </button>
      </div>

      <!-- 3 Saldos principales + Resumen comisiones -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

        <div class="sh-card p-5 border-amber-200 bg-amber-50/30">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-amber-900/80">Retenido (escrow)</span>
            <span class="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <app-icon name="lock" [size]="15" />
            </span>
          </div>
          <p class="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-amber-700 mt-2">
            S/ {{ store.proWalletHeld().toFixed(2) }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">Se libera al confirmar el cliente</p>
        </div>

        <div class="sh-card p-5 border-sky-200 bg-sky-50/30">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-sky-900/80">En retiro</span>
            <span class="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <app-icon name="clock" [size]="15" />
            </span>
          </div>
          <p class="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-sky-700 mt-2">
            S/ {{ store.proWalletInWithdrawal().toFixed(2) }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">Reservado en solicitudes activas</p>
        </div>

        <div class="sh-card p-5">
          <span class="text-xs font-medium text-zinc-500">
            Ingresos / Comisiones ({{ store.config().commissionPercent }}%)
          </span>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-2">
            S/ {{ totalGross().toFixed(2) }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">
            Comisión acumulada: S/ {{ totalCommission().toFixed(2) }}
          </p>
        </div>
      </div>

      <!-- Main Grid: Bank accounts + Withdraw Form | Movements & Withdrawals -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div class="lg:col-span-5 space-y-5">
          <!-- Saved Bank Accounts Card -->
          <div class="sh-card p-5 space-y-4">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-bold text-zinc-900">Cuentas bancarias verificadas</h2>
                <p class="text-[11px] text-zinc-500">
                  Cifradas con AES-GCM · El titular debe coincidir con tu DNI.
                </p>
              </div>
              <button
                type="button"
                (click)="toggleAddAccount()"
                class="px-3 py-1.5 rounded-lg border border-orange-200 bg-orange-50 text-xs font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
              >
                {{ showAddAccount() ? 'Cancelar' : '+ Agregar cuenta' }}
              </button>
            </div>

            @if (store.proBankAccounts().length === 0 && !showAddAccount()) {
              <p class="text-xs text-zinc-500 bg-zinc-50 border border-zinc-200 rounded-xl p-3">
                Aún no tienes cuentas bancarias registradas. Agrega tu cuenta o CCI para solicitar retiros.
              </p>
            } @else if (store.proBankAccounts().length > 0) {
              <div class="space-y-2">
                @for (acc of store.proBankAccounts(); track acc.id) {
                  <button
                    type="button"
                    (click)="selectBankAccount(acc.id)"
                    class="w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2"
                    [class.border-orange-500]="selectedAccountId() === acc.id"
                    [class.bg-orange-50/40]="selectedAccountId() === acc.id"
                    [class.border-zinc-200]="selectedAccountId() !== acc.id"
                  >
                    <div>
                      <p class="text-xs font-bold text-zinc-900">
                        {{ acc.banco }} · {{ acc.tipoCuenta }} · {{ acc.cuentaEnmascarada }}
                      </p>
                      <p class="text-[11px] text-zinc-500">
                        {{ acc.titular }} · DNI {{ acc.documentoTitular }}
                      </p>
                    </div>
                    @if (selectedAccountId() === acc.id) {
                      <span class="px-2 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-bold">
                        Activa
                      </span>
                    }
                  </button>
                }
              </div>
            }

            @if (showAddAccount()) {
              <form
                [formGroup]="accountForm"
                (ngSubmit)="saveBankAccount()"
                class="space-y-3 pt-3 border-t border-zinc-200"
              >
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label for="wal-bank" class="block text-[11px] font-semibold text-zinc-700 mb-1">Banco</label>
                    <select
                      id="wal-bank"
                      formControlName="banco"
                      class="w-full min-h-[38px] px-2.5 rounded-xl border border-zinc-200 bg-white text-xs"
                    >
                      @for (b of banks; track b) {
                        <option [value]="b">{{ b }}</option>
                      }
                    </select>
                  </div>
                  <div>
                    <label for="wal-acct-type" class="block text-[11px] font-semibold text-zinc-700 mb-1">Tipo</label>
                    <select
                      id="wal-acct-type"
                      formControlName="tipoCuenta"
                      class="w-full min-h-[38px] px-2.5 rounded-xl border border-zinc-200 bg-white text-xs"
                    >
                      <option value="AHORROS">Ahorros</option>
                      <option value="CORRIENTE">Corriente</option>
                      <option value="CCI">CCI (20 dígitos)</option>
                      <option value="YAPE_PLIN">Yape / Plin</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label for="wal-acct-num" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Número de cuenta, CCI o celular
                  </label>
                  <input
                    id="wal-acct-num"
                    type="text"
                    inputmode="numeric"
                    maxlength="24"
                    formControlName="numeroCuenta"
                    placeholder="Ej. 00219100123456789012"
                    class="w-full min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs font-mono-tabular"
                  />
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label for="wal-holder" class="block text-[11px] font-semibold text-zinc-700 mb-1">Titular</label>
                    <input
                      id="wal-holder"
                      type="text"
                      formControlName="titular"
                      placeholder="Nombre completo"
                      class="w-full min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs"
                    />
                  </div>
                  <div>
                    <label for="wal-holder-dni" class="block text-[11px] font-semibold text-zinc-700 mb-1">DNI del titular</label>
                    <input
                      id="wal-holder-dni"
                      type="text"
                      inputmode="numeric"
                      maxlength="12"
                      formControlName="documentoTitular"
                      placeholder="Debe coincidir con tu DNI"
                      class="w-full min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs font-mono-tabular"
                    />
                  </div>
                </div>

                @if (accountError()) {
                  <p class="text-xs text-rose-600 font-medium">{{ accountError() }}</p>
                }

                <button
                  type="submit"
                  class="w-full min-h-[40px] px-4 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                >
                  Guardar cuenta bancaria
                </button>
              </form>
            }
          </div>

          <!-- Withdraw Form Card -->
          <form
            [formGroup]="withdrawForm"
            (ngSubmit)="withdraw()"
            class="sh-card p-5 sm:p-6 space-y-4"
          >
            <div class="space-y-1">
              <h2 class="text-base font-bold text-zinc-900">Solicitar retiro</h2>
              <p class="text-xs text-zinc-500">
                Monto mínimo: S/ {{ store.proMinWithdrawal().toFixed(2) }}. Al enviar, el saldo se reserva automáticamente hasta que administración transfiera.
              </p>
            </div>

            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <label for="wd-amount" class="text-xs font-semibold text-zinc-700">
                  Monto a retirar (S/)
                </label>
                <span class="text-[11px] text-zinc-500 font-mono-tabular">
                  Disponible: S/ {{ store.proWalletBalance().toFixed(2) }}
                </span>
              </div>

              <input
                id="wd-amount"
                type="number"
                [min]="store.proMinWithdrawal()"
                step="1"
                formControlName="amount"
                (keydown)="blockInvalidKeys($event)"
                placeholder="Ej. 50.00"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-base font-bold font-mono-tabular focus:outline-none focus:border-orange-500"
              />

              @if (store.proWalletBalance() >= store.proMinWithdrawal()) {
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
              [disabled]="store.proWalletBalance() < store.proMinWithdrawal()"
              class="w-full min-h-[44px] px-5 sh-btn-primary text-xs inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <app-icon name="wallet" [size]="15" />
              <span>Solicitar retiro</span>
            </button>
          </form>
        </div>

        <!-- Right column: Withdrawals status + Transactions table -->
        <div class="lg:col-span-7 space-y-5">
          @if (store.proWithdrawals().length > 0) {
            <div class="sh-card overflow-hidden">
              <div class="px-5 py-3.5 border-b border-zinc-200">
                <h2 class="text-sm font-bold text-zinc-900">
                  Solicitudes de retiro ({{ store.proWithdrawals().length }})
                </h2>
              </div>
              <div class="divide-y divide-zinc-100">
                @for (w of store.proWithdrawals(); track w.id) {
                  <div class="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p class="font-bold text-zinc-900 font-mono-tabular">
                        #{{ w.id }} · S/ {{ w.monto.toFixed(2) }}
                        @if (w.banco) {
                          <span class="font-normal text-zinc-600">
                            → {{ w.banco }} {{ w.cuentaEnmascarada }}
                          </span>
                        }
                      </p>
                      <p class="text-[11px] text-zinc-500">
                        {{ w.fechaSolicitud.slice(0, 16).replace('T', ' ') }}
                        @if (w.numeroOperacion) {
                          · Op. {{ w.numeroOperacion }}
                        }
                        @if (w.notaAdmin) {
                          · {{ w.notaAdmin }}
                        }
                      </p>
                    </div>
                    <span
                      class="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase border"
                      [class.bg-amber-50]="w.estado === 'PENDIENTE'"
                      [class.text-amber-800]="w.estado === 'PENDIENTE'"
                      [class.border-amber-200]="w.estado === 'PENDIENTE'"
                      [class.bg-sky-50]="w.estado === 'APROBADO'"
                      [class.text-sky-800]="w.estado === 'APROBADO'"
                      [class.border-sky-200]="w.estado === 'APROBADO'"
                      [class.bg-emerald-50]="w.estado === 'PAGADO'"
                      [class.text-emerald-800]="w.estado === 'PAGADO'"
                      [class.border-emerald-200]="w.estado === 'PAGADO'"
                      [class.bg-rose-50]="w.estado === 'RECHAZADO'"
                      [class.text-rose-800]="w.estado === 'RECHAZADO'"
                      [class.border-rose-200]="w.estado === 'RECHAZADO'"
                    >
                      {{ w.estado }}
                    </span>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Comprobantes y facturas de comisión por servicio pagado -->
          @if (paidContracts().length > 0) {
            <div class="sh-card overflow-hidden">
              <div class="px-5 py-3.5 border-b border-zinc-200">
                <h2 class="text-sm font-bold text-zinc-900">
                  Comprobantes y facturas de comisión ({{ paidContracts().length }})
                </h2>
                <p class="text-[11px] text-zinc-500">
                  Descarga el comprobante interno del servicio o la factura de comisión emitida por ServiceHub.
                </p>
              </div>
              <div class="divide-y divide-zinc-100">
                @for (c of paidContracts(); track c.id) {
                  <div class="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p class="font-bold text-zinc-900">
                        {{ c.code }} · {{ c.title }}
                      </p>
                      <p class="text-[11px] text-zinc-500">
                        Cliente: {{ c.clientName }} · S/ {{ c.agreedAmount.toFixed(2) }}
                      </p>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        (click)="downloadServicePdf(c.id, c.code)"
                        class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                      >
                        Comprobante PDF
                      </button>
                      <button
                        type="button"
                        (click)="downloadCommissionPdf(c.id, c.code)"
                        class="px-2.5 py-1.5 rounded-lg border border-orange-200 bg-orange-50 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
                      >
                        Factura comisión PDF
                      </button>
                    </div>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Transactions table -->
          <div class="sh-card overflow-hidden">
            <div class="px-5 py-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="text-sm font-bold text-zinc-900">Movimientos de billetera</h2>
                <p class="text-[11px] text-zinc-500">{{ filteredTransactions().length }} registro(s)</p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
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
                              [class.bg-sky-50]="tx.type === 'retiro_pendiente'"
                              [class.text-sky-700]="tx.type === 'retiro_pendiente'"
                              [class.bg-emerald-50]="tx.type === 'reverso_retiro'"
                              [class.text-emerald-700]="tx.type === 'reverso_retiro'"
                              [class.bg-zinc-100]="tx.type === 'retiro'"
                              [class.text-zinc-700]="tx.type === 'retiro'"
                            >
                              {{ labelForType(tx.type) }}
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
      </div>
    </section>
  `,
})
export class ProWallet implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);

  readonly paidContracts = computed(() =>
    this.store
      .proContracts()
      .filter((c) => ['pagada', 'calificada'].includes(c.status) || !!c.receiptNumber),
  );

  downloadServicePdf(contractId: string, code: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const id = Number(contractId);
    if (!Number.isFinite(id) || id <= 0) return;
    this.api.downloadServiceReceiptPdf(id).subscribe({
      next: (blob) => this.triggerBlobDownload(blob, `comprobante_${code}.pdf`),
      error: () => this.store.pushToast('error', 'No se pudo descargar el comprobante PDF.'),
    });
  }

  downloadCommissionPdf(contractId: string, code: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const id = Number(contractId);
    if (!Number.isFinite(id) || id <= 0) return;
    this.api.downloadCommissionInvoicePdf(id).subscribe({
      next: (blob) => this.triggerBlobDownload(blob, `factura_comision_${code}.pdf`),
      error: () => this.store.pushToast('error', 'No se pudo descargar la factura de comisión PDF.'),
    });
  }

  private triggerBlobDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  readonly txFilter = signal<TxFilter>('todos');
  readonly formError = signal('');
  readonly accountError = signal('');
  readonly showAddAccount = signal(false);
  readonly selectedAccountId = signal<number | null>(null);

  readonly banks = ['BCP', 'Interbank', 'BBVA', 'Scotiabank', 'Banco de la Nación', 'BanBif', 'Yape / Plin'];

  readonly filterTabs: { key: TxFilter; label: string }[] = [
    { key: 'todos', label: 'Todos' },
    { key: 'ingreso', label: 'Ingresos' },
    { key: 'retiro', label: 'Retiros' },
    { key: 'pendiente', label: 'En curso' },
  ];

  readonly myTransactions = computed(() => {
    const proId = this.store.activePro()?.id ?? this.store.activeProId();
    return this.store.walletTransactions().filter((w) => w.proId === proId);
  });

  readonly filteredTransactions = computed(() => {
    const f = this.txFilter();
    const list = this.myTransactions();
    if (f === 'todos') return list;
    if (f === 'pendiente') return list.filter((t) => t.status === 'pendiente' || t.type === 'retiro_pendiente');
    if (f === 'retiro') return list.filter((t) => t.type === 'retiro' || t.type === 'retiro_pendiente' || t.type === 'reverso_retiro');
    return list.filter((t) => t.type === f);
  });

  readonly totalGross = computed(() =>
    this.myTransactions()
      .filter((t) => t.type === 'ingreso')
      .reduce((acc, t) => acc + t.grossAmount, 0),
  );

  readonly totalCommission = computed(() =>
    this.myTransactions().reduce((acc, t) => acc + (t.commissionAmount || 0), 0),
  );

  readonly withdrawForm = this.fb.nonNullable.group({
    amount: [null as number | null, [Validators.required, Validators.min(1)]],
  });

  readonly accountForm = this.fb.nonNullable.group({
    banco: ['BCP', Validators.required],
    tipoCuenta: ['CCI', Validators.required],
    numeroCuenta: ['', [Validators.required, Validators.minLength(9)]],
    titular: ['', Validators.required],
    documentoTitular: ['', Validators.required],
  });

  ngOnInit(): void {
    this.store.syncOwnProFromBackend();
    this.store.syncWalletFromBackend();
  }

  toggleAddAccount(): void {
    this.accountError.set('');
    const next = !this.showAddAccount();
    this.showAddAccount.set(next);
    if (next) {
      const pro = this.store.activePro();
      if (pro) {
        this.accountForm.patchValue({
          titular: pro.name,
          documentoTitular: pro.dni ?? '',
        });
      }
    }
  }

  selectBankAccount(id: number): void {
    this.selectedAccountId.set(id);
    this.formError.set('');
  }

  saveBankAccount(): void {
    this.accountError.set('');
    if (this.accountForm.invalid) {
      this.accountError.set('Completa todos los campos de la cuenta bancaria.');
      return;
    }
    const v = this.accountForm.getRawValue();
    this.store.registerBankAccount(v, (ok, err) => {
      if (ok) {
        this.showAddAccount.set(false);
        this.accountForm.controls.numeroCuenta.setValue('');
      } else {
        this.accountError.set(err || 'No se pudo registrar la cuenta.');
      }
    });
  }

  setAmountFraction(fraction: number): void {
    const balance = this.store.proWalletBalance();
    const min = this.store.proMinWithdrawal();
    const val = Math.floor(balance * fraction * 100) / 100;
    this.withdrawForm.controls.amount.setValue(Math.max(min, val));
    this.formError.set('');
  }

  blockInvalidKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  withdraw(): void {
    this.formError.set('');
    const amount = Number(this.withdrawForm.controls.amount.value);
    const balance = this.store.proWalletBalance();
    const min = this.store.proMinWithdrawal();

    if (!Number.isFinite(amount) || amount < min) {
      this.formError.set(`Ingresa un monto mínimo de S/ ${min.toFixed(2)}.`);
      return;
    }
    if (amount > balance) {
      this.formError.set(`El monto supera tu saldo disponible (S/ ${balance.toFixed(2)}).`);
      return;
    }

    const accounts = this.store.proBankAccounts();
    const chosenId = this.selectedAccountId() ?? accounts[0]?.id;
    if (!chosenId) {
      this.formError.set('Registra y selecciona una cuenta bancaria verificada antes de retirar.');
      this.showAddAccount.set(true);
      return;
    }

    const chosen = accounts.find((a) => a.id === chosenId);
    const alias = chosen ? `${chosen.banco} ${chosen.cuentaEnmascarada}` : undefined;
    this.store.withdrawFromWallet(amount, alias, chosenId);
    this.withdrawForm.controls.amount.setValue(null);
  }

  labelForType(type: string): string {
    switch (type) {
      case 'ingreso':
        return 'Ingreso';
      case 'retiro_pendiente':
        return 'En retiro';
      case 'reverso_retiro':
        return 'Devolución';
      default:
        return 'Retiro';
    }
  }

  exportMovementsCsv(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const rows = [
      ['fecha', 'tipo', 'descripcion', 'bruto_pen', 'comision_pen', 'neto_pen', 'estado'].join(','),
      ...this.filteredTransactions().map((t) =>
        [
          t.date,
          t.type,
          `"${(t.description || '').replace(/"/g, '""')}"`,
          t.grossAmount.toFixed(2),
          t.commissionAmount.toFixed(2),
          t.netAmount.toFixed(2),
          t.status,
        ].join(','),
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `billetera_servicehub_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
