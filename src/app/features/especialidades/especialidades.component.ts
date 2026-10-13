import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-especialidades',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <div class="kicker-pill">
            <span class="pulse-dot"></span>
            <span>CATÁLOGO TÉCNICO Y TARIFARIO</span>
          </div>
          <h1 class="page-title">Especialidades</h1>
          <p class="page-desc">
            Rubros certificados de atención, alcance operativo y tarifas base referenciales para órdenes de servicio.
          </p>
        </div>
        <div class="page-actions">
          @if (auth.isAdmin()) {
            <button type="button" class="btn btn-primary btn-tactile-coral" (click)="modal.set(true)">
              <app-icon name="plus" [size]="16" />
              <span>Nueva especialidad</span>
            </button>
          }
        </div>
      </div>

      <section class="card-tactile table-panel">
        <div class="panel-top-bar">
          <div class="counter-badge">
            <app-icon name="layers" [size]="15" />
            <span>{{ filtered().length }} rubros activos</span>
          </div>
        </div>

        <div class="table-wrap">
          <table class="table-tactile">
            <thead>
              <tr>
                <th style="width: 260px">Especialidad</th>
                <th>Alcance del Servicio</th>
                <th style="width: 170px">Técnicos Activos</th>
                <th class="num" style="width: 160px">Tarifa Base Ref.</th>
              </tr>
            </thead>
            <tbody>
              @for (e of filtered(); track e.id) {
                <tr class="tactile-row">
                  <td>
                    <div class="spec-cell">
                      <div class="spec-icon-box">
                        <app-icon name="tool" [size]="16" />
                      </div>
                      <div class="spec-name">{{ e.nombre }}</div>
                    </div>
                  </td>
                  <td>
                    <div class="spec-desc">{{ e.descripcion }}</div>
                  </td>
                  <td>
                    <span class="badge-tech-count">
                      <app-icon name="users" [size]="12" />
                      <span>{{ e.tecnicosCount ?? 0 }} certificados</span>
                    </span>
                  </td>
                  <td class="num">
                    <span class="tariff-pill">
                      <span class="curr-sign">S/</span>
                      <span class="curr-val">{{ (e.tarifaBase ?? 0).toFixed(2) }}</span>
                    </span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4">
                    <div class="empty-state">
                      <div class="empty-icon-box">
                        <app-icon name="layers" [size]="28" />
                      </div>
                      <div class="empty-title">No hay especialidades disponibles</div>
                      <div class="empty-sub">Intenta con otro término de búsqueda.</div>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Modal Nueva Especialidad -->
    @if (modal()) {
      <div class="modal-backdrop-tactile" (click)="modal.set(false)">
        <form class="modal-card-tactile" (click)="$event.stopPropagation()" (ngSubmit)="guardar()" role="dialog" aria-modal="true" aria-labelledby="t-esp">
          <div class="modal-head">
            <div class="modal-head-title">
              <span class="modal-kicker">NUEVO RUBRO</span>
              <h2 class="modal-title" id="t-esp">Registrar especialidad</h2>
            </div>
            <button type="button" class="modal-close-btn" (click)="modal.set(false)" aria-label="Cerrar">
              <app-icon name="x" [size]="16" />
            </button>
          </div>
          <div class="modal-body form-stack">
            <div class="field-tactile">
              <label class="field-label" for="e-nom">Nombre del rubro</label>
              <input
                id="e-nom"
                class="input-tactile"
                name="nom"
                [(ngModel)]="nombre"
                placeholder="Ej. Cerrajería Industrial y Blindaje"
                required
              />
            </div>
            <div class="field-tactile">
              <label class="field-label" for="e-desc">Descripción del alcance operativo</label>
              <textarea
                id="e-desc"
                class="input-tactile textarea-tactile"
                rows="3"
                name="desc"
                [(ngModel)]="descripcion"
                placeholder="Detalla tipos de fallas atendidas, herramientas e insumos contemplados..."
                required
              ></textarea>
            </div>
            <div class="field-tactile">
              <label class="field-label" for="e-tar">Tarifa base sugerida (S/ PEN)</label>
              <input
                id="e-tar"
                class="input-tactile"
                type="number"
                min="0"
                step="5"
                name="tar"
                [(ngModel)]="tarifa"
                required
              />
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-tactile-ghost" (click)="modal.set(false)">Cancelar</button>
            <button type="submit" class="btn btn-primary btn-tactile-coral">
              <app-icon name="check" [size]="15" />
              <span>Guardar catálogo</span>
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

    .table-panel {
      padding: 20px;
      background: #FFFFFF;
      border-radius: 24px;
      box-shadow: 0 10px 24px -12px rgba(17, 17, 22, 0.06), 0 1px 2px rgba(17, 17, 22, 0.04);
      border: 1px solid rgba(17, 17, 22, 0.06);
    }
    .panel-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 14px;
      border-bottom: 1px solid rgba(17, 17, 22, 0.06);
    }
    .counter-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.8125rem;
      font-weight: 700;
      color: var(--ink-2);
      background: #F4F5F7;
      padding: 6px 14px;
      border-radius: 9999px;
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

    .spec-cell {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .spec-icon-box {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: rgba(121, 82, 252, 0.08);
      color: var(--brand-purple);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .spec-name {
      font-weight: 700;
      font-size: 0.9375rem;
      color: var(--ink);
    }
    .spec-desc {
      font-size: 0.8125rem;
      color: var(--ink-2);
      line-height: 1.4;
      max-width: 440px;
    }

    .badge-tech-count {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 9999px;
      background: rgba(121, 82, 252, 0.08);
      color: var(--brand-purple);
      font-size: 0.75rem;
      font-weight: 700;
    }

    .tariff-pill {
      display: inline-flex;
      align-items: baseline;
      gap: 4px;
      padding: 4px 12px;
      border-radius: 9999px;
      background: #F4F5F7;
    }
    .curr-sign {
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--ink-3);
    }
    .curr-val {
      font-weight: 800;
      font-size: 0.9375rem;
      color: var(--brand-charcoal);
      font-family: var(--mono);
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

    /* Modal */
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
      max-width: 500px;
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
export class EspecialidadesComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);

  readonly modal = signal(false);
  nombre = '';
  descripcion = '';
  tarifa = 80;

  readonly filtered = computed(() => {
    const q = this.ui.search().toLowerCase().trim();
    return this.api.especialidades().filter(e =>
      !q || e.nombre.toLowerCase().includes(q) || e.descripcion.toLowerCase().includes(q)
    );
  });

  async guardar(): Promise<void> {
    if (!this.nombre.trim() || !this.descripcion.trim()) {
      this.ui.showToast('Faltan datos', 'Ingresa nombre y descripción.', 'error');
      return;
    }
    try {
      const created = await this.api.createEspecialidad({
        nombre: this.nombre,
        descripcion: this.descripcion,
        tarifaBase: Number(this.tarifa)
      });
      this.modal.set(false);
      this.nombre = '';
      this.descripcion = '';
      this.ui.showToast('Especialidad creada', `"${created.nombre}" se agregó al catálogo.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo crear', err.message ?? 'Error inesperado.', 'error');
    }
  }
}
