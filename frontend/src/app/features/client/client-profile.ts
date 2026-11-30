import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AccountVerificationPrivacyPanel } from '../../shared/account-verification-privacy-panel/account-verification-privacy-panel';
import { AppIcon } from '../../shared/icon/icon';
import { NotificationPreferencesPanel } from '../../shared/notification-preferences-panel/notification-preferences-panel';

@Component({
  selector: 'app-client-profile',
  imports: [ReactiveFormsModule, AppIcon, NotificationPreferencesPanel, AccountVerificationPrivacyPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Mi perfil</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Actualiza tus datos de contacto, dirección y foto de perfil. Tu DNI y nombre legal están protegidos por seguridad.
        </p>
      </div>

      @if (store.activeClient(); as cli) {
        <form
          [formGroup]="profileForm"
          (ngSubmit)="saveProfile()"
          class="sh-card p-6 space-y-6"
        >
          <!-- Avatar & Identity header -->
          <div class="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-zinc-100">
            <div class="relative shrink-0">
              @if (avatarPreview() || cli.avatarUrl) {
                <img
                  [src]="resolveAssetUrl(avatarPreview() || cli.avatarUrl || '')"
                  [alt]="cli.name"
                  class="w-20 h-20 rounded-2xl object-cover border border-zinc-200"
                />
              } @else {
                <div class="w-20 h-20 rounded-2xl bg-orange-100 text-orange-700 font-extrabold text-2xl flex items-center justify-center border border-orange-200">
                  {{ cli.name.slice(0, 2).toUpperCase() }}
                </div>
              }
            </div>

            <div class="space-y-1.5 flex-1">
              <p class="text-base font-bold text-zinc-900">{{ cli.name }}</p>
              <p class="text-xs text-zinc-500">
                Cliente verificado · Miembro desde {{ cli.joinedAt }}
              </p>
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <label class="px-3.5 py-2 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 text-xs font-semibold hover:bg-orange-100 cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                  <app-icon name="camera" [size]="14" />
                  <span>{{ uploadingPhoto() ? 'Subiendo foto...' : 'Cambiar foto de perfil' }}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    class="hidden"
                    (change)="onAvatarSelected($event)"
                  />
                </label>
              </div>
            </div>
          </div>

          <!-- Protected identity fields (read-only) -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
            <div>
              <span class="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 mb-1">
                <app-icon name="lock" [size]="12" />
                <span>Nombre completo (no editable)</span>
              </span>
              <p class="text-sm font-bold text-zinc-800">{{ cli.name }}</p>
            </div>
            <div>
              <span class="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 mb-1">
                <app-icon name="lock" [size]="12" />
                <span>DNI (no editable)</span>
              </span>
              <p class="text-sm font-mono-tabular font-bold text-zinc-800">
                {{ cli.dni || 'Registrado y verificado' }}
              </p>
            </div>
          </div>

          <!-- Editable account fields -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="cp-username" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Nombre de usuario
              </label>
              <input
                id="cp-username"
                type="text"
                formControlName="username"
                placeholder="Ej. roberto.gomez"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
              />
              <p class="text-[11px] text-zinc-500 mt-1">
                Debe ser único (3 a 30 caracteres: letras, números, punto o guión).
              </p>
            </div>

            <div>
              <label for="cp-email" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Correo electrónico
              </label>
              <input
                id="cp-email"
                type="email"
                formControlName="email"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
              />
            </div>

            <div>
              <label for="cp-phone" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Teléfono / celular
              </label>
              <input
                id="cp-phone"
                type="tel"
                formControlName="telefono"
                placeholder="999 888 777"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm font-mono-tabular"
              />
            </div>

            <div>
              <label for="cp-address" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Dirección principal
              </label>
              <input
                id="cp-address"
                type="text"
                formControlName="direccion"
                placeholder="Av. / Calle / Jr. y número"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
              />
            </div>

            <div>
              <label for="cp-city" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Ciudad
              </label>
              <select
                id="cp-city"
                [value]="selectedCity()"
                (change)="onCityChange($any($event.target).value)"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
              >
                @for (city of store.citiesList(); track city) {
                  <option [value]="city">{{ city }}</option>
                }
              </select>
            </div>

            <div>
              <label for="cp-district" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Distrito
              </label>
              <select
                id="cp-district"
                formControlName="distrito"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
              >
                @for (dist of districtsForCity(); track dist) {
                  <option [value]="dist">{{ dist }}</option>
                }
              </select>
            </div>
          </div>

          @if (errorMessage()) {
            <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {{ errorMessage() }}
            </div>
          }

          <div class="flex justify-end pt-2 border-t border-zinc-100">
            <button
              type="submit"
              [disabled]="profileForm.invalid || saving()"
              class="min-h-[44px] px-6 sh-btn-primary text-xs inline-flex items-center gap-2 disabled:opacity-50"
            >
              <app-icon name="check" [size]="15" />
              <span>{{ saving() ? 'Guardando...' : 'Guardar cambios' }}</span>
            </button>
          </div>
        </form>

        <app-account-verification-privacy-panel
          [email]="cli.email"
          [phone]="cli.phone"
          [emailVerified]="cli.emailVerified"
          [phoneVerified]="cli.phoneVerified"
          (verifiedChange)="store.syncOwnClientFromBackend()"
        />

        <app-notification-preferences-panel />
      }
    </section>
  `,
})
export class ClientProfileView implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  readonly selectedCity = signal('Lima');
  readonly avatarPreview = signal('');
  readonly uploadingPhoto = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  private hydratedId = '';

  readonly districtsForCity = computed(() =>
    this.store.getDistrictsByCity(this.selectedCity()),
  );

  readonly profileForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]{3,30}$/)]],
    email: ['', [Validators.required, Validators.email]],
    telefono: ['', [Validators.required]],
    direccion: ['', [Validators.required, Validators.minLength(4)]],
    distrito: ['Miraflores', [Validators.required]],
  });

  constructor() {
    effect(() => {
      const cli = this.store.activeClient();
      if (cli && cli.id !== this.hydratedId) {
        this.hydratedId = cli.id;
        const city = cli.city || this.store.getCityForDistrict(cli.district) || 'Lima';
        this.selectedCity.set(city);
        this.avatarPreview.set(cli.avatarUrl ?? '');
        this.profileForm.patchValue({
          username: cli.username ?? '',
          email: cli.email ?? '',
          telefono: cli.phone ?? '',
          direccion: cli.address ?? '',
          distrito: cli.district ?? 'Miraflores',
        });
      }
    });
  }

  ngOnInit(): void {
    this.store.syncOwnClientFromBackend();
  }

  onCityChange(city: string): void {
    this.selectedCity.set(city);
    const list = this.store.getDistrictsByCity(city);
    if (list.length > 0) {
      this.profileForm.controls.distrito.setValue(list[0]);
    }
  }

  onAvatarSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingPhoto.set(true);
    this.api.uploadPublicFile(file, 'avatares').subscribe({
      next: (resp) => {
        this.avatarPreview.set(resp.url);
        this.uploadingPhoto.set(false);
        this.store.pushToast('success', 'Foto cargada. Haz clic en «Guardar cambios» para aplicarla.');
      },
      error: (err) => {
        this.uploadingPhoto.set(false);
        this.store.pushToast('error', err?.error?.error || 'No se pudo subir la foto.');
      },
    });
  }

  private readonly backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');

  resolveAssetUrl(url: string): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/assets/')) {
      return url;
    }
    return `${this.backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    const v = this.profileForm.getRawValue();
    this.store.updateMyAccountProfile(
      {
        username: v.username.trim(),
        email: v.email.trim(),
        telefono: v.telefono.trim(),
        direccion: v.direccion.trim(),
        ciudad: this.selectedCity(),
        distrito: v.distrito,
        avatarUrl: this.avatarPreview() || undefined,
      },
      (ok, err) => {
        this.saving.set(false);
        if (!ok && err) {
          this.errorMessage.set(err);
        }
      },
    );
  }
}
