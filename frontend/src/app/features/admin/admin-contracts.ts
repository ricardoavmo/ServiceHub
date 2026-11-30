import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { ServiceContract } from '../../core/models/servicehub.models';
import { ApiService } from '../../core/services/api.service';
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

        <div class="flex flex-wrap items-center gap-2 self-start">
          <input
            type="search"
            aria-label="Buscar contrato por código, cliente o distrito"
            [value]="searchQuery()"
            (input)="searchQuery.set($any($event.target).value); currentPage.set(0)"
            placeholder="Buscar código, cliente, distrito..."
            class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
          />
          <select
            aria-label="Filtrar contratos por estado"
            [value]="filterStatus()"
            (change)="filterStatus.set($any($event.target).value); currentPage.set(0)"
            class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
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
          <button
            type="button"
            (click)="exportContracts('excel')"
            class="min-h-[40px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 cursor-pointer"
          >
            Excel
          </button>
          <button
            type="button"
            (click)="exportContracts('pdf')"
            class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 cursor-pointer"
          >
            PDF
          </button>
        </div>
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
                @for (c of pagedContracts(); track c.id) {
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
          <div class="px-4 py-3 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="text-zinc-600">
              Página <strong class="font-mono-tabular text-zinc-900">{{ currentPage() + 1 }}</strong> de
              <strong class="font-mono-tabular text-zinc-900">{{ totalPages() }}</strong>
              ({{ filtered().length }} contratos)
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                [disabled]="currentPage() === 0"
                (click)="prevPage()"
                class="min-h-[34px] px-3 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 disabled:opacity-45 cursor-pointer"
              >
                Anterior
              </button>
              <button
                type="button"
                [disabled]="currentPage() + 1 >= totalPages()"
                (click)="nextPage()"
                class="min-h-[34px] px-3 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 disabled:opacity-45 cursor-pointer"
              >
                Siguiente
              </button>
            </div>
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
  private readonly api = inject(ApiService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly filterStatus = signal<string>('todos');
  readonly searchQuery = signal('');
  readonly currentPage = signal(0);
  readonly pageSize = signal(8);
  readonly selected = signal<ServiceContract | null>(null);

  readonly filtered = computed(() => {
    const f = this.filterStatus();
    const q = this.searchQuery().trim().toLowerCase();
    return this.store.contracts().filter((c) => {
      if (f !== 'todos' && c.status !== f) return false;
      if (q) {
        return (
          c.code.toLowerCase().includes(q) ||
          c.clientName.toLowerCase().includes(q) ||
          c.proName.toLowerCase().includes(q) ||
          c.district.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q)
        );
      }
      return true;
    });
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filtered().length / this.pageSize())),
  );

  readonly pagedContracts = computed(() => {
    const p = Math.min(this.currentPage(), this.totalPages() - 1);
    const start = Math.max(0, p) * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  prevPage(): void {
    this.currentPage.update((p) => Math.max(0, p - 1));
  }

  nextPage(): void {
    this.currentPage.update((p) => Math.min(this.totalPages() - 1, p + 1));
  }

  exportContracts(fmt: 'excel' | 'pdf'): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const obs = fmt === 'excel' ? this.api.downloadAdminReportExcel('contratos') : this.api.downloadAdminReportPdf('contratos');
    obs.subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `contratos_servicehub.${fmt === 'excel' ? 'xlsx' : 'pdf'}`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.store.pushToast('error', 'No se pudo exportar contratos.'),
    });
  }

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
