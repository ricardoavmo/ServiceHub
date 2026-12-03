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
import { PortfolioWork } from '../../core/models/servicehub.models';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AccountVerificationPrivacyPanel } from '../../shared/account-verification-privacy-panel/account-verification-privacy-panel';
import { AppIcon } from '../../shared/icon/icon';
import { NotificationPreferencesPanel } from '../../shared/notification-preferences-panel/notification-preferences-panel';

@Component({
  selector: 'app-pro-profile-editor',
  imports: [ReactiveFormsModule, AppIcon, NotificationPreferencesPanel, AccountVerificationPrivacyPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Mi perfil profesional</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Actualiza tus datos de contacto, foto, tarifas, horario, especialidades y zonas de cobertura. Tu DNI y nombre legal están protegidos por seguridad.
        </p>
      </div>

      @if (store.activePro(); as pro) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            [formGroup]="profileForm"
            (ngSubmit)="saveProfile()"
            class="lg:col-span-7 sh-card p-6 space-y-6"
          >
            <!-- Avatar & Identity -->
            <div class="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-zinc-100">
              @if (avatarPreview() || pro.avatarUrl) {
                <img
                  [src]="resolveAssetUrl(avatarPreview() || pro.avatarUrl)"
                  [alt]="pro.name"
                  class="w-20 h-20 rounded-2xl object-cover border border-zinc-200 shrink-0"
                  referrerpolicy="no-referrer"
                />
              } @else {
                <div class="w-20 h-20 rounded-2xl bg-orange-100 text-orange-800 border border-orange-200 font-extrabold text-xl flex items-center justify-center shrink-0">
                  {{ pro.name.slice(0, 2).toUpperCase() }}
                </div>
              }
              <div class="space-y-1.5 flex-1">
                <p class="text-base font-bold text-zinc-900">{{ pro.name }}</p>
                <p class="text-xs text-zinc-500">
                  {{ pro.primarySpecialty }} · {{ pro.completedJobs }} trabajos completados
                </p>
                <label class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 text-xs font-semibold hover:bg-orange-100 cursor-pointer transition-colors">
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

            <!-- Protected read-only fields -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
              <div>
                <span class="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 mb-1">
                  <app-icon name="lock" [size]="12" />
                  <span>Nombre completo (no editable)</span>
                </span>
                <p class="text-sm font-bold text-zinc-800">{{ pro.name }}</p>
              </div>
              <div>
                <span class="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 mb-1">
                  <app-icon name="lock" [size]="12" />
                  <span>DNI (no editable)</span>
                </span>
                <p class="text-sm font-mono-tabular font-bold text-zinc-800">{{ pro.dni }}</p>
              </div>
            </div>

            <!-- Account & Contact -->
            <div class="space-y-4">
              <h2 class="text-sm font-bold text-zinc-900">Datos de cuenta y ubicación base</h2>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="pe-username" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Nombre de usuario
                  </label>
                  <input
                    id="pe-username"
                    type="text"
                    formControlName="username"
                    placeholder="Ej. carlos.tecnico"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label for="pe-email" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Correo electrónico
                  </label>
                  <input
                    id="pe-email"
                    type="email"
                    formControlName="email"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label for="pe-phone" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Teléfono / celular
                  </label>
                  <input
                    id="pe-phone"
                    type="tel"
                    formControlName="telefono"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label for="pe-address" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Dirección de referencia
                  </label>
                  <input
                    id="pe-address"
                    type="text"
                    formControlName="direccion"
                    placeholder="Av. / Calle / Jr. y número"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
                  />
                </div>
                <div>
                  <label for="pe-city" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Ciudad base
                  </label>
                  <select
                    id="pe-city"
                    [value]="selectedCity()"
                    (change)="onCityChange($any($event.target).value)"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
                  >
                    @for (city of store.citiesList(); track city) {
                      <option [value]="city" [selected]="city === selectedCity()">{{ city }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label for="pe-district" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Distrito base
                  </label>
                  <select
                    id="pe-district"
                    formControlName="distrito"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 bg-white text-sm"
                  >
                    @for (dist of districtsForBaseCity(); track dist) {
                      <option [value]="dist" [selected]="dist === profileForm.controls.distrito.value">{{ dist }}</option>
                    }
                  </select>
                </div>
              </div>
            </div>

            <!-- Operational Info -->
            <div class="space-y-4 pt-4 border-t border-zinc-100">
              <h2 class="text-sm font-bold text-zinc-900">Información operativa y cobertura</h2>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label for="pe-rate" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Tarifa referencial (S/)
                  </label>
                  <input
                    id="pe-rate"
                    type="number"
                    min="30"
                    formControlName="baseRate"
                    (keydown)="blockInvalidKeys($event)"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label for="pe-exp" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Años de experiencia
                  </label>
                  <input
                    id="pe-exp"
                    type="number"
                    min="1"
                    max="50"
                    formControlName="yearsExperience"
                    (keydown)="blockInvalidKeys($event)"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label for="pe-sched" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Horario de atención
                  </label>
                  <input
                    id="pe-sched"
                    type="text"
                    formControlName="schedule"
                    class="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label for="pe-bio" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Presentación profesional
                </label>
                <textarea
                  id="pe-bio"
                  rows="3"
                  formControlName="bio"
                  class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm"
                ></textarea>
              </div>

              <div>
                <span class="block text-xs font-semibold text-zinc-700 mb-2">Especialidades</span>
                <div class="flex flex-wrap gap-2">
                  @for (cat of store.config().categories; track cat) {
                    <button
                      type="button"
                      (click)="toggleSpecialty(cat)"
                      class="px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
                      [class.bg-orange-600]="selectedSpecialties().includes(cat)"
                      [class.text-white]="selectedSpecialties().includes(cat)"
                      [class.border-orange-600]="selectedSpecialties().includes(cat)"
                      [class.bg-white]="!selectedSpecialties().includes(cat)"
                      [class.border-zinc-200]="!selectedSpecialties().includes(cat)"
                    >
                      {{ cat }}
                    </button>
                  }
                </div>
              </div>

              <div class="space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-zinc-700">
                    Zonas de cobertura ({{ selectedDistricts().length }} seleccionadas)
                  </span>
                  <select
                    [value]="coverageCityFilter()"
                    (change)="coverageCityFilter.set($any($event.target).value)"
                    aria-label="Filtrar distritos por ciudad"
                    class="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700"
                  >
                    <option value="">Todas las ciudades</option>
                    @for (city of store.citiesList(); track city) {
                      <option [value]="city">{{ city }}</option>
                    }
                  </select>
                </div>
                <div class="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-2 rounded-xl bg-zinc-50 border border-zinc-200">
                  @for (dist of visibleCoverageDistricts(); track dist) {
                    <button
                      type="button"
                      (click)="toggleDistrict(dist)"
                      class="px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
                      [class.bg-orange-600]="selectedDistricts().includes(dist)"
                      [class.text-white]="selectedDistricts().includes(dist)"
                      [class.border-orange-600]="selectedDistricts().includes(dist)"
                      [class.bg-white]="!selectedDistricts().includes(dist)"
                      [class.text-zinc-700]="!selectedDistricts().includes(dist)"
                      [class.border-zinc-200]="!selectedDistricts().includes(dist)"
                    >
                      {{ dist }}
                    </button>
                  }
                </div>
              </div>
            </div>

            @if (errorMessage()) {
              <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {{ errorMessage() }}
              </div>
            }

            <button
              type="submit"
              [disabled]="profileForm.invalid || saving()"
              class="min-h-[44px] px-6 sh-btn-primary text-xs inline-flex items-center gap-2 disabled:opacity-50"
            >
              <app-icon name="check" [size]="15" />
              <span>{{ saving() ? 'Guardando...' : 'Guardar cambios del perfil' }}</span>
            </button>
          </form>

          <!-- Right column: Documents & Portfolio add -->
          <div class="lg:col-span-5 space-y-5">
            <div class="sh-card p-5 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-base font-bold text-zinc-900">Documentos privados de verificación</h2>
                <span class="px-2 py-0.5 rounded-md bg-zinc-100 text-[11px] font-semibold text-zinc-700">
                  {{ pro.approvalStatus }}
                </span>
              </div>
              @if (pro.approvalNote) {
                <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <span class="font-bold">Observación del administrador:</span> {{ pro.approvalNote }}
                </div>
              }
              <div class="space-y-2 text-xs">
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span class="font-medium text-zinc-800">DNI (frente)</span>
                  <span class="font-semibold text-orange-700 shrink-0">
                    {{ pro.documents.dniVerified ? 'Verificado' : 'En revisión' }}
                  </span>
                </div>
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span class="font-medium text-zinc-800">DNI (reverso)</span>
                  <span class="font-semibold text-orange-700 shrink-0">
                    {{ pro.documents.dniBackVerified ? 'Verificado' : 'En revisión' }}
                  </span>
                </div>
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span class="font-medium text-zinc-800">Selfie con DNI</span>
                  <span class="font-semibold text-orange-700 shrink-0">
                    {{ pro.documents.selfieVerified ? 'Verificado' : 'En revisión' }}
                  </span>
                </div>
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span class="font-medium text-zinc-800">Antecedentes / Certificado</span>
                  <span class="font-semibold text-orange-700 shrink-0">
                    {{ pro.documents.policeRecordVerified || pro.documents.specialtyCertVerified ? 'Verificado' : 'En revisión' }}
                  </span>
                </div>
              </div>
              <p class="text-[11px] text-zinc-500">
                Tus documentos se resguardan en almacenamiento privado con enlaces firmados de corta duración.
              </p>
            </div>

            <form
              [formGroup]="portfolioForm"
              (ngSubmit)="submitWork(pro.id)"
              class="sh-card p-5 space-y-4"
            >
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h2 class="text-base font-bold text-zinc-900">
                    {{ editingWorkId() ? 'Editar trabajo de galería' : 'Agregar trabajo a galería' }}
                  </h2>
                  <p class="text-xs text-zinc-500 mt-0.5">
                    Muestra evidencias reales de tus servicios para generar mayor confianza en los clientes.
                  </p>
                </div>
                @if (editingWorkId()) {
                  <button
                    type="button"
                    (click)="cancelEditWork()"
                    class="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer shrink-0"
                  >
                    Cancelar
                  </button>
                }
              </div>

              <div>
                <label for="pf-title" class="block text-xs font-semibold text-zinc-700 mb-1">
                  Título del trabajo
                </label>
                <input
                  id="pf-title"
                  type="text"
                  formControlName="title"
                  placeholder="Ej. Instalación de red Wi-Fi Mesh en 2 pisos"
                  class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label for="pf-city" class="block text-xs font-semibold text-zinc-700 mb-1">
                    Ciudad
                  </label>
                  <select
                    id="pf-city"
                    [value]="portfolioCity()"
                    (change)="onPortfolioCityChange($any($event.target).value)"
                    class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
                  >
                    @for (city of store.citiesList(); track city) {
                      <option [value]="city">{{ city }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label for="pf-district" class="block text-xs font-semibold text-zinc-700 mb-1">
                    Distrito
                  </label>
                  <select
                    id="pf-district"
                    formControlName="district"
                    class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
                  >
                    @for (dist of portfolioDistricts(); track dist) {
                      <option [value]="dist">{{ dist }}</option>
                    }
                  </select>
                </div>
              </div>

              <div>
                <label for="pf-desc" class="block text-xs font-semibold text-zinc-700 mb-1">
                  Descripción técnica
                </label>
                <textarea
                  id="pf-desc"
                  rows="2"
                  formControlName="description"
                  placeholder="Detalla qué trabajo realizaste, materiales usados y resultado..."
                  class="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs"
                ></textarea>
              </div>

              <div class="space-y-2">
                <span class="block text-xs font-semibold text-zinc-700">
                  Fotografía del trabajo realizado
                </span>
                @if (portfolioPhotoUrl()) {
                  <div class="relative rounded-xl overflow-hidden border border-zinc-200">
                    <img
                      [src]="resolveAssetUrl(portfolioPhotoUrl())"
                      alt="Vista previa del trabajo"
                      class="w-full h-36 object-cover"
                    />
                    <label class="absolute bottom-2 right-2 px-3 py-1.5 rounded-lg bg-white/95 border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-orange-50 cursor-pointer inline-flex items-center gap-1.5 shadow-sm">
                      <app-icon name="camera" [size]="13" customClass="text-orange-600" />
                      <span>Cambiar foto</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/avif"
                        class="hidden"
                        (change)="onPortfolioPhotoSelected($event)"
                      />
                    </label>
                  </div>
                } @else {
                  <label class="flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl border-2 border-dashed border-orange-200 bg-orange-50/40 hover:bg-orange-50 cursor-pointer text-center transition-colors">
                    <span class="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
                      <app-icon name="camera" [size]="18" />
                    </span>
                    <span class="text-xs font-semibold text-orange-800">
                      {{ uploadingPortfolioPhoto() ? 'Subiendo fotografía...' : 'Subir foto del trabajo' }}
                    </span>
                    <span class="text-[11px] text-zinc-500">JPG, PNG o WEBP</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/avif"
                      class="hidden"
                      (change)="onPortfolioPhotoSelected($event)"
                    />
                  </label>
                }
              </div>

              <button
                type="submit"
                [disabled]="portfolioForm.invalid || !portfolioPhotoUrl() || uploadingPortfolioPhoto()"
                class="w-full min-h-[42px] sh-btn-primary text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <app-icon [name]="editingWorkId() ? 'check' : 'plus'" [size]="15" />
                <span>
                  {{
                    editingWorkId()
                      ? 'Guardar cambios del trabajo'
                      : 'Publicar en portafolio (' + pro.portfolio.length + ')'
                  }}
                </span>
              </button>
            </form>

            <!-- Published Portfolio Works Management -->
            <div class="sh-card p-5 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <h2 class="text-base font-bold text-zinc-900">Mis trabajos publicados</h2>
                  <p class="text-[11px] text-zinc-500">Así los verán los clientes en tu perfil público.</p>
                </div>
                <span class="px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-xs font-bold text-orange-800">
                  {{ pro.portfolio.length }}
                </span>
              </div>

              @if (pro.portfolio.length === 0) {
                <p class="text-xs text-zinc-500 py-4 text-center rounded-xl bg-zinc-50 border border-dashed border-zinc-200">
                  Aún no has publicado trabajos en tu galería. Agrega el primero arriba.
                </p>
              } @else {
                <div class="space-y-3.5 max-h-[34rem] overflow-y-auto pr-1">
                  @for (work of pro.portfolio; track work.id) {
                    <article
                      class="rounded-2xl border overflow-hidden bg-white transition-all"
                      [class.border-orange-400]="editingWorkId() === work.id"
                      [class.ring-2]="editingWorkId() === work.id"
                      [class.ring-orange-100]="editingWorkId() === work.id"
                      [class.border-zinc-200]="editingWorkId() !== work.id"
                    >
                      <button
                        type="button"
                        (click)="previewWork.set(work)"
                        class="relative block w-full h-36 overflow-hidden group cursor-pointer text-left"
                      >
                        <img
                          [src]="resolveAssetUrl(work.imageUrl)"
                          [alt]="work.title"
                          class="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          referrerpolicy="no-referrer"
                        />
                        <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-white">
                          <span class="inline-flex items-center gap-1 font-medium truncate">
                            <app-icon name="map-pin" [size]="12" />
                            <span>{{ work.district }}</span>
                          </span>
                          <span class="font-mono-tabular text-white/90 shrink-0">{{ work.completedDate }}</span>
                        </div>
                      </button>

                      <div class="p-3.5 space-y-2.5">
                        <div class="space-y-1">
                          <h3 class="text-sm font-bold text-zinc-900 leading-snug">{{ work.title }}</h3>
                          <p class="text-xs text-zinc-600 leading-relaxed line-clamp-2">
                            {{ work.description }}
                          </p>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                          <button
                            type="button"
                            (click)="previewWork.set(work)"
                            class="px-2.5 py-1.5 rounded-lg bg-orange-50 border border-orange-200 text-xs font-semibold text-orange-800 hover:bg-orange-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <app-icon name="eye" [size]="13" />
                            <span>Vista previa</span>
                          </button>

                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              (click)="startEditWork(work)"
                              class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 cursor-pointer transition-colors"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              (click)="deleteWork(pro.id, work)"
                              aria-label="Eliminar trabajo"
                              class="px-2.5 py-1.5 rounded-lg border border-orange-200 bg-orange-50/70 text-xs font-semibold text-orange-800 hover:bg-orange-100 inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <app-icon name="trash" [size]="13" />
                              <span>Quitar</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  }
                </div>
              }
            </div>
          </div>
        </div>

        <app-account-verification-privacy-panel
          [email]="pro.email"
          [phone]="pro.phone"
          [emailVerified]="!!pro.emailVerified"
          [phoneVerified]="!!pro.phoneVerified"
          (verifiedChange)="store.syncOwnProFromBackend()"
        />

        <app-notification-preferences-panel />

        <!-- Portfolio Work Preview Modal (same style as client view + technician actions) -->
        @if (previewWork(); as pw) {
          <div
            class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-label="Vista previa del trabajo publicado"
            tabindex="0"
            (click)="previewWork.set(null)"
            (keydown.escape)="previewWork.set(null)"
          >
            <div
              class="w-full max-w-lg bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden"
              role="document"
              tabindex="-1"
              (click)="$event.stopPropagation()"
              (keydown)="$event.stopPropagation()"
            >
              <div class="relative h-64 bg-zinc-100">
                <img
                  [src]="resolveAssetUrl(pw.imageUrl)"
                  [alt]="pw.title"
                  class="w-full h-full object-cover"
                  referrerpolicy="no-referrer"
                />
                <button
                  type="button"
                  (click)="previewWork.set(null)"
                  aria-label="Cerrar vista previa"
                  class="absolute top-3 right-3 w-9 h-9 rounded-full bg-zinc-950/65 text-white flex items-center justify-center hover:bg-zinc-950 cursor-pointer transition-colors"
                >
                  <app-icon name="x" [size]="16" />
                </button>
              </div>
              <div class="p-5 space-y-3">
                <div class="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 font-semibold">
                    <app-icon name="map-pin" [size]="12" />
                    <span>{{ pw.district }}</span>
                  </span>
                  <span class="font-mono-tabular">{{ pw.completedDate }}</span>
                </div>
                <h3 class="text-lg font-bold text-zinc-900">{{ pw.title }}</h3>
                <p class="text-sm text-zinc-600 leading-relaxed whitespace-pre-line">{{ pw.description }}</p>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                  <button
                    type="button"
                    (click)="deleteWork(pro.id, pw)"
                    class="min-h-[38px] px-3.5 rounded-xl border border-orange-200 bg-orange-50/70 text-xs font-semibold text-orange-800 hover:bg-orange-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <app-icon name="trash" [size]="14" />
                    <span>Quitar</span>
                  </button>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      (click)="startEditWork(pw); previewWork.set(null)"
                      class="min-h-[38px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer transition-colors"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      (click)="previewWork.set(null)"
                      class="min-h-[38px] px-4 sh-btn-primary text-xs"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        }
      }
    </section>
  `,
})
export class ProProfileEditor implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  readonly selectedSpecialties = signal<string[]>([]);
  readonly selectedDistricts = signal<string[]>([]);
  readonly selectedCity = signal('Lima');
  readonly portfolioCity = signal('Lima');
  readonly portfolioPhotoUrl = signal('');
  readonly uploadingPortfolioPhoto = signal(false);
  readonly editingWorkId = signal<string | null>(null);
  readonly previewWork = signal<PortfolioWork | null>(null);
  private loadedPortfolioForId = '';
  readonly coverageCityFilter = signal('');
  readonly avatarPreview = signal('');
  readonly uploadingPhoto = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  private hydratedId = '';

  readonly districtsForBaseCity = computed(() => {
    const list = this.store.getDistrictsByCity(this.selectedCity());
    if (list.length > 0) return list;
    const current = this.store.activePro()?.primaryDistrict;
    return current ? [current] : [];
  });

  readonly portfolioDistricts = computed(() =>
    this.store.getDistrictsByCity(this.portfolioCity()),
  );

  readonly visibleCoverageDistricts = computed(() => {
    const city = this.coverageCityFilter();
    if (city) {
      return this.store.getDistrictsByCity(city);
    }
    return this.store.config().coverageZones;
  });

  readonly profileForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]{3,30}$/)]],
    email: ['', [Validators.required, Validators.email]],
    telefono: ['', [Validators.required]],
    direccion: [''],
    distrito: ['Miraflores', [Validators.required]],
    baseRate: [85, [Validators.required, Validators.min(30)]],
    yearsExperience: [3, [Validators.required, Validators.min(1), Validators.max(50)]],
    schedule: ['Lun a Sáb · 08:00 - 19:00', [Validators.required]],
    bio: ['', [Validators.required, Validators.minLength(10)]],
  });

  readonly portfolioForm = this.fb.nonNullable.group({
    title: ['', [Validators.required]],
    district: ['Miraflores', [Validators.required]],
    description: ['', [Validators.required]],
  });

  constructor() {
    effect(() => {
      const pro = this.store.activePro();
      if (!pro) return;
      if (this.store.districtsList().length === 0 && !pro.primaryDistrict) return;
      const city = pro.primaryCity || this.store.getCityForDistrict(pro.primaryDistrict) || 'Lima';
      if (pro.id !== this.loadedPortfolioForId) {
        this.loadedPortfolioForId = pro.id;
        this.store.syncProPortfolioFromBackend(pro.id);
      }
      if (pro.id !== this.hydratedId) {
        this.hydratedId = pro.id;
        this.selectedCity.set(city);
        this.selectedSpecialties.set([...pro.specialties]);
        this.selectedDistricts.set([...pro.coverageDistricts]);
        this.avatarPreview.set(pro.avatarUrl ?? '');
        this.profileForm.patchValue({
          username: pro.username ?? '',
          email: pro.email ?? '',
          telefono: pro.phone ?? '',
          direccion: pro.address ?? '',
          distrito: pro.primaryDistrict ?? 'Miraflores',
          baseRate: pro.baseRate ?? 85,
          yearsExperience: pro.yearsExperience ?? 3,
          schedule: pro.schedule ?? 'Lun a Sáb · 08:00 - 19:00',
          bio: pro.bio ?? '',
        });
        this.profileForm.markAsPristine();
      } else if (!this.profileForm.dirty) {
        this.selectedCity.set(city);
        this.selectedDistricts.set([...pro.coverageDistricts]);
        if (pro.avatarUrl) {
          this.avatarPreview.set(pro.avatarUrl);
        }
        if (pro.primaryDistrict) {
          this.profileForm.controls.distrito.setValue(pro.primaryDistrict, { emitEvent: false });
        }
      }
    });
  }

  ngOnInit(): void {
    this.store.syncOwnProFromBackend();
  }

  onCityChange(city: string): void {
    this.selectedCity.set(city);
    const list = this.store.getDistrictsByCity(city);
    if (list.length > 0) {
      this.profileForm.controls.distrito.setValue(list[0]);
    }
  }

  private readonly backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');

  onAvatarSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingPhoto.set(true);
    this.api.uploadPublicFile(file, 'avatares').subscribe({
      next: (resp) => {
        this.avatarPreview.set(resp.url);
        this.store.updateMyAccountProfile({ avatarUrl: resp.url }, () => {
          this.uploadingPhoto.set(false);
        });
      },
      error: (err) => {
        this.uploadingPhoto.set(false);
        this.store.pushToast('error', err?.error?.error || 'No se pudo subir la foto.');
      },
    });
  }

  resolveAssetUrl(url: string): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/assets/')) {
      return url;
    }
    if (url.startsWith('/uploads/public/')) {
      const key = url.replace(/^\/uploads\//, '');
      return `${this.backendOrigin}/api/archivos/publicos/ver?key=${encodeURIComponent(key)}`;
    }
    return `${this.backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  toggleSpecialty(cat: string): void {
    this.selectedSpecialties.update((list) =>
      list.includes(cat) ? list.filter((i) => i !== cat) : [...list, cat],
    );
  }

  toggleDistrict(dist: string): void {
    this.selectedDistricts.update((list) =>
      list.includes(dist) ? list.filter((i) => i !== dist) : [...list, dist],
    );
  }

  blockInvalidKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorMessage.set('');
    const v = this.profileForm.getRawValue();
    const previousPrimaryDistrict = this.store.activePro()?.primaryDistrict;
    let coverage = [...this.selectedDistricts()];
    if (
      previousPrimaryDistrict &&
      coverage.length === 1 &&
      coverage[0] === previousPrimaryDistrict &&
      v.distrito !== previousPrimaryDistrict
    ) {
      coverage = [v.distrito];
    } else if (v.distrito && !coverage.includes(v.distrito)) {
      coverage.push(v.distrito);
    }
    this.selectedDistricts.set(coverage);

    this.store.updateMyAccountProfile(
      {
        username: v.username.trim(),
        email: v.email.trim(),
        telefono: v.telefono.trim(),
        direccion: v.direccion.trim(),
        ciudad: this.selectedCity(),
        distrito: v.distrito,
        avatarUrl: this.avatarPreview() || undefined,
        bio: v.bio.trim(),
        tarifaBase: Number(v.baseRate),
        horario: v.schedule.trim(),
        aniosExperiencia: Number(v.yearsExperience),
        specialties: this.selectedSpecialties(),
        coverageDistricts: coverage,
      },
      (ok, err) => {
        this.saving.set(false);
        if (ok) {
          this.profileForm.markAsPristine();
        } else if (err) {
          this.errorMessage.set(err);
        }
      },
    );
  }

  onPortfolioCityChange(city: string): void {
    this.portfolioCity.set(city);
    const list = this.store.getDistrictsByCity(city);
    if (list.length > 0) {
      this.portfolioForm.controls.district.setValue(list[0]);
    }
  }

  onPortfolioPhotoSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingPortfolioPhoto.set(true);
    this.api.uploadPublicFile(file, 'portafolio').subscribe({
      next: (resp) => {
        this.portfolioPhotoUrl.set(resp.url);
        this.uploadingPortfolioPhoto.set(false);
      },
      error: (err) => {
        this.uploadingPortfolioPhoto.set(false);
        this.store.pushToast('error', err?.error?.error || 'No se pudo subir la fotografía.');
      },
    });
  }

  startEditWork(work: PortfolioWork): void {
    this.editingWorkId.set(work.id);
    const city = this.store.getCityForDistrict(work.district) || 'Lima';
    this.portfolioCity.set(city);
    this.portfolioPhotoUrl.set(work.imageUrl || '');
    this.portfolioForm.patchValue({
      title: work.title,
      district: work.district,
      description: work.description,
    });
  }

  cancelEditWork(): void {
    this.editingWorkId.set(null);
    this.portfolioPhotoUrl.set('');
    this.portfolioForm.reset({
      title: '',
      district: this.portfolioDistricts()[0] ?? 'Miraflores',
      description: '',
    });
  }

  deleteWork(proId: string, work: PortfolioWork): void {
    if (this.editingWorkId() === work.id) {
      this.cancelEditWork();
    }
    if (this.previewWork()?.id === work.id) {
      this.previewWork.set(null);
    }
    this.store.deletePortfolioWork(proId, work.id);
  }

  submitWork(proId: string): void {
    if (this.portfolioForm.invalid || !this.portfolioPhotoUrl()) return;
    const v = this.portfolioForm.getRawValue();
    const editId = this.editingWorkId();
    if (editId) {
      this.store.updatePortfolioWork(
        proId,
        editId,
        v.title.trim(),
        v.description.trim(),
        v.district,
        this.portfolioPhotoUrl(),
      );
    } else {
      this.store.addPortfolioWork(
        proId,
        v.title.trim(),
        v.description.trim(),
        v.district,
        this.portfolioPhotoUrl(),
      );
    }
    this.cancelEditWork();
  }
}
