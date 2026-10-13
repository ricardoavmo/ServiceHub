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
          <div class="kicker-pill">
            <span class="pulse-dot"></span>
            <span>DIRECTORIO DE CLIENTES</span>
          </div>
          <h1 class="page-title">Clientes Registrados</h1>
          <p class="page-desc">
            Directorio corporativo y residencial: gestión de contacto, historial de servicios acumulados y control de acceso.
          </p>
        </div>
      </div>

      <section class="card-tactile table-panel">
        <div class="panel-top-bar">
          <div class="counter-badge">
            <app-icon name="users" [size]="15" />
            <span>{{ filtered().length }} cuentas registradas</span>
          </div>
        </div>

        <div class="table-wrap">
          <table class="table-tactile">
            <thead>
              <tr>
                <th>Cliente y Documento</th>
                <th>Canales de Contacto</th>
                <th>Ubicación Registrada</th>
                <th style="width: 130px">Solicitudes</th>
                <th style="width: 120px">Estado</th>
                @if (auth.isAdmin()) {
                  <th class="num" style="width: 140px">Acciones</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (c of filtered(); track c.id) {
                <tr class="tactile-row">
                  <td>
                    <div class="person-cell">
                      <span class="avatar-tactile" [class]="tone(c.nombre + c.apellido)">{{ ini(c.nombre + ' ' + c.apellido) }}</span>
                      <div class="person-info">
                        <div class="person-name">{{ c.nombre }} {{ c.apellido }}</div>
                        <div class="dni-badge">
                          <span class="dni-label">DNI</span>
                          <span class="dni-number">{{ c.dni }}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="contact-stack">
                      <div class="contact-pill">
                        <app-icon name="mail" [size]="12" />
                        <span>{{ c.email }}</span>
                      </div>
                      <div class="contact-pill">
                        <app-icon name="phone" [size]="12" />
                        <span>{{ c.telefono }}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div class="location-stack">
                      <div class="district-badge">
                        <app-icon name="map-pin" [size]="12" />
                        <span>{{ c.distrito }}</span>
                      </div>
                      <div class="address-text">{{ c.direccion }}</div>
                    </div>
                  </td>
                  <td>
                    <span class="orders-capsule">
                      <span class="orders-count">{{ c.solicitudesCount ?? 0 }}</span>
                      <span class="orders-unit">tickets</span>
                    </span>
                  </td>
                  <td>
                    <span class="status-pill" [class.active-user]="c.activo" [class.inactive-user]="!c.activo">
                      <span class="status-dot"></span>
                      <span>{{ c.activo ? 'Activo' : 'Inactivo' }}</span>
                    </span>
                  </td>
                  @if (auth.isAdmin()) {
                    <td>
                      <div class="row-actions">
                        @if (!c.activo) {
                          <button
                            type="button"
                            class="act-btn act-reactivate"
                            (click)="reactivar(c)"
                            title="Reactivar cuenta de cliente"
                          >
                            <app-icon name="check" [size]="13" />
                            <span>Reactivar</span>
                          </button>
                        } @else {
                          <span class="ok-pill">Al día</span>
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
                        <app-icon name="users" [size]="28" />
                      </div>
                      <div class="empty-title">No se encontraron clientes</div>
                      <div class="empty-sub">Intenta modificar el término de búsqueda o limpia los filtros.</div>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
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
      gap: 3px;
    }
    .person-name {
      font-weight: 700;
      font-size: 0.875rem;
      color: var(--ink);
    }
    .dni-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.6875rem;
      color: var(--ink-3);
    }
    .dni-label {
      font-weight: 800;
      letter-spacing: 0.04em;
    }
    .dni-number {
      font-family: var(--mono);
      font-weight: 600;
    }

    .contact-stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .contact-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.75rem;
      color: var(--ink-2);
    }

    .location-stack {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .district-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.8125rem;
      font-weight: 700;
      color: var(--brand-charcoal);
    }
    .address-text {
      font-size: 0.75rem;
      color: var(--ink-3);
    }

    .orders-capsule {
      display: inline-flex;
      align-items: baseline;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 9999px;
      background: #F4F5F7;
    }
    .orders-count {
      font-weight: 800;
      font-size: 0.875rem;
      color: var(--brand-purple);
    }
    .orders-unit {
      font-size: 0.6875rem;
      color: var(--ink-3);
      font-weight: 600;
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
    .active-user {
      background: #ECFDF5;
      color: #059669;
    }
    .active-user .status-dot {
      background: #10B981;
    }
    .inactive-user {
      background: #F1F5F9;
      color: #64748B;
    }
    .inactive-user .status-dot {
      background: #94A3B8;
    }

    .row-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
    }
    .act-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 12px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .act-reactivate {
      background: rgba(16, 185, 129, 0.1);
      color: #059669;
      border: 1px solid rgba(16, 185, 129, 0.25);
    }
    .act-reactivate:hover {
      background: #059669;
      color: #FFFFFF;
      transform: translateY(-1px);
    }
    .ok-pill {
      font-size: 0.75rem;
      color: var(--ink-3);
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
  `]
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
