import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, PLATFORM_ID, computed, effect, inject, input, output, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { DEFAULT_LIMA_CENTER, GeoPoint, ProfessionalProfile, UrgencyLevel, WORK_SAMPLE_IMAGE } from '../../core/models/servicehub.models';
import { GeocodingResult, GeocodingService } from '../../core/services/geocoding.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatLocalTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const futureDateTimeValidator: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const dateStr = group.get('scheduledDate')?.value as string | undefined;
  const timeStr = group.get('scheduledTime')?.value as string | undefined;
  if (!dateStr || !timeStr) return null;

  const selected = new Date(`${dateStr}T${timeStr}:00`);
  if (Number.isNaN(selected.getTime())) return { invalidDateTime: true };

  const now = new Date();
  now.setSeconds(0, 0);
  if (selected.getTime() < now.getTime()) {
    return { pastDateTime: true };
  }
  return null;
};

const MAX_TITLE_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_ADDRESS_LENGTH = 200;
const MIN_BUDGET = 30;
const MAX_BUDGET = 50000;

@Component({
  selector: 'app-request-service-modal',
  imports: [ReactiveFormsModule, AppIcon, MapView, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/45 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Solicitar servicio a domicilio"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
      (keydown.escape)="closed.emit()"
    >
      <div class="w-full max-w-2xl bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div class="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-semibold text-orange-700">Nueva solicitud directa</p>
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
            <div class="flex items-center justify-between mb-1.5">
              <label for="req-title" class="block text-xs font-semibold text-zinc-700">
                Resumen breve del problema
              </label>
              <span class="text-[11px] text-zinc-400">
                {{ form.controls.title.value.length }}/{{ maxTitleLength }}
              </span>
            </div>
            <input
              id="req-title"
              type="text"
              formControlName="title"
              [attr.maxlength]="maxTitleLength"
              placeholder="Ej. Fuga en tubería de lavadero y cambio de llave"
              class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
            />
            @if (form.controls.title.touched && form.controls.title.errors) {
              <p class="text-xs text-rose-600 mt-1">
                Ingresa un título descriptivo (entre 6 y {{ maxTitleLength }} caracteres).
              </p>
            }
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label for="req-desc" class="block text-xs font-semibold text-zinc-700">
                Descripción detallada
              </label>
              <span
                class="text-[11px]"
                [class.text-rose-600]="form.controls.description.value.length >= maxDescriptionLength"
                [class.text-zinc-400]="form.controls.description.value.length < maxDescriptionLength"
              >
                {{ form.controls.description.value.length }}/{{ maxDescriptionLength }}
              </span>
            </div>
            <textarea
              id="req-desc"
              rows="3"
              formControlName="description"
              [attr.maxlength]="maxDescriptionLength"
              placeholder="Explica qué ocurre, desde cuándo y si cuentas con repuestos..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
            ></textarea>
            @if (form.controls.description.touched && form.controls.description.errors) {
              <p class="text-xs text-rose-600 mt-1">
                @if (form.controls.description.errors['maxlength']) {
                  La descripción no puede superar los {{ maxDescriptionLength }} caracteres.
                } @else {
                  Describe el problema (mínimo 15 caracteres, máximo {{ maxDescriptionLength }}).
                }
              </p>
            }
          </div>

          <!-- City, District & Address (restricted to technician's coverage) -->
          <div class="space-y-1.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="req-city" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Ciudad (cobertura del técnico)
                </label>
                <select
                  id="req-city"
                  formControlName="city"
                  (change)="onCityChange()"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm bg-white focus:outline-none focus:border-orange-500"
                >
                  @for (c of allowedCities(); track c) {
                    <option [value]="c">{{ c }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="req-district" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Distrito (cobertura del técnico)
                </label>
                <select
                  id="req-district"
                  formControlName="district"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm bg-white focus:outline-none focus:border-orange-500"
                >
                  @for (dist of getAllowedDistrictsForCity(form.controls.city.value); track dist) {
                    <option [value]="dist">{{ dist }}</option>
                  }
                </select>
              </div>
            </div>
            <p class="text-[11px] text-zinc-500">
              Solo se muestran las zonas donde {{ professional().name }} brinda cobertura.
            </p>
          </div>

          <div class="space-y-2">
            <label for="req-address" class="block text-xs font-semibold text-zinc-700">
              Dirección exacta (calle, número, dpto)
            </label>
            <div class="flex flex-col sm:flex-row gap-2">
              <input
                id="req-address"
                type="text"
                formControlName="address"
                [attr.maxlength]="maxAddressLength"
                (blur)="onAddressBlur()"
                (input)="onAddressInput()"
                placeholder="Ej. Av. Larco 345, Miraflores"
                class="flex-1 min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
              />
              <button
                type="button"
                (click)="searchAddressOnMap()"
                [disabled]="isGeocoding()"
                class="min-h-[44px] px-3.5 rounded-xl border border-orange-300 bg-orange-50 text-xs font-semibold text-orange-800 hover:bg-orange-100 inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <app-icon name="search" [size]="14" />
                <span>{{ isGeocoding() ? 'Buscando...' : 'Buscar en el mapa' }}</span>
              </button>
              <button
                type="button"
                (click)="useMyLocation()"
                [disabled]="isLocating()"
                class="min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <app-icon name="navigation" [size]="14" customClass="text-orange-600" />
                <span>{{ isLocating() ? 'Ubicando...' : 'Usar mi ubicación' }}</span>
              </button>
            </div>
            @if (form.controls.address.touched && form.controls.address.errors) {
              <p class="text-xs text-rose-600">La dirección es obligatoria (mínimo 6 caracteres).</p>
            }
            @if (geoMessage()) {
              <p class="text-xs" [class.text-rose-600]="geoMessageIsError()" [class.text-zinc-600]="!geoMessageIsError()">
                {{ geoMessage() }}
              </p>
            }
            @if (geocodeResults().length > 1) {
              <div class="rounded-xl border border-zinc-200 bg-zinc-50 divide-y divide-zinc-200 overflow-hidden">
                <p class="px-3 py-1.5 text-[11px] font-semibold text-zinc-600">
                  Selecciona el resultado más preciso:
                </p>
                @for (item of geocodeResults(); track item.displayName) {
                  <button
                    type="button"
                    (click)="selectGeocodeResult(item)"
                    class="w-full text-left px-3 py-2 text-xs text-zinc-800 hover:bg-orange-50 flex items-start gap-2 cursor-pointer"
                  >
                    <app-icon name="map-pin" [size]="14" customClass="text-orange-600 shrink-0 mt-0.5" />
                    <span class="line-clamp-2">{{ item.displayName }}</span>
                  </button>
                }
              </div>
            }
          </div>

          <div class="pb-2">
            <app-map-view
              title="Fijar ubicación exacta en el mapa"
              [clientLocation]="pickedLocation()"
              [proLocation]="professional().location"
              [proLabel]="professional().name.split(' ')[0]"
              [interactivePin]="true"
              footerNote="Arrastra o toca en el mapa para ajustar el pin exacto"
              (locationPicked)="onPinMoved($event)"
            />
          </div>

          <!-- Date, time, urgency, budget -->
          <div class="pt-2">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label for="req-date" class="block text-xs font-semibold text-zinc-700 mb-1.5">Fecha</label>
                <input
                  id="req-date"
                  type="date"
                  formControlName="scheduledDate"
                  [min]="minDate"
                  class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
              <div>
                <label for="req-time" class="block text-xs font-semibold text-zinc-700 mb-1.5">Hora</label>
                <input
                  id="req-time"
                  type="time"
                  formControlName="scheduledTime"
                  [min]="form.controls.scheduledDate.value === minDate ? minTime : null"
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
                  <option value="prioritario">Prioritario</option>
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
                  [min]="minBudget"
                  [max]="maxBudget"
                  step="1"
                  (keydown)="blockInvalidNumberKeys($event)"
                  class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
                />
              </div>
            </div>

            @if ((form.controls.scheduledDate.touched || form.controls.scheduledTime.touched) && form.errors?.['pastDateTime']) {
              <p class="text-xs text-rose-600 mt-1.5">
                La fecha y hora programadas no pueden ser anteriores a la fecha y hora actual.
              </p>
            }
            @if (form.controls.proposedBudget.touched && form.controls.proposedBudget.errors) {
              <p class="text-xs text-rose-600 mt-1.5">
                @if (form.controls.proposedBudget.errors['max']) {
                  El presupuesto no puede superar S/ {{ maxBudget }}.
                } @else {
                  Ingresa un presupuesto válido y positivo (mínimo S/ {{ minBudget }}).
                }
              </p>
            }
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
              [disabled]="isSubmitting()"
              class="min-h-[44px] px-4 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="isSubmitting()"
              class="min-h-[44px] px-6 sh-btn-primary text-sm inline-flex items-center gap-2 disabled:opacity-60"
            >
              <app-icon name="send" [size]="16" />
              <span>{{ isSubmitting() ? 'Enviando...' : 'Enviar solicitud' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class RequestServiceModal implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly geocoding = inject(GeocodingService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly professional = input.required<ProfessionalProfile>();
  readonly closed = output<void>();

  readonly isGeocoding = signal(false);
  readonly isLocating = signal(false);
  readonly geocodeResults = signal<GeocodingResult[]>([]);
  readonly geoMessage = signal('');
  readonly geoMessageIsError = signal(false);
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  readonly allowedDistricts = computed(() => {
    const pro = this.professional();
    const list = pro.coverageDistricts?.length ? pro.coverageDistricts : [pro.primaryDistrict];
    return Array.from(new Set(list.filter(Boolean)));
  });

  readonly allowedCities = computed(() => {
    const cities = Array.from(
      new Set(this.allowedDistricts().map((d) => this.store.getCityForDistrict(d))),
    );
    return cities.length > 0 ? cities : [this.professional().primaryCity || 'Lima'];
  });

  readonly maxTitleLength = MAX_TITLE_LENGTH;
  readonly maxDescriptionLength = MAX_DESCRIPTION_LENGTH;
  readonly maxAddressLength = MAX_ADDRESS_LENGTH;
  readonly minBudget = MIN_BUDGET;
  readonly maxBudget = MAX_BUDGET;

  private readonly now = new Date();
  private readonly defaultSlot = new Date(this.now.getTime() + 60 * 60 * 1000);
  readonly minDate = formatLocalDate(this.now);
  readonly minTime = formatLocalTime(this.now);

  readonly isSubmitting = signal(false);
  readonly pickedLocation = signal<GeoPoint>(
    this.store.activeClient()?.location ?? { ...DEFAULT_LIMA_CENTER },
  );
  readonly attachedPhotos = signal<string[]>([WORK_SAMPLE_IMAGE]);

  readonly form = this.fb.nonNullable.group(
    {
      title: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(MAX_TITLE_LENGTH)]],
      description: [
        '',
        [Validators.required, Validators.minLength(15), Validators.maxLength(MAX_DESCRIPTION_LENGTH)],
      ],
      city: [
        this.store.getCityForDistrict(this.store.activeClient()?.district ?? 'Miraflores'),
        [Validators.required],
      ],
      district: [
        this.store.activeClient()?.district ?? this.store.config().coverageZones[0] ?? 'Miraflores',
        [Validators.required],
      ],
      address: [
        this.store.activeClient()?.address ?? 'Calle Schell 345, Dpto 502, Miraflores',
        [Validators.required, Validators.minLength(6), Validators.maxLength(MAX_ADDRESS_LENGTH)],
      ],
      scheduledDate: [formatLocalDate(this.defaultSlot), [Validators.required]],
      scheduledTime: [formatLocalTime(this.defaultSlot), [Validators.required]],
      urgency: ['prioritario' as UrgencyLevel, [Validators.required]],
      proposedBudget: [
        120,
        [Validators.required, Validators.min(MIN_BUDGET), Validators.max(MAX_BUDGET)],
      ],
    },
    { validators: [futureDateTimeValidator] },
  );

  constructor() {
    effect(() => {
      const pro = this.professional();
      const hasDistricts = this.store.districtsList().length > 0;
      const allowed = this.allowedDistricts();
      const currentDist = this.form.controls.district.value;
      const districtStillAllowed = !!currentDist && allowed.includes(currentDist);

      if (districtStillAllowed && (this.form.controls.city.dirty || this.form.controls.district.dirty)) {
        return;
      }

      const clientDistrict = this.store.activeClient()?.district;
      const nextDistrict =
        clientDistrict && allowed.includes(clientDistrict)
          ? clientDistrict
          : (pro.primaryDistrict && allowed.includes(pro.primaryDistrict)
              ? pro.primaryDistrict
              : (allowed[0] ?? pro.primaryDistrict));
      const nextCity = hasDistricts
        ? this.store.getCityForDistrict(nextDistrict)
        : (pro.primaryCity || this.store.getCityForDistrict(nextDistrict));
      this.form.patchValue({ city: nextCity, district: nextDistrict }, { emitEvent: false });
    });
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
    });
  }

  onAddressInput(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    const val = this.form.controls.address.value.trim();
    if (val.length < 6) return;
    this.debounceTimer = setTimeout(() => {
      void this.searchAddressOnMap(true);
    }, 600);
  }

  onAddressBlur(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    const val = this.form.controls.address.value.trim();
    if (val.length < 6) return;
    this.debounceTimer = setTimeout(() => {
      void this.searchAddressOnMap(true);
    }, 600);
  }

  async searchAddressOnMap(silent = false): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    const rawAddress = this.form.controls.address.value.trim();
    if (rawAddress.length < 3) {
      if (!silent) {
        this.geoMessageIsError.set(true);
        this.geoMessage.set('Escribe una dirección válida para buscarla en el mapa.');
      }
      return;
    }

    const district = this.form.controls.district.value;
    const city = this.form.controls.city.value || 'Lima';
    const query = rawAddress.toLowerCase().includes(district.toLowerCase())
      ? rawAddress
      : `${rawAddress}, ${district}`;

    this.isGeocoding.set(true);
    if (!silent) {
      this.geoMessage.set('');
      this.geoMessageIsError.set(false);
    }

    try {
      const results = await this.geocoding.search(query, city);
      this.geocodeResults.set(results);
      if (results.length === 0) {
        this.geoMessageIsError.set(false);
        this.geoMessage.set(
          'No encontramos esa dirección exacta; puedes fijar el pin manualmente en el mapa.',
        );
      } else {
        this.pickedLocation.set(results[0].location);
        this.geoMessageIsError.set(false);
        this.geoMessage.set(
          results.length === 1
            ? `Pin ubicado en: ${results[0].address}`
            : `Encontramos ${results.length} coincidencias. El pin se movió a la primera; puedes elegir otra debajo.`,
        );
      }
    } catch {
      if (!silent) {
        this.geoMessageIsError.set(true);
        this.geoMessage.set(
          'No se pudo consultar el servicio de mapas en este momento. Puedes fijar el pin manualmente.',
        );
      }
    } finally {
      this.isGeocoding.set(false);
    }
  }

  selectGeocodeResult(item: GeocodingResult): void {
    this.pickedLocation.set(item.location);
    this.geocodeResults.set([]);
    if (item.address && item.address.length >= 6) {
      this.form.controls.address.setValue(item.address);
    }
    this.tryApplyDistrict(item.district);
    this.geoMessageIsError.set(false);
    this.geoMessage.set(`Ubicación seleccionada: ${item.address}`);
  }

  async onPinMoved(point: GeoPoint): Promise<void> {
    this.pickedLocation.set(point);
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const rev = await this.geocoding.reverse(point);
      if (rev) {
        if (rev.address && rev.address.length >= 6) {
          this.form.controls.address.setValue(rev.address);
        }
        this.tryApplyDistrict(rev.district);
        this.geoMessageIsError.set(false);
        this.geoMessage.set(`Pin ajustado a: ${rev.address}`);
      }
    } catch {
      // Silencioso: el pin ya se actualizó manualmente
    }
  }

  useMyLocation(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.geoMessageIsError.set(true);
      this.geoMessage.set('Tu navegador no soporta geolocalización. Fija el pin manualmente en el mapa.');
      return;
    }

    this.isLocating.set(true);
    this.geoMessage.set('');
    this.geoMessageIsError.set(false);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point: GeoPoint = {
          lat: Math.round(pos.coords.latitude * 1_000_000) / 1_000_000,
          lng: Math.round(pos.coords.longitude * 1_000_000) / 1_000_000,
        };
        this.isLocating.set(false);
        void this.onPinMoved(point);
      },
      (err) => {
        this.isLocating.set(false);
        this.geoMessageIsError.set(true);
        if (err.code === err.PERMISSION_DENIED) {
          this.geoMessage.set(
            'Permiso de ubicación denegado. Habilita el GPS en tu navegador o fija el pin manualmente.',
          );
        } else if (err.code === err.TIMEOUT) {
          this.geoMessage.set(
            'Tiempo de espera agotado al obtener tu ubicación GPS. Intenta de nuevo o fija el pin en el mapa.',
          );
        } else {
          this.geoMessage.set(
            'No se pudo obtener tu ubicación actual. Puedes fijar el pin manualmente en el mapa.',
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  private tryApplyDistrict(candidate?: string): void {
    if (!candidate) return;
    const match = this.allowedDistricts().find(
      (d) => d.trim().toLowerCase() === candidate.trim().toLowerCase(),
    );
    if (match) {
      const city = this.store.getCityForDistrict(match);
      this.form.patchValue({ city, district: match });
    }
  }

  getAllowedDistrictsForCity(city: string): string[] {
    const cleanCity = city?.trim().toLowerCase();
    const filtered = this.allowedDistricts().filter(
      (d) => this.store.getCityForDistrict(d).trim().toLowerCase() === cleanCity,
    );
    return filtered.length > 0 ? filtered : this.allowedDistricts();
  }

  onCityChange(): void {
    const city = this.form.controls.city.value;
    const districts = this.getAllowedDistrictsForCity(city);
    if (districts.length > 0 && !districts.includes(this.form.controls.district.value)) {
      this.form.controls.district.setValue(districts[0]);
    }
  }

  blockInvalidNumberKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  onPhotoSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (inputEl.files?.length) {
      this.attachedPhotos.update((list) => [...list, WORK_SAMPLE_IMAGE]);
    }
  }

  submit(): void {
    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.isSubmitting.set(true);

    this.store.createServiceRequest(
      {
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
      },
      {
        onSuccess: () => {
          this.isSubmitting.set(false);
          this.closed.emit();
          this.router.navigateByUrl('/cliente/solicitudes');
        },
        onError: () => {
          this.isSubmitting.set(false);
        },
      },
    );
  }
}

