import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { DEFAULT_LIMA_CENTER, GeoPoint, UrgencyLevel } from '../../core/models/servicehub.models';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';

@Component({
  selector: 'app-open-request-modal',
  imports: [ReactiveFormsModule, AppIcon, MapView, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Crear solicitud abierta multi-técnico"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
      (keydown.escape)="closed.emit()"
    >
      <div class="w-full max-w-2xl bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div class="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-3 bg-orange-50/60">
          <div>
            <p class="text-xs font-bold text-orange-700">Asignación inteligente multi-técnico</p>
            <h2 class="text-lg font-bold text-zinc-900">Publicar solicitud abierta al mejor técnico disponible</h2>
          </div>
          <button
            type="button"
            (click)="closed.emit()"
            aria-label="Cerrar ventana de solicitud abierta"
            class="min-h-[40px] min-w-[40px] rounded-lg border border-zinc-200 bg-white flex items-center justify-center text-zinc-600 hover:bg-zinc-50 cursor-pointer"
          >
            <app-icon name="x" [size]="18" />
          </button>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()" class="p-6 overflow-y-auto space-y-4 text-xs">
          <div class="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-950 leading-relaxed">
            Enviamos tu solicitud simultáneamente a los técnicos verificados mejor puntuados (distancia GPS real, calificación, disponibilidad en agenda y tiempo de respuesta). <strong>El primero que acepte gana</strong> y pasarán a confirmar o negociar el precio contigo.
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label for="or-spec" class="block font-semibold text-zinc-700 mb-1">Especialidad requerida</label>
              <select
                id="or-spec"
                formControlName="specialtyId"
                class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 bg-white text-sm"
              >
                @for (sp of store.specialtiesList(); track sp.id) {
                  <option [value]="sp.id">{{ sp.nombre }}</option>
                }
              </select>
            </div>
            <div>
              <label for="or-dist" class="block font-semibold text-zinc-700 mb-1">Distrito</label>
              <select
                id="or-dist"
                formControlName="district"
                class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 bg-white text-sm"
              >
                @for (d of store.config().coverageZones; track d) {
                  <option [value]="d">{{ d }}</option>
                }
              </select>
            </div>
          </div>

          <div>
            <label for="or-title" class="block font-semibold text-zinc-700 mb-1">Resumen breve del servicio</label>
            <input
              id="or-title"
              type="text"
              formControlName="title"
              placeholder="Ej. Instalación urgente de llave térmica diferencial"
              class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 text-sm"
            />
          </div>

          <div>
            <label for="or-desc" class="block font-semibold text-zinc-700 mb-1">Descripción detallada</label>
            <textarea
              id="or-desc"
              rows="3"
              formControlName="description"
              placeholder="Describe el problema, materiales y referencias de acceso..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm"
            ></textarea>
          </div>

          <div>
            <label for="or-addr" class="block font-semibold text-zinc-700 mb-1">Dirección del servicio</label>
            <input
              id="or-addr"
              type="text"
              formControlName="address"
              placeholder="Av. / Calle / Jr. y número"
              class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 text-sm"
            />
          </div>

          <app-map-view
            title="Ubicación exacta para calcular cercanía real"
            [clientLocation]="pickedLocation()"
            [interactivePin]="true"
            footerNote="Toca en el mapa para ajustar el punto exacto"
            (locationPicked)="pickedLocation.set($event)"
          />

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label for="or-date" class="block font-semibold text-zinc-700 mb-1">Fecha</label>
              <input id="or-date" type="date" formControlName="scheduledDate" class="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-200 text-sm" />
            </div>
            <div>
              <label for="or-time" class="block font-semibold text-zinc-700 mb-1">Hora</label>
              <input id="or-time" type="time" formControlName="scheduledTime" class="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-200 text-sm" />
            </div>
            <div>
              <label for="or-urg" class="block font-semibold text-zinc-700 mb-1">Prioridad</label>
              <select id="or-urg" formControlName="urgency" class="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-200 bg-white text-sm">
                <option value="normal">Normal</option>
                <option value="prioritario">Prioritario</option>
                <option value="emergencia">Emergencia</option>
              </select>
            </div>
            <div>
              <label for="or-budget" class="block font-semibold text-zinc-700 mb-1">Presupuesto (S/)</label>
              <input id="or-budget" type="number" min="30" formControlName="proposedBudget" class="w-full min-h-[42px] px-2.5 rounded-xl border border-zinc-200 text-sm font-mono-tabular" />
            </div>
          </div>

          <div class="flex justify-end gap-2.5 pt-3 border-t border-zinc-200">
            <button
              type="button"
              (click)="closed.emit()"
              class="min-h-[42px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="form.invalid || submitting()"
              class="min-h-[42px] px-5 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <app-icon name="send" [size]="15" />
              <span>{{ submitting() ? 'Difundiendo...' : 'Difundir a los mejores técnicos' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class OpenRequestModal {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly closed = output<void>();
  readonly submitting = signal(false);
  readonly pickedLocation = signal<GeoPoint>(
    this.store.activeClient()?.location ?? { ...DEFAULT_LIMA_CENTER },
  );

  private readonly defaultSlot = new Date(Date.now() + 90 * 60 * 1000);

  readonly form = this.fb.nonNullable.group({
    specialtyId: [this.store.specialtiesList()[0]?.id ?? 1, [Validators.required]],
    district: [this.store.activeClient()?.district ?? this.store.config().coverageZones[0] ?? 'Miraflores', [Validators.required]],
    title: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(120)]],
    description: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(500)]],
    address: [this.store.activeClient()?.address ?? 'Av. Larco 345, Miraflores', [Validators.required, Validators.minLength(6)]],
    scheduledDate: [this.defaultSlot.toISOString().slice(0, 10), [Validators.required]],
    scheduledTime: [this.defaultSlot.toTimeString().slice(0, 5), [Validators.required]],
    urgency: ['prioritario' as UrgencyLevel, [Validators.required]],
    proposedBudget: [110, [Validators.required, Validators.min(30)]],
  });

  submit(): void {
    if (this.form.invalid || this.submitting()) return;
    if (!this.store.isAuthenticated() || this.store.activeRole() !== 'cliente') {
      this.store.pushToast('error', 'Inicia sesión como cliente para publicar una solicitud abierta.');
      return;
    }
    const v = this.form.getRawValue();
    const prioridad = v.urgency === 'emergencia' ? 'ALTA' : v.urgency === 'prioritario' ? 'MEDIA' : 'BAJA';
    this.submitting.set(true);

    this.api
      .createContract({
        titulo: v.title.trim(),
        descripcion: v.description.trim(),
        direccionServicio: v.address.trim(),
        latitudServicio: this.pickedLocation().lat,
        longitudServicio: this.pickedLocation().lng,
        distrito: v.district,
        prioridad,
        especialidadRequeridaId: Number(v.specialtyId),
        fechaProgramada: v.scheduledDate,
        horaProgramada: v.scheduledTime,
        presupuestoPropuesto: Number(v.proposedBudget),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.store.syncContractsFromBackend();
          this.store.pushToast(
            'success',
            'Solicitud abierta difundida a los técnicos mejor puntuados en tu zona.',
          );
          this.closed.emit();
          this.router.navigateByUrl('/cliente/solicitudes');
        },
        error: (err) => {
          this.submitting.set(false);
          this.store.pushToast(
            'error',
            err?.error?.message || err?.error?.error || 'No se pudo publicar la solicitud abierta.',
          );
        },
      });
  }
}
