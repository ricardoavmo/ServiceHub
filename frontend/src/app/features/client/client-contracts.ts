import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaymentMethod, ServiceContract } from '../../core/models/servicehub.models';
import { calculateTotalContractAmount } from '../../core/logic/contract-rules';
import { ApiService } from '../../core/services/api.service';
import { CulqiCheckoutService } from '../../core/services/culqi-checkout.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { WORK_SAMPLE_IMAGE } from '../../core/models/servicehub.models';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { ContractChatDrawer } from '../../shared/contract-chat-drawer/contract-chat-drawer';
import { ContractDetailSummary } from '../../shared/contract-detail-summary/contract-detail-summary';
import { PaymentCardPreview } from '../../shared/payment-card-preview/payment-card-preview';
import { DisputePanel } from '../../shared/dispute-panel/dispute-panel';

@Component({
  selector: 'app-client-contracts',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AppIcon,
    MapView,
    StatusBadge,
    ContractChatDrawer,
    ContractDetailSummary,
    PaymentCardPreview,
    DisputePanel,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-zinc-900">Mis solicitudes y seguimiento</h1>
          <p class="text-sm text-zinc-600 mt-1">
            Supervisa negociaciones, ruta del técnico en vivo, pagos seguros y comprobantes.
          </p>
        </div>
        <a
          routerLink="/cliente"
          class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 self-start"
        >
          <app-icon name="plus" [size]="15" />
          <span>Nueva solicitud</span>
        </a>
      </div>

      <!-- Status filter tabs -->
      <div class="flex items-center gap-2 overflow-x-auto pb-1">
        @for (tab of filterTabs; track tab.key) {
          <button
            type="button"
            (click)="statusFilter.set(tab.key)"
            class="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5"
            [class.bg-orange-600]="statusFilter() === tab.key"
            [class.text-white]="statusFilter() === tab.key"
            [class.border-orange-600]="statusFilter() === tab.key"
            [class.bg-white]="statusFilter() !== tab.key"
            [class.text-zinc-700]="statusFilter() !== tab.key"
            [class.border-zinc-200]="statusFilter() !== tab.key"
          >
            <span>{{ tab.label }}</span>
            <span
              class="px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular font-bold"
              [class.bg-white/20]="statusFilter() === tab.key"
              [class.text-white]="statusFilter() === tab.key"
              [class.bg-zinc-100]="statusFilter() !== tab.key"
              [class.text-zinc-600]="statusFilter() !== tab.key"
            >
              {{ countForTab(tab.key) }}
            </span>
          </button>
        }
      </div>

      @if (filteredContracts().length === 0) {
        <div class="sh-card p-10 text-center space-y-3">
          <app-icon name="clipboard-check" [size]="28" customClass="mx-auto text-zinc-400" />
          <h2 class="text-base font-bold text-zinc-900">Sin solicitudes en esta categoría</h2>
          <p class="text-sm text-zinc-600">Explora el catálogo para contratar a un profesional verificado.</p>
        </div>
      } @else {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Contract list -->
          <div class="lg:col-span-5 space-y-3">
            @for (c of filteredContracts(); track c.id) {
              <button
                type="button"
                (click)="selectedContractId.set(c.id)"
                class="w-full text-left sh-card p-4 space-y-2.5 transition-all cursor-pointer hover:border-orange-300"
                [class.bg-orange-50/40]="activeContract()?.id === c.id"
                [class.border-orange-500]="activeContract()?.id === c.id"
                [class.ring-2]="activeContract()?.id === c.id"
                [class.ring-orange-100]="activeContract()?.id === c.id"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ c.code }}</span>
                  <app-status-badge [status]="c.status" />
                </div>
                <p class="text-sm font-bold text-zinc-900">{{ c.title }}</p>
                <div class="flex items-center justify-between gap-2 text-xs text-zinc-600">
                  <span class="truncate">{{ c.proName }} · {{ c.proSpecialty }}</span>
                  <span class="font-mono-tabular font-bold text-zinc-900 shrink-0">
                    S/ {{ totalAmount(c).toFixed(2) }}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-2 text-[11px] text-zinc-500 pt-1.5 border-t border-zinc-100">
                  <span class="inline-flex items-center gap-1 truncate">
                    <app-icon name="map-pin" [size]="12" customClass="text-orange-600 shrink-0" />
                    <span class="truncate">{{ c.district }}</span>
                  </span>
                  <span class="inline-flex items-center gap-1 font-mono-tabular shrink-0">
                    <app-icon name="calendar" [size]="12" />
                    <span>{{ c.scheduledDate }} · {{ c.scheduledTime }}</span>
                  </span>
                </div>
              </button>
            }
          </div>

          <!-- Active contract detail -->
          <div class="lg:col-span-7 space-y-5">
            @if (activeContract(); as c) {
              <div class="sh-card p-6 space-y-5">
                <div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-100">
                  <div class="flex items-center gap-3 min-w-0">
                    <img
                      [src]="c.proAvatarUrl"
                      [alt]="c.proName"
                      class="w-12 h-12 rounded-xl object-cover border border-zinc-200 shrink-0"
                      referrerpolicy="no-referrer"
                    />
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ c.code }}</span>
                        <app-status-badge [status]="c.status" />
                      </div>
                      <h2 class="text-lg font-bold text-zinc-900 mt-0.5">{{ c.title }}</h2>
                      <p class="text-xs text-zinc-600 mt-0.5">
                        {{ c.proName }} · {{ c.proSpecialty }}
                      </p>
                    </div>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      (click)="chatContractId.set(c.id)"
                      class="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-orange-50 hover:border-orange-200 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <app-icon name="message-square" [size]="15" customClass="text-orange-600" />
                      <span>Chat y SOS</span>
                    </button>
                    <button
                      type="button"
                      (click)="simulateCall(c.proName)"
                      aria-label="Llamar al profesional"
                      class="min-h-[38px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <app-icon name="phone" [size]="15" customClass="text-orange-700" />
                      <span>Llamar</span>
                    </button>
                  </div>
                </div>

                <!-- Visual Progress Stepper -->
                @if (c.status !== 'cancelada') {
                  <div class="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
                    <div class="grid grid-cols-5 gap-1.5 text-center">
                      @for (step of progressSteps; track step.index) {
                        <div class="flex flex-col items-center gap-1">
                          <span
                            class="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center transition-colors"
                            [class.bg-orange-600]="getStepIndex(c.status) >= step.index"
                            [class.text-white]="getStepIndex(c.status) >= step.index"
                            [class.ring-4]="getStepIndex(c.status) === step.index"
                            [class.ring-orange-100]="getStepIndex(c.status) === step.index"
                            [class.bg-zinc-200]="getStepIndex(c.status) < step.index"
                            [class.text-zinc-500]="getStepIndex(c.status) < step.index"
                          >
                            @if (getStepIndex(c.status) > step.index) {
                              <app-icon name="check" [size]="12" />
                            } @else {
                              {{ step.index + 1 }}
                            }
                          </span>
                          <span
                            class="text-[10px] font-semibold leading-tight"
                            [class.text-orange-700]="getStepIndex(c.status) === step.index"
                            [class.text-zinc-800]="getStepIndex(c.status) > step.index"
                            [class.text-zinc-400]="getStepIndex(c.status) < step.index"
                          >
                            {{ step.label }}
                          </span>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Description & Schedule details -->
                <div class="p-4 rounded-xl bg-zinc-50/80 border border-zinc-200 space-y-2.5 text-xs">
                  <p class="font-semibold text-zinc-900">Detalle de la solicitud</p>
                  <p class="text-zinc-700 leading-relaxed">{{ c.description }}</p>
                  <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-zinc-200/70 text-[11px] text-zinc-600">
                    <span class="inline-flex items-center gap-1">
                      <app-icon name="calendar" [size]="13" customClass="text-orange-600" />
                      <span>{{ c.scheduledDate }} a las {{ c.scheduledTime }}</span>
                    </span>
                    <span class="inline-flex items-center gap-1">
                      <app-icon name="map-pin" [size]="13" customClass="text-orange-600" />
                      <span>{{ c.address }} ({{ c.district }})</span>
                    </span>
                  </div>
                </div>

                <!-- Verification code & summary -->
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div class="p-3 rounded-xl bg-orange-50/70 border border-orange-200">
                    <p class="text-zinc-600">Código al llegar</p>
                    <p class="text-base font-bold font-mono-tabular text-orange-800 mt-0.5">
                      {{ c.verificationCode }}
                    </p>
                  </div>
                  <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <p class="text-zinc-600">Monto acordado</p>
                    <p class="text-base font-bold font-mono-tabular text-zinc-900 mt-0.5">
                      S/ {{ totalAmount(c).toFixed(2) }}
                    </p>
                  </div>
                  <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 col-span-2 sm:col-span-1">
                    <p class="text-zinc-600">Urgencia</p>
                    <p class="text-base font-bold text-zinc-900 capitalize mt-0.5">{{ c.urgency }}</p>
                  </div>
                </div>

                <!-- Cancelled / Rejected banner -->
                @if (c.status === 'cancelada') {
                  <div class="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="flex items-start gap-2.5 text-xs">
                      <app-icon name="x-circle" [size]="18" customClass="text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p class="font-bold text-rose-900">Solicitud cancelada / rechazada</p>
                        @if (c.executionNotes) {
                          <p class="text-rose-700 mt-0.5">Motivo: {{ c.executionNotes }}</p>
                        } @else {
                          <p class="text-rose-700 mt-0.5">Esta solicitud fue cerrada. Puedes solicitar otro técnico disponible.</p>
                        }
                      </div>
                    </div>
                    <a
                      routerLink="/cliente"
                      class="min-h-[38px] px-3.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 inline-flex items-center justify-center shrink-0"
                    >
                      Buscar otro técnico
                    </a>
                  </div>
                }

                <!-- Live Map Tracking when accepted / en_camino / en_ejecucion -->
                @if (['aceptada', 'en_camino', 'en_ejecucion'].includes(c.status)) {
                  <app-map-view
                    title="Seguimiento en tiempo real del técnico"
                    [clientLocation]="c.clientLocation"
                    [proLocation]="c.proCurrentLocation"
                    [proLabel]="c.proName.split(' ')[0]"
                    [showRoute]="true"
                    [etaMinutes]="c.etaMinutes"
                    [progress]="c.routeProgress"
                    [footerNote]="
                      c.status === 'en_camino'
                        ? 'El técnico se dirige a tu domicilio'
                        : c.status === 'en_ejecucion'
                          ? 'Técnico trabajando en sitio'
                          : 'Cita confirmada, pendiente de salida'
                    "
                  />
                }

                <!-- Waiting for technician response (when enviada & no counter-offers yet) -->
                @if (c.status === 'enviada' && c.negotiationHistory.length === 0) {
                  <div class="p-4 rounded-xl bg-orange-50/70 border border-orange-200 flex items-start gap-3 text-xs">
                    <app-icon name="clock" [size]="18" customClass="text-orange-600 shrink-0 mt-0.5" />
                    <div class="space-y-0.5">
                      <p class="font-bold text-orange-950">
                        Esperando respuesta de {{ c.proName }}
                      </p>
                      <p class="text-orange-900/85 leading-relaxed">
                        Tu propuesta de <strong>S/ {{ c.agreedAmount.toFixed(2) }}</strong> fue enviada. Esta pantalla se actualizará automáticamente apenas el técnico acepte o envíe una contraoferta.
                      </p>
                    </div>
                  </div>
                }

                <!-- Negotiation controls (only when in negotiation or has offers) -->
                @if (c.status === 'negociacion' || (c.status === 'enviada' && c.negotiationHistory.length > 0)) {
                  <div class="p-4 sm:p-5 rounded-2xl bg-orange-50/50 border border-orange-200 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                          <app-icon name="handshake" [size]="17" />
                        </span>
                        <div>
                          <p class="text-xs font-bold text-zinc-900">Historial de negociación</p>
                          <p class="text-[11px] text-zinc-600">
                            Propuesta vigente: <strong class="font-mono-tabular text-zinc-900">S/ {{ c.agreedAmount.toFixed(2) }}</strong>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div class="space-y-2 text-xs">
                      @for (offer of c.negotiationHistory; track offer.id) {
                        <div class="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white border border-orange-100 text-zinc-700">
                          <div class="min-w-0">
                            <span class="font-semibold text-zinc-900">{{ offer.byName }}:</span>
                            <span class="text-zinc-600"> "{{ offer.comment }}"</span>
                          </div>
                          <span class="font-mono-tabular font-bold text-orange-700 shrink-0">S/ {{ offer.amount }}</span>
                        </div>
                      }
                    </div>

                    @if (c.status === 'negociacion') {
                      <div class="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          (click)="store.acceptOffer(c.id, 'cliente')"
                          class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                        >
                          <app-icon name="check" [size]="15" />
                          <span>Aceptar contraoferta (S/ {{ c.agreedAmount }})</span>
                        </button>
                        <button
                          type="button"
                          (click)="toggleCounterForm(c.agreedAmount)"
                          class="min-h-[42px] px-4 rounded-xl border border-orange-200 bg-white text-xs font-semibold text-orange-800 hover:bg-orange-100/70 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <app-icon name="handshake" [size]="16" />
                          <span>Contraofertar</span>
                        </button>
                      </div>
                    }

                    @if (showCounterForm()) {
                      <form
                        [formGroup]="counterForm"
                        (ngSubmit)="submitCounter(c.id)"
                        class="p-4 rounded-xl bg-white border border-orange-200 space-y-4"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <p class="text-xs font-bold text-zinc-900">Proponer nuevo monto al técnico</p>
                          <div class="flex items-center gap-1.5">
                            <button
                              type="button"
                              (click)="adjustCounterAmount(c.agreedAmount, -20)"
                              class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
                            >
                              -S/ 20
                            </button>
                            <button
                              type="button"
                              (click)="adjustCounterAmount(c.agreedAmount, -10)"
                              class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
                            >
                              -S/ 10
                            </button>
                            <button
                              type="button"
                              (click)="adjustCounterAmount(c.agreedAmount, 10)"
                              class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
                            >
                              +S/ 10
                            </button>
                          </div>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label for="client-counter-amount" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                              Tu contraoferta (S/)
                            </label>
                            <input
                              id="client-counter-amount"
                              type="number"
                              min="30"
                              step="1"
                              formControlName="amount"
                              (keydown)="blockInvalidKeys($event)"
                              placeholder="Monto S/"
                              class="w-full min-h-[42px] px-3 rounded-xl border border-orange-200 bg-white text-sm font-bold font-mono-tabular focus:outline-none focus:border-orange-500"
                            />
                          </div>
                          <div class="sm:col-span-2">
                            <label for="client-counter-comment" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                              Motivo o comentario
                            </label>
                            <input
                              id="client-counter-comment"
                              type="text"
                              maxlength="200"
                              formControlName="comment"
                              placeholder="Ej. Mi presupuesto máximo para este trabajo es este monto"
                              class="w-full min-h-[42px] px-3 rounded-xl border border-orange-200 bg-white text-xs focus:outline-none focus:border-orange-500"
                            />
                          </div>
                        </div>

                        <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            (click)="showCounterForm.set(false)"
                            class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            [disabled]="counterForm.invalid"
                            class="min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <app-icon name="send" [size]="14" />
                            <span>Enviar contraoferta</span>
                          </button>
                        </div>
                      </form>
                    }
                  </div>
                }

                <!-- Technical Detail & Cost Breakdown (diagnosis, materials, extras) -->
                <app-contract-detail-summary [contract]="c" />

                <!-- Before / After Evidence -->
                @if (c.beforePhotos.length > 0 || c.afterPhotos.length > 0) {
                  <div class="grid grid-cols-2 gap-3">
                    @if (c.beforePhotos.length > 0) {
                      <div>
                        <p class="text-xs font-semibold text-zinc-600 mb-1.5">Foto antes</p>
                        <img
                          [src]="c.beforePhotos[0]"
                          alt="Evidencia antes del servicio"
                          class="w-full h-28 rounded-xl object-cover border border-zinc-200"
                          referrerpolicy="no-referrer"
                        />
                      </div>
                    }
                    @if (c.afterPhotos.length > 0) {
                      <div>
                        <p class="text-xs font-semibold text-zinc-600 mb-1.5">Foto después</p>
                        <img
                          [src]="c.afterPhotos[0]"
                          alt="Evidencia después del servicio"
                          class="w-full h-28 rounded-xl object-cover border border-zinc-200"
                          referrerpolicy="no-referrer"
                        />
                      </div>
                    }
                  </div>
                }

                <!-- Payment & Rating Flow when completada -->
                @if (c.status === 'completada') {
                  <form
                    [formGroup]="closeForm"
                    (ngSubmit)="submitClose(c.id)"
                    class="mt-2 p-5 sm:p-6 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-5"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="text-sm font-bold text-zinc-900">Confirmar cierre, pagar y calificar</h3>
                      <span class="font-mono-tabular text-sm font-extrabold text-orange-700">
                        Total: S/ {{ totalAmount(c).toFixed(2) }}
                      </span>
                    </div>

                    <div class="space-y-3">
                      <span class="block text-xs font-semibold text-zinc-700">Método de pago</span>
                      <div class="grid grid-cols-3 gap-2">
                        @for (m of paymentMethods; track m) {
                          <button
                            type="button"
                            (click)="selectPaymentMethod(m)"
                            class="min-h-[42px] px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
                            [class.bg-orange-600]="closeForm.controls.paymentMethod.value === m"
                            [class.text-white]="closeForm.controls.paymentMethod.value === m"
                            [class.border-orange-600]="closeForm.controls.paymentMethod.value === m"
                            [class.bg-white]="closeForm.controls.paymentMethod.value !== m"
                            [class.border-zinc-200]="closeForm.controls.paymentMethod.value !== m"
                          >
                            {{ m }}
                          </button>
                        }
                      </div>

                      <!-- Dynamic Payment Method Details -->
                      @if (closeForm.controls.paymentMethod.value === 'Yape / Plin') {
                        <div class="p-4 rounded-xl bg-white border border-orange-200 space-y-3">
                          <div class="flex flex-wrap items-center justify-between gap-3">
                            <div class="space-y-0.5">
                              <p class="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                                Número Yape / Plin del técnico
                              </p>
                              <p class="text-base font-extrabold font-mono-tabular text-zinc-900">
                                {{ getProPhone(c) }}
                              </p>
                              <p class="text-xs text-zinc-600">
                                Titular: <strong>{{ c.proName }}</strong> · Monto: <strong class="font-mono-tabular text-orange-700">S/ {{ totalAmount(c).toFixed(2) }}</strong>
                              </p>
                            </div>
                            <button
                              type="button"
                              (click)="copyProPhone(c)"
                              class="min-h-[38px] px-3.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <app-icon [name]="copiedPhone() ? 'check' : 'phone'" [size]="14" />
                              <span>{{ copiedPhone() ? '¡Copiado!' : 'Copiar número' }}</span>
                            </button>
                          </div>

                          <div>
                            <label for="yape-op" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                              N.º de operación o código de transferencia (opcional)
                            </label>
                            <input
                              id="yape-op"
                              type="text"
                              maxlength="20"
                              [value]="yapeOperationCode()"
                              (input)="yapeOperationCode.set($any($event.target).value)"
                              placeholder="Ej. 04928173"
                              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular"
                            />
                          </div>
                        </div>
                      }

                      @if (closeForm.controls.paymentMethod.value === 'Tarjeta') {
                        <div class="p-4 rounded-xl bg-white border border-orange-200 space-y-4">
                          <app-payment-card-preview
                            [cardNumber]="cardNumber()"
                            [cardHolder]="cardHolder()"
                            [expiry]="cardExpiry()"
                            [cvv]="cardCvv()"
                            [flipped]="cardFlipped()"
                          />

                          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div class="sm:col-span-2">
                              <label for="card-num" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                                Número de tarjeta
                              </label>
                              <input
                                id="card-num"
                                type="text"
                                inputmode="numeric"
                                maxlength="19"
                                [value]="cardNumber()"
                                (input)="onCardNumberInput($event)"
                                (focus)="cardFlipped.set(false)"
                                placeholder="4557 8801 2345 6789"
                                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular tracking-wider"
                              />
                            </div>

                            <div class="sm:col-span-2">
                              <label for="card-holder" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                                Nombre del titular
                              </label>
                              <input
                                id="card-holder"
                                type="text"
                                maxlength="40"
                                [value]="cardHolder()"
                                (input)="cardHolder.set($any($event.target).value)"
                                (focus)="cardFlipped.set(false)"
                                placeholder="ROBERTO GOMEZ"
                                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs uppercase"
                              />
                            </div>

                            <div>
                              <label for="card-exp" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                                Vencimiento (MM/AA)
                              </label>
                              <input
                                id="card-exp"
                                type="text"
                                inputmode="numeric"
                                maxlength="5"
                                [value]="cardExpiry()"
                                (input)="onCardExpiryInput($event)"
                                (focus)="cardFlipped.set(false)"
                                placeholder="08/29"
                                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular"
                              />
                            </div>

                            <div>
                              <label for="card-cvv" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                                CVV
                              </label>
                              <input
                                id="card-cvv"
                                type="password"
                                inputmode="numeric"
                                maxlength="4"
                                [value]="cardCvv()"
                                (input)="onCardCvvInput($event)"
                                (focus)="cardFlipped.set(true)"
                                (blur)="cardFlipped.set(false)"
                                placeholder="•••"
                                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-mono-tabular"
                              />
                            </div>
                          </div>

                          @if (cardError()) {
                            <p class="text-xs text-rose-600 font-medium">{{ cardError() }}</p>
                          }
                        </div>
                      }

                      @if (closeForm.controls.paymentMethod.value === 'Efectivo') {
                        <div class="p-3.5 rounded-xl bg-white border border-orange-200 flex items-start gap-2.5 text-xs text-zinc-700">
                          <app-icon name="wallet" [size]="16" customClass="text-orange-600 shrink-0 mt-0.5" />
                          <span>
                            Entregarás <strong class="font-mono-tabular text-zinc-900">S/ {{ totalAmount(c).toFixed(2) }}</strong> en efectivo directamente a <strong>{{ c.proName }}</strong> al confirmar el cierre del servicio.
                          </span>
                        </div>
                      }
                    </div>

                    <div>
                      <span class="block text-xs font-semibold text-zinc-700 mb-1.5">Calificación (1 a 5 estrellas)</span>
                      <div class="flex items-center gap-1.5">
                        @for (s of [1, 2, 3, 4, 5]; track s) {
                          <button
                            type="button"
                            (click)="closeForm.controls.rating.setValue(s)"
                            [attr.aria-label]="'Calificar con ' + s + ' estrellas'"
                            class="min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center transition-colors cursor-pointer"
                            [class.bg-orange-50]="closeForm.controls.rating.value >= s"
                            [class.border-orange-300]="closeForm.controls.rating.value >= s"
                            [class.text-orange-600]="closeForm.controls.rating.value >= s"
                            [class.bg-white]="closeForm.controls.rating.value < s"
                            [class.border-zinc-200]="closeForm.controls.rating.value < s"
                            [class.text-zinc-300]="closeForm.controls.rating.value < s"
                          >
                            <app-icon name="star-fill" [size]="17" />
                          </button>
                        }
                      </div>
                    </div>

                    <div>
                      <span class="block text-xs font-semibold text-zinc-700 mb-1.5">Etiquetas rápidas</span>
                      <div class="flex flex-wrap gap-2">
                        @for (tag of quickTags; track tag) {
                          <button
                            type="button"
                            (click)="toggleQuickTag(tag)"
                            class="px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
                            [class.bg-zinc-900]="selectedTags().includes(tag)"
                            [class.text-white]="selectedTags().includes(tag)"
                            [class.border-zinc-900]="selectedTags().includes(tag)"
                            [class.bg-white]="!selectedTags().includes(tag)"
                            [class.border-zinc-200]="!selectedTags().includes(tag)"
                          >
                            {{ tag }}
                          </button>
                        }
                      </div>
                    </div>

                    <div>
                      <label for="close-comment" class="block text-xs font-semibold text-zinc-700 mb-1">
                        Tu reseña sobre el servicio
                      </label>
                      <textarea
                        id="close-comment"
                        rows="2"
                        formControlName="comment"
                        placeholder="Comparte cómo fue la atención y calidad del trabajo..."
                        class="w-full px-3 py-2 rounded-xl border border-zinc-200 bg-white text-sm"
                      ></textarea>
                    </div>

                    <label class="inline-flex items-center gap-2 text-xs font-semibold text-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        formControlName="recommended"
                        class="w-4 h-4 accent-orange-600 rounded"
                      />
                      <span>Recomendar a {{ c.proName }} a otros vecinos</span>
                    </label>

                    <button
                      type="submit"
                      class="w-full min-h-[46px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
                    >
                      <app-icon name="credit-card" [size]="17" />
                      <span>Pagar S/ {{ totalAmount(c).toFixed(2) }} y publicar calificación</span>
                    </button>
                  </form>
                }

                <!-- Receipt & Escrow status if paid -->
                @if (c.receiptNumber) {
                  <div class="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3 text-xs">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                      <div class="flex items-center gap-2.5">
                        <app-icon name="receipt" [size]="18" customClass="text-orange-600" />
                        <div>
                          <p class="font-bold text-zinc-900">Comprobante {{ c.receiptNumber }}</p>
                          <p class="text-zinc-600">
                            Pagado vía {{ c.paymentMethod }} ({{ c.paymentProvider || 'CULQI' }}) · {{ c.paidAt }}
                          </p>
                        </div>
                      </div>
                      <div class="flex items-center gap-2">
                        <span class="font-mono-tabular font-bold text-orange-700">
                          S/ {{ totalAmount(c).toFixed(2) }}
                        </span>
                        <button
                          type="button"
                          (click)="downloadReceiptPdf(c)"
                          class="min-h-[34px] px-3 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <app-icon name="file-text" [size]="13" />
                          <span>Descargar PDF</span>
                        </button>
                      </div>
                    </div>

                    @if (c.paymentStatus === 'AUTORIZADO') {
                      <div class="p-3 rounded-xl bg-orange-50 border border-orange-200 flex flex-wrap items-center justify-between gap-3">
                        <div class="space-y-0.5">
                          <p class="font-bold text-orange-900">Fondos retenidos en garantía (Escrow)</p>
                          <p class="text-[11px] text-orange-800">
                            S/ {{ (c.heldAmount ?? totalAmount(c)).toFixed(2) }} protegidos hasta que confirmes conformidad o se cumpla el plazo sin disputa.
                          </p>
                        </div>
                        <button
                          type="button"
                          (click)="store.confirmEscrowRelease(c.id)"
                          class="min-h-[38px] px-4 sh-btn-primary text-xs shrink-0"
                        >
                          Confirmar y liberar pago al técnico
                        </button>
                      </div>
                    } @else if (c.paymentStatus === 'LIBERADO') {
                      <div class="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                        Fondos liberados al técnico correctamente.
                      </div>
                    } @else if (c.paymentStatus === 'REEMBOLSADO' || c.paymentStatus === 'REEMBOLSO_PARCIAL') {
                      <div class="px-3 py-2 rounded-lg bg-zinc-100 border border-zinc-200 text-zinc-700 font-semibold">
                        {{ c.paymentStatus === 'REEMBOLSADO' ? 'Reembolso total aplicado' : 'Reembolso parcial aplicado' }} (S/ {{ (c.refundedAmount ?? 0).toFixed(2) }}).
                      </div>
                    }
                  </div>
                }

                <!-- Cancel / Report problem / No-show actions -->
                <div class="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-100">
                  <div class="flex flex-wrap items-center gap-2">
                    @if (['enviada', 'negociacion', 'aceptada', 'en_camino'].includes(c.status)) {
                      <button
                        type="button"
                        (click)="openCancelPreview(c)"
                        class="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <app-icon name="x-circle" [size]="15" />
                        <span>Cancelar solicitud</span>
                      </button>
                    }
                    @if (['aceptada', 'en_camino'].includes(c.status)) {
                      <button
                        type="button"
                        (click)="reportTechNoShow(c)"
                        class="min-h-[38px] px-3.5 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <app-icon name="clock" [size]="14" />
                        <span>Reportar no-show técnico</span>
                      </button>
                    }
                  </div>

                  @if (c.status !== 'enviada' && c.status !== 'cancelada') {
                    <button
                      type="button"
                      (click)="showProblemModal.set(true)"
                      class="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors inline-flex items-center gap-1.5"
                    >
                      <app-icon name="flag" [size]="14" />
                      <span>Reportar un problema / Abrir disputa</span>
                    </button>
                  }
                </div>

                @if (cancelPreview(); as cp) {
                  <div class="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3 text-xs">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <p class="font-bold text-amber-950">Confirmar cancelación ({{ cp.window }})</p>
                        <p class="text-amber-900 mt-0.5">{{ cp.explanation }}</p>
                      </div>
                      <button
                        type="button"
                        (click)="cancelPreview.set(null)"
                        class="text-zinc-500 hover:text-zinc-900 font-bold px-2 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <div class="grid grid-cols-3 gap-2 font-mono-tabular">
                      <div class="p-2 rounded-lg bg-white border border-amber-200">
                        <p class="text-[10px] text-zinc-500">Penalidad ({{ cp.penaltyPercent }}%)</p>
                        <p class="font-bold text-rose-700">S/ {{ cp.penaltyAmount.toFixed(2) }}</p>
                      </div>
                      <div class="p-2 rounded-lg bg-white border border-amber-200">
                        <p class="text-[10px] text-zinc-500">Reembolso estimado</p>
                        <p class="font-bold text-emerald-700">S/ {{ cp.refundAmount.toFixed(2) }}</p>
                      </div>
                      <div class="p-2 rounded-lg bg-white border border-amber-200">
                        <p class="text-[10px] text-zinc-500">Compensación técnico</p>
                        <p class="font-bold text-zinc-800">S/ {{ cp.technicianCompensation.toFixed(2) }}</p>
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        (click)="confirmCancelWithPolicy(c)"
                        class="min-h-[38px] px-4 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        Confirmar cancelación
                      </button>
                      <button
                        type="button"
                        (click)="cancelPreview.set(null)"
                        class="min-h-[38px] px-3 rounded-lg bg-white border border-zinc-200 text-zinc-700 font-semibold cursor-pointer"
                      >
                        Mantener servicio
                      </button>
                    </div>
                  </div>
                }

                @if (c.status === 'en_disputa') {
                  <app-dispute-panel [contractId]="c.id" />
                }

                @if (showProblemModal()) {
                  <form
                    [formGroup]="problemForm"
                    (ngSubmit)="submitProblem(c.id)"
                    class="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-3"
                  >
                    <p class="text-xs font-bold text-rose-900">Reportar incidencia o abrir disputa</p>
                    <input
                      type="text"
                      formControlName="reason"
                      placeholder="Motivo del problema"
                      class="w-full min-h-[40px] px-3 rounded-lg border border-rose-200 bg-white text-xs"
                    />
                    <textarea
                      rows="2"
                      formControlName="description"
                      placeholder="Explica lo ocurrido para mediación del equipo ServiceHub"
                      class="w-full px-3 py-2 rounded-lg border border-rose-200 bg-white text-xs"
                    ></textarea>
                    <div class="flex items-center gap-2">
                      <button type="submit" class="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                        Enviar reporte y abrir disputa
                      </button>
                      <button
                        type="button"
                        (click)="showProblemModal.set(false)"
                        class="px-3 py-2 rounded-lg bg-white border border-zinc-200 text-xs"
                      >
                        Cerrar
                      </button>
                    </div>
                  </form>
                }
              </div>
            }
          </div>
        </div>
      }

      <app-contract-chat-drawer
        [contractId]="chatContractId()"
        (closed)="chatContractId.set(null)"
      />
    </section>
  `,
})
export class ClientContracts implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);
  private readonly culqi = inject(CulqiCheckoutService);
  private readonly api = inject(ApiService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly isTokenizingPayment = signal(false);
  readonly cancelPreview = signal<{
    solicitudId: number;
    window: string;
    penaltyPercent: number;
    baseAmount: number;
    paidAmount: number;
    penaltyAmount: number;
    refundAmount: number;
    technicianCompensation: number;
    explanation: string;
  } | null>(null);

  openCancelPreview(contract: ServiceContract): void {
    const id = Number(contract.id);
    if (!Number.isFinite(id) || id <= 0) {
      this.store.rejectOrCancelContract(contract.id, contract.clientName, 'Cancelado por cliente');
      return;
    }
    this.api.getCancellationPreview(id).subscribe({
      next: (preview) => this.cancelPreview.set(preview),
      error: (err) =>
        this.store.pushToast('error', err?.error?.message || 'No se pudo calcular la política de cancelación.'),
    });
  }

  confirmCancelWithPolicy(contract: ServiceContract): void {
    const id = Number(contract.id);
    if (!Number.isFinite(id) || id <= 0) return;
    this.api.cancelContractWithPolicy(id, 'Cancelado por cliente tras revisar política').subscribe({
      next: (res) => {
        this.cancelPreview.set(null);
        this.store.syncContractsFromBackend();
        this.store.pushToast('info', String(res['message'] || 'Solicitud cancelada aplicando la política vigente.'));
      },
      error: (err) =>
        this.store.pushToast('error', err?.error?.message || 'No se pudo cancelar el servicio.'),
    });
  }

  reportTechNoShow(contract: ServiceContract): void {
    const id = Number(contract.id);
    if (!Number.isFinite(id) || id <= 0) return;
    this.api.reportTechNoShow(id, 'El técnico no llegó tras el tiempo de tolerancia').subscribe({
      next: (res) => {
        this.store.syncContractsFromBackend();
        this.store.pushToast('info', String(res['message'] || 'No-show del técnico registrado.'));
      },
      error: (err) =>
        this.store.pushToast('error', err?.error?.message || 'Aún no se cumple el plazo para reportar no-show.'),
    });
  }

  downloadReceiptPdf(contract: ServiceContract): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const numericId = Number(contract.id);
    if (!Number.isFinite(numericId) || numericId <= 0) {
      this.store.pushToast('info', 'El comprobante PDF requiere sesión conectada al servidor.');
      return;
    }
    this.api.downloadServiceReceiptPdf(numericId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `comprobante_${contract.code}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.store.pushToast('error', 'No se pudo descargar el comprobante PDF.'),
    });
  }

  ngOnInit(): void {
    this.store.syncContractsFromBackend();
  }

  readonly statusFilter = signal<'todas' | 'activas' | 'por_pagar' | 'cerradas'>('todas');
  readonly selectedContractId = signal<string | null>(null);
  readonly chatContractId = signal<string | null>(null);
  readonly showCounterForm = signal(false);
  readonly showProblemModal = signal(false);
  readonly selectedTags = signal<string[]>(['Puntual', 'Limpio']);

  readonly filterTabs: { key: 'todas' | 'activas' | 'por_pagar' | 'cerradas'; label: string }[] = [
    { key: 'todas', label: 'Todas' },
    { key: 'activas', label: 'En curso / Negociación' },
    { key: 'por_pagar', label: 'Listas para pago' },
    { key: 'cerradas', label: 'Pagadas y cerradas' },
  ];

  readonly paymentMethods: PaymentMethod[] = ['Yape / Plin', 'Tarjeta', 'Efectivo'];
  readonly quickTags = ['Puntual', 'Limpio', 'Buen trato', 'Transparente', 'Rápido'];
  readonly progressSteps = [
    { index: 0, label: 'Enviada' },
    { index: 1, label: 'Aceptada' },
    { index: 2, label: 'En camino' },
    { index: 3, label: 'En ejecución' },
    { index: 4, label: 'Completada' },
  ];

  getStepIndex(status: ServiceContract['status']): number {
    switch (status) {
      case 'enviada':
      case 'negociacion':
        return 0;
      case 'aceptada':
        return 1;
      case 'en_camino':
        return 2;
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

  countForTab(key: 'todas' | 'activas' | 'por_pagar' | 'cerradas'): number {
    const list = this.store.clientContracts();
    switch (key) {
      case 'activas':
        return list.filter((c) =>
          ['enviada', 'negociacion', 'aceptada', 'en_camino', 'en_ejecucion'].includes(c.status),
        ).length;
      case 'por_pagar':
        return list.filter((c) => c.status === 'completada').length;
      case 'cerradas':
        return list.filter((c) =>
          ['pagada', 'calificada', 'cancelada', 'en_disputa'].includes(c.status),
        ).length;
      default:
        return list.length;
    }
  }

  readonly filteredContracts = computed(() => {
    const list = this.store.clientContracts();
    switch (this.statusFilter()) {
      case 'activas':
        return list.filter((c) =>
          ['enviada', 'negociacion', 'aceptada', 'en_camino', 'en_ejecucion'].includes(c.status),
        );
      case 'por_pagar':
        return list.filter((c) => c.status === 'completada');
      case 'cerradas':
        return list.filter((c) =>
          ['pagada', 'calificada', 'cancelada', 'en_disputa'].includes(c.status),
        );
      default:
        return list;
    }
  });

  readonly activeContract = computed<ServiceContract | null>(() => {
    const list = this.filteredContracts();
    const id = this.selectedContractId();
    return list.find((c) => c.id === id) ?? list[0] ?? null;
  });

  readonly counterForm = this.fb.nonNullable.group({
    amount: [150, [Validators.required, Validators.min(30)]],
    comment: ['Propongo este monto ajustado.', [Validators.required]],
  });

  readonly closeForm = this.fb.nonNullable.group({
    paymentMethod: ['Yape / Plin' as PaymentMethod],
    rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
    comment: ['Excelente servicio, puntual y muy ordenado.', [Validators.required]],
    recommended: [true],
  });

  readonly problemForm = this.fb.nonNullable.group({
    reason: ['', [Validators.required]],
    description: ['', [Validators.required]],
  });

  private lastLoadedContractId = '';

  constructor() {
    effect(() => {
      const c = this.activeContract();
      if (c && c.id !== this.lastLoadedContractId) {
        this.lastLoadedContractId = c.id;
        this.store.loadContractDetail(c.id);
        this.store.subscribeToContractTracking(c.id);
      }
    });
  }

  totalAmount(c: ServiceContract): number {
    const matSum = c.materials.reduce((acc, m) => acc + (Number(m.cost) || 0), 0);
    const effectiveExtra = Math.max(c.extraAdjustmentAmount || 0, matSum);
    return calculateTotalContractAmount(
      c.agreedAmount,
      effectiveExtra,
      c.extraAdjustmentApproved,
      true,
    );
  }

  toggleQuickTag(tag: string): void {
    this.selectedTags.update((list) =>
      list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag],
    );
  }

  toggleCounterForm(currentAmount: number): void {
    const next = !this.showCounterForm();
    this.showCounterForm.set(next);
    if (next) {
      this.counterForm.patchValue({
        amount: Math.max(30, Math.round(currentAmount)),
        comment: 'Propongo este monto ajustado.',
      });
    }
  }

  adjustCounterAmount(baseAmount: number, delta: number): void {
    const current = Number(this.counterForm.controls.amount.value) || baseAmount;
    this.counterForm.controls.amount.setValue(Math.max(30, Math.round(current + delta)));
  }

  blockInvalidKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  submitCounter(contractId: string): void {
    if (this.counterForm.invalid) return;
    const v = this.counterForm.getRawValue();
    this.store.sendCounterOffer(contractId, 'cliente', Math.max(30, Number(v.amount)), v.comment);
    this.showCounterForm.set(false);
  }

  readonly copiedPhone = signal(false);
  readonly yapeOperationCode = signal('');
  readonly cardNumber = signal('');
  readonly cardHolder = signal('');
  readonly cardExpiry = signal('');
  readonly cardCvv = signal('');
  readonly cardFlipped = signal(false);
  readonly cardError = signal('');

  selectPaymentMethod(method: PaymentMethod): void {
    this.closeForm.controls.paymentMethod.setValue(method);
    this.cardError.set('');
    this.cardFlipped.set(false);
  }

  getProPhone(c: ServiceContract): string {
    if (c.proPhone && c.proPhone.trim().length > 0) return c.proPhone;
    const pro = this.store.professionals().find((p) => p.id === c.proId);
    return pro?.phone || '987 654 321';
  }

  copyProPhone(c: ServiceContract): void {
    const phone = this.getProPhone(c).replace(/\s+/g, '');
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(phone).catch(() => {});
    }
    this.copiedPhone.set(true);
    this.store.pushToast('success', `Número ${phone} copiado para Yape / Plin.`);
    setTimeout(() => this.copiedPhone.set(false), 2500);
  }

  onCardNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 16);
    const formatted = digits.replace(/(.{4})/g, '$1 ').trim();
    input.value = formatted;
    this.cardNumber.set(formatted);
    this.cardError.set('');
  }

  onCardExpiryInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    let digits = input.value.replace(/\D/g, '').slice(0, 4);

    if (digits.length === 1 && Number(digits) > 1) {
      digits = `0${digits}`;
    }
    if (digits.length >= 2) {
      const mm = Number(digits.slice(0, 2));
      if (mm === 0) {
        digits = `01${digits.slice(2)}`;
      } else if (mm > 12) {
        digits = `12${digits.slice(2)}`;
      }
    }

    const formatted = digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    input.value = formatted;
    this.cardExpiry.set(formatted);

    if (digits.length === 4) {
      const err = this.validateCardExpiry(formatted);
      this.cardError.set(err ?? '');
    } else {
      this.cardError.set('');
    }
  }

  private validateCardExpiry(exp: string): string | null {
    const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(exp.trim());
    if (!match) {
      return 'Ingresa una fecha de vencimiento válida (MM/AA).';
    }
    const month = Number(match[1]);
    const yearFull = 2000 + Number(match[2]);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const maxYear = currentYear + 10;

    if (yearFull < currentYear || (yearFull === currentYear && month < currentMonth)) {
      return 'La tarjeta se encuentra vencida.';
    }
    if (yearFull > maxYear) {
      return `El año de vencimiento no puede superar ${maxYear}.`;
    }
    return null;
  }

  onCardCvvInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 4);
    input.value = digits;
    this.cardCvv.set(digits);
    this.cardError.set('');
  }

  async submitClose(contractId: string): Promise<void> {
    if (this.closeForm.invalid || this.isTokenizingPayment()) return;
    const v = this.closeForm.getRawValue();
    if (v.paymentMethod === 'Tarjeta') {
      const digits = this.cardNumber().replace(/\D/g, '');
      const exp = this.cardExpiry().trim();
      const cvv = this.cardCvv().replace(/\D/g, '');
      if (digits.length < 16) {
        this.cardError.set('Ingresa los 16 dígitos de tu tarjeta.');
        return;
      }
      if (this.cardHolder().trim().length < 3) {
        this.cardError.set('Ingresa el nombre del titular de la tarjeta.');
        return;
      }
      const expiryErr = this.validateCardExpiry(exp);
      if (expiryErr) {
        this.cardError.set(expiryErr);
        return;
      }
      if (cvv.length < 3) {
        this.cardError.set('Ingresa el código CVV de 3 o 4 dígitos.');
        return;
      }
    }
    this.cardError.set('');
    const active = this.activeContract();
    this.isTokenizingPayment.set(true);
    try {
      // Tokenización estrictamente en el navegador vía CulqiCheckoutService (el número de tarjeta nunca viaja al backend)
      const tokenized = await this.culqi.tokenizeInBrowser({
        contractId,
        amountSoles: active ? this.totalAmount(active) : 0,
        paymentMethod: v.paymentMethod,
        customerEmail: this.store.activeClient()?.email ?? 'cliente@servicehub.pe',
      });
      this.store.payAndRateContract(contractId, {
        paymentMethod: v.paymentMethod,
        paymentToken: tokenized.token,
        idempotencyKey: tokenized.idempotencyKey,
        email: this.store.activeClient()?.email,
        rating: v.rating,
        comment: v.comment,
        tags: this.selectedTags(),
        recommended: v.recommended,
        reviewPhoto: WORK_SAMPLE_IMAGE,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo tokenizar el pago.';
      this.cardError.set(msg);
      this.store.pushToast('error', msg);
    } finally {
      this.isTokenizingPayment.set(false);
    }
  }

  submitProblem(contractId: string): void {
    if (this.problemForm.invalid) return;
    const v = this.problemForm.getRawValue();
    const numericId = Number(contractId);
    if (Number.isFinite(numericId) && numericId > 0) {
      this.api
        .openDispute({
          solicitudId: numericId,
          reason: v.reason,
          statement: v.description,
        })
        .subscribe({
          next: () => {
            this.store.syncContractsFromBackend();
            this.store.pushToast(
              'info',
              'Disputa abierta correctamente. La liberación del pago quedó congelada hasta resolución.',
            );
          },
          error: (err) =>
            this.store.pushToast('error', err?.error?.message || 'No se pudo abrir la disputa.'),
        });
    } else {
      this.store.openDispute(contractId, v.reason, v.description);
    }
    this.showProblemModal.set(false);
    this.problemForm.reset();
  }

  simulateCall(proName: string): void {
    this.store.sendChatMessage(
      this.activeContract()?.id ?? 'con-1',
      `[Llamada de voz iniciada con ${proName}]`,
    );
  }
}
