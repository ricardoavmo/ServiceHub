import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';
import { Prioridad, Solicitud } from '../../core/models/api.models';
import { IconComponent } from '../../shared/icon.component';
import { DISTRITOS, avatarTone, estadoBadge, estadoLabel, initials, prioridadBadge } from '../../shared/ui-helpers';

const ESTADOS = ['TODOS', 'SOLICITADA', 'ASIGNADA', 'EN_PROCESO', 'COMPLETADA', 'CANCELADA'];

@Component({
  selector: 'app-solicitudes',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="page">
      <!-- Page Head -->
      <div class="page-head">
        <div>
          <div class="kicker-pill">
            <span class="pulse-dot"></span>
            <span>ORDEN Y DESPACHO EN TIEMPO REAL</span>
          </div>
          <h1 class="page-title">Solicitudes de servicio</h1>
          <p class="page-desc">
            Gestión integral del ciclo de vida de tickets: diagnóstico técnico, asignación asistida y cierre garantizado.
          </p>
        </div>
        <div class="page-actions">
          @if (!auth.isTecnico()) {
            <button type="button" class="btn btn-primary btn-tactile-coral" (click)="openNueva()">
              <app-icon name="plus" [size]="16" />
              <span>Nueva solicitud</span>
            </button>
          }
        </div>
      </div>

      <!-- Main Tactile Panel -->
      <section class="card-tactile table-panel">
        <div class="toolbar">
          <div class="toolbar-chips" role="group" aria-label="Filtro de estados">
            @for (e of estados; track e) {
              <button
                type="button"
                class="chip-tactile"
                [class.active]="estado() === e"
                (click)="estado.set(e)"
              >
                <span>{{ e === 'TODOS' ? 'Todas' : label(e) }}</span>
                <span class="chip-badge">{{ count(e) }}</span>
              </button>
            }
          </div>
          <div class="toolbar-filter">
            <label class="filter-label" for="f-distrito">
              <app-icon name="map-pin" [size]="14" />
              <span>Distrito</span>
            </label>
            <div class="select-capsule">
              <select id="f-distrito" class="select-clean" [ngModel]="distrito()" (ngModelChange)="distrito.set($event)">
                <option value="TODOS">Todos los distritos</option>
                @for (d of distritos; track d) {
                  <option [value]="d">{{ d }}</option>
                }
              </select>
              <app-icon name="chevron-down" [size]="14" class="select-chevron" />
            </div>
          </div>
        </div>

        <div class="table-wrap">
          <table class="table-tactile">
            <thead>
              <tr>
                <th style="width: 80px">ID</th>
                <th>Servicio y Requerimiento</th>
                <th>Cliente</th>
                <th>Técnico Asignado</th>
                <th style="width: 120px">Prioridad</th>
                <th style="width: 130px">Estado</th>
                <th class="num" style="width: 220px">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (s of filtered(); track s.id) {
                <tr class="tactile-row">
                  <td>
                    <span class="id-tag">#{{ s.id }}</span>
                  </td>
                  <td>
                    <div class="service-cell">
                      <div class="service-desc">{{ s.descripcion }}</div>
                      <div class="service-meta">
                        <span class="meta-item">
                          <app-icon name="map-pin" [size]="12" />
                          <span>{{ s.direccion }}, {{ s.distrito }}</span>
                        </span>
                        <span class="badge-specialty">{{ s.especialidadNombre }}</span>
                      </div>
                      @if (s.diagnostico) {
                        <div class="service-diag">
                          <app-icon name="file" [size]="12" />
                          <span>{{ s.diagnostico }}</span>
                        </div>
                      }
                    </div>
                  </td>
                  <td>
                    <div class="person-cell">
                      <span class="avatar-tactile" [class]="tone(s.clienteNombre)">{{ ini(s.clienteNombre) }}</span>
                      <span class="person-name">{{ s.clienteNombre }}</span>
                    </div>
                  </td>
                  <td>
                    @if (s.tecnicoNombre) {
                      <div class="person-cell">
                        <span class="avatar-tactile" [class]="tone(s.tecnicoNombre)">{{ ini(s.tecnicoNombre) }}</span>
                        <div class="person-meta">
                          <span class="person-name">{{ s.tecnicoNombre }}</span>
                          <span class="person-sub">En ruta</span>
                        </div>
                      </div>
                    } @else {
                      <span class="unassigned-pill">
                        <span class="unassigned-dot"></span>
                        Sin asignar
                      </span>
                    }
                  </td>
                  <td>
                    <span class="prio-pill" [class]="'prio-' + s.prioridad.toLowerCase()">
                      @if (s.prioridad === 'URGENTE') {
                        <span class="urgent-indicator"></span>
                      }
                      {{ s.prioridad }}
                    </span>
                  </td>
                  <td>
                    <span class="state-pill" [class]="'state-' + s.estado.toLowerCase()">
                      <span class="state-dot"></span>
                      {{ label(s.estado) }}
                    </span>
                  </td>
                  <td>
                    <div class="row-actions">
                      @if (s.estado === 'SOLICITADA' && auth.isAdmin()) {
                        <button
                          type="button"
                          class="act-btn act-auto"
                          (click)="autoAsignar(s)"
                          title="Asignación automática inteligente"
                        >
                          <app-icon name="zap" [size]="13" />
                          <span>Auto</span>
                        </button>
                      }
                      @if ((s.estado === 'SOLICITADA' || s.estado === 'ASIGNADA') && auth.isAdmin()) {
                        <button
                          type="button"
                          class="act-btn act-assign"
                          (click)="openAsignar(s)"
                          title="Asignar técnico manualmente"
                        >
                          <app-icon name="user-check" [size]="13" />
                          <span>Asignar</span>
                        </button>
                      }
                      @if ((s.estado === 'ASIGNADA' || s.estado === 'EN_PROCESO') && !auth.isCliente()) {
                        <button
                          type="button"
                          class="act-btn act-diag"
                          (click)="openDiag(s)"
                          title="Registrar diagnóstico"
                        >
                          <app-icon name="file" [size]="13" />
                          <span>Diagnóstico</span>
                        </button>
                      }
                      @if (s.estado === 'EN_PROCESO' && !auth.isCliente()) {
                        <button
                          type="button"
                          class="act-btn act-done"
                          (click)="completar(s)"
                          title="Completar trabajo"
                        >
                          <app-icon name="check" [size]="13" />
                          <span>Completar</span>
                        </button>
                      }
                      @if (s.estado !== 'COMPLETADA' && s.estado !== 'CANCELADA' && !auth.isTecnico()) {
                        <button
                          type="button"
                          class="act-btn act-cancel"
                          (click)="cancelar(s)"
                          title="Cancelar solicitud"
                          aria-label="Cancelar solicitud"
                        >
                          <app-icon name="ban" [size]="13" />
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7">
                    <div class="empty-state">
                      <div class="empty-icon-box">
                        <app-icon name="clipboard" [size]="28" />
                      </div>
                      <div class="empty-title">No hay solicitudes para los filtros aplicados</div>
                      <div class="empty-sub">Intenta cambiar la pestaña de estado o seleccionar otro distrito.</div>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Modal Nueva Solicitud -->
    @if (modalNueva()) {
      <div class="modal-backdrop-tactile" (click)="modalNueva.set(false)">
        <form class="modal-card-tactile" (click)="$event.stopPropagation()" (ngSubmit)="guardarNueva()" role="dialog" aria-modal="true" aria-labelledby="t-nueva">
          <div class="modal-head">
            <div class="modal-head-title">
              <span class="modal-kicker">NUEVO TICKET</span>
              <h2 class="modal-title" id="t-nueva">Crear solicitud de servicio</h2>
            </div>
            <button type="button" class="modal-close-btn" (click)="modalNueva.set(false)" aria-label="Cerrar">
              <app-icon name="x" [size]="16" />
            </button>
          </div>
          <div class="modal-body form-stack">
            <div class="field-tactile">
              <label class="field-label" for="n-desc">Descripción detallada del problema</label>
              <textarea
                id="n-desc"
                class="input-tactile textarea-tactile"
                rows="3"
                name="desc"
                [(ngModel)]="nDesc"
                placeholder="Describe la avería, síntomas o requerimiento del servicio..."
                required
              ></textarea>
            </div>
            <div class="field-tactile">
              <label class="field-label" for="n-dir">Dirección exacta</label>
              <input
                id="n-dir"
                class="input-tactile"
                name="dir"
                [(ngModel)]="nDir"
                placeholder="Av. José Larco 850, Dpto 402"
                required
              />
            </div>
            <div class="form-grid-2">
              <div class="field-tactile">
                <label class="field-label" for="n-dist">Distrito</label>
                <select id="n-dist" class="input-tactile select-tactile" name="dist" [(ngModel)]="nDistrito">
                  @for (d of distritos; track d) {
                    <option [value]="d">{{ d }}</option>
                  }
                </select>
              </div>
              <div class="field-tactile">
                <label class="field-label" for="n-prio">Nivel de prioridad</label>
                <select id="n-prio" class="input-tactile select-tactile" name="prio" [(ngModel)]="nPrioridad">
                  <option value="BAJA">Baja</option>
                  <option value="MEDIA">Media</option>
                  <option value="ALTA">Alta</option>
                  <option value="URGENTE">Urgente (SLA 2h)</option>
                </select>
              </div>
            </div>
            <div class="field-tactile">
              <label class="field-label" for="n-esp">Especialidad requerida</label>
              <select id="n-esp" class="input-tactile select-tactile" name="esp" [(ngModel)]="nEspecialidad">
                @for (e of api.especialidades(); track e.id) {
                  <option [value]="e.id">{{ e.nombre }} — Tarifa ref. S/ {{ (e.tarifaBase ?? 0).toFixed(2) }}</option>
                }
              </select>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-tactile-ghost" (click)="modalNueva.set(false)">Cancelar</button>
            <button type="submit" class="btn btn-primary btn-tactile-coral">
              <app-icon name="check" [size]="15" />
              <span>Crear y despachar</span>
            </button>
          </div>
        </form>
      </div>
    }

    <!-- Modal Asignar Técnico -->
    @if (modalAsignar(); as sol) {
      <div class="modal-backdrop-tactile" (click)="modalAsignar.set(null)">
        <form class="modal-card-tactile" (click)="$event.stopPropagation()" (ngSubmit)="confirmarAsignar(sol)" role="dialog" aria-modal="true" aria-labelledby="t-asig">
          <div class="modal-head">
            <div class="modal-head-title">
              <span class="modal-kicker">DESPACHO ASISTIDO</span>
              <h2 class="modal-title" id="t-asig">Asignar técnico a ticket #{{ sol.id }}</h2>
            </div>
            <button type="button" class="modal-close-btn" (click)="modalAsignar.set(null)" aria-label="Cerrar">
              <app-icon name="x" [size]="16" />
            </button>
          </div>
          <div class="modal-body form-stack">
            <div class="sol-summary-box">
              <span class="sol-summary-prio" [class]="'prio-' + sol.prioridad.toLowerCase()">{{ sol.prioridad }}</span>
              <div class="sol-summary-desc">{{ sol.descripcion }}</div>
              <div class="sol-summary-loc"><app-icon name="map-pin" [size]="12" /> {{ sol.direccion }}, {{ sol.distrito }}</div>
            </div>
            <div class="field-tactile">
              <label class="field-label" for="a-tec">Selecciona técnico disponible</label>
              <select id="a-tec" class="input-tactile select-tactile" name="tec" [(ngModel)]="tecnicoSel">
                @for (t of tecnicosAsignables(); track t.id) {
                  <option [value]="t.id">
                    {{ t.nombre }} {{ t.apellido }} · {{ t.especialidadNombre }} ({{ t.distrito }}) ★ {{ t.calificacion.toFixed(1) }}
                  </option>
                }
              </select>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-tactile-ghost" (click)="modalAsignar.set(null)">Cancelar</button>
            <button type="submit" class="btn btn-violet btn-tactile-purple">
              <app-icon name="user-check" [size]="15" />
              <span>Confirmar asignación</span>
            </button>
          </div>
        </form>
      </div>
    }

    <!-- Modal Diagnóstico -->
    @if (modalDiag(); as sol) {
      <div class="modal-backdrop-tactile" (click)="modalDiag.set(null)">
        <form class="modal-card-tactile" (click)="$event.stopPropagation()" (ngSubmit)="confirmarDiag(sol)" role="dialog" aria-modal="true" aria-labelledby="t-diag">
          <div class="modal-head">
            <div class="modal-head-title">
              <span class="modal-kicker">REPORTE TÉCNICO</span>
              <h2 class="modal-title" id="t-diag">Diagnóstico para ticket #{{ sol.id }}</h2>
            </div>
            <button type="button" class="modal-close-btn" (click)="modalDiag.set(null)" aria-label="Cerrar">
              <app-icon name="x" [size]="16" />
            </button>
          </div>
          <div class="modal-body form-stack">
            <div class="tactile-note">
              <app-icon name="alert-circle" [size]="16" class="note-icon" />
              <div class="note-text">
                Al guardar el diagnóstico, la solicitud pasa automáticamente al estado <strong>En proceso</strong>.
              </div>
            </div>
            <div class="field-tactile">
              <label class="field-label" for="d-txt">Detalle del diagnóstico e intervención</label>
              <textarea
                id="d-txt"
                class="input-tactile textarea-tactile"
                rows="4"
                name="diag"
                [(ngModel)]="diagTexto"
                placeholder="Indica componentes revisados, piezas a reemplazar y estado operativo..."
                required
              ></textarea>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-tactile-ghost" (click)="modalDiag.set(null)">Cancelar</button>
            <button type="submit" class="btn btn-primary btn-tactile-coral">
              <app-icon name="check" [size]="15" />
              <span>Guardar diagnóstico</span>
            </button>
          </div>
        </form>
      </div>
    }
  `,
  styles: [`
    .kicker-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 9999px;
      background: rgba(255, 87, 56, 0.08);
      color: var(--brand-coral);
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      margin-bottom: 8px;
    }
    .pulse-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--brand-coral);
      animation: pulseSoft 2s infinite ease-in-out;
    }
    @keyframes pulseSoft {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(0.85); }
    }

    .btn-tactile-coral {
      background: var(--brand-coral) !important;
      color: #FFFFFF !important;
      border-radius: 9999px;
      padding: 10px 20px;
      font-weight: 700;
      box-shadow: 0 8px 18px -4px rgba(255, 87, 56, 0.35);
      border: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .btn-tactile-coral:hover {
      transform: translateY(-1px);
      box-shadow: 0 12px 22px -4px rgba(255, 87, 56, 0.45);
    }
    .btn-tactile-purple {
      background: var(--brand-purple) !important;
      color: #FFFFFF !important;
      border-radius: 9999px;
      padding: 10px 20px;
      font-weight: 700;
      box-shadow: 0 8px 18px -4px rgba(121, 82, 252, 0.35);
      border: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .table-panel {
      padding: 20px;
      background: #FFFFFF;
      border-radius: 24px;
      box-shadow: 0 10px 24px -12px rgba(17, 17, 22, 0.06), 0 1px 2px rgba(17, 17, 22, 0.04);
      border: 1px solid rgba(17, 17, 22, 0.06);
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
    .toolbar-chips {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .chip-tactile {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: 9999px;
      border: 1px solid rgba(17, 17, 22, 0.08);
      background: #F4F5F7;
      color: var(--ink-2);
      font-size: 0.8125rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .chip-tactile:hover {
      background: #EAEBED;
      color: var(--ink);
    }
    .chip-tactile.active {
      background: var(--brand-charcoal);
      color: #FFFFFF;
      border-color: var(--brand-charcoal);
      box-shadow: 0 4px 12px -2px rgba(17, 17, 22, 0.2);
    }
    .chip-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 1px 6px;
      border-radius: 9999px;
      font-size: 0.6875rem;
      font-weight: 700;
      background: rgba(17, 17, 22, 0.08);
      color: inherit;
    }
    .chip-tactile.active .chip-badge {
      background: rgba(255, 255, 255, 0.2);
      color: #FFFFFF;
    }

    .toolbar-filter {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .filter-label {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--ink-3);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .select-capsule {
      position: relative;
      display: flex;
      align-items: center;
    }
    .select-clean {
      appearance: none;
      background: #F4F5F7;
      border: 1px solid rgba(17, 17, 22, 0.08);
      border-radius: 9999px;
      padding: 6px 30px 6px 14px;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--ink);
      outline: none;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .select-clean:focus {
      border-color: var(--brand-purple);
      box-shadow: 0 0 0 3px rgba(121, 82, 252, 0.15);
    }
    .select-chevron {
      position: absolute;
      right: 10px;
      pointer-events: none;
      color: var(--ink-3);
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

    .id-tag {
      font-family: var(--mono);
      font-size: 0.8125rem;
      font-weight: 800;
      color: var(--brand-charcoal);
      background: #ECEEF2;
      padding: 3px 8px;
      border-radius: 6px;
    }

    .service-cell {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .service-desc {
      font-weight: 700;
      font-size: 0.875rem;
      color: var(--ink);
    }
    .service-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .meta-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      color: var(--ink-3);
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
    .service-diag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      color: #059669;
      background: rgba(16, 185, 129, 0.08);
      padding: 2px 8px;
      border-radius: 6px;
      width: fit-content;
    }

    .person-cell {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .avatar-tactile {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 0.75rem;
      border: 1px solid rgba(17, 17, 22, 0.08);
      flex-shrink: 0;
    }
    .person-name {
      font-weight: 600;
      font-size: 0.8125rem;
      color: var(--ink);
    }
    .person-meta {
      display: flex;
      flex-direction: column;
    }
    .person-sub {
      font-size: 0.6875rem;
      color: var(--ink-3);
    }

    .unassigned-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 9999px;
      background: #F4F5F7;
      color: var(--ink-3);
      font-size: 0.75rem;
      font-weight: 600;
    }
    .unassigned-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #B9BECB;
    }

    .prio-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 10px;
      border-radius: 9999px;
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.03em;
    }
    .prio-baja { background: #F0FDF4; color: #16A34A; }
    .prio-media { background: #EFF6FF; color: #2563EB; }
    .prio-alta { background: #FEF3C7; color: #D97706; }
    .prio-urgente {
      background: rgba(255, 87, 56, 0.12);
      color: var(--brand-coral);
    }
    .urgent-indicator {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--brand-coral);
      animation: pulseSoft 1.5s infinite;
    }

    .state-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
    }
    .state-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }
    .state-solicitada { background: rgba(255, 87, 56, 0.1); color: var(--brand-coral); }
    .state-solicitada .state-dot { background: var(--brand-coral); }
    .state-asignada { background: rgba(121, 82, 252, 0.1); color: var(--brand-purple); }
    .state-asignada .state-dot { background: var(--brand-purple); }
    .state-en_proceso { background: rgba(14, 165, 233, 0.1); color: #0284C7; }
    .state-en_proceso .state-dot { background: #0284C7; }
    .state-completada { background: rgba(16, 185, 129, 0.1); color: #059669; }
    .state-completada .state-dot { background: #059669; }
    .state-cancelada { background: rgba(100, 116, 139, 0.1); color: #64748B; }
    .state-cancelada .state-dot { background: #64748B; }

    .row-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      flex-wrap: wrap;
    }
    .act-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 10px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      border: 1px solid rgba(17, 17, 22, 0.1);
      background: #FFFFFF;
      color: var(--ink);
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .act-btn:hover {
      transform: translateY(-1px);
    }
    .act-auto {
      background: rgba(255, 87, 56, 0.08);
      color: var(--brand-coral);
      border-color: rgba(255, 87, 56, 0.25);
    }
    .act-auto:hover {
      background: var(--brand-coral);
      color: #FFFFFF;
    }
    .act-assign {
      background: rgba(121, 82, 252, 0.08);
      color: var(--brand-purple);
      border-color: rgba(121, 82, 252, 0.25);
    }
    .act-assign:hover {
      background: var(--brand-purple);
      color: #FFFFFF;
    }
    .act-diag {
      background: #F4F5F7;
      color: var(--ink);
    }
    .act-diag:hover {
      background: #EAEBED;
    }
    .act-done {
      background: rgba(16, 185, 129, 0.08);
      color: #059669;
      border-color: rgba(16, 185, 129, 0.25);
    }
    .act-done:hover {
      background: #059669;
      color: #FFFFFF;
    }
    .act-cancel {
      background: #FFFFFF;
      color: #DC2626;
      border-color: rgba(220, 38, 38, 0.2);
      padding: 5px 8px;
    }
    .act-cancel:hover {
      background: #DC2626;
      color: #FFFFFF;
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

    /* Tactile Modals */
    .modal-backdrop-tactile {
      position: fixed;
      inset: 0;
      background: rgba(17, 17, 22, 0.45);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 1000;
      animation: fadeIn 0.15s ease;
    }
    .modal-card-tactile {
      background: #FFFFFF;
      border-radius: 28px;
      width: 100%;
      max-width: 540px;
      padding: 28px;
      box-shadow: 0 24px 48px -12px rgba(17, 17, 22, 0.25);
      border: 1px solid rgba(17, 17, 22, 0.08);
      animation: modalSlide 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes modalSlide {
      from { opacity: 0; transform: translateY(12px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .modal-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: 20px;
    }
    .modal-head-title {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .modal-kicker {
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: var(--brand-coral);
    }
    .modal-title {
      font-size: 1.25rem;
      font-weight: 800;
      color: var(--brand-charcoal);
      margin: 0;
    }
    .modal-close-btn {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 1px solid rgba(17, 17, 22, 0.08);
      background: #F4F5F7;
      color: var(--ink-2);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .modal-close-btn:hover {
      background: #EAEBED;
      color: var(--ink);
    }

    .form-stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .form-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .field-tactile {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .field-label {
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--ink-2);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .input-tactile {
      border: 1px solid rgba(17, 17, 22, 0.12);
      background: #F8F9FA;
      border-radius: 12px;
      padding: 10px 14px;
      font-size: 0.875rem;
      font-family: inherit;
      color: var(--ink);
      outline: none;
      transition: all 0.15s ease;
    }
    .input-tactile:focus {
      background: #FFFFFF;
      border-color: var(--brand-purple);
      box-shadow: 0 0 0 3px rgba(121, 82, 252, 0.15);
    }
    .textarea-tactile {
      resize: vertical;
      min-height: 80px;
    }
    .select-tactile {
      cursor: pointer;
    }

    .sol-summary-box {
      background: #F4F5F7;
      border-radius: 14px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .sol-summary-prio {
      align-self: flex-start;
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 0.6875rem;
      font-weight: 800;
    }
    .sol-summary-desc {
      font-weight: 700;
      font-size: 0.875rem;
      color: var(--ink);
    }
    .sol-summary-loc {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      color: var(--ink-3);
    }

    .tactile-note {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 14px;
      background: rgba(121, 82, 252, 0.08);
      border-radius: 12px;
      color: var(--brand-purple);
    }
    .note-icon {
      flex-shrink: 0;
    }
    .note-text {
      font-size: 0.8125rem;
      line-height: 1.4;
    }

    .modal-foot {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 24px;
      padding-top: 18px;
      border-top: 1px solid rgba(17, 17, 22, 0.06);
    }
    .btn-tactile-ghost {
      background: transparent;
      border: none;
      padding: 10px 18px;
      border-radius: 9999px;
      font-weight: 700;
      font-size: 0.875rem;
      color: var(--ink-3);
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .btn-tactile-ghost:hover {
      background: #F4F5F7;
      color: var(--ink);
    }
  `]
})
export class SolicitudesComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);

  readonly estados = ESTADOS;
  readonly distritos = DISTRITOS;
  readonly tone = avatarTone;
  readonly ini = initials;
  readonly est = estadoBadge;
  readonly prio = prioridadBadge;
  readonly label = estadoLabel;

  readonly estado = signal<string>('TODOS');
  readonly distrito = signal<string>('TODOS');

  readonly modalNueva = signal(false);
  readonly modalAsignar = signal<Solicitud | null>(null);
  readonly modalDiag = signal<Solicitud | null>(null);

  nDesc = '';
  nDir = '';
  nDistrito = 'Miraflores';
  nPrioridad: Prioridad = 'MEDIA';
  nEspecialidad: number | string = 1;
  tecnicoSel: number | string = 1;
  diagTexto = '';

  /** Visibilidad por rol: el cliente solo ve las suyas, el técnico solo las asignadas. */
  private readonly visibles = computed(() => {
    const list = this.api.solicitudes();
    if (this.auth.isCliente()) return list.filter(s => s.clienteId === 1);
    if (this.auth.isTecnico()) return list.filter(s => s.tecnicoId === 1);
    return list;
  });

  readonly tecnicosAsignables = computed(() =>
    this.api.tecnicos().filter(t => t.activo && t.estado !== 'PENDIENTE' && t.estado !== 'INACTIVO')
  );

  readonly filtered = computed(() => {
    const q = this.ui.search().toLowerCase().trim();
    const e = this.estado();
    const d = this.distrito();
    return this.visibles().filter(s =>
      (e === 'TODOS' || s.estado === e) &&
      (d === 'TODOS' || s.distrito === d) &&
      (!q ||
        s.descripcion.toLowerCase().includes(q) ||
        s.clienteNombre.toLowerCase().includes(q) ||
        (s.tecnicoNombre ?? '').toLowerCase().includes(q) ||
        s.distrito.toLowerCase().includes(q) ||
        String(s.id).includes(q))
    );
  });

  count(estado: string): number {
    const list = this.visibles();
    return estado === 'TODOS' ? list.length : list.filter(s => s.estado === estado).length;
  }

  openNueva(): void { this.modalNueva.set(true); }

  async guardarNueva(): Promise<void> {
    if (!this.nDesc.trim() || !this.nDir.trim()) {
      this.ui.showToast('Faltan datos', 'Ingresa la descripción y la dirección.', 'error');
      return;
    }
    try {
      const created = await this.api.createSolicitud({
        descripcion: this.nDesc,
        direccion: this.nDir,
        distrito: this.nDistrito,
        prioridad: this.nPrioridad,
        especialidadId: Number(this.nEspecialidad)
      });
      this.modalNueva.set(false);
      this.nDesc = '';
      this.nDir = '';
      this.ui.showToast('Solicitud creada', `La solicitud #${created.id} quedó en estado Solicitada.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo crear', err.message ?? 'Error inesperado.', 'error');
    }
  }

  async autoAsignar(s: Solicitud): Promise<void> {
    try {
      const res = await this.api.asignarAuto(s.id);
      this.ui.showToast('Técnico asignado', `${res.tecnicoAsignado} atenderá la solicitud #${s.id}.`);
    } catch (err: any) {
      this.ui.showToast('Sin asignación', err.message ?? 'No hay técnicos disponibles.', 'error');
    }
  }

  openAsignar(s: Solicitud): void {
    this.tecnicoSel = this.tecnicosAsignables()[0]?.id ?? 1;
    this.modalAsignar.set(s);
  }

  async confirmarAsignar(s: Solicitud): Promise<void> {
    try {
      await this.api.asignarTecnico(s.id, Number(this.tecnicoSel));
      this.modalAsignar.set(null);
      this.ui.showToast('Técnico asignado', `Asignación registrada en la solicitud #${s.id}.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo asignar', err.message ?? 'Error inesperado.', 'error');
    }
  }

  openDiag(s: Solicitud): void {
    this.diagTexto = s.diagnostico ?? '';
    this.modalDiag.set(s);
  }

  async confirmarDiag(s: Solicitud): Promise<void> {
    try {
      await this.api.registrarDiagnostico(s.id, this.diagTexto);
      this.modalDiag.set(null);
      this.ui.showToast('Diagnóstico guardado', `La solicitud #${s.id} pasó a En proceso.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo guardar', err.message ?? 'Error inesperado.', 'error');
    }
  }

  async completar(s: Solicitud): Promise<void> {
    try {
      await this.api.completarSolicitud(s.id);
      this.ui.showToast('Servicio completado', `La solicitud #${s.id} se cerró y el técnico quedó libre.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo completar', err.message ?? 'Error inesperado.', 'error');
    }
  }

  async cancelar(s: Solicitud): Promise<void> {
    if (!confirm(`¿Cancelar la solicitud #${s.id}? Esta acción es una baja lógica.`)) return;
    try {
      await this.api.cancelarSolicitud(s.id);
      this.ui.showToast('Solicitud cancelada', `La solicitud #${s.id} quedó como Cancelada.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo cancelar', err.message ?? 'Error inesperado.', 'error');
    }
  }
}
