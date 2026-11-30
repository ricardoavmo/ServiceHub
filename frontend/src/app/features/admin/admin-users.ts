import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { ApiService, BackendClienteDTO, BackendTecnicoDTO } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

interface UnifiedUserRow {
  id: number;
  role: 'cliente' | 'profesional';
  nombre: string;
  apellido: string;
  name: string;
  dni: string;
  email: string;
  phone: string;
  district: string;
  direccion: string;
  especialidadId?: number;
  rating: number;
  active: boolean;
  status: 'activo' | 'inactivo';
  extra: string;
}

@Component({
  selector: 'app-admin-users',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold text-zinc-900">Gestión de usuarios</h1>
          <p class="text-sm text-zinc-600 mt-1">
            Administra clientes y técnicos, registra nuevos perfiles, edita sus datos o gestiona su estado de cuenta.
          </p>
        </div>
        <button
          type="button"
          (click)="openCreateForm()"
          class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
        >
          <app-icon name="plus" [size]="15" />
          <span>Nuevo usuario</span>
        </button>
      </div>

      <!-- Create / Edit Form -->
      @if (showForm()) {
        <form
          [formGroup]="userForm"
          (ngSubmit)="saveUser()"
          class="sh-card p-5 space-y-4 border-orange-200 bg-orange-50/30"
        >
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-zinc-900">
              {{ editingUser() ? 'Editar usuario' : 'Registrar nuevo usuario' }}
            </h2>
            <button
              type="button"
              (click)="closeForm()"
              aria-label="Cerrar formulario"
              class="text-zinc-500 hover:text-zinc-800"
            >
              <app-icon name="x" [size]="16" />
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label for="u-role" class="block text-xs font-semibold text-zinc-700 mb-1">Tipo</label>
              <select
                id="u-role"
                formControlName="role"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
              >
                <option value="cliente">Cliente</option>
                <option value="profesional">Técnico</option>
              </select>
            </div>
            <div>
              <label for="u-nombre" class="block text-xs font-semibold text-zinc-700 mb-1">Nombre</label>
              <input
                id="u-nombre"
                type="text"
                formControlName="nombre"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
              />
            </div>
            <div>
              <label for="u-apellido" class="block text-xs font-semibold text-zinc-700 mb-1">Apellido</label>
              <input
                id="u-apellido"
                type="text"
                formControlName="apellido"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
              />
            </div>
            <div>
              <label for="u-dni" class="block text-xs font-semibold text-zinc-700 mb-1">DNI</label>
              <input
                id="u-dni"
                type="text"
                formControlName="dni"
                maxlength="20"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label for="u-email" class="block text-xs font-semibold text-zinc-700 mb-1">Email</label>
              <input
                id="u-email"
                type="email"
                formControlName="email"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
              />
            </div>
            <div>
              <label for="u-phone" class="block text-xs font-semibold text-zinc-700 mb-1">Teléfono</label>
              <input
                id="u-phone"
                type="text"
                formControlName="telefono"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
              />
            </div>
            <div>
              <label for="u-ciudad" class="block text-xs font-semibold text-zinc-700 mb-1">Ciudad</label>
              <select
                id="u-ciudad"
                formControlName="ciudad"
                (change)="onUserCityChange()"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
              >
                @for (c of store.citiesList(); track c) {
                  <option [value]="c">{{ c }}</option>
                }
              </select>
            </div>
            <div>
              <label for="u-distrito" class="block text-xs font-semibold text-zinc-700 mb-1">Distrito</label>
              <select
                id="u-distrito"
                formControlName="distrito"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
              >
                @for (d of store.getDistrictsByCity(userForm.controls.ciudad.value); track d) {
                  <option [value]="d">{{ d }}</option>
                }
              </select>
            </div>

            @if (userForm.controls.role.value === 'cliente') {
              <div>
                <label for="u-dir" class="block text-xs font-semibold text-zinc-700 mb-1">Dirección</label>
                <input
                  id="u-dir"
                  type="text"
                  formControlName="direccion"
                  placeholder="Av. / Calle..."
                  class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
                />
              </div>
            } @else {
              <div>
                <label for="u-esp" class="block text-xs font-semibold text-zinc-700 mb-1">Especialidad</label>
                <select
                  id="u-esp"
                  formControlName="especialidadId"
                  class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
                >
                  @for (esp of store.specialtiesList(); track esp.id) {
                    <option [value]="esp.id">{{ esp.nombre }}</option>
                  }
                </select>
              </div>
            }
          </div>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              (click)="closeForm()"
              class="min-h-[38px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="userForm.invalid || saving()"
              class="min-h-[38px] px-5 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <app-icon name="check" [size]="14" />
              <span>{{ editingUser() ? 'Guardar cambios' : 'Crear usuario' }}</span>
            </button>
          </div>
        </form>
      }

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
            placeholder="Buscar por nombre, DNI, correo o distrito..."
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
          <option value="profesional">Técnicos</option>
        </select>
        <select
          aria-label="Filtrar por estado"
          [value]="statusFilter()"
          (change)="statusFilter.set($any($event.target).value)"
          class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
        >
          <option value="todos">Todos los estados</option>
          <option value="activo">Activos</option>
          <option value="inactivo">Inactivos</option>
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
              @if (filteredUsers().length === 0) {
                <tr>
                  <td colspan="6" class="px-4 py-8 text-center text-xs text-zinc-500">
                    No se encontraron usuarios con los filtros seleccionados.
                  </td>
                </tr>
              } @else {
                @for (u of pagedUsers(); track u.role + '-' + u.id) {
                  <tr class="hover:bg-zinc-50/70">
                    <td class="px-4 py-3">
                      <p class="font-bold text-zinc-900">{{ u.name }}</p>
                      <p class="text-zinc-500">DNI {{ u.dni }} · {{ u.email }} · {{ u.extra }}</p>
                    </td>
                    <td class="px-4 py-3 capitalize font-medium text-zinc-700">
                      {{ u.role === 'profesional' ? 'Técnico' : 'Cliente' }}
                    </td>
                    <td class="px-4 py-3 text-zinc-600">{{ u.district }}</td>
                    <td class="px-4 py-3 font-mono-tabular font-semibold text-orange-700">
                      {{ u.rating.toFixed(1) }}
                    </td>
                    <td class="px-4 py-3">
                      <span
                        class="inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold capitalize"
                        [class.bg-orange-50]="u.active"
                        [class.text-orange-800]="u.active"
                        [class.border-orange-200]="u.active"
                        [class.bg-rose-50]="!u.active"
                        [class.text-rose-800]="!u.active"
                        [class.border-rose-200]="!u.active"
                      >
                        {{ u.status }}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        (click)="openEditForm(u)"
                        class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-700 font-semibold hover:bg-zinc-100"
                      >
                        Editar
                      </button>
                      @if (u.active) {
                        <button
                          type="button"
                          (click)="softDeleteUser(u)"
                          class="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100"
                        >
                          Dar de baja
                        </button>
                      } @else {
                        <button
                          type="button"
                          (click)="reactivateUser(u)"
                          class="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white font-semibold hover:bg-orange-700"
                        >
                          Reactivar
                        </button>
                      }
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="px-4 py-3 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="text-zinc-600">
            Página <strong class="font-mono-tabular text-zinc-900">{{ currentPage() + 1 }}</strong> de
            <strong class="font-mono-tabular text-zinc-900">{{ totalPages() }}</strong>
            ({{ filteredUsers().length }} usuarios)
          </span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              [disabled]="currentPage() === 0"
              (click)="prevPage()"
              class="min-h-[34px] px-3 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 disabled:opacity-45 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              [disabled]="currentPage() + 1 >= totalPages()"
              (click)="nextPage()"
              class="min-h-[34px] px-3 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 disabled:opacity-45 cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class AdminUsers implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  readonly clientsList = signal<BackendClienteDTO[]>([]);
  readonly prosList = signal<BackendTecnicoDTO[]>([]);
  readonly showForm = signal(false);
  readonly editingUser = signal<UnifiedUserRow | null>(null);
  readonly saving = signal(false);

  readonly query = signal('');
  readonly roleFilter = signal<'todos' | 'cliente' | 'profesional'>('todos');
  readonly statusFilter = signal<'todos' | 'activo' | 'inactivo'>('todos');
  readonly currentPage = signal(0);
  readonly pageSize = signal(10);

  readonly userForm = this.fb.nonNullable.group({
    role: ['cliente' as 'cliente' | 'profesional', [Validators.required]],
    nombre: [
      '',
      [Validators.required, Validators.minLength(2), Validators.pattern(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]{2,100}$/)],
    ],
    apellido: [
      '',
      [Validators.required, Validators.minLength(2), Validators.pattern(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]{2,100}$/)],
    ],
    dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
    email: [
      '',
      [Validators.required, Validators.pattern(/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/)],
    ],
    telefono: [
      '999000111',
      [Validators.required, Validators.pattern(/^(\+51[\s-]?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}$/)],
    ],
    ciudad: ['Lima', [Validators.required]],
    distrito: ['Miraflores', [Validators.required]],
    direccion: ['Av. Larco 123, Miraflores'],
    especialidadId: [1],
  });

  readonly filteredUsers = computed<UnifiedUserRow[]>(() => {
    const clients: UnifiedUserRow[] = this.clientsList().map((c) => {
      const isActive = c.activo !== false;
      return {
        id: c.id,
        role: 'cliente',
        nombre: c.nombre,
        apellido: c.apellido,
        name: `${c.nombre} ${c.apellido}`.trim(),
        dni: c.dni,
        email: c.email,
        phone: c.telefono ?? '',
        district: c.distrito ?? '',
        direccion: c.direccion ?? '',
        rating: c.calificacion ?? 5.0,
        active: isActive,
        status: isActive ? 'activo' : 'inactivo',
        extra: c.direccion ?? '',
      };
    });

    const pros: UnifiedUserRow[] = this.prosList().map((p) => {
      const isActive = p.estado !== 'INACTIVO';
      return {
        id: p.id,
        role: 'profesional',
        nombre: p.nombre,
        apellido: p.apellido,
        name: `${p.nombre} ${p.apellido}`.trim(),
        dni: p.dni,
        email: p.email ?? '',
        phone: p.telefono ?? '',
        district: p.distrito,
        direccion: '',
        especialidadId: p.especialidadId,
        rating: p.calificacion ?? 5.0,
        active: isActive,
        status: isActive ? 'activo' : 'inactivo',
        extra: `${p.especialidadNombre ?? 'General'} (${p.estado})`,
      };
    });

    const q = this.query().trim().toLowerCase();
    return [...clients, ...pros].filter((u) => {
      if (this.roleFilter() !== 'todos' && u.role !== this.roleFilter()) return false;
      if (this.statusFilter() !== 'todos' && u.status !== this.statusFilter()) return false;
      if (q) {
        return (
          u.name.toLowerCase().includes(q) ||
          u.dni.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.district.toLowerCase().includes(q)
        );
      }
      return true;
    });
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredUsers().length / this.pageSize())),
  );

  readonly pagedUsers = computed<UnifiedUserRow[]>(() => {
    const page = Math.min(this.currentPage(), this.totalPages() - 1);
    const start = Math.max(0, page) * this.pageSize();
    return this.filteredUsers().slice(start, start + this.pageSize());
  });

  prevPage(): void {
    this.currentPage.update((p) => Math.max(0, p - 1));
  }

  nextPage(): void {
    this.currentPage.update((p) => Math.min(this.totalPages() - 1, p + 1));
  }

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.api.getAllClients(true).subscribe({
      next: (list) => this.clientsList.set(list),
      error: () => undefined,
    });
    this.api.getAllPros(true).subscribe({
      next: (list) => this.prosList.set(list),
      error: () => undefined,
    });
  }

  onUserCityChange(): void {
    const city = this.userForm.controls.ciudad.value;
    const districts = this.store.getDistrictsByCity(city);
    if (districts.length > 0 && !districts.includes(this.userForm.controls.distrito.value)) {
      this.userForm.controls.distrito.setValue(districts[0]);
    }
  }

  openCreateForm(): void {
    this.editingUser.set(null);
    this.userForm.controls.role.enable();
    const defaultCity = this.store.citiesList()[0] ?? 'Lima';
    const defaultDistrict = this.store.getDistrictsByCity(defaultCity)[0] ?? 'Miraflores';
    this.userForm.reset({
      role: 'cliente',
      nombre: '',
      apellido: '',
      dni: '',
      email: '',
      telefono: '999000111',
      ciudad: defaultCity,
      distrito: defaultDistrict,
      direccion: 'Av. Principal 100',
      especialidadId: this.store.specialtiesList()[0]?.id ?? 1,
    });
    this.showForm.set(true);
  }

  openEditForm(u: UnifiedUserRow): void {
    this.editingUser.set(u);
    this.userForm.controls.role.disable();
    this.userForm.patchValue({
      role: u.role,
      nombre: u.nombre,
      apellido: u.apellido,
      dni: u.dni,
      email: u.email,
      telefono: u.phone,
      ciudad: this.store.getCityForDistrict(u.district),
      distrito: u.district,
      direccion: u.direccion || 'Av. Principal 100',
      especialidadId: u.especialidadId ?? this.store.specialtiesList()[0]?.id ?? 1,
    });
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.editingUser.set(null);
    this.userForm.controls.role.enable();
  }

  saveUser(): void {
    if (this.userForm.invalid || this.saving()) return;
    const v = this.userForm.getRawValue();
    const editing = this.editingUser();
    this.saving.set(true);

    if (v.role === 'cliente') {
      const dto = {
        nombre: v.nombre.trim(),
        apellido: v.apellido.trim(),
        dni: v.dni.trim(),
        email: v.email.trim(),
        telefono: v.telefono.trim(),
        distrito: v.distrito,
        direccion: v.direccion.trim() || 'Dirección registrada',
      };
      const req$ = editing
        ? this.api.updateClient(editing.id, dto)
        : this.api.createClient(dto);
      req$.subscribe({
        next: () => {
          this.saving.set(false);
          this.closeForm();
          this.loadUsers();
          this.store.pushToast('success', editing ? 'Cliente actualizado correctamente.' : 'Cliente registrado correctamente.');
        },
        error: (err) => {
          this.saving.set(false);
          this.store.pushToast('error', err?.error?.message || 'Error al guardar cliente.');
        },
      });
    } else {
      const dto = {
        nombre: v.nombre.trim(),
        apellido: v.apellido.trim(),
        dni: v.dni.trim(),
        email: v.email.trim(),
        telefono: v.telefono.trim(),
        distrito: v.distrito,
        especialidadId: Number(v.especialidadId),
        estado: 'DISPONIBLE',
      };
      const req$ = editing
        ? this.api.updateProProfile(editing.id, dto)
        : this.api.createPro(dto);
      req$.subscribe({
        next: () => {
          this.saving.set(false);
          this.closeForm();
          this.loadUsers();
          this.store.pushToast('success', editing ? 'Técnico actualizado correctamente.' : 'Técnico registrado correctamente.');
        },
        error: (err) => {
          this.saving.set(false);
          this.store.pushToast('error', err?.error?.message || 'Error al guardar técnico.');
        },
      });
    }
  }

  softDeleteUser(u: UnifiedUserRow): void {
    const req$ = u.role === 'cliente' ? this.api.deleteClient(u.id) : this.api.deletePro(u.id);
    req$.subscribe({
      next: () => {
        this.loadUsers();
        this.store.pushToast('info', `${u.name} fue desactivado correctamente.`);
      },
      error: (err) => {
        this.store.pushToast('error', err?.error?.message || 'No se pudo dar de baja al usuario.');
      },
    });
  }

  reactivateUser(u: UnifiedUserRow): void {
    const req$: Observable<unknown> =
      u.role === 'cliente' ? this.api.reactivateClient(u.id) : this.api.reactivatePro(u.id);
    req$.subscribe({
      next: () => {
        this.loadUsers();
        this.store.pushToast('success', `${u.name} fue reactivado correctamente.`);
      },
      error: (err: { error?: { message?: string } }) => {
        this.store.pushToast('error', err?.error?.message || 'No se pudo reactivar al usuario.');
      },
    });
  }
}
