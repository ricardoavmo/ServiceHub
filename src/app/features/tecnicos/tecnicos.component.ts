import { Component, computed, inject, signal } from '@angular/core';
import { ChartData, ChartOptions } from 'chart.js';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';
import { Tecnico } from '../../core/models/api.models';
import { ChartComponent } from '../../shared/chart.component';
import { IconComponent } from '../../shared/icon.component';
import { avatarTone, initials, tecnicoBadge } from '../../shared/ui-helpers';

type Vista = 'todos' | 'disponibles' | 'pendientes';

@Component({
  selector: 'app-tecnicos',
  standalone: true,
  imports: [ChartComponent, IconComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">Técnicos</h1>
          <p class="page-desc">Endpoints <code>/api/tecnicos/**</code>: listado, disponibilidad, filtro por calificación mínima y aprobación de cuentas.</p>
        </div>
      </div>

      <div class="grid-12">
        <section class="panel span-8">
          <div class="toolbar">
            <div class="segmented" role="group" aria-label="Vista de técnicos">
              <button type="button" class="seg-btn" [class.active]="vista() === 'todos'" (click)="vista.set('todos')">Todos ({{ api.tecnicos().length }})</button>
              <button type="button" class="seg-btn" [class.active]="vista() === 'disponibles'" (click)="vista.set('disponibles')">Disponibles ({{ api.tecnicosDisponibles() }})</button>
              <button type="button" class="seg-btn" [class.active]="vista() === 'pendientes'" (click)="vista.set('pendientes')">Pendientes ({{ api.tecnicosPendientes() }})</button>
            </div>
            <div class="toolbar-group">
              <span class="toolbar-label">Calificación mínima</span>
              @for (r of ratings; track r) {
                <button type="button" class="chip" [class.active]="minRating() === r" (click)="minRating.set(r)">{{ r === 0 ? 'Todas' : r.toFixed(1) + '+' }}</button>
              }
            </div>
          </div>

          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr><th>Técnico</th><th>Especialidad</th><th>Distrito</th><th>Calificación</th><th>Estado</th>@if (auth.isAdmin()) { <th class="num">Acciones</th> }</tr>
              </thead>
              <tbody>
                @for (t of filtered(); track t.id) {
                  <tr>
                    <td>
                      <div class="person">
                        <span class="avatar" [class]="'avatar ' + tone(t.nombre + t.apellido)">{{ ini(t.nombre + ' ' + t.apellido) }}</span>
                        <div>
                          <div class="cell-main">{{ t.nombre }} {{ t.apellido }}</div>
                          <div class="cell-sub"><app-icon name="phone" [size]="13" /> {{ t.telefono }}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap">
                        @for (s of (t.especialidades ?? [t.especialidadNombre]); track s) {
                          <span class="badge plain b-violet">{{ s }}</span>
                        }
                      </div>
                    </td>
                    <td>{{ t.distrito }}</td>
                    <td>
                      <span class="rating"><app-icon name="star" [size]="15" /> {{ t.calificacion.toFixed(1) }}</span>
                      <div class="cell-sub">{{ t.totalTrabajos ?? 0 }} trabajos</div>
                    </td>
                    <td><span class="badge" [class]="'badge ' + badge(t.estado)">{{ t.estado.charAt(0) + t.estado.slice(1).toLowerCase() }}</span></td>
                    @if (auth.isAdmin()) {
                      <td>
                        <div class="row-actions">
                          @if (t.estado === 'PENDIENTE') {
                            <button type="button" class="btn btn-outline btn-sm btn-success" (click)="aprobar(t)"><app-icon name="check" [size]="14" /> Aprobar</button>
                            <button type="button" class="btn btn-outline btn-sm btn-danger" (click)="rechazar(t)"><app-icon name="x" [size]="14" /> Rechazar</button>
                          }
                        </div>
                      </td>
                    }
                  </tr>
                } @empty {
                  <tr><td [attr.colspan]="auth.isAdmin() ? 6 : 5">
                    <div class="empty">
                      <app-icon name="wrench" [size]="28" />
                      <strong>No hay técnicos en esta vista</strong>
                      <span>Prueba con otra pestaña o baja la calificación mínima.</span>
                    </div>
                  </td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel span-4">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Calificación por técnico</h2>
              <p class="panel-sub">Escala de 1 a 5</p>
            </div>
          </div>
          <div class="panel-body">
            <app-chart type="bar" [data]="ratingData()" [options]="barOptions" [height]="320" />
          </div>
        </section>
      </div>
    </div>
  `
})
export class TecnicosComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);

  readonly tone = avatarTone;
  readonly ini = initials;
  readonly badge = tecnicoBadge;
  readonly ratings = [0, 4, 4.5, 4.8];

  readonly vista = signal<Vista>('todos');
  readonly minRating = signal<number>(0);

  readonly filtered = computed(() => {
    const q = this.ui.search().toLowerCase().trim();
    const v = this.vista();
    const min = this.minRating();
    return this.api.tecnicos().filter(t =>
      (v === 'todos' || (v === 'disponibles' ? t.estado === 'DISPONIBLE' && t.activo : t.estado === 'PENDIENTE')) &&
      t.calificacion >= min &&
      (!q ||
        `${t.nombre} ${t.apellido}`.toLowerCase().includes(q) ||
        t.distrito.toLowerCase().includes(q) ||
        (t.especialidadNombre ?? '').toLowerCase().includes(q))
    );
  });

  readonly ratingData = computed<ChartData>(() => {
    const list = [...this.api.tecnicos()].sort((a, b) => b.calificacion - a.calificacion);
    return {
      labels: list.map(t => `${t.nombre} ${t.apellido.charAt(0)}.`),
      datasets: [{
        label: 'Calificación',
        data: list.map(t => t.calificacion),
        backgroundColor: list.map(t => (t.estado === 'DISPONIBLE' ? '#6D45F0' : '#B9BECB')),
        borderRadius: 6,
        borderSkipped: false,
        barThickness: 16
      }]
    };
  });

  readonly barOptions: ChartOptions = {
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: '#14141A', padding: 10, cornerRadius: 8 }
    },
    scales: {
      x: { min: 1, max: 5, border: { display: false }, grid: { color: '#EEF0F4' }, ticks: { stepSize: 1 } },
      y: { grid: { display: false }, border: { display: false } }
    }
  };

  async aprobar(t: Tecnico): Promise<void> {
    try {
      await this.api.aprobarTecnico(t.id);
      this.ui.showToast('Técnico aprobado', `${t.nombre} ${t.apellido} ahora está disponible.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo aprobar', err.message ?? 'Error inesperado.', 'error');
    }
  }

  async rechazar(t: Tecnico): Promise<void> {
    try {
      await this.api.rechazarTecnico(t.id);
      this.ui.showToast('Técnico rechazado', `${t.nombre} ${t.apellido} pasó a inactivo.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo rechazar', err.message ?? 'Error inesperado.', 'error');
    }
  }
}
