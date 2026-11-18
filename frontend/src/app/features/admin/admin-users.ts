import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

interface UnifiedUserRow {
  id: string;
  role: 'cliente' | 'profesional';
  name: string;
  email: string;
  phone: string;
  district: string;
  rating: number;
  status: 'activo' | 'suspendido' | 'bloqueado';
  extra: string;
}

@Component({
  selector: 'app-admin-users',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Gestión de usuarios</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Administra clientes y profesionales, revisa su calificación y aplica suspensiones, bloqueos o reactivaciones.
        </p>
      </div>

      <!-- Search & Filters -->
      <div class="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row gap-3">
        <div class="relative flex-1">
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400">
            <app-icon name="search" [size]="16" />
          </span>
          <label for="usr-search" class="sr-only">Buscar usuario</label>
          <input
            id="usr-search"
            type="search"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
            placeholder="Buscar por nombre, correo o distrito..."
            class="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-zinc-200 bg-white text-xs"
          />
        </div>
        <select
          aria-label="Filtrar por rol"
          [value]="roleFilter()"
          (change)="roleFilter.set($any($event.target).value)"
          class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
        >
          <option value="todos">Todos los roles</option>
          <option value="cliente">Clientes</option>
          <option value="profesional">Profesionales</option>
        </select>
        <select
          aria-label="Filtrar por estado"
          [value]="statusFilter()"
          (change)="statusFilter.set($any($event.target).value)"
          class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
        >
          <option value="todos">Todos los estados</option>
          <option value="activo">Activos</option>
          <option value="suspendido">Suspendidos</option>
          <option value="bloqueado">Bloqueados / Vetados</option>
        </select>
      </div>

      <div class="sh-card overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-4 py-3 font-semibold">Usuario</th>
                <th class="px-4 py-3 font-semibold">Rol</th>
                <th class="px-4 py-3 font-semibold">Distrito</th>
                <th class="px-4 py-3 font-semibold">Calificación</th>
                <th class="px-4 py-3 font-semibold">Estado</th>
                <th class="px-4 py-3 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @for (u of filteredUsers(); track u.id) {
                <tr class="hover:bg-zinc-50/70">
                  <td class="px-4 py-3">
                    <p class="font-bold text-zinc-900">{{ u.name }}</p>
                    <p class="text-zinc-500">{{ u.email }} · {{ u.extra }}</p>
                  </td>
                  <td class="px-4 py-3 capitalize font-medium text-zinc-700">{{ u.role }}</td>
                  <td class="px-4 py-3 text-zinc-600">{{ u.district }}</td>
                  <td class="px-4 py-3 font-mono-tabular font-semibold text-fuchsia-700">
                    {{ u.rating.toFixed(1) }}
                  </td>
                  <td class="px-4 py-3">
                    <span
                      class="inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold capitalize"
                      [class.bg-emerald-50]="u.status === 'activo'"
                      [class.text-emerald-800]="u.status === 'activo'"
                      [class.border-emerald-200]="u.status === 'activo'"
                      [class.bg-amber-50]="u.status === 'suspendido'"
                      [class.text-amber-800]="u.status === 'suspendido'"
                      [class.border-amber-200]="u.status === 'suspendido'"
                      [class.bg-rose-50]="u.status === 'bloqueado'"
                      [class.text-rose-800]="u.status === 'bloqueado'"
                      [class.border-rose-200]="u.status === 'bloqueado'"
                    >
                      {{ u.status }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                    @if (u.status !== 'activo') {
                      <button
                        type="button"
                        (click)="store.setUserAccountStatus(u.role, u.id, 'activo')"
                        class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                      >
                        Reactivar
                      </button>
                    }
                    @if (u.status === 'activo') {
                      <button
                        type="button"
                        (click)="store.setUserAccountStatus(u.role, u.id, 'suspendido')"
                        class="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 font-semibold"
                      >
                        Suspender
                      </button>
                    }
                    @if (u.status !== 'bloqueado') {
                      <button
                        type="button"
                        (click)="store.setUserAccountStatus(u.role, u.id, 'bloqueado')"
                        class="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold"
                      >
                        Bloquear
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `,
})
export class AdminUsers {
  readonly store = inject(ServiceHubStore);

  readonly query = signal('');
  readonly roleFilter = signal<'todos' | 'cliente' | 'profesional'>('todos');
  readonly statusFilter = signal<'todos' | 'activo' | 'suspendido' | 'bloqueado'>('todos');

  readonly filteredUsers = computed<UnifiedUserRow[]>(() => {
    const clients: UnifiedUserRow[] = this.store.clients().map((c) => ({
      id: c.id,
      role: 'cliente',
      name: c.name,
      email: c.email,
      phone: c.phone,
      district: c.district,
      rating: c.rating,
      status: c.accountStatus,
      extra: `${c.contractsCount} contratos`,
    }));

    const pros: UnifiedUserRow[] = this.store.professionals().map((p) => ({
      id: p.id,
      role: 'profesional',
      name: p.name,
      email: p.email,
      phone: p.phone,
      district: p.primaryDistrict,
      rating: p.rating,
      status: p.accountStatus,
      extra: `${p.primarySpecialty} (${p.approvalStatus})`,
    }));

    const q = this.query().trim().toLowerCase();
    return [...clients, ...pros].filter((u) => {
      if (this.roleFilter() !== 'todos' && u.role !== this.roleFilter()) return false;
      if (this.statusFilter() !== 'todos' && u.status !== this.statusFilter()) return false;
      if (q) {
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.district.toLowerCase().includes(q)
        );
      }
      return true;
    });
  });
}
