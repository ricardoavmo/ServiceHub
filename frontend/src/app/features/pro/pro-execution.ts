import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HERO_BANNER_IMAGE, WORK_SAMPLE_IMAGE } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { ContractChatDrawer } from '../../shared/contract-chat-drawer/contract-chat-drawer';

@Component({
  selector: 'app-pro-execution',
  imports: [ReactiveFormsModule, RouterLink, AppIcon, MapView, StatusBadge, ContractChatDrawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <a
        routerLink="/profesional"
        class="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-orange-600"
      >
        <app-icon name="arrow-left" [size]="15" />
        <span>Volver al panel del técnico</span>
      </a>

      @if (contract(); as c) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left column: Navigation & Execution -->
          <div class="lg:col-span-7 space-y-5">
            <div class="sh-card p-5 space-y-4">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ c.code }}</span>
                    <app-status-badge [status]="c.status" />
                  </div>
                  <h1 class="text-xl font-bold text-zinc-900 mt-1">{{ c.title }}</h1>
                  <p class="text-xs text-zinc-600 mt-0.5">
                    Cliente: <strong>{{ c.clientName }}</strong> · {{ c.address }}
                  </p>
                </div>

                <button
                  type="button"
                  (click)="chatOpen.set(true)"
                  class="min-h-[42px] px-3.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 inline-flex items-center gap-1.5"
                >
                  <app-icon name="message-square" [size]="15" customClass="text-orange-600" />
                  <span>Chat y SOS</span>
                </button>
              </div>

              <!-- Live Navigation Map -->
              <app-map-view
                title="Navegación en tiempo real al domicilio"
                [clientLocation]="c.clientLocation"
                [proLocation]="c.proCurrentLocation"
                [proLabel]="c.proName.split(' ')[0]"
                [showRoute]="true"
                [etaMinutes]="c.etaMinutes"
                [progress]="c.routeProgress"
                [footerNote]="'Destino: ' + c.address"
              />

              <!-- Step-by-step Mobile Field Action Buttons -->
              <div class="flex flex-wrap items-center gap-2.5 pt-1">
                @if (c.status === 'aceptada') {
                  <button
                    type="button"
                    (click)="store.startTechnicianRoute(c.id)"
                    class="min-h-[46px] px-5 sh-btn-primary text-xs inline-flex items-center gap-2"
                  >
                    <app-icon name="navigation" [size]="16" />
                    <span>Estoy en camino</span>
                  </button>
                }

                @if (c.status === 'en_camino') {
                  @if (c.routeProgress < 100) {
                    <button
                      type="button"
                      (click)="store.advanceTechnicianRoute(c.id)"
                      class="min-h-[46px] px-4 rounded-xl border border-orange-300 bg-orange-50 text-orange-800 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <app-icon name="navigation" [size]="15" />
                      <span>Avanzar en ruta ({{ c.routeProgress }}%)</span>
                    </button>
                    <button
                      type="button"
                      (click)="store.advanceTechnicianRoute(c.id, 100)"
                      class="min-h-[46px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                    >
                      <app-icon name="map-pin" [size]="15" />
                      <span>Llegué al domicilio</span>
                    </button>
                  }

                  <div class="w-full mt-2 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center gap-2">
                    <label for="arrival-code" class="text-xs font-semibold text-zinc-700 shrink-0">
                      Código de cliente (Ref: {{ c.verificationCode }}):
                    </label>
                    <input
                      id="arrival-code"
                      type="text"
                      [value]="arrivalCode()"
                      (input)="arrivalCode.set($any($event.target).value)"
                      placeholder="4 dígitos"
                      class="min-h-[40px] px-3 rounded-lg border border-zinc-200 bg-white text-sm font-mono-tabular w-32"
                    />
                    <button
                      type="button"
                      (click)="store.startExecution(c.id, arrivalCode() || c.verificationCode)"
                      class="min-h-[42px] px-4 sh-btn-accent text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <app-icon name="wrench" [size]="15" />
                      <span>Iniciar trabajo</span>
                    </button>
                  </div>
                }
              </div>
            </div>

            <!-- Execution Panel -->
            @if (['en_ejecucion', 'completada', 'pagada', 'calificada'].includes(c.status)) {
              <div class="sh-card p-5 space-y-5">
                <h2 class="text-base font-bold text-zinc-900">Panel de ejecución técnica</h2>

                <!-- Checklist -->
                <div class="space-y-2">
                  <p class="text-xs font-semibold text-zinc-600">Checklist del servicio</p>
                  @for (item of c.checklist; track item.id) {
                    <label class="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 hover:bg-zinc-50 cursor-pointer text-sm">
                      <input
                        type="checkbox"
                        [checked]="item.done"
                        (change)="store.toggleChecklistItem(c.id, item.id)"
                        class="w-4 h-4 accent-orange-600 rounded"
                      />
                      <span [class.line-through]="item.done" [class.text-zinc-400]="item.done">
                        {{ item.label }}
                      </span>
                    </label>
                  }
                </div>

                <!-- Photos Before & After -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div class="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-semibold text-zinc-800">Fotos ANTES ({{ c.beforePhotos.length }})</span>
                      <button
                        type="button"
                        (click)="addSamplePhoto(c.id, 'before')"
                        class="text-orange-700 font-semibold hover:underline"
                      >
                        + Subir foto antes
                      </button>
                    </div>
                    @if (c.beforePhotos.length > 0) {
                      <img
                        [src]="c.beforePhotos[0]"
                        alt="Foto antes"
                        class="w-full h-24 rounded-lg object-cover border border-zinc-200"
                        referrerpolicy="no-referrer"
                      />
                    }
                  </div>

                  <div class="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-semibold text-zinc-800">Fotos DESPUÉS ({{ c.afterPhotos.length }})</span>
                      <button
                        type="button"
                        (click)="addSamplePhoto(c.id, 'after')"
                        class="text-fuchsia-700 font-semibold hover:underline"
                      >
                        + Subir foto después
                      </button>
                    </div>
                    @if (c.afterPhotos.length > 0) {
                      <img
                        [src]="c.afterPhotos[0]"
                        alt="Foto después"
                        class="w-full h-24 rounded-lg object-cover border border-zinc-200"
                        referrerpolicy="no-referrer"
                      />
                    }
                  </div>
                </div>

                <!-- Materials, notes, and extra adjustment -->
                <form [formGroup]="evidenceForm" (ngSubmit)="saveEvidence(c.id)" class="space-y-3 pt-2 border-t border-zinc-100">
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      formControlName="materialName"
                      placeholder="Material adicional (opcional)"
                      class="sm:col-span-2 min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs"
                    />
                    <input
                      type="number"
                      formControlName="materialCost"
                      placeholder="Costo S/"
                      class="min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs font-mono-tabular"
                    />
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      formControlName="adjustmentAmount"
                      placeholder="Ajuste de monto S/"
                      class="min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs font-mono-tabular"
                    />
                    <input
                      type="text"
                      formControlName="adjustmentReason"
                      placeholder="Motivo del ajuste (si cambia el alcance)"
                      class="sm:col-span-2 min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs"
                    />
                  </div>
                  <textarea
                    rows="2"
                    formControlName="notes"
                    placeholder="Notas técnicas finales..."
                    class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
                  ></textarea>

                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="submit"
                      class="min-h-[40px] px-4 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                    >
                      Guardar materiales y ajuste
                    </button>

                    @if (c.status === 'en_ejecucion') {
                      <button
                        type="button"
                        (click)="store.completeWork(c.id)"
                        class="min-h-[44px] px-5 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                      >
                        <app-icon name="check-circle" [size]="16" />
                        <span>Marcar trabajo como completado</span>
                      </button>
                    }
                  </div>
                </form>
              </div>
            }
          </div>

          <!-- Right column: Rate Client & Report/Veto Client -->
          <div class="lg:col-span-5 space-y-5">
            <!-- Rate Client -->
            @if (['completada', 'pagada', 'calificada'].includes(c.status)) {
              <div class="sh-card p-5 space-y-4">
                <h2 class="text-base font-bold text-zinc-900">Calificar al cliente</h2>
                @if (c.proRatingToClient) {
                  <p class="text-xs text-emerald-700 font-semibold">
                    Ya calificaste a {{ c.clientName }} con {{ c.proRatingToClient }}.0 estrellas: "{{ c.proCommentToClient }}"
                  </p>
                } @else {
                  <form [formGroup]="rateClientForm" (ngSubmit)="submitClientRating(c.id)" class="space-y-3">
                    <div class="flex items-center gap-1.5">
                      @for (s of [1, 2, 3, 4, 5]; track s) {
                        <button
                          type="button"
                          (click)="rateClientForm.controls.rating.setValue(s)"
                          [attr.aria-label]="'Calificar cliente con ' + s + ' estrellas'"
                          class="min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center"
                          [class.bg-fuchsia-50]="rateClientForm.controls.rating.value >= s"
                          [class.border-fuchsia-300]="rateClientForm.controls.rating.value >= s"
                          [class.text-fuchsia-700]="rateClientForm.controls.rating.value >= s"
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
                    <button type="submit" class="w-full min-h-[42px] sh-btn-accent text-xs">
                      Publicar calificación del cliente
                    </button>
                  </form>
                }
              </div>
            }

            <!-- Report / Veto Client -->
            <div class="sh-card p-5 space-y-4">
              <div class="flex items-center gap-2">
                <app-icon name="shield-alert" [size]="18" customClass="text-rose-600" />
                <h2 class="text-base font-bold text-zinc-900">Reportar o solicitar veto de cliente</h2>
              </div>
              <p class="text-xs text-zinc-600">
                Si sufriste agresión, estafa, dirección falsa o negativa de pago, adjunta evidencia para revisión inmediata del administrador.
              </p>

              <form [formGroup]="reportForm" (ngSubmit)="submitClientReport(c.id)" class="space-y-3">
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
                  class="w-full min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
                >
                  Enviar reporte al Administrador
                </button>
              </form>
            </div>
          </div>
        </div>

        @if (chatOpen()) {
          <app-contract-chat-drawer [contractId]="c.id" (closed)="chatOpen.set(false)" />
        }
      }
    </section>
  `,
})
export class ProExecution {
  readonly store = inject(ServiceHubStore);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);

  readonly arrivalCode = signal('');
  readonly chatOpen = signal(false);
  readonly attachedEvidence = signal<string[]>(['captura_chat_evidencia.png', 'audio_respaldo.mp3']);

  readonly contract = computed(() => {
    const id = this.route.snapshot.paramMap.get('id');
    return this.store.proContracts().find((c) => c.id === id) ?? this.store.proContracts()[0] ?? null;
  });

  readonly evidenceForm = this.fb.nonNullable.group({
    materialName: [''],
    materialCost: [0],
    adjustmentAmount: [0],
    adjustmentReason: [''],
    notes: [''],
  });

  readonly rateClientForm = this.fb.nonNullable.group({
    rating: [5, [Validators.required]],
    comment: ['Cliente puntual y amable, zona de trabajo despejada.', [Validators.required]],
  });

  readonly reportForm = this.fb.nonNullable.group({
    reason: ['Trato agresivo o falta de respeto', [Validators.required]],
    description: ['', [Validators.required, Validators.minLength(10)]],
  });

  addSamplePhoto(contractId: string, kind: 'before' | 'after'): void {
    this.store.addExecutionEvidence(
      contractId,
      kind === 'before'
        ? { beforePhoto: HERO_BANNER_IMAGE }
        : { afterPhoto: WORK_SAMPLE_IMAGE },
    );
  }

  saveEvidence(contractId: string): void {
    const v = this.evidenceForm.getRawValue();
    this.store.addExecutionEvidence(contractId, {
      materialName: v.materialName || undefined,
      materialCost: Number(v.materialCost) || undefined,
      adjustmentAmount: Number(v.adjustmentAmount) || undefined,
      adjustmentReason: v.adjustmentReason || undefined,
      notes: v.notes || undefined,
    });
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
  }
}
