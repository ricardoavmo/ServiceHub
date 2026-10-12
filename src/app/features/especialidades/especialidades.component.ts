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
          <h1 class="page-title">Especialidades</h1>
          <p class="page-desc">Endpoints <code>/api/especialidades</code>: catálogo de servicios con su tarifa base referencial.</p>
        </div>
        <div class="page-actions">
          @if (auth.isAdmin()) {
            <button type="button" class="btn btn-primary" (click)="modal.set(true)"><app-icon name="plus" [size]="16" /> Nueva especialidad</button>
          }
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>Especialidad</th><th>Descripción</th><th>Técnicos</th><th class="num">Tarifa base</th></tr>
            </thead>
            <tbody>
              @for (e of filtered(); track e.id) {
                <tr>
                  <td><div class="cell-main">{{ e.nombre }}</div></td>
                  <td class="cell-clamp muted">{{ e.descripcion }}</td>
                  <td><span class="badge plain b-violet">{{ e.tecnicosCount ?? 0 }} técnicos</span></td>
                  <td class="num"><span class="cell-main">S/ {{ (e.tarifaBase ?? 0).toFixed(2) }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="4">
                  <div class="empty">
                    <app-icon name="layers" [size]="28" />
                    <strong>No hay especialidades</strong>
                    <span>Ajusta el texto de búsqueda.</span>
                  </div>
                </td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    @if (modal()) {
      <div class="modal-backdrop" (click)="modal.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="guardar()" role="dialog" aria-modal="true" aria-labelledby="t-esp">
          <div class="modal-head">
            <h2 class="modal-title" id="t-esp">Nueva especialidad</h2>
            <button type="button" class="btn btn-ghost btn-sm btn-icon" (click)="modal.set(false)" aria-label="Cerrar"><app-icon name="x" [size]="16" /></button>
          </div>
          <div class="modal-body form-stack">
            <div class="field">
              <label class="label" for="e-nom">Nombre</label>
              <input id="e-nom" class="input" name="nom" [(ngModel)]="nombre" placeholder="Ej. Cerrajería industrial" required />
            </div>
            <div class="field">
              <label class="label" for="e-desc">Descripción</label>
              <textarea id="e-desc" class="textarea" rows="3" name="desc" [(ngModel)]="descripcion" placeholder="Alcance de los trabajos" required></textarea>
            </div>
            <div class="field">
              <label class="label" for="e-tar">Tarifa base (S/)</label>
              <input id="e-tar" class="input" type="number" min="0" name="tar" [(ngModel)]="tarifa" required />
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" (click)="modal.set(false)">Cancelar</button>
            <button type="submit" class="btn btn-primary">Crear especialidad</button>
          </div>
        </form>
      </div>
    }
  `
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
