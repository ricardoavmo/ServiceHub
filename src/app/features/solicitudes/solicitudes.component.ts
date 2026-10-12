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
      <div class="page-head">
        <div>
          <h1 class="page-title">Solicitudes de servicio</h1>
          <p class="page-desc">Endpoints <code>/api/solicitudes/**</code>: asignación automática, diagnóstico, cierre y cancelación lógica.</p>
        </div>
        <div class="page-actions">
          @if (!auth.isTecnico()) {
            <button type="button" class="btn btn-primary" (click)="openNueva()"><app-icon name="plus" [size]="16" /> Nueva solicitud</button>
          }
        </div>
      </div>

      <section class="panel">
        <div class="toolbar">
          <div class="toolbar-group">
            @for (e of estados; track e) {
              <button type="button" class="chip" [class.active]="estado() === e" (click)="estado.set(e)">
                {{ e === 'TODOS' ? 'Todas' : label(e) }} <span class="muted-count">{{ count(e) }}</span>
              </button>
            }
          </div>
          <div class="toolbar-group">
            <label class="toolbar-label" for="f-distrito">Distrito</label>
            <select id="f-distrito" class="select sm" [ngModel]="distrito()" (ngModelChange)="distrito.set($event)">
              <option value="TODOS">Todos</option>
              @for (d of distritos; track d) { <option [value]="d">{{ d }}</option> }
            </select>
          </div>
        </div>

        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Servicio</th>
                <th>Cliente</th>
                <th>Técnico</th>
                <th>Prioridad</th>
                <th>Estado</th>
                <th class="num">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (s of filtered(); track s.id) {
                <tr>
                  <td><span class="id-tag">#{{ s.id }}</span></td>
                  <td class="cell-clamp">
                    <div class="cell-main">{{ s.descripcion }}</div>
                    <div class="cell-sub">
                      <app-icon name="map-pin" [size]="13" /> {{ s.direccion }}, {{ s.distrito }}
                      <span class="badge plain b-violet" style="margin-left:6px">{{ s.especialidadNombre }}</span>
                    </div>
                    @if (s.diagnostico) {
                      <div class="cell-sub"><app-icon name="file" [size]="13" /> {{ s.diagnostico }}</div>
                    }
                  </td>
                  <td>
                    <div class="person">
                      <span class="avatar" [class]="'avatar ' + tone(s.clienteNombre)">{{ ini(s.clienteNombre) }}</span>
                      <span class="cell-main">{{ s.clienteNombre }}</span>
                    </div>
                  </td>
                  <td>
                    @if (s.tecnicoNombre) {
                      <div class="person">
                        <span class="avatar" [class]="'avatar ' + tone(s.tecnicoNombre)">{{ ini(s.tecnicoNombre) }}</span>
                        <span class="cell-main">{{ s.tecnicoNombre }}</span>
                      </div>
                    } @else {
                      <span class="muted">Sin asignar</span>
                    }
                  </td>
                  <td><span class="badge plain" [class]="'badge plain ' + prio(s.prioridad)">{{ s.prioridad }}</span></td>
                  <td><span class="badge" [class]="'badge ' + est(s.estado)">{{ label(s.estado) }}</span></td>
                  <td>
                    <div class="row-actions">
                      @if (s.estado === 'SOLICITADA' && auth.isAdmin()) {
                        <button type="button" class="btn btn-outline btn-sm" (click)="autoAsignar(s)" title="Asignación automática por distrito y calificación">
                          <app-icon name="zap" [size]="14" /> Auto
                        </button>
                      }
                      @if ((s.estado === 'SOLICITADA' || s.estado === 'ASIGNADA') && auth.isAdmin()) {
                        <button type="button" class="btn btn-outline btn-sm" (click)="openAsignar(s)" title="Asignar técnico manualmente">
                          <app-icon name="user-check" [size]="14" /> Asignar
                        </button>
                      }
                      @if ((s.estado === 'ASIGNADA' || s.estado === 'EN_PROCESO') && !auth.isCliente()) {
                        <button type="button" class="btn btn-outline btn-sm" (click)="openDiag(s)" title="Registrar diagnóstico">
                          <app-icon name="file" [size]="14" /> Diagnóstico
                        </button>
                      }
                      @if (s.estado === 'EN_PROCESO' && !auth.isCliente()) {
                        <button type="button" class="btn btn-outline btn-sm btn-success" (click)="completar(s)" title="Completar trabajo">
                          <app-icon name="check" [size]="14" /> Completar
                        </button>
                      }
                      @if (s.estado !== 'COMPLETADA' && s.estado !== 'CANCELADA' && !auth.isTecnico()) {
                        <button type="button" class="btn btn-outline btn-sm btn-icon btn-danger" (click)="cancelar(s)" title="Cancelar solicitud" aria-label="Cancelar solicitud">
                          <app-icon name="ban" [size]="14" />
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7">
                  <div class="empty">
                    <app-icon name="clipboard" [size]="28" />
                    <strong>No hay solicitudes con estos filtros</strong>
                    <span>Cambia el estado, el distrito o el texto de búsqueda.</span>
                  </div>
                </td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Nueva solicitud -->
    @if (modalNueva()) {
      <div class="modal-backdrop" (click)="modalNueva.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="guardarNueva()" role="dialog" aria-modal="true" aria-labelledby="t-nueva">
          <div class="modal-head">
            <h2 class="modal-title" id="t-nueva">Nueva solicitud</h2>
            <button type="button" class="btn btn-ghost btn-sm btn-icon" (click)="modalNueva.set(false)" aria-label="Cerrar"><app-icon name="x" [size]="16" /></button>
          </div>
          <div class="modal-body form-stack">
            <div class="field">
              <label class="label" for="n-desc">Descripción del problema</label>
              <textarea id="n-desc" class="textarea" rows="3" name="desc" [(ngModel)]="nDesc" placeholder="Describe la avería o el servicio requerido" required></textarea>
            </div>
            <div class="field">
              <label class="label" for="n-dir">Dirección</label>
              <input id="n-dir" class="input" name="dir" [(ngModel)]="nDir" placeholder="Av. Ejemplo 123, Dpto 201" required />
            </div>
            <div class="form-row">
              <div class="field">
                <label class="label" for="n-dist">Distrito</label>
                <select id="n-dist" class="select" name="dist" [(ngModel)]="nDistrito">
                  @for (d of distritos; track d) { <option [value]="d">{{ d }}</option> }
                </select>
              </div>
              <div class="field">
                <label class="label" for="n-prio">Prioridad</label>
                <select id="n-prio" class="select" name="prio" [(ngModel)]="nPrioridad">
                  <option value="BAJA">Baja</option>
                  <option value="MEDIA">Media</option>
                  <option value="ALTA">Alta</option>
                  <option value="URGENTE">Urgente</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label class="label" for="n-esp">Especialidad requerida</label>
              <select id="n-esp" class="select" name="esp" [(ngModel)]="nEspecialidad">
                @for (e of api.especialidades(); track e.id) { <option [value]="e.id">{{ e.nombre }}</option> }
              </select>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" (click)="modalNueva.set(false)">Cancelar</button>
            <button type="submit" class="btn btn-primary">Crear solicitud</button>
          </div>
        </form>
      </div>
    }

    <!-- Asignar técnico -->
    @if (modalAsignar(); as sol) {
      <div class="modal-backdrop" (click)="modalAsignar.set(null)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="confirmarAsignar(sol)" role="dialog" aria-modal="true" aria-labelledby="t-asig">
          <div class="modal-head">
            <h2 class="modal-title" id="t-asig">Asignar técnico a #{{ sol.id }}</h2>
            <button type="button" class="btn btn-ghost btn-sm btn-icon" (click)="modalAsignar.set(null)" aria-label="Cerrar"><app-icon name="x" [size]="16" /></button>
          </div>
          <div class="modal-body form-stack">
            <p class="muted">{{ sol.descripcion }}</p>
            <div class="field">
              <label class="label" for="a-tec">Técnico</label>
              <select id="a-tec" class="select" name="tec" [(ngModel)]="tecnicoSel">
                @for (t of tecnicosAsignables(); track t.id) {
                  <option [value]="t.id">{{ t.nombre }} {{ t.apellido }} — {{ t.especialidadNombre }} · {{ t.distrito }} · {{ t.calificacion.toFixed(1) }}</option>
                }
              </select>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" (click)="modalAsignar.set(null)">Cancelar</button>
            <button type="submit" class="btn btn-violet">Asignar técnico</button>
          </div>
        </form>
      </div>
    }

    <!-- Diagnóstico -->
    @if (modalDiag(); as sol) {
      <div class="modal-backdrop" (click)="modalDiag.set(null)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="confirmarDiag(sol)" role="dialog" aria-modal="true" aria-labelledby="t-diag">
          <div class="modal-head">
            <h2 class="modal-title" id="t-diag">Diagnóstico de #{{ sol.id }}</h2>
            <button type="button" class="btn btn-ghost btn-sm btn-icon" (click)="modalDiag.set(null)" aria-label="Cerrar"><app-icon name="x" [size]="16" /></button>
          </div>
          <div class="modal-body form-stack">
            <div class="note"><app-icon name="alert-circle" [size]="16" /><span>Al guardar, la solicitud pasa al estado <strong>En proceso</strong>.</span></div>
            <div class="field">
              <label class="label" for="d-txt">Detalle del diagnóstico</label>
              <textarea id="d-txt" class="textarea" rows="4" name="diag" [(ngModel)]="diagTexto" placeholder="Hallazgos, piezas necesarias y trabajo realizado" required></textarea>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" (click)="modalDiag.set(null)">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar diagnóstico</button>
          </div>
        </form>
      </div>
    }
  `,
  styles: [`
    .muted-count { margin-left: 4px; opacity: 0.65; font-weight: 700; }
    .chip.active .muted-count { opacity: 0.8; }
    .btn-success { color: var(--success); }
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
