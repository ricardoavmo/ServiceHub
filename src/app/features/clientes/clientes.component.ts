import { Component, computed, inject } from '@angular/core';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';
import { Cliente } from '../../core/models/api.models';
import { IconComponent } from '../../shared/icon.component';
import { avatarTone, initials } from '../../shared/ui-helpers';

@Component({
  selector: 'app-clientes',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">Clientes</h1>
          <p class="page-desc">Endpoints <code>/api/clientes/**</code>: directorio, baja lógica y reactivación de cuentas.</p>
        </div>
      </div>

      <section class="panel">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>Cliente</th><th>Contacto</th><th>Dirección</th><th>Solicitudes</th><th>Estado</th>@if (auth.isAdmin()) { <th class="num">Acciones</th> }</tr>
            </thead>
            <tbody>
              @for (c of filtered(); track c.id) {
                <tr>
                  <td>
                    <div class="person">
                      <span class="avatar" [class]="'avatar ' + tone(c.nombre + c.apellido)">{{ ini(c.nombre + ' ' + c.apellido) }}</span>
                      <div>
                        <div class="cell-main">{{ c.nombre }} {{ c.apellido }}</div>
                        <div class="cell-sub">DNI {{ c.dni }}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="cell-sub" style="margin:0"><app-icon name="mail" [size]="13" /> {{ c.email }}</div>
                    <div class="cell-sub"><app-icon name="phone" [size]="13" /> {{ c.telefono }}</div>
                  </td>
                  <td>
                    <div class="cell-main">{{ c.distrito }}</div>
                    <div class="cell-sub"><app-icon name="map-pin" [size]="13" /> {{ c.direccion }}</div>
                  </td>
                  <td><span class="cell-main">{{ c.solicitudesCount ?? 0 }}</span></td>
                  <td><span class="badge" [class]="'badge ' + (c.activo ? 'b-success' : 'b-neutral')">{{ c.activo ? 'Activo' : 'Inactivo' }}</span></td>
                  @if (auth.isAdmin()) {
                    <td>
                      <div class="row-actions">
                        @if (!c.activo) {
                          <button type="button" class="btn btn-outline btn-sm" (click)="reactivar(c)"><app-icon name="check" [size]="14" /> Reactivar</button>
                        }
                      </div>
                    </td>
                  }
                </tr>
              } @empty {
                <tr><td [attr.colspan]="auth.isAdmin() ? 6 : 5">
                  <div class="empty">
                    <app-icon name="users" [size]="28" />
                    <strong>No se encontraron clientes</strong>
                    <span>Ajusta el texto de búsqueda.</span>
                  </div>
                </td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `
})
export class ClientesComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);

  readonly tone = avatarTone;
  readonly ini = initials;

  readonly filtered = computed(() => {
    const q = this.ui.search().toLowerCase().trim();
    return this.api.clientes().filter(c =>
      !q ||
      `${c.nombre} ${c.apellido}`.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.distrito.toLowerCase().includes(q) ||
      c.dni.includes(q)
    );
  });

  async reactivar(c: Cliente): Promise<void> {
    try {
      await this.api.reactivarCliente(c.id);
      this.ui.showToast('Cliente reactivado', `${c.nombre} ${c.apellido} volvió a estar activo.`);
    } catch (err: any) {
      this.ui.showToast('No se pudo reactivar', err.message ?? 'Error inesperado.', 'error');
    }
  }
}
