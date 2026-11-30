import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { DemandHeatmap, DemandHeatPoint } from '../../shared/demand-heatmap/demand-heatmap';
import { AppIcon } from '../../shared/icon/icon';

interface RevenuePoint {
  periodo: string;
  ingresosBrutos: number;
  comisiones: number;
  pagosConfirmados: number;
}

interface StatusCountItem {
  estado: string;
  cantidad: number;
}

interface DemandItem {
  nombre: string;
  cantidad: number;
}

interface TechRankItem {
  posicion: number;
  tecnicoId: number;
  nombre: string;
  especialidad: string;
  distrito: string;
  calificacion: number;
  serviciosPeriodo: number;
  facturacionCompletada: number;
}

@Component({
  selector: 'app-admin-dashboard',
  imports: [FormsModule, RouterLink, AppIcon, DemandHeatmap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './admin-dashboard.scss',
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <!-- Encabezado + Filtros de rango de fechas + Exportación global -->
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p class="text-xs font-semibold text-orange-700">Panel Analítico y Operativo</p>
          <h1 class="text-2xl font-bold text-zinc-900 mt-0.5">Métricas, Negociaciones y Demanda de ServiceHub</h1>
          <p class="text-xs text-zinc-600 mt-1">
            Consultas agregadas en servidor con filtro temporal y exportación directa a Excel (.xlsx) y PDF.
          </p>
        </div>

        <div class="flex flex-wrap items-end gap-2">
          <div>
            <label for="adm-desde" class="block text-[11px] font-semibold text-zinc-600 mb-1">Desde</label>
            <input
              id="adm-desde"
              type="date"
              [(ngModel)]="desde"
              (change)="reloadMetrics()"
              class="min-h-[38px] px-2.5 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular"
            />
          </div>
          <div>
            <label for="adm-hasta" class="block text-[11px] font-semibold text-zinc-600 mb-1">Hasta</label>
            <input
              id="adm-hasta"
              type="date"
              [(ngModel)]="hasta"
              (change)="reloadMetrics()"
              class="min-h-[38px] px-2.5 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular"
            />
          </div>
          <div>
            <label for="adm-grp" class="block text-[11px] font-semibold text-zinc-600 mb-1">Agrupación</label>
            <select
              id="adm-grp"
              [(ngModel)]="agrupacion"
              (change)="reloadMetrics()"
              class="min-h-[38px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold"
            >
              <option value="DIA">Diaria</option>
              <option value="SEMANA">Semanal</option>
              <option value="MES">Mensual</option>
            </select>
          </div>
          <button
            type="button"
            (click)="exportReport('resumen', 'excel')"
            class="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <app-icon name="file-text" [size]="14" />
            <span>Resumen Excel</span>
          </button>
          <button
            type="button"
            (click)="exportReport('resumen', 'pdf')"
            class="min-h-[38px] px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <app-icon name="file-text" [size]="14" />
            <span>Resumen PDF</span>
          </button>
        </div>
      </div>

      <!-- Accesos rápidos -->
      <div class="flex flex-wrap items-center gap-2">
        <a
          routerLink="/admin/validacion"
          class="min-h-[38px] px-3.5 rounded-xl bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <app-icon name="shield-check" [size]="14" />
          <span>Validación documental ({{ store.adminStats().pendingPros }})</span>
        </a>
        <a
          routerLink="/admin/reportes"
          class="min-h-[38px] px-3.5 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <app-icon name="shield-alert" [size]="14" />
          <span>Retiros, Reportes ({{ store.adminStats().pendingReports }}) y Disputas ({{ store.adminStats().openDisputes }})</span>
        </a>
      </div>

      <!-- 8 KPIs ejecutivos incluyendo tiempos de respuesta/llegada y negociación bilateral -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="sh-card p-4">
          <p class="text-xs text-zinc-500">Ingresos brutos y comisiones</p>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-1">
            S/ {{ totalGrossRevenue().toFixed(2) }}
          </p>
          <p class="text-[11px] text-orange-700 font-semibold font-mono-tabular mt-1">
            Comisiones netas: S/ {{ totalCommissions().toFixed(2) }}
          </p>
        </div>

        <div class="sh-card p-4">
          <p class="text-xs text-zinc-500">Tiempos medios (Aceptación / Llegada)</p>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-1">
            {{ avgAcceptanceMinutes().toFixed(1) }}m / {{ avgArrivalMinutes().toFixed(1) }}m
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">
            Desde solicitud hasta cierre y llegada GPS
          </p>
        </div>

        <div class="sh-card p-4">
          <p class="text-xs text-zinc-500">Tasas de Cancelación / Disputa</p>
          <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-1">
            {{ cancelRatePct().toFixed(1) }}% / {{ disputeRatePct().toFixed(1) }}%
          </p>
          <p class="text-[11px] text-zinc-500 mt-1">
            Sobre {{ totalContractsPeriod() }} contratos del periodo
          </p>
        </div>

        <div class="sh-card p-4 border-orange-200 bg-orange-50/40">
          <div class="flex items-center justify-between gap-1">
            <p class="text-xs font-semibold text-orange-950">Negociación de precio</p>
            <div class="flex gap-1">
              <button
                type="button"
                (click)="exportReport('negociaciones', 'excel')"
                aria-label="Exportar métricas de negociación a Excel"
                class="px-1.5 py-0.5 rounded bg-white border border-orange-200 text-[10px] font-bold text-emerald-800 cursor-pointer"
              >
                XLSX
              </button>
              <button
                type="button"
                (click)="exportReport('negociaciones', 'pdf')"
                aria-label="Exportar métricas de negociación a PDF"
                class="px-1.5 py-0.5 rounded bg-white border border-orange-200 text-[10px] font-bold text-zinc-800 cursor-pointer"
              >
                PDF
              </button>
            </div>
          </div>
          <p class="text-2xl font-extrabold font-mono-tabular text-orange-700 mt-1">
            {{ avgNegotiationRounds().toFixed(2) }} rondas
          </p>
          <p class="text-[11px] text-orange-900 font-medium mt-1">
            Rechazadas o vencidas: <strong class="font-mono-tabular">{{ failedNegotiationRatePct().toFixed(1) }}%</strong>
          </p>
        </div>
      </div>

      <!-- Fila 1 de gráficos Chart.js: Ingresos/Comisiones + Contratos por Estado -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-7 sh-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-bold text-zinc-900">Ingresos y comisiones por periodo</h2>
              <p class="text-xs text-zinc-500">Evolución financiera agregada (Chart.js)</p>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                (click)="exportReport('ingresos', 'excel')"
                class="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                Excel
              </button>
              <button
                type="button"
                (click)="exportReport('ingresos', 'pdf')"
                class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
              >
                PDF
              </button>
            </div>
          </div>
          <div class="h-64 relative">
            <canvas #revenueCanvas aria-label="Gráfico de ingresos y comisiones por periodo" role="img"></canvas>
          </div>
        </div>

        <div class="lg:col-span-5 sh-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-bold text-zinc-900">Contratos por estado</h2>
              <p class="text-xs text-zinc-500">Distribución actual del flujo operativo</p>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                (click)="exportReport('contratos', 'excel')"
                class="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                Excel
              </button>
              <button
                type="button"
                (click)="exportReport('contratos', 'pdf')"
                class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
              >
                PDF
              </button>
            </div>
          </div>
          <div class="h-64 relative">
            <canvas #statusCanvas aria-label="Gráfico de contratos por estado" role="img"></canvas>
          </div>
        </div>
      </div>

      <!-- Fila 2: Demanda por distrito y especialidad (Chart.js) + Mapa de calor Leaflet -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div class="lg:col-span-6 sh-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-bold text-zinc-900">Demanda por distrito y especialidad</h2>
              <p class="text-xs text-zinc-500">Zonas y categorías con mayor volumen de solicitudes</p>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                (click)="demandMode.set(demandMode() === 'distrito' ? 'especialidad' : 'distrito'); renderCharts()"
                class="px-2.5 py-1.5 rounded-lg border border-orange-200 bg-orange-50 text-[11px] font-semibold text-orange-800 cursor-pointer"
              >
                Ver por {{ demandMode() === 'distrito' ? 'Especialidad' : 'Distrito' }}
              </button>
              <button
                type="button"
                (click)="exportReport('demanda', 'excel')"
                class="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 cursor-pointer"
              >
                Excel
              </button>
              <button
                type="button"
                (click)="exportReport('demanda', 'pdf')"
                class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-800 cursor-pointer"
              >
                PDF
              </button>
            </div>
          </div>
          <div class="h-64 relative">
            <canvas #demandCanvas aria-label="Gráfico de demanda por zona o especialidad" role="img"></canvas>
          </div>
        </div>

        <div class="lg:col-span-6">
          <app-demand-heatmap [points]="heatmapPoints()" />
        </div>
      </div>

      <!-- Ranking de técnicos -->
      <div class="sh-card overflow-hidden">
        <div class="px-5 py-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-zinc-900">Ranking de técnicos en el periodo</h2>
            <p class="text-xs text-zinc-500">Ordenado por servicios atendidos, calificación y facturación</p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="exportReport('ranking', 'excel')"
              class="min-h-[34px] px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
            >
              Exportar Excel
            </button>
            <button
              type="button"
              (click)="exportReport('ranking', 'pdf')"
              class="min-h-[34px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              Exportar PDF
            </button>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-4 py-2.5 font-semibold w-12">#</th>
                <th class="px-4 py-2.5 font-semibold">Técnico</th>
                <th class="px-4 py-2.5 font-semibold">Especialidad</th>
                <th class="px-4 py-2.5 font-semibold">Distrito</th>
                <th class="px-4 py-2.5 font-semibold text-center">Calificación</th>
                <th class="px-4 py-2.5 font-semibold text-center">Servicios</th>
                <th class="px-4 py-2.5 font-semibold text-right">Facturación (S/)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @for (row of techRanking(); track row.tecnicoId) {
                <tr class="hover:bg-zinc-50/70">
                  <td class="px-4 py-2.5 font-mono-tabular font-bold text-orange-700">{{ row.posicion }}</td>
                  <td class="px-4 py-2.5 font-bold text-zinc-900">{{ row.nombre }}</td>
                  <td class="px-4 py-2.5 text-zinc-700">{{ row.especialidad }}</td>
                  <td class="px-4 py-2.5 text-zinc-600">{{ row.distrito }}</td>
                  <td class="px-4 py-2.5 text-center font-mono-tabular font-semibold text-orange-700">★ {{ row.calificacion.toFixed(1) }}</td>
                  <td class="px-4 py-2.5 text-center font-mono-tabular font-bold">{{ row.serviciosPeriodo }}</td>
                  <td class="px-4 py-2.5 text-right font-mono-tabular font-bold text-zinc-900">S/ {{ row.facturacionCompletada.toFixed(2) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `,
})
export class AdminDashboard implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly revenueCanvas = viewChild<ElementRef<HTMLCanvasElement>>('revenueCanvas');
  readonly statusCanvas = viewChild<ElementRef<HTMLCanvasElement>>('statusCanvas');
  readonly demandCanvas = viewChild<ElementRef<HTMLCanvasElement>>('demandCanvas');

  desde = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  hasta = new Date().toISOString().slice(0, 10);
  agrupacion: 'DIA' | 'SEMANA' | 'MES' = 'MES';

  readonly demandMode = signal<'distrito' | 'especialidad'>('distrito');
  readonly revenueSeries = signal<RevenuePoint[]>([]);
  readonly statusCounts = signal<StatusCountItem[]>([]);
  readonly demandByDistrict = signal<DemandItem[]>([]);
  readonly demandBySpecialty = signal<DemandItem[]>([]);
  readonly techRanking = signal<TechRankItem[]>([]);
  readonly heatmapPoints = signal<DemandHeatPoint[]>([]);

  readonly totalGrossRevenue = signal(0);
  readonly totalCommissions = signal(0);
  readonly totalContractsPeriod = signal(0);
  readonly avgAcceptanceMinutes = signal(0);
  readonly avgArrivalMinutes = signal(0);
  readonly cancelRatePct = signal(0);
  readonly disputeRatePct = signal(0);
  readonly avgNegotiationRounds = signal(0);
  readonly failedNegotiationRatePct = signal(0);

  private chartInstances: { destroy: () => void }[] = [];
  private chartModuleReady = false;

  readonly fallbackRanking = computed<TechRankItem[]>(() =>
    this.store
      .approvedProfessionals()
      .slice(0, 8)
      .map((p, idx) => ({
        posicion: idx + 1,
        tecnicoId: Number(p.id) || idx + 1,
        nombre: p.name,
        especialidad: p.primarySpecialty,
        distrito: p.primaryDistrict,
        calificacion: p.rating,
        serviciosPeriodo: p.completedJobs,
        facturacionCompletada: p.completedJobs * p.baseRate,
      })),
  );

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      afterNextRender(() => {
        this.chartModuleReady = true;
        void this.renderCharts();
      });
    }
    this.destroyRef.onDestroy(() => this.destroyCharts());
  }

  ngOnInit(): void {
    this.seedLocalFallback();
    this.reloadMetrics();
  }

  private seedLocalFallback(): void {
    const stats = this.store.adminStats();
    this.totalGrossRevenue.set(stats.grossRevenue);
    this.totalCommissions.set(stats.totalCommissions);
    this.totalContractsPeriod.set(stats.totalContracts);
    this.techRanking.set(this.fallbackRanking());
  }

  reloadMetrics(): void {
    if (!this.store.isAuthenticated()) return;
    this.api
      .getAdminDashboardMetrics({
        desde: this.desde,
        hasta: this.hasta,
        agrupacion: this.agrupacion,
      })
      .subscribe({
        next: (raw) => {
          this.totalGrossRevenue.set(Number(raw['totalIngresosBrutos'] ?? 0));
          this.totalCommissions.set(Number(raw['totalComisiones'] ?? 0));
          this.totalContractsPeriod.set(Number(raw['totalContratosPeriodo'] ?? 0));
          this.avgAcceptanceMinutes.set(Number(raw['tiempoMedioAceptacionMinutos'] ?? 0));
          this.avgArrivalMinutes.set(Number(raw['tiempoMedioLlegadaMinutos'] ?? 0));
          this.cancelRatePct.set(Number(raw['tasaCancelacionPct'] ?? 0));
          this.disputeRatePct.set(Number(raw['tasaDisputaPct'] ?? 0));

          const neg = (raw['negociacion'] as Record<string, unknown>) ?? {};
          this.avgNegotiationRounds.set(Number(neg['promedioRondasHastaCerrar'] ?? 0));
          this.failedNegotiationRatePct.set(Number(neg['tasaRechazadasOVencidasPct'] ?? 0));

          const revList = (raw['ingresosPorPeriodo'] as Record<string, unknown>[]) ?? [];
          this.revenueSeries.set(
            revList.map((r) => ({
              periodo: String(r['periodo'] ?? ''),
              ingresosBrutos: Number(r['ingresosBrutos'] ?? 0),
              comisiones: Number(r['comisiones'] ?? 0),
              pagosConfirmados: Number(r['pagosConfirmados'] ?? 0),
            })),
          );

          const estList = (raw['contratosPorEstado'] as Record<string, unknown>[]) ?? [];
          this.statusCounts.set(
            estList.map((e) => ({
              estado: String(e['estado'] ?? ''),
              cantidad: Number(e['cantidad'] ?? 0),
            })),
          );

          const distList = (raw['demandaPorDistrito'] as Record<string, unknown>[]) ?? [];
          this.demandByDistrict.set(
            distList.map((d) => ({
              nombre: String(d['distrito'] ?? ''),
              cantidad: Number(d['cantidad'] ?? 0),
            })),
          );

          const espList = (raw['demandaPorEspecialidad'] as Record<string, unknown>[]) ?? [];
          this.demandBySpecialty.set(
            espList.map((e) => ({
              nombre: String(e['especialidad'] ?? ''),
              cantidad: Number(e['cantidad'] ?? 0),
            })),
          );

          const rankList = (raw['rankingTecnicos'] as Record<string, unknown>[]) ?? [];
          this.techRanking.set(
            rankList.map((t) => ({
              posicion: Number(t['posicion'] ?? 0),
              tecnicoId: Number(t['tecnicoId'] ?? 0),
              nombre: String(t['nombre'] ?? ''),
              especialidad: String(t['especialidad'] ?? ''),
              distrito: String(t['distrito'] ?? ''),
              calificacion: Number(t['calificacion'] ?? 5),
              serviciosPeriodo: Number(t['serviciosPeriodo'] ?? 0),
              facturacionCompletada: Number(t['facturacionCompletada'] ?? 0),
            })),
          );

          const heat = (raw['heatmapZonas'] as Record<string, unknown>[]) ?? [];
          this.heatmapPoints.set(
            heat.map((h) => ({
              lat: Number(h['lat'] ?? 0),
              lng: Number(h['lng'] ?? 0),
              distrito: String(h['distrito'] ?? ''),
              solicitudes: Number(h['solicitudes'] ?? 0),
              intensidad: Number(h['intensidad'] ?? 0.5),
            })),
          );

          void this.renderCharts();
        },
        error: () => undefined,
      });
  }

  async renderCharts(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.chartModuleReady) return;
    const revEl = this.revenueCanvas()?.nativeElement;
    const stEl = this.statusCanvas()?.nativeElement;
    const demEl = this.demandCanvas()?.nativeElement;
    if (!revEl || !stEl || !demEl) return;

    try {
      const { Chart, registerables } = await import('chart.js');
      Chart.register(...registerables);
      this.destroyCharts();

      const revData = this.revenueSeries().length
        ? this.revenueSeries()
        : [{ periodo: this.hasta.slice(0, 7), ingresosBrutos: this.totalGrossRevenue(), comisiones: this.totalCommissions(), pagosConfirmados: 0 }];

      this.chartInstances.push(
        new Chart(revEl, {
          type: 'bar',
          data: {
            labels: revData.map((d) => d.periodo),
            datasets: [
              {
                label: 'Ingresos Brutos (S/)',
                data: revData.map((d) => d.ingresosBrutos),
                backgroundColor: '#ea580c',
                borderRadius: 6,
              },
              {
                label: 'Comisiones ServiceHub (S/)',
                data: revData.map((d) => d.comisiones),
                backgroundColor: '#18181b',
                borderRadius: 6,
              },
            ],
          },
          options: { responsive: true, maintainAspectRatio: false },
        }),
      );

      const stData = this.statusCounts().length
        ? this.statusCounts()
        : [{ estado: 'SIN DATOS', cantidad: 1 }];

      this.chartInstances.push(
        new Chart(stEl, {
          type: 'doughnut',
          data: {
            labels: stData.map((s) => s.estado),
            datasets: [
              {
                data: stData.map((s) => s.cantidad),
                backgroundColor: ['#ea580c', '#f59e0b', '#10b981', '#0284c7', '#6366f1', '#e11d48', '#71717a'],
              },
            ],
          },
          options: { responsive: true, maintainAspectRatio: false },
        }),
      );

      const demItems = this.demandMode() === 'distrito' ? this.demandByDistrict() : this.demandBySpecialty();
      const safeDem = demItems.length ? demItems.slice(0, 8) : [{ nombre: 'Lima', cantidad: 0 }];

      this.chartInstances.push(
        new Chart(demEl, {
          type: 'bar',
          data: {
            labels: safeDem.map((d) => d.nombre),
            datasets: [
              {
                label: 'Solicitudes',
                data: safeDem.map((d) => d.cantidad),
                backgroundColor: '#f97316',
                borderRadius: 6,
              },
            ],
          },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false },
        }),
      );
    } catch {
      // Ignorar en entornos de prueba sin contexto Canvas 2D
    }
  }

  exportReport(tipo: string, formato: 'excel' | 'pdf'): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const obs =
      formato === 'excel'
        ? this.api.downloadAdminReportExcel(tipo, this.desde, this.hasta)
        : this.api.downloadAdminReportPdf(tipo, this.desde, this.hasta);
    obs.subscribe({
      next: (blob) => {
        const ext = formato === 'excel' ? 'xlsx' : 'pdf';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `servicehub_${tipo}_${this.desde}_${this.hasta}.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.store.pushToast('error', `No se pudo exportar el reporte (${formato.toUpperCase()}).`),
    });
  }

  private destroyCharts(): void {
    for (const c of this.chartInstances) {
      try {
        c.destroy();
      } catch {
        // ignore
      }
    }
    this.chartInstances = [];
  }
}
