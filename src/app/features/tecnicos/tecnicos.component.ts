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
          <div class="kicker-pill">
            <span class="pulse-dot"></span>
            <span>EQUIPO OPERATIVO HOMOLOGADO</span>
          </div>
          <h1 class="page-title">Directorio de Técnicos</h1>
          <p class="page-desc">
            Disponibilidad en tiempo real, validación de credenciales, scoring de desempeño y cobertura por distrito.
          </p>
        </div>
      </div>

      <div class="grid-12">
        <!-- Main Directory Table Panel -->
        <section class="card-tactile span-8 table-panel">
          <div class="toolbar">
            <div class="segmented-tactile" role="group" aria-label="Vista de técnicos">
              <button
                type="button"
                class="seg-pill"
                [class.active]="vista() === 'todos'"
                (click)="vista.set('todos')"
              >
                <span>Todos</span>
                <span class="seg-count">{{ api.tecnicos().length }}</span>
              </button>
              <button
                type="button"
                class="seg-pill"
                [class.active]="vista() === 'disponibles'"
                (click)="vista.set('disponibles')"
              >
                <span class="dot-available"></span>
                <span>Disponibles</span>
                <span class="seg-count">{{ api.tecnicosDisponibles() }}</span>
              </button>
              <button
                type="button"
                class="seg-pill"
                [class.active]="vista() === 'pendientes'"
                (click)="vista.set('pendientes')"
              >
                <span class="dot-pending"></span>
                <span>Pendientes</span>
                <span class="seg-count">{{ api.tecnicosPendientes() }}</span>
              </button>
            </div>

            <div class="rating-filter">
              <span class="filter-label">Nota mínima</span>
              <div class="rating-chips">
                @for (r of ratings; track r) {
                  <button
                    type="button"
                    class="rating-chip"
                    [class.active]="minRating() === r"
                    (click)="minRating.set(r)"
                  >
                    @if (r > 0) {
                      <app-icon name="star" [size]="12" class="star-icon" />
                    }
                    <span>{{ r === 0 ? 'Todas' : r.toFixed(1) + '+' }}</span>
                  </button>
                }
              </div>
            </div>
          </div>

          <div class="table-wrap">
            <table class="table-tactile">
              <thead>
                <tr>
                  <th>Técnico</th>
                  <th>Especialidades</th>
                  <th>Distrito Base</th>
                  <th>Scoring</th>
                  <th>Disponibilidad</th>
                  @if (auth.isAdmin()) {
                    <th class="num" style="width: 170px">Aprobación</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (t of filtered(); track t.id) {
                  <tr class="tactile-row">
                    <td>
                      <div class="person-cell">
                        <span class="avatar-tactile" [class]="tone(t.nombre + t.apellido)">{{ ini(t.nombre + ' ' + t.apellido) }}</span>
                        <div class="person-info">
                          <div class="person-name">{{ t.nombre }} {{ t.apellido }}</div>
                          <div class="person-contact">
                            <app-icon name="phone" [size]="12" />
                            <span>{{ t.telefono }}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div class="badges-wrap">
                        @for (s of (t.especialidades ?? [t.especialidadNombre]); track s) {
                          <span class="badge-specialty">{{ s }}</span>
                        }
                      </div>
                    </td>
                    <td>
                      <span class="district-cell">
                        <app-icon name="map-pin" [size]="12" />
                        <span>{{ t.distrito }}</span>
                      </span>
                    </td>
                    <td>
                      <div class="score-cell">
                        <span class="score-pill">
                          <app-icon name="star" [size]="13" class="star-gold" />
                          <span class="score-val">{{ t.calificacion.toFixed(1) }}</span>
                        </span>
                        <span class="jobs-sub">{{ t.totalTrabajos ?? 0 }} órdenes</span>
                      </div>
                    </td>
                    <td>
                      <span class="status-pill" [class]="'st-' + t.estado.toLowerCase()">
                        <span class="status-dot"></span>
                        <span>{{ t.estado.charAt(0) + t.estado.slice(1).toLowerCase() }}</span>
                      </span>
                    </td>
                    @if (auth.isAdmin()) {
                      <td>
                        <div class="row-actions">
                          @if (t.estado === 'PENDIENTE') {
                            <button
                              type="button"
                              class="act-btn act-approve"
                              (click)="aprobar(t)"
                              title="Aprobar técnico y habilitar asignaciones"
                            >
                              <app-icon name="check" [size]="13" />
                              <span>Aprobar</span>
                            </button>
                            <button
                              type="button"
                              class="act-btn act-reject"
                              (click)="rechazar(t)"
                              title="Rechazar postulación"
                            >
                              <app-icon name="x" [size]="13" />
                              <span>Rechazar</span>
                            </button>
                          } @else {
                            <span class="verified-tag">
                              <app-icon name="shield" [size]="12" />
                              <span>Homologado</span>
                            </span>
                          }
                        </div>
                      </td>
                    }
                  </tr>
                } @empty {
                  <tr>
                    <td [attr.colspan]="auth.isAdmin() ? 6 : 5">
                      <div class="empty-state">
                        <div class="empty-icon-box">
                          <app-icon name="wrench" [size]="28" />
                        </div>
                        <div class="empty-title">No hay técnicos en esta vista</div>
                        <div class="empty-sub">Prueba con otra pestaña de estado o reduce la calificación mínima.</div>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Rating Chart Card -->
        <section class="card-tactile span-4 chart-panel">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">MÉTRICA DE CALIDAD</span>
              <h2 class="panel-title">Calificación por técnico</h2>
              <p class="panel-sub">Escala de 1.0 a 5.0 basada en feedback verificado</p>
            </div>
          </div>
          <div class="chart-container">
            <app-chart type="bar" [data]="ratingData()" [options]="barOptions" [height]="340" />
          </div>
          <div class="chart-footer-note">
            <app-icon name="award" [size]="14" class="note-award-icon" />
            <span>Los técnicos con nota superior a <strong>4.8</strong> tienen prioridad en el despacho automatizado.</span>
          </div>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .kicker-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 9999px;
      background: rgba(121, 82, 252, 0.08);
      color: var(--brand-purple);
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      margin-bottom: 8px;
    }
    .pulse-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--brand-purple);
      animation: pulseSoft 2s infinite ease-in-out;
    }
    @keyframes pulseSoft {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(0.85); }
    }

    .table-panel {
      padding: 20px;
      background: #FFFFFF;
      border-radius: 24px;
      box-shadow: 0 10px 24px -12px rgba(17, 17, 22, 0.06), 0 1px 2px rgba(17, 17, 22, 0.04);
      border: 1px solid rgba(17, 17, 22, 0.06);
    }
    .chart-panel {
      padding: 24px;
      background: #FFFFFF;
      border-radius: 24px;
      box-shadow: 0 10px 24px -12px rgba(17, 17, 22, 0.06), 0 1px 2px rgba(17, 17, 22, 0.04);
      border: 1px solid rgba(17, 17, 22, 0.06);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 18px;
      border-bottom: 1px solid rgba(17, 17, 22, 0.06);
      flex-wrap: wrap;
    }

    .segmented-tactile {
      display: inline-flex;
      background: #F4F5F7;
      border-radius: 9999px;
      padding: 4px;
      gap: 4px;
      border: 1px solid rgba(17, 17, 22, 0.06);
    }
    .seg-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: 9999px;
      border: none;
      background: transparent;
      color: var(--ink-2);
      font-size: 0.8125rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .seg-pill:hover {
      color: var(--ink);
    }
    .seg-pill.active {
      background: #FFFFFF;
      color: var(--brand-charcoal);
      box-shadow: 0 4px 12px -2px rgba(17, 17, 22, 0.1);
    }
    .seg-count {
      padding: 1px 6px;
      border-radius: 9999px;
      font-size: 0.6875rem;
      font-weight: 700;
      background: rgba(17, 17, 22, 0.08);
    }
    .seg-pill.active .seg-count {
      background: rgba(121, 82, 252, 0.12);
      color: var(--brand-purple);
    }
    .dot-available {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #10B981;
    }
    .dot-pending {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #F59E0B;
    }

    .rating-filter {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .filter-label {
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--ink-3);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .rating-chips {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .rating-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 10px;
      border-radius: 9999px;
      border: 1px solid rgba(17, 17, 22, 0.08);
      background: #F4F5F7;
      color: var(--ink-2);
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .rating-chip:hover {
      background: #EAEBED;
    }
    .rating-chip.active {
      background: var(--brand-charcoal);
      color: #FFFFFF;
      border-color: var(--brand-charcoal);
      box-shadow: 0 4px 10px -2px rgba(17, 17, 22, 0.2);
    }
    .star-icon {
      color: #F59E0B;
    }

    .table-wrap {
      overflow-x: auto;
      margin-top: 12px;
    }
    .table-tactile {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0 6px;
    }
    .table-tactile th {
      padding: 10px 14px;
      font-size: 0.6875rem;
      font-weight: 800;
      color: var(--ink-3);
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border: none;
      text-align: left;
    }
    .table-tactile th.num {
      text-align: right;
    }

    .tactile-row {
      background: #FFFFFF;
      transition: all 0.15s ease;
    }
    .tactile-row td {
      padding: 14px;
      border-top: 1px solid rgba(17, 17, 22, 0.05);
      border-bottom: 1px solid rgba(17, 17, 22, 0.05);
      vertical-align: middle;
    }
    .tactile-row td:first-child {
      border-left: 1px solid rgba(17, 17, 22, 0.05);
      border-top-left-radius: 14px;
      border-bottom-left-radius: 14px;
    }
    .tactile-row td:last-child {
      border-right: 1px solid rgba(17, 17, 22, 0.05);
      border-top-right-radius: 14px;
      border-bottom-right-radius: 14px;
    }
    .tactile-row:hover {
      background: #F8F9FB;
    }
    .tactile-row:hover td {
      border-color: rgba(121, 82, 252, 0.15);
    }

    .person-cell {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .avatar-tactile {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 0.8125rem;
      border: 1px solid rgba(17, 17, 22, 0.08);
      flex-shrink: 0;
    }
    .person-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .person-name {
      font-weight: 700;
      font-size: 0.875rem;
      color: var(--ink);
    }
    .person-contact {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      color: var(--ink-3);
    }

    .badges-wrap {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .badge-specialty {
      display: inline-flex;
      padding: 2px 8px;
      border-radius: 9999px;
      background: rgba(121, 82, 252, 0.08);
      color: var(--brand-purple);
      font-size: 0.6875rem;
      font-weight: 700;
    }

    .district-cell {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.8125rem;
      color: var(--ink-2);
      font-weight: 600;
    }

    .score-cell {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .score-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 9999px;
      background: #FEF3C7;
      width: fit-content;
    }
    .star-gold {
      color: #D97706;
    }
    .score-val {
      font-size: 0.8125rem;
      font-weight: 800;
      color: #92400E;
    }
    .jobs-sub {
      font-size: 0.6875rem;
      color: var(--ink-3);
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
    }
    .status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }
    .st-disponible { background: #ECFDF5; color: #059669; }
    .st-disponible .status-dot { background: #10B981; }
    .st-ocupado { background: #EFF6FF; color: #2563EB; }
    .st-ocupado .status-dot { background: #3B82F6; }
    .st-pendiente { background: #FFFBEB; color: #D97706; }
    .st-pendiente .status-dot { background: #F59E0B; }
    .st-inactivo { background: #F1F5F9; color: #64748B; }
    .st-inactivo .status-dot { background: #94A3B8; }

    .row-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
    }
    .act-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 10px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .act-btn:hover {
      transform: translateY(-1px);
    }
    .act-approve {
      background: rgba(16, 185, 129, 0.1);
      color: #059669;
      border: 1px solid rgba(16, 185, 129, 0.25);
    }
    .act-approve:hover {
      background: #059669;
      color: #FFFFFF;
    }
    .act-reject {
      background: #FFFFFF;
      color: #DC2626;
      border: 1px solid rgba(220, 38, 38, 0.25);
    }
    .act-reject:hover {
      background: #DC2626;
      color: #FFFFFF;
    }
    .verified-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.6875rem;
      font-weight: 700;
      color: #059669;
      background: #ECFDF5;
      padding: 3px 8px;
      border-radius: 9999px;
    }

    .empty-state {
      padding: 48px 24px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
    }
    .empty-icon-box {
      width: 56px;
      height: 56px;
      border-radius: 18px;
      background: #F4F5F7;
      color: var(--ink-3);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .empty-title {
      font-weight: 700;
      font-size: 1rem;
      color: var(--ink);
    }
    .empty-sub {
      font-size: 0.8125rem;
      color: var(--ink-3);
    }

    /* Panel Head and Chart */
    .panel-head {
      margin-bottom: 16px;
    }
    .panel-kicker {
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: var(--brand-purple);
      display: block;
      margin-bottom: 4px;
    }
    .panel-title {
      font-size: 1.125rem;
      font-weight: 800;
      color: var(--brand-charcoal);
      margin: 0;
    }
    .panel-sub {
      font-size: 0.75rem;
      color: var(--ink-3);
      margin: 4px 0 0;
    }
    .chart-container {
      margin: 12px 0;
    }
    .chart-footer-note {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 12px;
      border-radius: 14px;
      background: #F4F5F7;
      font-size: 0.75rem;
      color: var(--ink-2);
      line-height: 1.4;
      margin-top: 14px;
    }
    .note-award-icon {
      color: var(--brand-purple);
      flex-shrink: 0;
      margin-top: 2px;
    }
  `]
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
        backgroundColor: list.map(t => (t.estado === 'DISPONIBLE' ? '#7952FC' : '#B9BECB')),
        borderRadius: 8,
        borderSkipped: false,
        barThickness: 18
      }]
    };
  });

  readonly barOptions: ChartOptions = {
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#111116',
        padding: 10,
        cornerRadius: 10,
        titleFont: { family: 'Plus Jakarta Sans, Inter, sans-serif', weight: 'bold' }
      }
    },
    scales: {
      x: {
        min: 1,
        max: 5,
        border: { display: false },
        grid: { color: 'rgba(17, 17, 22, 0.05)' },
        ticks: { stepSize: 1, font: { family: 'Plus Jakarta Sans, Inter, sans-serif' } }
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: { font: { family: 'Plus Jakarta Sans, Inter, sans-serif', weight: 'bold' } }
      }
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
