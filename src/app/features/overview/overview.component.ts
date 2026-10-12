import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartData, ChartOptions } from 'chart.js';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ChartComponent } from '../../shared/chart.component';
import { IconComponent } from '../../shared/icon.component';
import { avatarTone, estadoBadge, estadoLabel, initials, prioridadBadge } from '../../shared/ui-helpers';

const COLORS = {
  accent: '#DC3A1A',
  violet: '#6D45F0',
  ink: '#14141A',
  success: '#0F8A5F',
  warning: '#D98A0B',
  info: '#1F5FBF',
  neutral: '#B9BECB',
  grid: '#EEF0F4'
};

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [RouterLink, ChartComponent, IconComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">Resumen operativo</h1>
          <p class="page-desc">Sesión como <strong>{{ auth.currentRole() }}</strong>. Los indicadores se calculan sobre las solicitudes, técnicos y clientes cargados.</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-primary" routerLink="/solicitudes"><app-icon name="plus" [size]="16" /> Nueva solicitud</a>
        </div>
      </div>

      <!-- Indicadores -->
      <section class="panel" aria-label="Indicadores">
        <div class="kpis">
          <a class="kpi" routerLink="/solicitudes">
            <span class="kpi-icon t-accent"><app-icon name="clipboard" [size]="20" /></span>
            <span>
              <span class="kpi-label">Solicitudes activas</span>
              <span class="kpi-value">{{ api.solicitudesActivas() }}</span>
              <span class="kpi-note">{{ api.totalSolicitudes() }} registradas en total</span>
            </span>
          </a>
          <a class="kpi" routerLink="/solicitudes">
            <span class="kpi-icon t-success"><app-icon name="check-circle" [size]="20" /></span>
            <span>
              <span class="kpi-label">Completadas</span>
              <span class="kpi-value">{{ api.solicitudesCompletadas() }}</span>
              <span class="kpi-note">{{ tasaResolucion() }}% de resolución</span>
            </span>
          </a>
          <a class="kpi" routerLink="/tecnicos">
            <span class="kpi-icon t-violet"><app-icon name="user-check" [size]="20" /></span>
            <span>
              <span class="kpi-label">Técnicos disponibles</span>
              <span class="kpi-value">{{ api.tecnicosDisponibles() }}</span>
              <span class="kpi-note">{{ api.tecnicosPendientes() }} pendientes de aprobación</span>
            </span>
          </a>
          <a class="kpi" routerLink="/clientes">
            <span class="kpi-icon t-info"><app-icon name="users" [size]="20" /></span>
            <span>
              <span class="kpi-label">Clientes activos</span>
              <span class="kpi-value">{{ api.clientesActivos() }}</span>
              <span class="kpi-note">{{ api.clientes().length }} en el directorio</span>
            </span>
          </a>
        </div>
      </section>

      <div class="grid-12">
        <section class="panel span-8">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Actividad mensual</h2>
              <p class="panel-sub">Solicitudes creadas y completadas en los últimos 6 meses</p>
            </div>
          </div>
          <div class="panel-body">
            <app-chart type="line" [data]="activityData()" [options]="lineOptions" [height]="300" />
          </div>
        </section>

        <section class="panel span-4">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Solicitudes por estado</h2>
              <p class="panel-sub">Distribución actual del ciclo de vida</p>
            </div>
          </div>
          <div class="panel-body">
            <app-chart type="doughnut" [data]="estadoData()" [options]="doughnutOptions" [height]="300" />
          </div>
        </section>

        <section class="panel span-8">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Últimas solicitudes</h2>
              <p class="panel-sub">Las cinco más recientes</p>
            </div>
            <a class="btn btn-outline btn-sm" routerLink="/solicitudes">Ver todas <app-icon name="arrow-right" [size]="14" /></a>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr><th>Solicitud</th><th>Cliente</th><th>Prioridad</th><th>Estado</th></tr>
              </thead>
              <tbody>
                @for (s of recientes(); track s.id) {
                  <tr>
                    <td>
                      <div class="cell-main">#{{ s.id }} · {{ s.especialidadNombre }}</div>
                      <div class="cell-sub"><app-icon name="map-pin" [size]="13" /> {{ s.distrito }}</div>
                    </td>
                    <td>
                      <div class="person">
                        <span class="avatar" [class]="'avatar ' + tone(s.clienteNombre)">{{ ini(s.clienteNombre) }}</span>
                        <span class="cell-main">{{ s.clienteNombre }}</span>
                      </div>
                    </td>
                    <td><span class="badge plain" [class]="'badge plain ' + prio(s.prioridad)">{{ s.prioridad }}</span></td>
                    <td><span class="badge" [class]="'badge ' + est(s.estado)">{{ label(s.estado) }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel span-4">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Demanda por especialidad</h2>
              <p class="panel-sub">Solicitudes registradas</p>
            </div>
          </div>
          <div class="panel-body">
            <app-chart type="bar" [data]="especialidadData()" [options]="barOptions" [height]="300" />
          </div>
        </section>
      </div>
    </div>
  `
})
export class OverviewComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly tone = avatarTone;
  readonly ini = initials;
  readonly est = estadoBadge;
  readonly prio = prioridadBadge;
  readonly label = estadoLabel;

  readonly recientes = computed(() =>
    [...this.api.solicitudes()]
      .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion))
      .slice(0, 5)
  );

  readonly tasaResolucion = computed(() => {
    const total = this.api.totalSolicitudes();
    return total ? Math.round((this.api.solicitudesCompletadas() / total) * 100) : 0;
  });

  readonly activityData = computed<ChartData>(() => ({
    labels: ['May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct'],
    datasets: [
      {
        label: 'Creadas',
        data: [14, 19, 17, 26, 23, this.api.totalSolicitudes()],
        borderColor: COLORS.accent,
        backgroundColor: 'rgba(220, 58, 26, 0.10)',
        fill: true,
        tension: 0.35,
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: '#fff',
        pointBorderWidth: 2
      },
      {
        label: 'Completadas',
        data: [11, 16, 15, 22, 20, this.api.solicitudesCompletadas()],
        borderColor: COLORS.violet,
        backgroundColor: 'transparent',
        tension: 0.35,
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: '#fff',
        pointBorderWidth: 2
      }
    ]
  }));

  readonly estadoData = computed<ChartData>(() => {
    const p = this.api.pipelineStatus();
    return {
      labels: ['Solicitada', 'Asignada', 'En proceso', 'Completada', 'Cancelada'],
      datasets: [
        {
          data: [p.solicitadas, p.asignadas, p.enProceso, p.completadas, p.canceladas],
          backgroundColor: [COLORS.warning, COLORS.info, COLORS.violet, COLORS.success, COLORS.neutral],
          borderColor: '#fff',
          borderWidth: 3,
          hoverOffset: 4
        }
      ]
    };
  });

  readonly especialidadData = computed<ChartData>(() => {
    const counts = new Map<string, number>();
    for (const s of this.api.solicitudes()) {
      counts.set(s.especialidadNombre, (counts.get(s.especialidadNombre) ?? 0) + 1);
    }
    const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return {
      labels: entries.map(e => e[0]),
      datasets: [
        {
          label: 'Solicitudes',
          data: entries.map(e => e[1]),
          backgroundColor: COLORS.ink,
          borderRadius: 6,
          borderSkipped: false,
          barThickness: 16
        }
      ]
    };
  });

  readonly lineOptions: ChartOptions = {
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 16 } },
      tooltip: { backgroundColor: COLORS.ink, padding: 10, cornerRadius: 8, boxPadding: 4 }
    },
    scales: {
      x: { grid: { display: false }, border: { display: false } },
      y: { beginAtZero: true, border: { display: false }, grid: { color: COLORS.grid }, ticks: { precision: 0 } }
    }
  };

  readonly doughnutOptions: ChartOptions<'doughnut'> = {
    cutout: '66%',
    plugins: {
      legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 14 } },
      tooltip: { backgroundColor: COLORS.ink, padding: 10, cornerRadius: 8 }
    }
  };

  readonly barOptions: ChartOptions = {
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: COLORS.ink, padding: 10, cornerRadius: 8 }
    },
    scales: {
      x: { beginAtZero: true, border: { display: false }, grid: { color: COLORS.grid }, ticks: { precision: 0 } },
      y: { grid: { display: false }, border: { display: false } }
    }
  };
}
