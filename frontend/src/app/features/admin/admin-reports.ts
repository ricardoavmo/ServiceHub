import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-admin-reports',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Reportes, vetos y disputas</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Evalúa denuncias con pruebas adjuntas y media en disputas económicas entre clientes y técnicos.
        </p>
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
export class AdminReports {
  readonly store = inject(ServiceHubStore);
  readonly resolutionNotes = signal<Record<string, string>>({});

  getResolutionNote(id: string): string {
    return this.resolutionNotes()[id] ?? '';
  }

  setResolutionNote(id: string, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.resolutionNotes.update((m) => ({ ...m, [id]: val }));
  }
}
