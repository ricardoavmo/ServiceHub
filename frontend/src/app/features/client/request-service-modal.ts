import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MapCoordinate, ProfessionalProfile, UrgencyLevel } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { WORK_SAMPLE_IMAGE } from '../../core/models/servicehub.models';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';

@Component({
  selector: 'app-request-service-modal',
  imports: [ReactiveFormsModule, AppIcon, MapView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/45 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Solicitar servicio a domicilio"
    >
      <div class="w-full max-w-2xl bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div class="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-semibold text-fuchsia-700">Nueva solicitud directa</p>
            <h2 class="text-lg font-bold text-zinc-900">
              Contratar a {{ professional().name }} · {{ professional().primarySpecialty }}
            </h2>
          </div>
          <button
            type="button"
            (click)="closed.emit()"
            aria-label="Cerrar formulario de solicitud"
            class="min-h-[40px] min-w-[40px] rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-600 hover:bg-zinc-50"
          >
            <app-icon name="x" [size]="18" />
          </button>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()" class="p-6 overflow-y-auto space-y-5">
          <div>
            <label for="req-title" class="block text-xs font-semibold text-zinc-700 mb-1.5">
              Resumen breve del problema
            </label>
            <input
              id="req-title"
              type="text"
              formControlName="title"
              placeholder="Ej. Fuga en tubería de lavadero y cambio de llave"
              class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
            />
            @if (form.controls.title.touched && form.controls.title.errors) {
              <p class="text-xs text-rose-600 mt-1">Ingresa un título descriptivo (mínimo 6 caracteres).</p>
            }
          </div>

          <div>
            <label for="req-desc" class="block text-xs font-semibold text-zinc-700 mb-1.5">
              Descripción detallada
            </label>
            <textarea
              id="req-desc"
              rows="3"
              formControlName="description"
              placeholder="Explica qué ocurre, desde cuándo y si cuentas con repuestos..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
            ></textarea>
            @if (form.controls.description.touched && form.controls.description.errors) {
              <p class="text-xs text-rose-600 mt-1">Describe el problema (mínimo 15 caracteres).</p>
            }
          </div>

          <!-- Address & Pin -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="req-district" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Distrito
              </label>
              <select
                id="req-district"
                formControlName="district"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm bg-white focus:outline-none focus:border-orange-500"
              >
                @for (dist of store.config().coverageZones; track dist) {
                  <option [value]="dist">{{ dist }}</option>
                }
              </select>
            </div>
            <div>
              <label for="req-address" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Dirección exacta (calle, número, dpto)
              </label>
              <input
                id="req-address"
                type="text"
                formControlName="address"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
              />
              @if (form.controls.address.touched && form.controls.address.errors) {
                <p class="text-xs text-rose-600 mt-1">La dirección es obligatoria.</p>
              }
            </div>
          </div>

          <app-map-view
            title="Fijar ubicación exacta en el mapa"
            [clientLocation]="pickedLocation()"
            [proLocation]="professional().location"
            [proLabel]="professional().name.split(' ')[0]"
            [interactivePin]="true"
            footerNote="Toca en cualquier punto del distrito para mover tu pin"
            (locationPicked)="pickedLocation.set($event)"
          />

          <!-- Date, time, urgency, budget -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label for="req-date" class="block text-xs font-semibold text-zinc-700 mb-1.5">Fecha</label>
              <input
                id="req-date"
                type="date"
                formControlName="scheduledDate"
                class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label for="req-time" class="block text-xs font-semibold text-zinc-700 mb-1.5">Hora</label>
              <input
                id="req-time"
                type="time"
                formControlName="scheduledTime"
                class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm"
              />
            </div>
            <div>
              <label for="req-urgency" class="block text-xs font-semibold text-zinc-700 mb-1.5">Urgencia</label>
              <select
                id="req-urgency"
                formControlName="urgency"
                class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm bg-white"
              >
                <option value="normal">Normal</option>
                <option value="prioritario">Prioritario (Hoy)</option>
                <option value="emergencia">Emergencia</option>
              </select>
            </div>
            <div>
              <label for="req-budget" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Presupuesto (S/)
              </label>
              <input
                id="req-budget"
                type="number"
                formControlName="proposedBudget"
                min="30"
                class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
              />
            </div>
          </div>

          <!-- Photos attachment -->
          <div class="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <img
                [src]="attachedPhotos()[0]"
                alt="Foto de referencia del problema"
                class="w-12 h-12 rounded-lg object-cover border border-zinc-200"
                referrerpolicy="no-referrer"
              />
              <div class="text-xs">
                <p class="font-semibold text-zinc-800">Fotos del problema ({{ attachedPhotos().length }})</p>
                <p class="text-zinc-500">Ayudan al técnico a cotizar con precisión</p>
              </div>
            </div>
            <label class="px-3 py-2 rounded-lg bg-white border border-zinc-200 text-xs font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 inline-flex items-center gap-1.5">
              <app-icon name="camera" [size]="15" />
              <span>Adjuntar foto</span>
              <input type="file" accept="image/*" class="hidden" (change)="onPhotoSelected($event)" />
            </label>
          </div>

          <div class="flex items-center justify-end gap-3 pt-2 border-t border-zinc-200">
            <button
              type="button"
              (click)="closed.emit()"
              class="min-h-[44px] px-4 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="min-h-[44px] px-6 sh-btn-primary text-sm inline-flex items-center gap-2"
            >
              <app-icon name="send" [size]="16" />
              <span>Enviar solicitud</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class RequestServiceModal {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly professional = input.required<ProfessionalProfile>();
  readonly closed = output<void>();

  readonly pickedLocation = signal<MapCoordinate>(
    this.store.activeClient()?.location ?? { x: 45, y: 63 },
  );
  readonly attachedPhotos = signal<string[]>([WORK_SAMPLE_IMAGE]);

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(6)]],
    description: ['', [Validators.required, Validators.minLength(15)]],
    district: [this.store.activeClient()?.district ?? 'Miraflores', [Validators.required]],
    address: [
      this.store.activeClient()?.address ?? 'Calle Schell 345, Dpto 502, Miraflores',
      [Validators.required, Validators.minLength(6)],
    ],
    scheduledDate: ['2026-11-17', [Validators.required]],
    scheduledTime: ['16:00', [Validators.required]],
    urgency: ['prioritario' as UrgencyLevel, [Validators.required]],
    proposedBudget: [120, [Validators.required, Validators.min(30)]],
  });

  onPhotoSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (inputEl.files?.length) {
      this.attachedPhotos.update((list) => [...list, WORK_SAMPLE_IMAGE]);
    }
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const created = this.store.createServiceRequest({
      proId: this.professional().id,
      title: v.title,
      description: v.description,
      district: v.district,
      address: v.address,
      clientLocation: this.pickedLocation(),
      scheduledDate: v.scheduledDate,
      scheduledTime: v.scheduledTime,
      urgency: v.urgency,
      proposedBudget: Number(v.proposedBudget),
      photos: this.attachedPhotos(),
    });
    if (created) {
      this.closed.emit();
      this.router.navigateByUrl('/cliente/solicitudes');
    }
  }
}
