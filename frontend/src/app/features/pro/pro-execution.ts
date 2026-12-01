import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { calculateDistanceMeters } from '../../core/logic/contract-rules';
import {
  GeoPoint,
  HERO_BANNER_IMAGE,
  ServiceContract,
  WORK_SAMPLE_IMAGE,
} from '../../core/models/servicehub.models';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { environment } from '../../../environments/environment';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { ContractChatDrawer } from '../../shared/contract-chat-drawer/contract-chat-drawer';
import { ContractDetailSummary } from '../../shared/contract-detail-summary/contract-detail-summary';
import { DisputePanel } from '../../shared/dispute-panel/dispute-panel';
import { ReschedulePanel } from '../../shared/reschedule-panel/reschedule-panel';

@Component({
  selector: 'app-pro-execution',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AppIcon,
    MapView,
    StatusBadge,
    ContractChatDrawer,
    ContractDetailSummary,
    DisputePanel,
    ReschedulePanel,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <a
        routerLink="/profesional"
        class="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-orange-600 transition-colors"
      >
        <app-icon name="arrow-left" [size]="15" />
        <span>Volver al panel del técnico</span>
      </a>

      @if (contract(); as c) {
        <!-- Execution Header & Stepper -->
        <div class="sh-card p-5 space-y-5">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ c.code }}</span>
                <app-status-badge [status]="c.status" />
              </div>
              <h1 class="text-xl font-bold text-zinc-900">{{ c.title }}</h1>
              <p class="text-xs text-zinc-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>Cliente: <strong class="text-zinc-900">{{ c.clientName }}</strong></span>
                <span class="text-zinc-300">·</span>
                <span class="inline-flex items-center gap-1">
                  <app-icon name="map-pin" [size]="13" customClass="text-orange-600" />
                  <span>{{ c.address }}</span>
                </span>
              </p>
            </div>

            <button
              type="button"
              (click)="chatOpen.set(true)"
              class="min-h-[42px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <app-icon name="message-square" [size]="15" customClass="text-orange-600" />
              <span>Chat y SOS</span>
            </button>
          </div>

          <!-- 5-Step Field Progress -->
          @if (!['cancelada', 'en_disputa'].includes(c.status)) {
            <div class="grid grid-cols-5 gap-2 pt-3 border-t border-zinc-100">
              @for (step of executionSteps; track step.label; let idx = $index) {
                @let current = executionStepIndex(c);
                <div class="space-y-1.5">
                  <div
                    class="h-1.5 rounded-full transition-colors"
                    [class.bg-orange-600]="idx <= current"
                    [class.bg-zinc-200]="idx > current"
                  ></div>
                  <p
                    class="text-[11px] font-semibold truncate"
                    [class.text-orange-700]="idx === current"
                    [class.text-zinc-700]="idx < current"
                    [class.text-zinc-400]="idx > current"
                  >
                    {{ step.label }}
                  </p>
                </div>
              }
            </div>
          }
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left column: Navigation & Execution -->
          <div class="lg:col-span-7 space-y-5">
            <!-- Map & Field Actions (con modo pantalla completa móvil) -->
            <div class="sh-card p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-bold text-zinc-900">Mapa operativo y GPS en campo</span>
                <button
                  type="button"
                  (click)="fullscreenMap.set(true)"
                  class="min-h-[42px] px-3.5 rounded-xl border border-orange-200 bg-orange-50 text-xs font-bold text-orange-800 hover:bg-orange-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <app-icon name="navigation" [size]="14" />
                  <span>Mapa pantalla completa</span>
                </button>
              </div>

              <app-map-view
                title="Navegación en tiempo real al domicilio"
                [clientLocation]="c.clientLocation"
                [proLocation]="c.proCurrentLocation"
                [proLabel]="c.proName.split(' ')[0]"
                [showRoute]="c.status !== 'aceptada'"
                [etaMinutes]="c.status === 'aceptada' ? -1 : c.etaMinutes"
                [progress]="c.routeProgress"
                [footerNote]="'Destino: ' + c.address"
              />

              @if (fullscreenMap()) {
                <div
                  class="fixed inset-0 z-50 bg-zinc-950/95 flex flex-col p-3 sm:p-5 gap-3"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Mapa de navegación a pantalla completa"
                >
                  <div class="flex items-center justify-between gap-3 text-white">
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-orange-400">{{ c.code }} · Ruta activa</p>
                      <p class="text-sm font-bold truncate">{{ c.address }}</p>
                    </div>
                    <button
                      type="button"
                      (click)="fullscreenMap.set(false)"
                      class="min-h-[48px] px-4 rounded-xl bg-white text-zinc-900 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <app-icon name="x" [size]="16" />
                      <span>Salir</span>
                    </button>
                  </div>
                  <div class="flex-1 overflow-y-auto bg-white rounded-2xl p-2">
                    <app-map-view
                      title="Ruta GPS ampliada"
                      [clientLocation]="c.clientLocation"
                      [proLocation]="c.proCurrentLocation"
                      [proLabel]="c.proName.split(' ')[0]"
                      [showRoute]="true"
                      [etaMinutes]="c.etaMinutes"
                      [progress]="c.routeProgress"
                      [footerNote]="c.address"
                    />
                  </div>
                </div>
              }

              <!-- Step 1: Accepted -> Start Route -->
              @if (c.status === 'aceptada') {
                <div class="p-4 rounded-2xl bg-orange-50/70 border border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="space-y-0.5">
                    <p class="text-xs font-bold text-zinc-900">Servicio confirmado y listo para salir</p>
                    <p class="text-xs text-zinc-600">
                      Notifica al cliente cuando inicies tu traslado al domicilio.
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="store.startTechnicianRoute(c.id)"
                    class="w-full sm:w-auto min-h-[52px] px-6 sh-btn-primary text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0"
                  >
                    <app-icon name="navigation" [size]="18" />
                    <span>Estoy en camino</span>
                  </button>
                </div>

                <app-reschedule-panel [contract]="c" viewerRole="profesional" />
              }

              <!-- Step 2: En camino -> Real GPS Tracking & Arrival -->
              @if (c.status === 'en_camino') {
                @if (c.routeProgress < 100) {
                  <div class="p-4 rounded-2xl bg-orange-50/60 border border-orange-200 space-y-3">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-bold text-zinc-900">Traslado en tiempo real (GPS)</span>
                      <span class="font-mono-tabular font-bold text-orange-700">
                        {{ c.routeProgress }}% @if (c.etaMinutes > 0) { · ETA {{ c.etaMinutes }} min }
                      </span>
                    </div>
                    <div class="h-2 rounded-full bg-orange-100 overflow-hidden">
                      <div
                        class="h-full bg-orange-600 rounded-full transition-all duration-300"
                        [style.width.%]="c.routeProgress"
                      ></div>
                    </div>

                    <label class="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-orange-200 text-xs text-zinc-700 cursor-pointer">
                      <input
                        type="checkbox"
                        class="mt-0.5 accent-orange-600"
                        [checked]="gpsConsentGranted()"
                        (change)="toggleGpsConsent($event, c.id)"
                      />
                      <span>
                        Autorizo compartir mi ubicación GPS en tiempo real con <strong>{{ c.clientName }}</strong> únicamente mientras estoy en camino al domicilio. Al iniciar el trabajo o salir de esta pantalla, el envío se detiene automáticamente.
                      </span>
                    </label>

                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                      @if (gpsActive()) {
                        <span class="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                          <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                          <span>GPS activo · enviando ubicación cada 5 s (&gt; 15 m)</span>
                        </span>
                      } @else {
                        <span class="text-zinc-600">
                          Marca la casilla superior para activar el seguimiento GPS real.
                        </span>
                      }
                      @if (remainingDistanceMeters(); as meters) {
                        <span class="font-mono-tabular text-zinc-600">
                          Distancia restante: {{ meters >= 1000 ? (meters / 1000).toFixed(2) + ' km' : meters + ' m' }}
                        </span>
                      }
                    </div>

                    @if (gpsError()) {
                      <p class="text-xs text-rose-600 font-medium">{{ gpsError() }}</p>
                    }

                    <p class="text-[11px] text-zinc-600 flex items-center gap-1.5 pt-1">
                      <app-icon name="lock" [size]="13" customClass="text-zinc-500 shrink-0" />
                      <span>La llegada se marcará automáticamente cuando tu GPS esté a menos de 50 metros del domicilio para ingresar el código del cliente.</span>
                    </p>
                    <button
                      type="button"
                      (click)="reportClientNoShowWithGps(c.id)"
                      class="mt-2 min-h-[36px] px-3.5 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <app-icon name="map-pin" [size]="13" />
                      <span>Reportar cliente ausente (No-show con GPS)</span>
                    </button>
                  </div>
                } @else {
                  <!-- Step 3: Arrived at client address -> Enter 4-digit code to start work -->
                  <div class="p-4 sm:p-5 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-3.5">
                    <div class="flex items-start gap-2.5">
                      <span class="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                        <app-icon name="map-pin" [size]="17" />
                      </span>
                      <div>
                        <p class="text-xs font-bold text-zinc-900">Llegaste al domicilio del cliente</p>
                        <p class="text-xs text-zinc-900/80 mt-0.5">
                          Solicita a <strong>{{ c.clientName }}</strong> su código de seguridad de 4 dígitos para iniciar el trabajo.
                        </p>
                      </div>
                    </div>

                    <div class="flex flex-col sm:flex-row sm:items-end gap-2.5">
                      <div class="flex-1 max-w-[200px]">
                        <label for="arrival-code" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                          Código de verificación (4 dígitos)
                        </label>
                        <input
                          id="arrival-code"
                          type="text"
                          inputmode="numeric"
                          maxlength="4"
                          [value]="arrivalCode()"
                          (input)="onCodeInput($event)"
                          placeholder="Ej. 4829"
                          class="w-full min-h-[44px] px-3.5 rounded-xl border border-orange-300 bg-white text-base font-bold tracking-[0.25em] text-center font-mono-tabular focus:outline-none focus:border-orange-500"
                        />
                      </div>

                      <button
                        type="button"
                        [disabled]="arrivalCode().length !== 4"
                        (click)="tryStartWork(c.id)"
                        class="w-full sm:w-auto min-h-[52px] px-6 sh-btn-primary text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <app-icon name="wrench" [size]="17" />
                        <span>Iniciar trabajo</span>
                      </button>
                    </div>
                  </div>
                }
              }
            </div>

            <!-- Technical Execution Panel (Diagnosis + Materials + Photos + Complete) -->
            @if (['en_ejecucion', 'completada', 'pagada', 'calificada'].includes(c.status)) {
              <div class="sh-card p-5 space-y-6">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <h2 class="text-base font-bold text-zinc-900">Informe de ejecución técnica</h2>
                    <p class="text-xs text-zinc-500 mt-0.5">
                      Registra el diagnóstico, los materiales adicionales y las evidencias. El cliente verá este detalle antes de pagar.
                    </p>
                  </div>
                </div>

                <!-- 1. Technical Diagnosis & Final Notes -->
                <form [formGroup]="detailForm" (ngSubmit)="saveDiagnosisAndNotes(c.id)" class="space-y-4">
                  <div>
                    <label for="ex-diagnosis" class="block text-xs font-bold text-zinc-800 mb-1.5">
                      1. Diagnóstico técnico
                    </label>
                    <textarea
                      id="ex-diagnosis"
                      rows="3"
                      formControlName="diagnosis"
                      placeholder="Describe qué encontraste al revisar el equipo/instalación y qué solución se aplicó..."
                      class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-xs leading-relaxed focus:outline-none focus:border-orange-500"
                    ></textarea>
                  </div>

                  <!-- 2. Additional Materials (with live list & total) -->
                  <div class="p-4 rounded-2xl bg-orange-50/50 border border-orange-200 space-y-3.5">
                    <div>
                      <p class="text-xs font-bold text-zinc-900">2. Materiales adicionales (opcional)</p>
                      <p class="text-[11px] text-zinc-600 mt-0.5">
                        Si necesitaste repuestos o insumos extra, agrégalos aquí para sumarlos al total a pagar del cliente.
                      </p>
                    </div>

                    @if (c.status === 'en_ejecucion') {
                      <div [formGroup]="materialForm" class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div class="sm:col-span-5">
                          <label for="mat-name" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                            Descripción del material
                          </label>
                          <input
                            id="mat-name"
                            type="text"
                            formControlName="name"
                            placeholder="Ej. Cable Cat6 (10m), pasta térmica..."
                            class="w-full min-h-[42px] px-3 rounded-xl border border-orange-200 bg-white text-xs"
                          />
                        </div>
                        <div class="sm:col-span-4">
                          <label for="mat-cost" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                            Costo (S/)
                          </label>
                          <div class="flex items-center gap-1">
                            <button
                              type="button"
                              (click)="adjustMaterialCost(-5)"
                              aria-label="Restar 5 soles"
                              class="min-h-[42px] min-w-[36px] rounded-xl border border-orange-200 bg-white hover:bg-orange-100 text-orange-800 font-bold text-sm cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              id="mat-cost"
                              type="number"
                              min="1"
                              step="1"
                              formControlName="cost"
                              (keydown)="blockInvalidKeys($event)"
                              placeholder="0"
                              class="w-full min-h-[42px] px-2.5 rounded-xl border border-orange-200 bg-white text-xs text-center font-mono-tabular font-bold"
                            />
                            <button
                              type="button"
                              (click)="adjustMaterialCost(5)"
                              aria-label="Sumar 5 soles"
                              class="min-h-[42px] min-w-[36px] rounded-xl border border-orange-200 bg-white hover:bg-orange-100 text-orange-800 font-bold text-sm cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div class="sm:col-span-3">
                          <button
                            type="button"
                            (click)="addMaterial(c.id)"
                            [disabled]="materialForm.invalid"
                            class="w-full min-h-[42px] px-3 sh-btn-primary text-xs inline-flex items-center justify-center gap-1 disabled:opacity-45"
                          >
                            <app-icon name="plus" [size]="14" />
                            <span>Agregar</span>
                          </button>
                        </div>
                      </div>
                    }

                    @if (c.materials.length > 0) {
                      <div class="space-y-1.5 pt-1">
                        @for (mat of c.materials; track mat.id) {
                          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-orange-100 text-xs">
                            <span class="font-medium text-zinc-800 truncate">{{ mat.name }}</span>
                            <div class="flex items-center gap-2.5 shrink-0">
                              <span class="font-mono-tabular font-bold text-orange-700">
                                S/ {{ mat.cost.toFixed(2) }}
                              </span>
                              @if (c.status === 'en_ejecucion') {
                                <button
                                  type="button"
                                  (click)="store.removeContractMaterial(c.id, mat.id)"
                                  aria-label="Quitar material"
                                  class="text-rose-600 hover:text-rose-800 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                                >
                                  <app-icon name="trash" [size]="14" />
                                </button>
                              }
                            </div>
                          </div>
                        }
                      </div>
                    } @else {
                      <p class="text-[11px] text-zinc-500 italic">
                        No se han agregado materiales adicionales.
                      </p>
                    }
                  </div>

                  <!-- 3. Photos Before & After -->
                  <div class="space-y-2.5">
                    <p class="text-xs font-bold text-zinc-800">3. Evidencias fotográficas</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div class="p-3.5 rounded-2xl border border-zinc-200 bg-zinc-50 space-y-2.5">
                        <div class="flex items-center justify-between text-xs">
                          <span class="font-bold text-zinc-800">Antes del trabajo</span>
                          <span class="text-[11px] text-zinc-500">{{ c.beforePhotos.length }} foto(s)</span>
                        </div>
                        @if (c.beforePhotos.length > 0) {
                          <div class="relative rounded-xl overflow-hidden border border-zinc-200">
                            <img
                              [src]="resolveAssetUrl(c.beforePhotos[c.beforePhotos.length - 1])"
                              alt="Foto antes"
                              class="w-full h-32 object-cover"
                              referrerpolicy="no-referrer"
                            />
                            @if (c.status === 'en_ejecucion') {
                              <label class="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-white/95 border border-zinc-200 text-[11px] font-semibold text-zinc-800 hover:bg-orange-50 cursor-pointer inline-flex items-center gap-1 shadow-sm">
                                <app-icon name="camera" [size]="12" customClass="text-orange-600" />
                                <span>Cambiar</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/avif"
                                  class="hidden"
                                  (change)="onEvidencePhotoSelected($event, c.id, 'before')"
                                />
                              </label>
                            }
                          </div>
                        } @else if (c.status === 'en_ejecucion') {
                          <label class="flex flex-col items-center justify-center gap-1.5 py-5 px-3 rounded-xl border-2 border-dashed border-orange-200 bg-white hover:bg-orange-50/60 cursor-pointer text-center transition-colors">
                            <span class="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
                              <app-icon name="camera" [size]="16" />
                            </span>
                            <span class="text-xs font-semibold text-orange-800">
                              {{ uploadingBefore() ? 'Subiendo...' : 'Subir foto ANTES' }}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/avif"
                              class="hidden"
                              (change)="onEvidencePhotoSelected($event, c.id, 'before')"
                            />
                          </label>
                        } @else {
                          <p class="text-[11px] text-zinc-500 py-4 text-center">Sin fotos registradas.</p>
                        }
                      </div>

                      <div class="p-3.5 rounded-2xl border border-zinc-200 bg-zinc-50 space-y-2.5">
                        <div class="flex items-center justify-between text-xs">
                          <span class="font-bold text-zinc-800">Después del trabajo</span>
                          <span class="text-[11px] text-zinc-500">{{ c.afterPhotos.length }} foto(s)</span>
                        </div>
                        @if (c.afterPhotos.length > 0) {
                          <div class="relative rounded-xl overflow-hidden border border-zinc-200">
                            <img
                              [src]="resolveAssetUrl(c.afterPhotos[c.afterPhotos.length - 1])"
                              alt="Foto después"
                              class="w-full h-32 object-cover"
                              referrerpolicy="no-referrer"
                            />
                            @if (c.status === 'en_ejecucion') {
                              <label class="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-white/95 border border-zinc-200 text-[11px] font-semibold text-zinc-800 hover:bg-orange-50 cursor-pointer inline-flex items-center gap-1 shadow-sm">
                                <app-icon name="camera" [size]="12" customClass="text-orange-600" />
                                <span>Cambiar</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/avif"
                                  class="hidden"
                                  (change)="onEvidencePhotoSelected($event, c.id, 'after')"
                                />
                              </label>
                            }
                          </div>
                        } @else if (c.status === 'en_ejecucion') {
                          <label class="flex flex-col items-center justify-center gap-1.5 py-5 px-3 rounded-xl border-2 border-dashed border-orange-200 bg-white hover:bg-orange-50/60 cursor-pointer text-center transition-colors">
                            <span class="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
                              <app-icon name="camera" [size]="16" />
                            </span>
                            <span class="text-xs font-semibold text-orange-800">
                              {{ uploadingAfter() ? 'Subiendo...' : 'Subir foto DESPUÉS' }}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/avif"
                              class="hidden"
                              (change)="onEvidencePhotoSelected($event, c.id, 'after')"
                            />
                          </label>
                        } @else {
                          <p class="text-[11px] text-zinc-500 py-4 text-center">Sin fotos registradas.</p>
                        }
                      </div>
                    </div>
                  </div>

                  <!-- 4. Final Notes -->
                  <div>
                    <label for="ex-notes" class="block text-xs font-bold text-zinc-800 mb-1.5">
                      4. Recomendaciones y notas finales (opcional)
                    </label>
                    <textarea
                      id="ex-notes"
                      rows="2"
                      formControlName="notes"
                      placeholder="Recomendaciones de mantenimiento, garantía o cuidados para el cliente..."
                      class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-xs"
                    ></textarea>
                  </div>

                  @if (c.status === 'en_ejecucion') {
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                      <button
                        type="submit"
                        class="min-h-[42px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 transition-colors cursor-pointer"
                      >
                        Guardar diagnóstico y notas
                      </button>

                      <button
                        type="button"
                        [disabled]="completing()"
                        (click)="completeService(c.id)"
                        class="min-h-[44px] px-5 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <app-icon name="check-circle" [size]="16" />
                        <span>{{ completing() ? 'Completando...' : 'Marcar trabajo como completado' }}</span>
                      </button>
                    </div>
                  }
                </form>
              </div>
            }
          </div>

          <!-- Right column: Service Summary, Technical & Cost Breakdown, Rate Client & Safety -->
          <div class="lg:col-span-5 space-y-5">
            <!-- Service Summary Card -->
            <div class="sh-card p-5 space-y-4">
              <h2 class="text-sm font-bold text-zinc-900">Resumen del servicio</h2>

              <div class="space-y-2 text-xs text-zinc-600">
                <div class="flex items-center gap-2">
                  <app-icon name="calendar" [size]="14" customClass="text-zinc-400 shrink-0" />
                  <span>{{ c.scheduledDate }} · {{ c.scheduledTime }}</span>
                </div>
                <div class="flex items-start gap-2">
                  <app-icon name="map-pin" [size]="14" customClass="text-zinc-400 shrink-0 mt-0.5" />
                  <span>{{ c.address }} ({{ c.district }})</span>
                </div>
              </div>

              @if (c.description) {
                <div class="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1">
                  <p class="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    Detalle reportado por el cliente
                  </p>
                  <p class="text-xs text-zinc-800 leading-relaxed">{{ c.description }}</p>
                </div>
              }

              <app-contract-detail-summary [contract]="c" [showBreakdownAlways]="true" />
            </div>

            <!-- Rate Client -->
            @if (['completada', 'pagada', 'calificada'].includes(c.status)) {
              <div class="sh-card p-5 space-y-4">
                <h2 class="text-base font-bold text-zinc-900">Calificar al cliente</h2>
                @if (c.proRatingToClient) {
                  <div class="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800 font-medium">
                    Ya calificaste a {{ c.clientName }} con <strong>{{ c.proRatingToClient }}.0 estrellas</strong>: "{{ c.proCommentToClient }}"
                  </div>
                } @else {
                  <form [formGroup]="rateClientForm" (ngSubmit)="submitClientRating(c.id)" class="space-y-3">
                    <div class="flex items-center gap-1.5">
                      @for (s of [1, 2, 3, 4, 5]; track s) {
                        <button
                          type="button"
                          (click)="rateClientForm.controls.rating.setValue(s)"
                          [attr.aria-label]="'Calificar cliente con ' + s + ' estrellas'"
                          class="min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center transition-colors cursor-pointer"
                          [class.bg-orange-50]="rateClientForm.controls.rating.value >= s"
                          [class.border-orange-300]="rateClientForm.controls.rating.value >= s"
                          [class.text-orange-600]="rateClientForm.controls.rating.value >= s"
                          [class.bg-white]="rateClientForm.controls.rating.value < s"
                          [class.border-zinc-200]="rateClientForm.controls.rating.value < s"
                          [class.text-zinc-300]="rateClientForm.controls.rating.value < s"
                        >
                          <app-icon name="star-fill" [size]="16" />
                        </button>
                      }
                    </div>
                    <textarea
                      rows="2"
                      formControlName="comment"
                      placeholder="Comentario sobre puntualidad, acceso y trato del cliente..."
                      class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
                    ></textarea>
                    <button type="submit" class="w-full min-h-[42px] sh-btn-primary text-xs">
                      Publicar calificación del cliente
                    </button>
                  </form>
                }
              </div>
            }

            <!-- Collapsible Safety / Report Client Card -->
            <div class="sh-card p-5 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <app-icon name="shield-alert" [size]="17" customClass="text-rose-600 shrink-0" />
                  <h2 class="text-sm font-bold text-zinc-900">Seguridad e incidencias</h2>
                </div>
                <button
                  type="button"
                  (click)="showReportForm.set(!showReportForm())"
                  class="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  {{ showReportForm() ? 'Ocultar' : 'Reportar problema' }}
                </button>
              </div>

              @if (!showReportForm()) {
                <p class="text-xs text-zinc-500 leading-relaxed">
                  Si ocurre algún inconveniente con la dirección, el trato o el pago, puedes enviar un reporte confidencial al administrador.
                </p>
              } @else {
                <form [formGroup]="reportForm" (ngSubmit)="submitClientReport(c.id)" class="space-y-3 pt-2 border-t border-zinc-100">
                  <div>
                    <label for="rep-reason" class="block text-xs font-semibold text-zinc-700 mb-1">Motivo</label>
                    <select
                      id="rep-reason"
                      formControlName="reason"
                      class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs"
                    >
                      <option value="Trato agresivo o falta de respeto">Trato agresivo o falta de respeto</option>
                      <option value="Negativa de pago o intento de estafa">Negativa de pago o intento de estafa</option>
                      <option value="Dirección falsa o ausencia sin aviso">Dirección falsa o ausencia sin aviso</option>
                      <option value="Condiciones inseguras en domicilio">Condiciones inseguras en domicilio</option>
                    </select>
                  </div>

                  <div>
                    <label for="rep-desc" class="block text-xs font-semibold text-zinc-700 mb-1">Descripción detallada</label>
                    <textarea
                      id="rep-desc"
                      rows="3"
                      formControlName="description"
                      placeholder="Describe qué ocurrió con hora y detalles..."
                      class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
                    ></textarea>
                    @if (reportForm.controls.description.touched && reportForm.controls.description.errors) {
                      <p class="text-xs text-rose-600 mt-1">Describe lo ocurrido (mínimo 10 caracteres).</p>
                    }
                  </div>

                  <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2 text-xs">
                    <span class="truncate text-zinc-600">Evidencia: {{ attachedEvidence().join(', ') }}</span>
                    <label class="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold cursor-pointer shrink-0">
                      Adjuntar
                      <input type="file" class="hidden" (change)="attachEvidence($event)" />
                    </label>
                  </div>

                  <button
                    type="submit"
                    class="w-full min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Enviar reporte al Administrador
                  </button>
                </form>
              }
            </div>

            @if (c.status === 'en_disputa') {
              <app-dispute-panel [contractId]="c.id" />
            }
          </div>
        </div>

        @if (chatOpen()) {
          <app-contract-chat-drawer [contractId]="c.id" (closed)="chatOpen.set(false)" />
        }
      } @else {
        <div class="sh-card p-10 text-center max-w-xl mx-auto space-y-4">
          <div class="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto">
            <app-icon name="navigation" [size]="24" />
          </div>
          <div class="space-y-1">
            <h1 class="text-lg font-bold text-zinc-900">No tienes servicios en ejecución</h1>
            <p class="text-xs text-zinc-600 leading-relaxed">
              Las solicitudes pendientes o en negociación solo aparecen aquí una vez que las aceptas desde tu panel de técnico.
            </p>
          </div>
          <div class="pt-1">
            <a
              routerLink="/profesional"
              class="min-h-[42px] px-5 sh-btn-primary text-xs inline-flex items-center gap-1.5"
            >
              <app-icon name="arrow-left" [size]="15" />
              <span>Ver solicitudes pendientes</span>
            </a>
          </div>
        </div>
      }
    </section>
  `,
})
export class ProExecution {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly arrivalCode = signal('');
  readonly chatOpen = signal(false);
  readonly fullscreenMap = signal(false);
  readonly showReportForm = signal(false);
  readonly uploadingBefore = signal(false);
  readonly uploadingAfter = signal(false);
  readonly completing = signal(false);
  readonly gpsConsentGranted = signal(false);
  readonly gpsActive = signal(false);
  readonly gpsError = signal('');

  reportClientNoShowWithGps(contractId: string): void {
    if (!isPlatformBrowser(this.platformId) || !('geolocation' in navigator)) {
      this.store.pushToast('error', 'Se requiere GPS del navegador para acreditar que estás a menos de 100 m.');
      return;
    }
    const id = Number(contractId);
    if (!Number.isFinite(id) || id <= 0) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.api
          .reportClientNoShow(id, pos.coords.latitude, pos.coords.longitude, 'Cliente no atiende en el domicilio')
          .subscribe({
            next: (res) => {
              this.store.syncContractsFromBackend();
              this.store.syncWalletFromBackend();
              this.store.pushToast('success', String(res['message'] || 'No-show del cliente registrado.'));
            },
            error: (err) =>
              this.store.pushToast('error', err?.error?.message || 'No se pudo validar tu ubicación GPS (<100 m).'),
          });
      },
      () => this.store.pushToast('error', 'No se pudo obtener tu posición GPS actual.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  readonly attachedEvidence = signal<string[]>(['captura_chat_evidencia.png', 'audio_respaldo.mp3']);
  private lastLoadedContractId = '';
  private gpsWatchId: number | null = null;
  private lastGpsSentAt = 0;
  private lastGpsSentPoint: GeoPoint | null = null;

  readonly remainingDistanceMeters = computed<number | null>(() => {
    const c = this.contract();
    if (!c || !c.proCurrentLocation) return null;
    return calculateDistanceMeters(c.proCurrentLocation, c.clientLocation);
  });

  readonly executionSteps = [
    { label: 'Aceptada' },
    { label: 'En camino' },
    { label: 'En domicilio' },
    { label: 'En ejecución' },
    { label: 'Finalizado' },
  ];

  readonly contract = computed(() => {
    const allowedStatuses = [
      'aceptada',
      'en_camino',
      'en_ejecucion',
      'completada',
      'pagada',
      'calificada',
    ];
    const accepted = this.store
      .proContracts()
      .filter((c) => allowedStatuses.includes(c.status));
    const id = this.route.snapshot.paramMap.get('id');
    if (id && id !== 'sin-servicio') {
      return accepted.find((c) => c.id === id) ?? null;
    }
    return (
      accepted.find((c) => ['aceptada', 'en_camino', 'en_ejecucion'].includes(c.status)) ?? null
    );
  });

  readonly detailForm = this.fb.nonNullable.group({
    diagnosis: [''],
    notes: [''],
  });

  readonly materialForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    cost: [0, [Validators.required, Validators.min(1)]],
  });

  readonly rateClientForm = this.fb.nonNullable.group({
    rating: [5, [Validators.required]],
    comment: ['Cliente puntual y amable, zona de trabajo despejada.', [Validators.required]],
  });

  readonly reportForm = this.fb.nonNullable.group({
    reason: ['Trato agresivo o falta de respeto', [Validators.required]],
    description: ['', [Validators.required, Validators.minLength(10)]],
  });

  constructor() {
    effect(() => {
      const c = this.contract();
      if (c && c.id !== this.lastLoadedContractId) {
        this.lastLoadedContractId = c.id;
        this.store.loadContractDetail(c.id);
        this.detailForm.patchValue({
          diagnosis: c.diagnosis ?? '',
          notes: c.executionNotes ?? '',
        });
      }
      if (!c || c.status !== 'en_camino' || c.routeProgress >= 100 || !this.gpsConsentGranted()) {
        this.stopGpsWatch();
      } else if (this.gpsWatchId === null) {
        this.startGpsWatch(c.id);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.stopGpsWatch();
    });
  }

  toggleGpsConsent(event: Event, contractId: string): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.gpsConsentGranted.set(checked);
    this.gpsError.set('');
    if (checked) {
      this.startGpsWatch(contractId);
    } else {
      this.stopGpsWatch();
    }
  }

  private startGpsWatch(contractId: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      this.gpsError.set(
        'El navegador móvil bloquea el GPS en HTTP (red local). Abre con HTTPS o habilita este origen en chrome://flags/#unsafely-treat-insecure-origin-as-secure.',
      );
      this.gpsConsentGranted.set(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.gpsError.set('Tu navegador no soporta geolocalización GPS.');
      this.gpsConsentGranted.set(false);
      return;
    }
    if (this.gpsWatchId !== null) return;

    this.gpsActive.set(true);
    this.gpsError.set('');
    this.lastGpsSentAt = 0;
    this.lastGpsSentPoint = null;

    this.gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextPoint: GeoPoint = {
          lat: Math.round(pos.coords.latitude * 1_000_000) / 1_000_000,
          lng: Math.round(pos.coords.longitude * 1_000_000) / 1_000_000,
        };
        const now = Date.now();
        const elapsedMs = now - this.lastGpsSentAt;
        const movedMeters = this.lastGpsSentPoint
          ? calculateDistanceMeters(this.lastGpsSentPoint, nextPoint)
          : Number.POSITIVE_INFINITY;

        // Throttle de 5 s y solo si se movió más de 15 m (o primera lectura)
        if (this.lastGpsSentAt === 0 || (elapsedMs >= 5000 && movedMeters > 15)) {
          this.lastGpsSentAt = now;
          this.lastGpsSentPoint = nextPoint;
          this.gpsError.set('');
          this.store.sendTechnicianLocation(contractId, nextPoint.lat, nextPoint.lng, {
            onError: (msg) => this.gpsError.set(msg),
          });
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          this.gpsError.set(
            'Permiso de GPS denegado. Habilita la ubicación en tu navegador para compartir tu ruta.',
          );
          this.gpsConsentGranted.set(false);
          this.stopGpsWatch();
        } else if (err.code === err.TIMEOUT) {
          this.gpsError.set('Esperando señal GPS estable...');
        } else {
          this.gpsError.set('No se pudo leer tu ubicación GPS en este momento.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );
  }

  private stopGpsWatch(): void {
    if (this.gpsWatchId !== null && isPlatformBrowser(this.platformId) && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.gpsWatchId);
    }
    this.gpsWatchId = null;
    this.gpsActive.set(false);
  }

  executionStepIndex(c: ServiceContract): number {
    switch (c.status) {
      case 'aceptada':
        return 0;
      case 'en_camino':
        return c.routeProgress >= 100 ? 2 : 1;
      case 'en_ejecucion':
        return 3;
      case 'completada':
      case 'pagada':
      case 'calificada':
        return 4;
      default:
        return 0;
    }
  }

  onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = input.value.replace(/\D/g, '').slice(0, 4);
    input.value = digitsOnly;
    this.arrivalCode.set(digitsOnly);
  }

  tryStartWork(contractId: string): void {
    const code = this.arrivalCode().trim();
    if (code.length !== 4) return;
    const started = this.store.startExecution(contractId, code);
    if (started) {
      this.arrivalCode.set('');
    }
  }

  blockInvalidKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  adjustMaterialCost(delta: number): void {
    const current = Number(this.materialForm.controls.cost.value) || 0;
    const next = Math.max(1, Math.round(current + delta));
    this.materialForm.controls.cost.setValue(next);
  }

  resolveAssetUrl(url: string): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/assets/')) {
      return url;
    }
    const backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');
    if (url.startsWith('/uploads/public/')) {
      const key = url.replace(/^\/uploads\//, '');
      return `${backendOrigin}/api/archivos/publicos/ver?key=${encodeURIComponent(key)}`;
    }
    return `${backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  onEvidencePhotoSelected(event: Event, contractId: string, kind: 'before' | 'after'): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (kind === 'before') this.uploadingBefore.set(true);
    else this.uploadingAfter.set(true);

    this.api.uploadPublicFile(file, 'evidencias').subscribe({
      next: (resp) => {
        if (kind === 'before') this.uploadingBefore.set(false);
        else this.uploadingAfter.set(false);
        this.store.addExecutionEvidence(
          contractId,
          kind === 'before' ? { beforePhoto: resp.url } : { afterPhoto: resp.url },
        );
      },
      error: (err) => {
        if (kind === 'before') this.uploadingBefore.set(false);
        else this.uploadingAfter.set(false);
        this.store.pushToast('error', err?.error?.error || 'No se pudo subir la fotografía.');
      },
    });
  }

  addSamplePhoto(contractId: string, kind: 'before' | 'after'): void {
    this.store.addExecutionEvidence(
      contractId,
      kind === 'before'
        ? { beforePhoto: HERO_BANNER_IMAGE }
        : { afterPhoto: WORK_SAMPLE_IMAGE },
    );
  }

  addMaterial(contractId: string): void {
    if (this.materialForm.invalid) return;
    const v = this.materialForm.getRawValue();
    this.store.addContractMaterial(contractId, v.name, Number(v.cost));
    this.materialForm.reset({ name: '', cost: 0 });
  }

  saveDiagnosisAndNotes(contractId: string): void {
    const v = this.detailForm.getRawValue();
    this.store.saveExecutionDetail(contractId, {
      diagnosis: v.diagnosis.trim(),
      notes: v.notes.trim(),
    });
  }

  completeService(contractId: string): void {
    if (this.completing()) return;
    this.completing.set(true);
    const v = this.detailForm.getRawValue();
    const diag = v.diagnosis.trim();
    const notes = v.notes.trim();
    if (diag || notes) {
      this.store.saveExecutionDetail(
        contractId,
        { diagnosis: diag, notes },
        {
          silent: true,
          skipReload: true,
          onDone: (ok) => {
            if (!ok) {
              this.completing.set(false);
              return;
            }
            this.detailForm.markAsPristine();
            this.store.completeWork(contractId, () => this.completing.set(false));
          },
        },
      );
    } else {
      this.store.completeWork(contractId, () => this.completing.set(false));
    }
  }

  submitClientRating(contractId: string): void {
    if (this.rateClientForm.invalid) return;
    const v = this.rateClientForm.getRawValue();
    this.store.rateClientFromPro(contractId, v.rating, v.comment);
  }

  attachEvidence(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) {
      this.attachedEvidence.update((list) => [...list, file.name]);
    }
  }

  submitClientReport(contractId: string): void {
    if (this.reportForm.invalid) {
      this.reportForm.markAllAsTouched();
      return;
    }
    const v = this.reportForm.getRawValue();
    this.store.submitReport({
      contractId,
      reporterRole: 'profesional',
      reason: v.reason,
      description: v.description,
      evidenceFiles: this.attachedEvidence(),
    });
    this.reportForm.reset({ reason: 'Trato agresivo o falta de respeto', description: '' });
    this.showReportForm.set(false);
  }
}
