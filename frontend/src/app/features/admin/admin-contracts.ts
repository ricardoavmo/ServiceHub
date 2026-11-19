import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ServiceContract } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { ContractDetailSummary } from '../../shared/contract-detail-summary/contract-detail-summary';

@Component({
  selector: 'app-admin-contracts',
  imports: [StatusBadge, ContractDetailSummary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-zinc-900">Registro maestro de contratos</h1>
          <p class="text-sm text-zinc-600 mt-1">
            Supervisa estados, montos, fechas y línea de tiempo completa de cada orden.
          </p>
        </div>

        <select
          aria-label="Filtrar contratos por estado"
          [value]="filterStatus()"
          (change)="filterStatus.set($any($event.target).value)"
          class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium self-start"
        >
          <option value="todos">Todos los estados ({{ store.contracts().length }})</option>
          <option value="enviada">Enviada</option>
          <option value="negociacion">Negociación</option>
          <option value="aceptada">Aceptada</option>
          <option value="en_camino">En camino</option>
          <option value="en_ejecucion">En ejecución</option>
          <option value="completada">Completada</option>
          <option value="pagada">Pagada</option>
          <option value="calificada">Calificada</option>
          <option value="en_disputa">En disputa</option>
          <option value="cancelada">Cancelada</option>
        </select>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div class="lg:col-span-8 sh-card overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                <tr>
                  <th class="px-4 py-3 font-semibold">Código</th>
                  <th class="px-4 py-3 font-semibold">Cliente / Técnico</th>
                  <th class="px-4 py-3 font-semibold">Fecha</th>
                  <th class="px-4 py-3 font-semibold">Estado</th>
                  <th class="px-4 py-3 font-semibold text-right">Monto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-zinc-100">
                @for (c of filtered(); track c.id) {
                  <tr
                    (click)="selected.set(c)"
                    class="cursor-pointer hover:bg-orange-50/40 transition-colors"
                    [class.bg-orange-50]="isSelected(c.id)"
                  >
                    <td class="px-4 py-3 font-mono-tabular font-bold text-zinc-900">{{ c.code }}</td>
                    <td class="px-4 py-3">
                      <p class="font-semibold text-zinc-900">{{ c.clientName }}</p>
                      <p class="text-zinc-500">{{ c.proName }} · {{ c.proSpecialty }}</p>
                    </td>
                    <td class="px-4 py-3 font-mono-tabular text-zinc-600">{{ c.scheduledDate }}</td>
                    <td class="px-4 py-3"><app-status-badge [status]="c.status" /></td>
                    <td class="px-4 py-3 font-mono-tabular font-bold text-right text-zinc-900">
                      S/ {{ totalWithExtras(c).toFixed(2) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <aside class="lg:col-span-4 sh-card p-5 space-y-4">
          @if (selectedContract(); as c) {
            <div>
              <span class="font-mono-tabular text-xs font-semibold text-orange-700">{{ c.code }}</span>
              <h2 class="text-base font-bold text-zinc-900 mt-0.5">{{ c.title }}</h2>
              <p class="text-xs text-zinc-600 mt-1">{{ c.district }} · {{ c.address }}</p>
            </div>

            <app-contract-detail-summary [contract]="c" [showBreakdownAlways]="true" />

            <div class="pt-3 border-t border-zinc-100 space-y-3">
              <p class="text-xs font-bold text-zinc-800">Línea de tiempo del contrato</p>
              <ol class="space-y-2.5">
                @for (ev of c.timeline; track ev.id) {
                  <li class="text-xs border-l-2 border-orange-300 pl-3 py-0.5">
                    <p class="font-semibold text-zinc-900">{{ ev.label }}</p>
                    <p class="text-zinc-500">{{ ev.actor }} · {{ ev.timestamp }}</p>
                    @if (ev.note) {
                      <p class="text-zinc-600 italic mt-0.5">"{{ ev.note }}"</p>
                    }
                  </li>
                }
              </ol>
            </div>
          }
        </aside>
      </div>
    </section>
  `,
})
export class AdminContracts {
  readonly store = inject(ServiceHubStore);
  readonly filterStatus = signal<string>('todos');
  readonly selected = signal<ServiceContract | null>(null);

  readonly filtered = computed(() => {
    const f = this.filterStatus();
    if (f === 'todos') return this.store.contracts();
    return this.store.contracts().filter((c) => c.status === f);
  });

  readonly selectedContract = computed(() => this.selected() ?? this.filtered()[0] ?? null);
  private lastLoadedId = '';

  constructor() {
    effect(() => {
      const c = this.selectedContract();
      if (c && c.id !== this.lastLoadedId) {
        this.lastLoadedId = c.id;
        this.store.loadContractDetail(c.id);
      }
    });
  }

  totalWithExtras(c: ServiceContract): number {
    const matSum = c.materials.reduce((acc, m) => acc + (Number(m.cost) || 0), 0);
    return Math.round((c.agreedAmount + Math.max(c.extraAdjustmentAmount || 0, matSum)) * 100) / 100;
  }

  isSelected(id: string): boolean {
    return this.selectedContract()?.id === id;
  }
}
