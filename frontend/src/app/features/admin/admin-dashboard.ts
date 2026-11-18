import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './admin-dashboard.scss',
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p class="text-xs font-semibold text-fuchsia-700">Panel de Control Administrativo</p>
          <h1 class="text-2xl font-bold text-zinc-900 mt-0.5">Resumen operativo de ServiceHub</h1>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <a
            routerLink="/admin/validacion"
            class="min-h-[40px] px-3.5 rounded-xl bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <app-icon name="shield-check" [size]="15" />
            <span>Validación ({{ store.adminStats().pendingPros }})</span>
          </a>
          <a
            routerLink="/admin/reportes"
            class="min-h-[40px] px-3.5 rounded-xl border border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <app-icon name="shield-alert" [size]="15" />
            <span>Reportes ({{ store.adminStats().pendingReports }}) · Disputas ({{ store.adminStats().openDisputes }})</span>
          </a>
        </div>
      </div>

      <!-- KPI Grid -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div class="sh-card p-4">
          <p class="text-xs text-zinc-500">Clientes / Profesionales</p>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-1">
            {{ store.adminStats().totalClients }} / {{ store.adminStats().totalPros }}
          </p>
          <p class="text-[11px] text-emerald-700 font-medium mt-1">
            {{ store.adminStats().activeTodayPros }} técnicos activos hoy
          </p>
        </div>

        <div class="sh-card p-4">
          <p class="text-xs text-zinc-500">Contratos completados</p>
          <p class="text-2xl font-extrabold font-mono-tabular text-orange-600 mt-1">
            {{ store.adminStats().completedContracts }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">
            De {{ store.adminStats().totalContracts }} contratos totales
          </p>
        </div>

        <div class="sh-card p-4">
          <p class="text-xs text-zinc-500">Ingresos y comisiones ({{ store.config().commissionPercent }}%)</p>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-1">
            S/ {{ store.adminStats().grossRevenue.toFixed(0) }}
          </p>
          <p class="text-[11px] text-fuchsia-700 font-semibold font-mono-tabular mt-1">
            Comisión neta: S/ {{ store.adminStats().totalCommissions.toFixed(2) }}
          </p>
        </div>

        <div class="sh-card p-4">
          <p class="text-xs text-zinc-500">Calificación plataforma</p>
          <p class="text-2xl font-extrabold font-mono-tabular text-fuchsia-700 mt-1 flex items-center gap-1.5">
            <app-icon name="star-fill" [size]="20" />
            {{ store.adminStats().avgPlatformRating.toFixed(1) }}
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">Promedio ponderado verificado</p>
        </div>
      </div>

      <!-- Charts row -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Weekly / Monthly Chart -->
        <div class="lg:col-span-7 sh-card p-5 space-y-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h2 class="text-base font-bold text-zinc-900">Actividad de contratos e ingresos</h2>
              <p class="text-xs text-zinc-500">Volumen operativo por periodo</p>
            </div>
            <div class="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg text-xs font-semibold">
              <button
                type="button"
                (click)="period.set('semanal')"
                class="px-3 py-1 rounded-md transition-colors"
                [class.bg-white]="period() === 'semanal'"
                [class.text-zinc-900]="period() === 'semanal'"
                [class.text-zinc-500]="period() !== 'semanal'"
              >
                Semanal
              </button>
              <button
                type="button"
                (click)="period.set('mensual')"
                class="px-3 py-1 rounded-md transition-colors"
                [class.bg-white]="period() === 'mensual'"
                [class.text-zinc-900]="period() === 'mensual'"
                [class.text-zinc-500]="period() !== 'mensual'"
              >
                Mensual
              </button>
            </div>
          </div>

          <div class="h-56 flex items-end justify-between gap-3 pt-6 px-2 border-b border-zinc-200">
            @for (bar of chartSeries(); track bar.label) {
              <div class="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <span class="font-mono-tabular text-[11px] font-semibold text-zinc-700">
                  {{ bar.value }}
                </span>
                <div
                  class="w-full max-w-[44px] rounded-t-lg chart-bar"
                  [style.height.%]="bar.percent"
                  [class.bg-orange-600]="bar.highlight"
                  [class.bg-fuchsia-700]="!bar.highlight"
                ></div>
                <span class="text-[11px] text-zinc-500 pb-2">{{ bar.label }}</span>
              </div>
            }
          </div>
        </div>

        <!-- Specialty breakdown & Status breakdown -->
        <div class="lg:col-span-5 sh-card p-5 space-y-5">
          <div>
            <h2 class="text-base font-bold text-zinc-900">Contratos por especialidad</h2>
            <p class="text-xs text-zinc-500">Demanda actual registrada</p>
          </div>
          <div class="space-y-3">
            @for (item of specialtyBreakdown(); track item.name) {
              <div class="space-y-1">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-zinc-800">{{ item.name }}</span>
                  <span class="font-mono-tabular font-semibold text-zinc-700">{{ item.count }}</span>
                </div>
                <div class="h-2 rounded-full bg-zinc-100 overflow-hidden">
                  <div
                    class="h-full rounded-full bg-orange-600"
                    [style.width.%]="item.percent"
                  ></div>
                </div>
              </div>
            }
          </div>

          <div class="pt-3 border-t border-zinc-100">
            <h3 class="text-xs font-bold text-zinc-800 mb-2">Contratos por estado</h3>
            <div class="grid grid-cols-2 gap-2 text-xs">
              @for (st of statusSummary(); track st.label) {
                <div class="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between">
                  <span class="text-zinc-600 truncate">{{ st.label }}</span>
                  <span class="font-mono-tabular font-bold text-zinc-900">{{ st.count }}</span>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class AdminDashboard {
  readonly store = inject(ServiceHubStore);
  readonly period = signal<'semanal' | 'mensual'>('semanal');

  readonly chartSeries = computed(() => {
    const total = this.store.contracts().length;
    if (this.period() === 'semanal') {
      const data = [
        { label: 'Lun', value: 14, highlight: false },
        { label: 'Mar', value: 19, highlight: false },
        { label: 'Mié', value: 23, highlight: true },
        { label: 'Jue', value: 17, highlight: false },
        { label: 'Vie', value: 26, highlight: true },
        { label: 'Sáb', value: 28 + total, highlight: true },
        { label: 'Dom', value: 12, highlight: false },
      ];
      const max = Math.max(...data.map((d) => d.value), 1);
      return data.map((d) => ({ ...d, percent: Math.round((d.value / max) * 85) }));
    }
    const data = [
      { label: 'Jun', value: 112, highlight: false },
      { label: 'Jul', value: 145, highlight: false },
      { label: 'Ago', value: 168, highlight: true },
      { label: 'Set', value: 194, highlight: false },
      { label: 'Oct', value: 221, highlight: true },
      { label: 'Nov', value: 230 + total, highlight: true },
    ];
    const max = Math.max(...data.map((d) => d.value), 1);
    return data.map((d) => ({ ...d, percent: Math.round((d.value / max) * 85) }));
  });

  readonly specialtyBreakdown = computed(() => {
    const map = new Map<string, number>();
    for (const c of this.store.contracts()) {
      map.set(c.proSpecialty, (map.get(c.proSpecialty) ?? 0) + 1);
    }
    const entries = Array.from(map.entries()).map(([name, count]) => ({ name, count }));
    const max = Math.max(...entries.map((e) => e.count), 1);
    return entries
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((e) => ({ ...e, percent: Math.round((e.count / max) * 100) }));
  });

  readonly statusSummary = computed(() => {
    const list = this.store.contracts();
    return [
      { label: 'Enviadas / Negoc.', count: list.filter((c) => ['enviada', 'negociacion'].includes(c.status)).length },
      { label: 'En camino / Ejec.', count: list.filter((c) => ['aceptada', 'en_camino', 'en_ejecucion'].includes(c.status)).length },
      { label: 'Completadas / Pag.', count: list.filter((c) => ['completada', 'pagada', 'calificada'].includes(c.status)).length },
      { label: 'Cancel. / Disputa', count: list.filter((c) => ['cancelada', 'en_disputa'].includes(c.status)).length },
    ];
  });
}
