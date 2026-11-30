import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

interface SpecialtyRow {
  id: number;
  nombre: string;
  descripcion?: string;
}

interface CityCoverageRow {
  city: string;
  districts: { id: number; nombre: string }[];
}

@Component({
  selector: 'app-admin-config',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Configuración, Especialidades y Cobertura</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Administra especialidades, ciudades y distritos de cobertura, comisiones, textos legales y actividad reciente.
        </p>
      </div>

      <!-- 1. Catálogo de Especialidades (Tabla) -->
      <div class="sh-card p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-zinc-900">Catálogo de Especialidades</h2>
            <p class="text-xs text-zinc-500">
              Agrega, edita o elimina las especialidades de servicio disponibles en la plataforma.
            </p>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-xs font-mono-tabular font-semibold text-orange-800">
            {{ specialties().length }} activas
          </span>
        </div>

        <form
          [formGroup]="specialtyForm"
          (ngSubmit)="saveSpecialty()"
          class="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-zinc-50 border border-zinc-200 items-end"
        >
          <div class="md:col-span-4">
            <label for="esp-name" class="block text-xs font-semibold text-zinc-700 mb-1">
              Nombre de especialidad
            </label>
            <input
              id="esp-name"
              type="text"
              formControlName="nombre"
              maxlength="100"
              placeholder="Ej. Carpintería, Pintura..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
          </div>
          <div class="md:col-span-5">
            <label for="esp-desc" class="block text-xs font-semibold text-zinc-700 mb-1">
              Descripción
            </label>
            <input
              id="esp-desc"
              type="text"
              formControlName="descripcion"
              maxlength="255"
              placeholder="Breve detalle del servicio técnico..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
          </div>
          <div class="md:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              [disabled]="specialtyForm.invalid || savingSpecialty()"
              class="flex-1 min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <app-icon [name]="editingSpecialtyId() ? 'check' : 'plus'" [size]="14" />
              <span>{{ editingSpecialtyId() ? 'Actualizar' : 'Crear' }}</span>
            </button>
            @if (editingSpecialtyId()) {
              <button
                type="button"
                (click)="cancelEditSpecialty()"
                class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
              >
                Cancelar
              </button>
            }
          </div>
        </form>

        <div class="overflow-x-auto border border-zinc-200 rounded-xl">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-4 py-2.5 font-semibold w-16">ID</th>
                <th class="px-4 py-2.5 font-semibold">Especialidad</th>
                <th class="px-4 py-2.5 font-semibold">Descripción</th>
                <th class="px-4 py-2.5 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @for (esp of specialties(); track esp.id) {
                <tr class="hover:bg-zinc-50/70">
                  <td class="px-4 py-2.5 font-mono-tabular text-zinc-500">#{{ esp.id }}</td>
                  <td class="px-4 py-2.5 font-bold text-zinc-900">{{ esp.nombre }}</td>
                  <td class="px-4 py-2.5 text-zinc-600">{{ esp.descripcion || '—' }}</td>
                  <td class="px-4 py-2.5 text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="startEditSpecialty(esp)"
                        class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        (click)="deleteSpecialty(esp)"
                        class="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- 2. Zonas de Cobertura: Ciudades y Distritos (Tabla) -->
      <div class="sh-card p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-zinc-900">Zonas de cobertura (Ciudades y Distritos)</h2>
            <p class="text-xs text-zinc-500">
              Visualiza todas las ciudades habilitadas con sus distritos y agrega nuevas zonas de atención.
            </p>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-xs font-mono-tabular font-semibold text-orange-800">
            {{ coverageByCity().length }} ciudades · {{ store.districtsList().length }} distritos
          </span>
        </div>

        <form
          [formGroup]="districtForm"
          (ngSubmit)="addDistrict()"
          class="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl bg-zinc-50 border border-zinc-200 items-end"
        >
          <div class="sm:col-span-4">
            <label for="dist-city" class="block text-xs font-semibold text-zinc-700 mb-1">
              Ciudad
            </label>
            <input
              id="dist-city"
              type="text"
              formControlName="zona"
              list="cities-datalist"
              placeholder="Ej. Piura, Lima, Arequipa..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
            <datalist id="cities-datalist">
              @for (c of store.citiesList(); track c) {
                <option [value]="c"></option>
              }
            </datalist>
          </div>
          <div class="sm:col-span-5">
            <label for="dist-name" class="block text-xs font-semibold text-zinc-700 mb-1">
              Nombre del distrito
            </label>
            <input
              id="dist-name"
              type="text"
              formControlName="nombre"
              placeholder="Ej. Tambogrande, Chorrillos..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
          </div>
          <div class="sm:col-span-3">
            <button
              type="submit"
              [disabled]="districtForm.invalid || savingDistrict()"
              class="w-full min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <app-icon name="plus" [size]="14" />
              <span>Agregar zona</span>
            </button>
          </div>
        </form>

        <div class="overflow-x-auto border border-zinc-200 rounded-xl">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-4 py-2.5 font-semibold w-36">Ciudad</th>
                <th class="px-4 py-2.5 font-semibold w-24 text-center">Distritos</th>
                <th class="px-4 py-2.5 font-semibold">Zonas habilitadas</th>
                <th class="px-4 py-2.5 font-semibold w-28 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @for (row of coverageByCity(); track row.city) {
                <tr class="hover:bg-zinc-50/70 align-top">
                  <td class="px-4 py-3 font-bold text-zinc-900 whitespace-nowrap">
                    <span class="inline-flex items-center gap-1.5">
                      <app-icon name="map-pin" [size]="14" customClass="text-orange-600 shrink-0" />
                      <span>{{ row.city }}</span>
                    </span>
                  </td>
                  <td class="px-4 py-3 text-center font-mono-tabular font-semibold text-zinc-600">
                    {{ row.districts.length }}
                  </td>
                  <td class="px-4 py-2.5">
                    <div class="flex flex-wrap gap-1.5">
                      @for (d of row.districts; track d.id) {
                        <span class="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-zinc-100 border border-zinc-200 text-[11px] font-medium text-zinc-800">
                          <span>{{ d.nombre }}</span>
                          <button
                            type="button"
                            (click)="removeDistrict(d.id, d.nombre)"
                            [attr.aria-label]="'Quitar distrito ' + d.nombre"
                            title="Quitar distrito"
                            class="w-4 h-4 rounded hover:bg-zinc-200 text-zinc-500 hover:text-zinc-900 inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <app-icon name="x" [size]="11" />
                          </button>
                        </span>
                      }
                    </div>
                  </td>
                  <td class="px-4 py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      (click)="removeCity(row.city)"
                      class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-600 hover:text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <app-icon name="trash" [size]="12" />
                      <span>Quitar</span>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- 3. Parámetros de plataforma & Auditoría -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          [formGroup]="configForm"
          (ngSubmit)="saveConfig()"
          class="lg:col-span-7 sh-card p-6 space-y-4"
        >
          <h2 class="text-base font-bold text-zinc-900">Parámetros de plataforma</h2>

          <div>
            <label for="cfg-comm" class="block text-xs font-semibold text-zinc-700 mb-1">
              Porcentaje de comisión ServiceHub (%)
            </label>
            <input
              id="cfg-comm"
              type="number"
              formControlName="commissionPercent"
              min="1"
              max="35"
              class="w-36 min-h-[42px] px-3 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
            />
          </div>

          <div class="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
            <h3 class="text-xs font-bold text-zinc-900">Reglas ejecutables de cancelación y No-Show</h3>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Gratis hasta (min antes)</label>
                <input type="number" formControlName="cancelFreeWindowMinutes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Franja parcial (min antes)</label>
                <input type="number" formControlName="cancelPartialWindowMinutes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Penalidad parcial (%)</label>
                <input type="number" formControlName="cancelPartialPenaltyPercent" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Penalidad tardía / ruta (%)</label>
                <input type="number" formControlName="cancelLatePenaltyPercent" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Tolerancia no-show (min)</label>
                <input type="number" formControlName="noShowGraceMinutes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Strikes para suspender</label>
                <input type="number" formControlName="noShowMaxStrikes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Días suspensión técnico</label>
                <input type="number" formControlName="noShowSuspensionDays" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Tarifa visita no-show (S/)</label>
                <input type="number" formControlName="clientNoShowVisitFee" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-zinc-600 mb-1">Radio GPS no-show (m)</label>
                <input type="number" formControlName="clientNoShowMaxDistanceMeters" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
            </div>
          </div>

          <div>
            <label for="cfg-cancel" class="block text-xs font-semibold text-zinc-700 mb-1">
              Texto legal · Política de cancelación
            </label>
            <textarea
              id="cfg-cancel"
              rows="2"
              formControlName="cancellationPolicy"
              class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-orange-500"
            ></textarea>
          </div>

          <div>
            <label for="cfg-privacy" class="block text-xs font-semibold text-zinc-700 mb-1">
              Texto legal · Ley de protección de datos
            </label>
            <textarea
              id="cfg-privacy"
              rows="2"
              formControlName="dataProtectionText"
              class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-orange-500"
            ></textarea>
          </div>

          <button type="submit" class="min-h-[44px] px-5 sh-btn-primary text-xs inline-flex items-center gap-2">
            <app-icon name="settings" [size]="15" />
            <span>Guardar configuración</span>
          </button>
        </form>

        <!-- Audit Log -->
        <div class="lg:col-span-5 sh-card p-5 space-y-4">
          <h2 class="text-base font-bold text-zinc-900">Registro de actividad (Auditoría)</h2>
          <div class="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            @if (store.auditLogs().length === 0) {
              <p class="text-xs text-zinc-500 py-4 text-center">Sin registros de actividad recientes.</p>
            } @else {
              @for (entry of store.auditLogs(); track entry.id) {
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-0.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-zinc-900">{{ entry.action }}</span>
                    <span class="font-mono-tabular text-[11px] text-zinc-500">{{ entry.timestamp }}</span>
                  </div>
                  <p class="text-zinc-700">{{ entry.target }}</p>
                  <p class="text-[11px] text-orange-700 font-medium">Actor: {{ entry.actor }}</p>
                </div>
              }
            }
          </div>
        </div>
      </div>
    </section>
  `,
})
export class AdminConfig implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  readonly specialties = signal<SpecialtyRow[]>([]);
  readonly editingSpecialtyId = signal<number | null>(null);
  readonly savingSpecialty = signal(false);
  readonly savingDistrict = signal(false);

  readonly coverageByCity = computed<CityCoverageRow[]>(() => {
    const groups = new Map<string, { id: number; nombre: string }[]>();
    for (const d of this.store.districtsList()) {
      const city = (d.zona || 'Lima').trim();
      const arr = groups.get(city) ?? [];
      arr.push({ id: d.id, nombre: d.nombre });
      groups.set(city, arr);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([city, districts]) => ({
        city,
        districts: [...districts].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      }));
  });

  readonly specialtyForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    descripcion: ['', [Validators.maxLength(255)]],
  });

  readonly districtForm = this.fb.nonNullable.group({
    zona: ['Piura', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
  });

  private readonly cfg = this.store.config();
  readonly configForm = this.fb.nonNullable.group({
    commissionPercent: [this.cfg.commissionPercent, [Validators.required, Validators.min(1), Validators.max(35)]],
    cancelFreeWindowMinutes: [120, [Validators.required, Validators.min(0)]],
    cancelPartialWindowMinutes: [30, [Validators.required, Validators.min(0)]],
    cancelPartialPenaltyPercent: [50, [Validators.required, Validators.min(0), Validators.max(100)]],
    cancelLatePenaltyPercent: [100, [Validators.required, Validators.min(0), Validators.max(100)]],
    noShowGraceMinutes: [30, [Validators.required, Validators.min(5)]],
    noShowMaxStrikes: [3, [Validators.required, Validators.min(1)]],
    noShowSuspensionDays: [7, [Validators.required, Validators.min(1)]],
    clientNoShowVisitFee: [35, [Validators.required, Validators.min(0)]],
    clientNoShowMaxDistanceMeters: [100, [Validators.required, Validators.min(10)]],
    cancellationPolicy: [this.cfg.cancellationPolicy, [Validators.required]],
    dataProtectionText: [this.cfg.dataProtectionText, [Validators.required]],
  });

  ngOnInit(): void {
    this.loadSpecialties();
    this.loadDistricts();
    this.api.getPublicConfig().subscribe({
      next: (res) => {
        const raw = res as unknown as Record<string, unknown>;
        this.configForm.patchValue({
          commissionPercent: Number(raw['commissionPercent'] ?? 12),
          cancelFreeWindowMinutes: Number(raw['cancelFreeWindowMinutes'] ?? 120),
          cancelPartialWindowMinutes: Number(raw['cancelPartialWindowMinutes'] ?? 30),
          cancelPartialPenaltyPercent: Number(raw['cancelPartialPenaltyPercent'] ?? 50),
          cancelLatePenaltyPercent: Number(raw['cancelLatePenaltyPercent'] ?? 100),
          noShowGraceMinutes: Number(raw['noShowGraceMinutes'] ?? 30),
          noShowMaxStrikes: Number(raw['noShowMaxStrikes'] ?? 3),
          noShowSuspensionDays: Number(raw['noShowSuspensionDays'] ?? 7),
          clientNoShowVisitFee: Number(raw['clientNoShowVisitFee'] ?? 35),
          clientNoShowMaxDistanceMeters: Number(raw['clientNoShowMaxDistanceMeters'] ?? 100),
          cancellationPolicy: String(raw['cancellationPolicy'] ?? ''),
          dataProtectionText: String(raw['dataProtectionText'] ?? ''),
        });
      },
      error: () => {},
    });
  }

  loadSpecialties(): void {
    this.api.getSpecialties().subscribe({
      next: (list) => {
        this.specialties.set(list);
        this.store.specialtiesList.set(list);
        this.store.config.update((c) => ({ ...c, categories: list.map((s) => s.nombre) }));
      },
      error: () => {
        this.store.pushToast('error', 'No se pudo cargar el catálogo de especialidades.');
      },
    });
  }

  loadDistricts(): void {
    this.api.getDistricts().subscribe({
      next: (list) => {
        this.store.districtsList.set(
          list.map((d) => ({ id: d.id, nombre: d.nombre, zona: d.zona || 'Lima' })),
        );
        this.store.config.update((c) => ({ ...c, coverageZones: list.map((d) => d.nombre) }));
      },
      error: () => {},
    });
  }

  addDistrict(): void {
    if (this.districtForm.invalid || this.savingDistrict()) return;
    const { zona, nombre } = this.districtForm.getRawValue();
    this.savingDistrict.set(true);
    this.api.createDistrict({ zona: zona.trim(), nombre: nombre.trim() }).subscribe({
      next: (created) => {
        this.savingDistrict.set(false);
        this.districtForm.controls.nombre.reset('');
        this.loadDistricts();
        this.store.pushToast('success', `Distrito "${created.nombre}" agregado en ${created.zona || zona}.`);
      },
      error: (err) => {
        this.savingDistrict.set(false);
        this.store.pushToast('error', err?.error?.message || 'No se pudo agregar el distrito.');
      },
    });
  }

  startEditSpecialty(esp: SpecialtyRow): void {
    this.editingSpecialtyId.set(esp.id);
    this.specialtyForm.patchValue({
      nombre: esp.nombre,
      descripcion: esp.descripcion ?? '',
    });
  }

  cancelEditSpecialty(): void {
    this.editingSpecialtyId.set(null);
    this.specialtyForm.reset({ nombre: '', descripcion: '' });
  }

  saveSpecialty(): void {
    if (this.specialtyForm.invalid || this.savingSpecialty()) return;
    const { nombre, descripcion } = this.specialtyForm.getRawValue();
    const payload = { nombre: nombre.trim(), descripcion: descripcion.trim() };
    const editId = this.editingSpecialtyId();
    this.savingSpecialty.set(true);

    const request$ = editId
      ? this.api.updateSpecialty(editId, payload)
      : this.api.createSpecialty(payload);

    request$.subscribe({
      next: (saved) => {
        this.savingSpecialty.set(false);
        this.cancelEditSpecialty();
        this.loadSpecialties();
        this.store.pushToast(
          'success',
          editId
            ? `Especialidad "${saved.nombre}" actualizada correctamente.`
            : `Especialidad "${saved.nombre}" creada correctamente.`,
        );
      },
      error: (err) => {
        this.savingSpecialty.set(false);
        const msg = err?.error?.message || 'No se pudo guardar la especialidad.';
        this.store.pushToast('error', msg);
      },
    });
  }

  deleteSpecialty(esp: SpecialtyRow): void {
    this.api.deleteSpecialty(esp.id).subscribe({
      next: () => {
        if (this.editingSpecialtyId() === esp.id) {
          this.cancelEditSpecialty();
        }
        this.loadSpecialties();
        this.store.pushToast('info', `Especialidad "${esp.nombre}" eliminada.`);
      },
      error: (err) => {
        const msg =
          err?.error?.message ||
          `No se pudo eliminar "${esp.nombre}" (puede estar en uso por técnicos o solicitudes).`;
        this.store.pushToast('error', msg);
      },
    });
  }

  removeDistrict(id: number, nombre: string): void {
    this.store.deleteDistrict(id, nombre);
  }

  removeCity(city: string): void {
    if (confirm(`¿Seguro que deseas quitar la ciudad "${city}" y todos sus distritos de la cobertura?`)) {
      this.store.deleteCity(city);
    }
  }

  saveConfig(): void {
    if (this.configForm.invalid) return;
    const v = this.configForm.getRawValue();
    this.api.updateAdminConfig({
      commissionPercent: Number(v.commissionPercent),
      cancelFreeWindowMinutes: Number(v.cancelFreeWindowMinutes),
      cancelPartialWindowMinutes: Number(v.cancelPartialWindowMinutes),
      cancelPartialPenaltyPercent: Number(v.cancelPartialPenaltyPercent),
      cancelLatePenaltyPercent: Number(v.cancelLatePenaltyPercent),
      noShowGraceMinutes: Number(v.noShowGraceMinutes),
      noShowMaxStrikes: Number(v.noShowMaxStrikes),
      noShowSuspensionDays: Number(v.noShowSuspensionDays),
      clientNoShowVisitFee: Number(v.clientNoShowVisitFee),
      clientNoShowMaxDistanceMeters: Number(v.clientNoShowMaxDistanceMeters),
      cancellationPolicy: v.cancellationPolicy,
      dataProtectionText: v.dataProtectionText,
    }).subscribe({
      next: () => {
        this.store.updatePlatformConfig({
          commissionPercent: Number(v.commissionPercent),
          categories: this.store.config().categories,
          coverageZones: this.store.config().coverageZones,
          cancellationPolicy: v.cancellationPolicy,
          dataProtectionText: v.dataProtectionText,
        });
      },
      error: () => this.store.pushToast('error', 'No se pudo guardar la configuración en el servidor.'),
    });
  }
}
