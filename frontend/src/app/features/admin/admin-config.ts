import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

interface SpecialtyRow {
  id: number;
  nombre: string;
  descripcion?: string;
}

@Component({
  selector: 'app-admin-config',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Configuración, Especialidades y Auditoría</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Gestiona las especialidades disponibles, ajusta comisiones, textos legales y revisa la trazabilidad del sistema.
        </p>
      </div>

      <!-- Gestión de Especialidades -->
      <div class="sh-card p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-zinc-900">Catálogo de Especialidades</h2>
            <p class="text-xs text-zinc-500">
              Agrega, edita o elimina las especialidades de servicio disponibles en la plataforma.
            </p>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-zinc-100 text-xs font-mono-tabular font-semibold text-zinc-700">
            {{ specialties().length }} registradas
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
                <th class="px-4 py-2.5 font-semibold">Nombre</th>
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

          <div>
            <label for="cfg-cats" class="block text-xs font-semibold text-zinc-700 mb-1">
              Categorías activas (separadas por coma)
            </label>
            <input
              id="cfg-cats"
              type="text"
              formControlName="categoriesText"
              class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 text-xs"
            />
          </div>

          <div>
            <label for="cfg-zones" class="block text-xs font-semibold text-zinc-700 mb-1">
              Zonas de cobertura (separadas por coma)
            </label>
            <input
              id="cfg-zones"
              type="text"
              formControlName="zonesText"
              class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 text-xs"
            />
          </div>

          <div>
            <label for="cfg-cancel" class="block text-xs font-semibold text-zinc-700 mb-1">
              Texto legal · Política de cancelación
            </label>
            <textarea
              id="cfg-cancel"
              rows="2"
              formControlName="cancellationPolicy"
              class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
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
              class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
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
          <div class="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            @for (entry of store.auditLogs(); track entry.id) {
              <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-0.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-zinc-900">{{ entry.action }}</span>
                  <span class="font-mono-tabular text-[11px] text-zinc-500">{{ entry.timestamp }}</span>
                </div>
                <p class="text-zinc-700">{{ entry.target }}</p>
                <p class="text-[11px] text-fuchsia-700 font-medium">Actor: {{ entry.actor }}</p>
              </div>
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

  readonly specialtyForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    descripcion: ['', [Validators.maxLength(255)]],
  });

  private readonly cfg = this.store.config();
  readonly configForm = this.fb.nonNullable.group({
    commissionPercent: [this.cfg.commissionPercent, [Validators.required, Validators.min(1)]],
    categoriesText: [this.cfg.categories.join(', '), [Validators.required]],
    zonesText: [this.cfg.coverageZones.join(', '), [Validators.required]],
    cancellationPolicy: [this.cfg.cancellationPolicy, [Validators.required]],
    dataProtectionText: [this.cfg.dataProtectionText, [Validators.required]],
  });

  ngOnInit(): void {
    this.loadSpecialties();
  }

  loadSpecialties(): void {
    this.api.getSpecialties().subscribe({
      next: (list) => {
        this.specialties.set(list);
        this.store.specialtiesList.set(list);
        this.store.config.update((c) => ({ ...c, categories: list.map((s) => s.nombre) }));
        this.configForm.patchValue({ categoriesText: list.map((s) => s.nombre).join(', ') });
      },
      error: () => {
        this.store.pushToast('error', 'No se pudo cargar el catálogo de especialidades.');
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

  saveConfig(): void {
    if (this.configForm.invalid) return;
    const v = this.configForm.getRawValue();
    this.store.updatePlatformConfig({
      commissionPercent: Number(v.commissionPercent),
      categories: v.categoriesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      coverageZones: v.zonesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      cancellationPolicy: v.cancellationPolicy,
      dataProtectionText: v.dataProtectionText,
    });
  }
}
