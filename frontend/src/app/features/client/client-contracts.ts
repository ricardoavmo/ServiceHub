import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaymentMethod, ServiceContract } from '../../core/models/servicehub.models';
import { calculateTotalContractAmount } from '../../core/logic/contract-rules';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { WORK_SAMPLE_IMAGE } from '../../core/models/servicehub.models';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { ContractChatDrawer } from '../../shared/contract-chat-drawer/contract-chat-drawer';

@Component({
  selector: 'app-client-contracts',
  imports: [ReactiveFormsModule, RouterLink, AppIcon, MapView, StatusBadge, ContractChatDrawer],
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
            class="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors"
            [class.bg-orange-600]="statusFilter() === tab.key"
            [class.text-white]="statusFilter() === tab.key"
            [class.border-orange-600]="statusFilter() === tab.key"
            [class.bg-white]="statusFilter() !== tab.key"
            [class.text-zinc-700]="statusFilter() !== tab.key"
            [class.border-zinc-200]="statusFilter() !== tab.key"
          >
            {{ tab.label }}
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
                class="w-full text-left sh-card p-4 space-y-2.5 transition-all"
                [class.border-orange-500]="activeContract()?.id === c.id"
                [class.ring-2]="activeContract()?.id === c.id"
                [class.ring-orange-100]="activeContract()?.id === c.id"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ c.code }}</span>
                  <app-status-badge [status]="c.status" />
                </div>
                <p class="text-sm font-bold text-zinc-900">{{ c.title }}</p>
                <div class="flex items-center justify-between text-xs text-zinc-600">
                  <span>{{ c.proName }} · {{ c.proSpecialty }}</span>
                  <span class="font-mono-tabular font-bold text-zinc-900">
                    S/ {{ totalAmount(c).toFixed(2) }}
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
                  <div class="flex items-center gap-3">
                    <img
                      [src]="c.proAvatarUrl"
                      [alt]="c.proName"
                      class="w-12 h-12 rounded-xl object-cover border border-zinc-200"
                      referrerpolicy="no-referrer"
                    />
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ c.code }}</span>
                        <app-status-badge [status]="c.status" />
                      </div>
                      <h2 class="text-lg font-bold text-zinc-900 mt-0.5">{{ c.title }}</h2>
                      <p class="text-xs text-zinc-600">
                        {{ c.proName }} · {{ c.scheduledDate }} {{ c.scheduledTime }} · {{ c.address }}
                      </p>
                    </div>
                  </div>

                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      (click)="chatContractId.set(c.id)"
                      class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 inline-flex items-center gap-1.5"
                    >
                      <app-icon name="message-square" [size]="15" customClass="text-orange-600" />
                      <span>Chat y SOS</span>
                    </button>
                    <button
                      type="button"
                      (click)="simulateCall(c.proName)"
                      aria-label="Llamar al profesional"
                      class="min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 inline-flex items-center gap-1.5"
                    >
                      <app-icon name="phone" [size]="15" customClass="text-fuchsia-700" />
                      <span>Llamar</span>
                    </button>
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

                <!-- Extra adjustment approval -->
                @if (c.extraAdjustmentAmount > 0 && !c.extraAdjustmentApproved) {
                  <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                    <p class="text-xs font-bold text-amber-900">
                      Solicitud de ajuste técnico: +S/ {{ c.extraAdjustmentAmount.toFixed(2) }}
                    </p>
                    <p class="text-xs text-amber-800">{{ c.extraAdjustmentReason }}</p>
                    <button
                      type="button"
                      (click)="store.approveExtraAdjustment(c.id)"
                      class="min-h-[38px] px-3.5 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800"
                    >
                      Aprobar ajuste adicional
                    </button>
                  </div>
                }

                <!-- Negotiation controls -->
                @if (c.status === 'negociacion' || c.status === 'enviada') {
                  <div class="p-4 rounded-xl bg-fuchsia-50/60 border border-fuchsia-200 space-y-3">
                    <p class="text-xs font-bold text-fuchsia-900">
                      Historial de negociación (Monto actual: S/ {{ c.agreedAmount }})
                    </p>
                    <div class="space-y-1.5 text-xs">
                      @for (offer of c.negotiationHistory; track offer.id) {
                        <div class="flex items-center justify-between text-zinc-700">
                          <span>{{ offer.byName }}: "{{ offer.comment }}"</span>
                          <span class="font-mono-tabular font-bold">S/ {{ offer.amount }}</span>
                        </div>
                      }
                    </div>

                    @if (c.status === 'negociacion') {
                      <div class="flex flex-wrap items-center gap-2 pt-2">
                        <button
                          type="button"
                          (click)="store.acceptOffer(c.id, 'cliente')"
                          class="min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                        >
                          <app-icon name="check" [size]="15" />
                          <span>Aceptar contraoferta (S/ {{ c.agreedAmount }})</span>
                        </button>
                        <button
                          type="button"
                          (click)="showCounterForm.set(!showCounterForm())"
                          class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800"
                        >
                          Contraofertar de nuevo
                        </button>
                      </div>
                    }

                    @if (showCounterForm()) {
                      <form [formGroup]="counterForm" (ngSubmit)="submitCounter(c.id)" class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                        <input
                          type="number"
                          formControlName="amount"
                          placeholder="Nuevo monto S/"
                          class="min-h-[40px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-mono-tabular"
                        />
                        <input
                          type="text"
                          formControlName="comment"
                          placeholder="Comentario breve"
                          class="min-h-[40px] px-3 rounded-lg border border-zinc-200 bg-white text-xs"
                        />
                        <button type="submit" class="min-h-[40px] sh-btn-accent text-xs px-3">
                          Enviar contraoferta
                        </button>
                      </form>
                    }
                  </div>
                }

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
                    class="p-5 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-4"
                  >
                    <div class="flex items-center justify-between">
                      <h3 class="text-sm font-bold text-zinc-900">Confirmar cierre, pagar y calificar</h3>
                      <span class="font-mono-tabular text-sm font-extrabold text-orange-700">
                        Total: S/ {{ totalAmount(c).toFixed(2) }}
                      </span>
                    </div>

                    <div>
                      <span class="block text-xs font-semibold text-zinc-700 mb-1.5">Método de pago</span>
                      <div class="grid grid-cols-3 gap-2">
                        @for (m of paymentMethods; track m) {
                          <button
                            type="button"
                            (click)="closeForm.controls.paymentMethod.setValue(m)"
                            class="min-h-[40px] px-2 rounded-xl border text-xs font-semibold transition-colors"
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
                    </div>

                    <div>
                      <span class="block text-xs font-semibold text-zinc-700 mb-1.5">Calificación (1 a 5 estrellas)</span>
                      <div class="flex items-center gap-1.5">
                        @for (s of [1, 2, 3, 4, 5]; track s) {
                          <button
                            type="button"
                            (click)="closeForm.controls.rating.setValue(s)"
                            [attr.aria-label]="'Calificar con ' + s + ' estrellas'"
                            class="min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center transition-colors"
                            [class.bg-fuchsia-50]="closeForm.controls.rating.value >= s"
                            [class.border-fuchsia-300]="closeForm.controls.rating.value >= s"
                            [class.text-fuchsia-700]="closeForm.controls.rating.value >= s"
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
                            class="px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors"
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
                        class="w-4 h-4 accent-fuchsia-700 rounded"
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

                <!-- Receipt if paid -->
                @if (c.receiptNumber) {
                  <div class="p-4 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div class="flex items-center gap-2.5">
                      <app-icon name="receipt" [size]="18" customClass="text-fuchsia-700" />
                      <div>
                        <p class="font-bold text-zinc-900">Comprobante {{ c.receiptNumber }}</p>
                        <p class="text-zinc-600">
                          Pagado vía {{ c.paymentMethod }} · {{ c.paidAt }}
                        </p>
                      </div>
                    </div>
                    <span class="font-mono-tabular font-bold text-emerald-700">
                      S/ {{ totalAmount(c).toFixed(2) }}
                    </span>
                  </div>
                }

                <!-- Cancel / Report problem actions -->
                <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-100">
                  @if (['enviada', 'negociacion', 'aceptada'].includes(c.status)) {
                    <button
                      type="button"
                      (click)="store.rejectOrCancelContract(c.id, c.clientName, 'Cancelado por cliente')"
                      class="text-xs font-semibold text-zinc-600 hover:text-rose-700"
                    >
                      Cancelar solicitud
                    </button>
                  } @else {
                    <span></span>
                  }

                  <button
                    type="button"
                    (click)="showProblemModal.set(true)"
                    class="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:underline"
                  >
                    <app-icon name="flag" [size]="14" />
                    <span>Reportar un problema / Abrir disputa</span>
                  </button>
                </div>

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

  totalAmount(c: ServiceContract): number {
    return calculateTotalContractAmount(
      c.agreedAmount,
      c.extraAdjustmentAmount,
      c.extraAdjustmentApproved,
    );
  }

  toggleQuickTag(tag: string): void {
    this.selectedTags.update((list) =>
      list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag],
    );
  }

  submitCounter(contractId: string): void {
    if (this.counterForm.invalid) return;
    const v = this.counterForm.getRawValue();
    this.store.sendCounterOffer(contractId, 'cliente', Number(v.amount), v.comment);
    this.showCounterForm.set(false);
  }

  submitClose(contractId: string): void {
    if (this.closeForm.invalid) return;
    const v = this.closeForm.getRawValue();
    this.store.payAndRateContract(contractId, {
      paymentMethod: v.paymentMethod,
      rating: v.rating,
      comment: v.comment,
      tags: this.selectedTags(),
      recommended: v.recommended,
      reviewPhoto: WORK_SAMPLE_IMAGE,
    });
  }

  submitProblem(contractId: string): void {
    if (this.problemForm.invalid) return;
    const v = this.problemForm.getRawValue();
    this.store.submitReport({
      contractId,
      reporterRole: 'cliente',
      reason: v.reason,
      description: v.description,
      evidenceFiles: ['captura_cliente.jpg'],
    });
    this.store.openDispute(contractId, v.reason, v.description);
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
