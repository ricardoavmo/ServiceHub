import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-admin-config',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Configuración y registro de auditoría</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Ajusta comisiones, categorías de servicio, zonas de cobertura, textos legales y revisa la trazabilidad del sistema.
        </p>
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
export class AdminConfig {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);

  private readonly cfg = this.store.config();
  readonly configForm = this.fb.nonNullable.group({
    commissionPercent: [this.cfg.commissionPercent, [Validators.required, Validators.min(1)]],
    categoriesText: [this.cfg.categories.join(', '), [Validators.required]],
    zonesText: [this.cfg.coverageZones.join(', '), [Validators.required]],
    cancellationPolicy: [this.cfg.cancellationPolicy, [Validators.required]],
    dataProtectionText: [this.cfg.dataProtectionText, [Validators.required]],
  });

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
