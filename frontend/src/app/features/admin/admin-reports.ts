import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  inject,
  signal,
} from '@angular/core';
import { ApiService, BackendWithdrawalRequest } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-admin-reports',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Finanzas, retiros, reportes y disputas</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Gestiona solicitudes de retiro de técnicos, reportes mensuales de facturación, denuncias y disputas económicas.
        </p>
      </div>

      <!-- Reporte mensual de facturación y comisiones -->
      <div class="sh-card p-5 flex flex-wrap items-center justify-between gap-4 bg-orange-50/40 border-orange-200">
        <div>
          <h2 class="text-base font-bold text-zinc-900">Reporte mensual de facturación y comisiones</h2>
          <p class="text-xs text-zinc-600 mt-0.5">
            Exporta el consolidado mensual de servicios pagados, comisiones ServiceHub, base imponible, IGV (18%) y neto técnico.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select
            [value]="reportMonth()"
            (change)="setReportMonth($event)"
            class="min-h-[38px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold"
          >
            @for (m of months; track m.value) {
              <option [value]="m.value">{{ m.label }}</option>
            }
          </select>
          <input
            type="number"
            [value]="reportYear()"
            (input)="setReportYear($event)"
            min="2024"
            max="2035"
            class="w-24 min-h-[38px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular font-semibold"
          />
          <button
            type="button"
            (click)="downloadMonthlyReport()"
            class="min-h-[38px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <app-icon name="file-text" [size]="14" />
            <span>Descargar reporte CSV</span>
          </button>
        </div>
      </div>

      <!-- Retiros de billetera de técnicos -->
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-bold text-zinc-900">
              Retiros de técnicos ({{ withdrawals().length }})
            </h2>
            <p class="text-xs text-zinc-500">
              Aprueba, rechaza (devuelve el saldo reservado) o marca como pagado con N° de operación.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            @for (st of withdrawalStatuses; track st) {
              <button
                type="button"
                (click)="filterWithdrawals(st)"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                [class.bg-zinc-900]="withdrawalFilter() === st"
                [class.text-white]="withdrawalFilter() === st"
                [class.border-zinc-900]="withdrawalFilter() === st"
                [class.bg-white]="withdrawalFilter() !== st"
                [class.text-zinc-600]="withdrawalFilter() !== st"
                [class.border-zinc-200]="withdrawalFilter() !== st"
              >
                {{ st }}
              </button>
            }
            <button
              type="button"
              (click)="exportWithdrawalsCsv()"
              class="min-h-[34px] px-3.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <app-icon name="file-text" [size]="13" />
              <span>Exportar lote CSV</span>
            </button>
          </div>
        </div>

        @if (withdrawals().length === 0) {
          <div class="sh-card p-6 text-center text-xs text-zinc-500">
            No hay solicitudes de retiro para el filtro "{{ withdrawalFilter() }}".
          </div>
        } @else {
          <div class="space-y-3">
            @for (w of withdrawals(); track w.id) {
              <article class="sh-card p-5 space-y-3">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p class="text-xs font-semibold text-zinc-500">
                      Retiro #{{ w.id }} · {{ w.fechaSolicitud.slice(0, 16).replace('T', ' ') }}
                    </p>
                    <h3 class="text-base font-bold text-zinc-900 mt-0.5">
                      {{ w.tecnicoNombre }} (DNI {{ w.tecnicoDni }})
                    </h3>
                    <p class="text-xs text-zinc-600 mt-0.5">
                      Destino: {{ w.banco || 'Cuenta' }} {{ w.tipoCuenta || '' }} {{ w.cuentaEnmascarada || '' }}
                      @if (w.titular) {
                        · Titular: {{ w.titular }}
                      }
                    </p>
                  </div>
                  <div class="text-right">
                    <p class="font-mono-tabular text-lg font-extrabold text-orange-700">
                      S/ {{ w.monto.toFixed(2) }}
                    </p>
                    <span
                      class="inline-block mt-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold"
                      [class.bg-amber-50]="w.estado === 'PENDIENTE'"
                      [class.border-amber-200]="w.estado === 'PENDIENTE'"
                      [class.text-amber-800]="w.estado === 'PENDIENTE'"
                      [class.bg-sky-50]="w.estado === 'APROBADO'"
                      [class.border-sky-200]="w.estado === 'APROBADO'"
                      [class.text-sky-800]="w.estado === 'APROBADO'"
                      [class.bg-emerald-50]="w.estado === 'PAGADO'"
                      [class.border-emerald-200]="w.estado === 'PAGADO'"
                      [class.text-emerald-800]="w.estado === 'PAGADO'"
                      [class.bg-rose-50]="w.estado === 'RECHAZADO'"
                      [class.border-rose-200]="w.estado === 'RECHAZADO'"
                      [class.text-rose-800]="w.estado === 'RECHAZADO'"
                    >
                      {{ w.estado }}
                    </span>
                  </div>
                </div>

                @if (w.estado === 'PENDIENTE' || w.estado === 'APROBADO') {
                  <div class="pt-3 border-t border-zinc-100 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      [value]="getWithdrawalNote(w.id)"
                      (input)="setWithdrawalNote(w.id, $event)"
                      placeholder="Nota administrativa (opcional)"
                      class="md:col-span-4 min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs"
                    />
                    <input
                      type="text"
                      [value]="getOperationNumber(w.id)"
                      (input)="setOperationNumber(w.id, $event)"
                      placeholder="N° operación bancaria (para marcar pagado)"
                      class="md:col-span-4 min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs font-mono-tabular"
                    />
                    <div class="md:col-span-4 flex flex-wrap gap-1.5 justify-end">
                      @if (w.estado === 'PENDIENTE') {
                        <button
                          type="button"
                          (click)="approveWithdrawal(w.id)"
                          class="min-h-[38px] px-3 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 cursor-pointer"
                        >
                          Aprobar
                        </button>
                      }
                      <button
                        type="button"
                        (click)="payWithdrawal(w.id)"
                        class="min-h-[38px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        Marcar pagado
                      </button>
                      <button
                        type="button"
                        (click)="rejectWithdrawal(w.id)"
                        class="min-h-[38px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                } @else {
                  <p class="text-xs text-zinc-600 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
                    @if (w.numeroOperacion) {
                      N° Operación: <span class="font-mono-tabular font-bold">{{ w.numeroOperacion }}</span> ·
                    }
                    {{ w.notaAdmin || 'Resuelto por administración' }}
                  </p>
                }
              </article>
            }
          </div>
        }
      </div>

      <!-- Reports & Vetoes -->
      <div class="space-y-4">
        <h2 class="text-lg font-bold text-zinc-900">
          Denuncias y solicitudes de veto ({{ store.reports().length }})
        </h2>

        @for (rep of store.reports(); track rep.id) {
          <article class="sh-card p-5 space-y-3">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="text-xs font-semibold text-orange-700">
                  Reporta ({{ rep.reporterRole }}): {{ rep.reporterName }} → Contra ({{ rep.reportedRole }}): {{ rep.reportedName }}
                </p>
                <h3 class="text-base font-bold text-zinc-900 mt-0.5">{{ rep.reason }}</h3>
              </div>
              <span
                class="px-2.5 py-1 rounded-md border text-xs font-semibold capitalize"
                [class.bg-orange-50]="rep.status === 'pendiente'"
                [class.border-orange-200]="rep.status === 'pendiente'"
                [class.text-orange-800]="rep.status === 'pendiente'"
                [class.bg-rose-50]="rep.status === 'sancionado'"
                [class.border-rose-200]="rep.status === 'sancionado'"
                [class.text-rose-800]="rep.status === 'sancionado'"
                [class.bg-zinc-100]="rep.status !== 'pendiente' && rep.status !== 'sancionado'"
                [class.border-zinc-200]="rep.status !== 'pendiente' && rep.status !== 'sancionado'"
              >
                {{ rep.status }}
              </span>
            </div>

            <p class="text-sm text-zinc-700">{{ rep.description }}</p>

            <div class="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
              <app-icon name="file-text" [size]="14" customClass="text-zinc-500" />
              <span>Pruebas adjuntas: {{ rep.evidenceFiles.join(' · ') }}</span>
              <span>· {{ rep.createdAt }}</span>
            </div>

            @if (rep.status === 'pendiente') {
              <div class="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  [value]="getResolutionNote(rep.id)"
                  (input)="setResolutionNote(rep.id, $event)"
                  placeholder="Nota de resolución administrativa"
                  class="flex-1 min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs"
                />
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    (click)="store.resolveReport(rep.id, 'sancionado', resolutionNotes()[rep.id] || 'Cuenta vetada por conducta verificada')"
                    class="min-h-[40px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 inline-flex items-center gap-1.5"
                  >
                    <app-icon name="ban" [size]="14" />
                    <span>Vetar / Bloquear cuenta</span>
                  </button>
                  <button
                    type="button"
                    (click)="store.resolveReport(rep.id, 'advertido', resolutionNotes()[rep.id] || 'Advertencia formal registrada')"
                    class="min-h-[40px] px-3.5 rounded-xl border border-orange-300 bg-orange-50 text-orange-800 text-xs font-semibold"
                  >
                    Advertir
                  </button>
                  <button
                    type="button"
                    (click)="store.resolveReport(rep.id, 'descartado', resolutionNotes()[rep.id] || 'Evidencia insuficiente')"
                    class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-semibold"
                  >
                    Descartar
                  </button>
                </div>
              </div>
            } @else if (rep.adminResolutionNote) {
              <p class="text-xs text-zinc-600 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
                Resolución: {{ rep.adminResolutionNote }}
              </p>
            }
          </article>
        }
      </div>

      <!-- Disputes & Refunds -->
      <div class="space-y-4">
        <h2 class="text-lg font-bold text-zinc-900">
          Disputas y reembolsos ({{ store.disputes().length }})
        </h2>

        @for (d of store.disputes(); track d.id) {
          <article class="sh-card p-5 space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ d.contractCode }}</span>
                <h3 class="text-base font-bold text-zinc-900">{{ d.reason }}</h3>
              </div>
              <span class="font-mono-tabular text-base font-extrabold text-orange-700">
                En disputa: S/ {{ d.amountInDispute }}
              </span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <p class="font-bold text-zinc-800">Versión cliente ({{ d.clientName }})</p>
                <p class="text-zinc-600 mt-1">{{ d.clientStatement }}</p>
              </div>
              <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                <p class="font-bold text-zinc-800">Versión profesional ({{ d.proName }})</p>
                <p class="text-zinc-600 mt-1">{{ d.proStatement }}</p>
              </div>
            </div>

            @if (d.status === 'abierta') {
              <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  (click)="store.resolveDispute(d.id, 'resuelta_reembolso', 100, 'Reembolso 100% al cliente')"
                  class="min-h-[40px] px-3.5 rounded-xl bg-orange-700 text-white text-xs font-semibold"
                >
                  Reembolsar 100% al cliente
                </button>
                <button
                  type="button"
                  (click)="store.resolveDispute(d.id, 'resuelta_tecnico', 0, 'Pago liberado al técnico según evidencia')"
                  class="min-h-[40px] px-3.5 sh-btn-primary text-xs"
                >
                  Liberar pago al técnico
                </button>
                <button
                  type="button"
                  (click)="store.resolveDispute(d.id, 'cerrada', 50, 'Acuerdo parcial 50/50')"
                  class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700"
                >
                  Acuerdo parcial 50%
                </button>
              </div>
            } @else {
              <p class="text-xs font-semibold text-orange-700">
                Caso cerrado ({{ d.status }}) · {{ d.resolutionNote }}
              </p>
            }
          </article>
        }
      </div>
    </section>
  `,
})
export class AdminReports implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly resolutionNotes = signal<Record<string, string>>({});
  readonly withdrawals = signal<BackendWithdrawalRequest[]>([]);
  readonly withdrawalFilter = signal<string>('PENDIENTE');
  readonly withdrawalStatuses = ['PENDIENTE', 'APROBADO', 'PAGADO', 'RECHAZADO', 'TODOS'];
  readonly withdrawalNotes = signal<Record<number, string>>({});
  readonly operationNumbers = signal<Record<number, string>>({});
  readonly reportYear = signal<number>(new Date().getFullYear());
  readonly reportMonth = signal<number>(new Date().getMonth() + 1);
  readonly months = [
    { value: 1, label: 'Enero' },
    { value: 2, label: 'Febrero' },
    { value: 3, label: 'Marzo' },
    { value: 4, label: 'Abril' },
    { value: 5, label: 'Mayo' },
    { value: 6, label: 'Junio' },
    { value: 7, label: 'Julio' },
    { value: 8, label: 'Agosto' },
    { value: 9, label: 'Septiembre' },
    { value: 10, label: 'Octubre' },
    { value: 11, label: 'Noviembre' },
    { value: 12, label: 'Diciembre' },
  ];

  setReportMonth(event: Event): void {
    const val = Number((event.target as HTMLSelectElement).value);
    if (val >= 1 && val <= 12) this.reportMonth.set(val);
  }

  setReportYear(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (val >= 2020 && val <= 2099) this.reportYear.set(val);
  }

  downloadMonthlyReport(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const y = this.reportYear();
    const m = this.reportMonth();
    this.api.downloadMonthlyBillingReportCsv(y, m).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reporte_facturacion_${y}_${String(m).padStart(2, '0')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.store.pushToast('error', 'No se pudo descargar el reporte mensual.'),
    });
  }

  ngOnInit(): void {
    this.loadWithdrawals();
  }

  loadWithdrawals(): void {
    this.api.getAdminWithdrawals(this.withdrawalFilter()).subscribe({
      next: (list) => this.withdrawals.set(list),
      error: () => {},
    });
  }

  filterWithdrawals(status: string): void {
    this.withdrawalFilter.set(status);
    this.loadWithdrawals();
  }

  getWithdrawalNote(id: number): string {
    return this.withdrawalNotes()[id] ?? '';
  }

  setWithdrawalNote(id: number, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.withdrawalNotes.update((m) => ({ ...m, [id]: val }));
  }

  getOperationNumber(id: number): string {
    return this.operationNumbers()[id] ?? '';
  }

  setOperationNumber(id: number, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.operationNumbers.update((m) => ({ ...m, [id]: val }));
  }

  approveWithdrawal(id: number): void {
    this.api.approveWithdrawal(id, this.getWithdrawalNote(id)).subscribe({
      next: () => {
        this.store.pushToast('success', `Retiro #${id} aprobado.`);
        this.loadWithdrawals();
      },
      error: (err) => this.store.pushToast('error', err?.error?.message || 'No se pudo aprobar el retiro.'),
    });
  }

  rejectWithdrawal(id: number): void {
    this.api.rejectWithdrawal(id, this.getWithdrawalNote(id)).subscribe({
      next: () => {
        this.store.pushToast('info', `Retiro #${id} rechazado y saldo devuelto al técnico.`);
        this.loadWithdrawals();
      },
      error: (err) => this.store.pushToast('error', err?.error?.message || 'No se pudo rechazar el retiro.'),
    });
  }

  payWithdrawal(id: number): void {
    const op = this.getOperationNumber(id).trim();
    if (!op) {
      this.store.pushToast('error', 'Ingresa el número de operación bancaria para marcar como pagado.');
      return;
    }
    this.api.payWithdrawal(id, op, this.getWithdrawalNote(id)).subscribe({
      next: () => {
        this.store.pushToast('success', `Retiro #${id} marcado como pagado (Op. ${op}).`);
        this.loadWithdrawals();
      },
      error: (err) => this.store.pushToast('error', err?.error?.message || 'No se pudo marcar como pagado.'),
    });
  }

  exportWithdrawalsCsv(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const estado = this.withdrawalFilter() === 'TODOS' ? 'APROBADO' : this.withdrawalFilter();
    this.api.exportWithdrawalsCsv(estado).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lote_retiros_${estado.toLowerCase()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.store.pushToast('error', 'No se pudo exportar el lote CSV.'),
    });
  }

  getResolutionNote(id: string): string {
    return this.resolutionNotes()[id] ?? '';
  }

  setResolutionNote(id: string, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.resolutionNotes.update((m) => ({ ...m, [id]: val }));
  }
}
