import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { calculateDistanceKm } from '../../core/logic/contract-rules';
import { GeoPoint } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';
import { StatusBadge } from '../../shared/status-badge/status-badge';

@Component({
  selector: 'app-pro-dashboard',
  imports: [ReactiveFormsModule, RouterLink, AppIcon, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './pro-dashboard.scss',
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      @if (store.activePro(); as pro) {
        <!-- Top technician bar + Availability Switch -->
        <div class="sh-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex items-center gap-4">
            <img
              [src]="pro.avatarUrl"
              [alt]="pro.name"
              class="w-14 h-14 rounded-2xl object-cover border border-zinc-200 shrink-0"
              referrerpolicy="no-referrer"
            />
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl font-bold text-zinc-900">{{ pro.name }}</h1>
                <span class="text-xs font-semibold text-orange-700">{{ pro.primarySpecialty }}</span>
              </div>
              <p class="text-xs text-zinc-600 mt-0.5">
                {{ pro.primaryDistrict }} · {{ pro.schedule }} · Estado: {{ pro.approvalStatus }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <div
              role="status"
              aria-live="polite"
              class="min-h-[44px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-2 select-none"
              [class.bg-orange-50]="activeJobs().length === 0"
              [class.border-orange-200]="activeJobs().length === 0"
              [class.text-orange-800]="activeJobs().length === 0"
              [class.bg-orange-50]="activeJobs().length > 0"
              [class.border-orange-200]="activeJobs().length > 0"
              [class.text-orange-800]="activeJobs().length > 0"
            >
              <app-icon [name]="activeJobs().length === 0 ? 'check-circle' : 'clock'" [size]="16" />
              <span>
                {{ activeJobs().length === 0 ? 'Disponible' : 'En servicio' }}
              </span>
            </div>
          </div>
        </div>

        <!-- KPI strip -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="sh-card p-4">
            <p class="text-xs text-zinc-500">Saldo en billetera</p>
            <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-1">
              S/ {{ store.proWalletBalance().toFixed(2) }}
            </p>
          </div>
          <div class="sh-card p-4">
            <p class="text-xs text-zinc-500">Ofertas pendientes</p>
            <p class="text-2xl font-extrabold font-mono-tabular text-orange-600 mt-1">
              {{ incomingOffers().length }}
            </p>
          </div>
          <div class="sh-card p-4">
            <p class="text-xs text-zinc-500">Trabajos activos hoy</p>
            <p class="text-2xl font-extrabold font-mono-tabular text-zinc-900 mt-1">
              {{ activeJobs().length }}
            </p>
          </div>
          <div class="sh-card p-4">
            <p class="text-xs text-zinc-500">Calificación actual</p>
            <p class="text-2xl font-extrabold font-mono-tabular text-orange-700 mt-1 flex items-center gap-1.5">
              <app-icon name="star-fill" [size]="20" />
              {{ pro.rating.toFixed(1) }}
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Incoming offers -->
          <div class="lg:col-span-7 space-y-4">
            <div class="flex items-center justify-between gap-3">
              <h2 class="text-lg font-bold text-zinc-900">
                Ofertas entrantes y negociaciones ({{ incomingOffers().length }})
              </h2>
            </div>

            @if (incomingOffers().length === 0) {
              <div class="sh-card p-8 text-center space-y-2">
                <app-icon name="briefcase" [size]="26" customClass="mx-auto text-zinc-400" />
                <p class="text-sm font-semibold text-zinc-800">Sin ofertas nuevas por ahora</p>
                <p class="text-xs text-zinc-500">Mantén tu estado en "Disponible ahora" para recibir solicitudes cercanas.</p>
              </div>
            } @else {
              @for (offer of incomingOffers(); track offer.id) {
                <article class="sh-card p-5 space-y-4">
                  <div class="flex items-start justify-between gap-3">
                    <div class="space-y-1">
                      <div class="flex items-center gap-2">
                        <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ offer.code }}</span>
                        <app-status-badge [status]="offer.status" />
                      </div>
                      <h3 class="text-base font-bold text-zinc-900">{{ offer.title }}</h3>
                      <p class="text-xs text-zinc-600">
                        Cliente: <strong class="text-zinc-900">{{ offer.clientName }}</strong> ·
                        {{ offer.district }} · {{ distanceToOffer(pro.location, offer.clientLocation) }} km
                      </p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-xs text-zinc-500">Presupuesto</p>
                      <p class="text-xl font-extrabold font-mono-tabular text-orange-700">
                        S/ {{ offer.agreedAmount }}
                      </p>
                    </div>
                  </div>

                  <p class="text-sm text-zinc-700 leading-relaxed">{{ offer.description }}</p>

                  <div class="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
                    <span class="inline-flex items-center gap-1">
                      <app-icon name="calendar" [size]="14" />
                      {{ offer.scheduledDate }} · {{ offer.scheduledTime }}
                    </span>
                    <span class="inline-flex items-center gap-1">
                      <app-icon name="map-pin" [size]="14" />
                      {{ offer.address }}
                    </span>
                  </div>

                  @if (offer.problemPhotos.length > 0) {
                    <img
                      [src]="offer.problemPhotos[0]"
                      alt="Foto adjunta del cliente"
                      class="w-40 h-24 rounded-xl object-cover border border-zinc-200"
                      referrerpolicy="no-referrer"
                    />
                  }

                  <!-- Action buttons -->
                  <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100">
                    <button
                      type="button"
                      (click)="store.acceptOffer(offer.id, 'profesional')"
                      class="min-h-[44px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                    >
                      <app-icon name="check" [size]="15" />
                      <span>Aceptar (S/ {{ offer.agreedAmount }})</span>
                    </button>

                    <button
                      type="button"
                      (click)="openNegotiate(offer.id, offer.agreedAmount)"
                      class="min-h-[44px] px-4 rounded-xl border border-orange-200 bg-orange-50 text-orange-800 text-xs font-semibold hover:bg-orange-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <app-icon name="handshake" [size]="16" />
                      <span>Negociar</span>
                    </button>

                    <button
                      type="button"
                      (click)="store.rejectOrCancelContract(offer.id, pro.name, 'Rechazado por técnico')"
                      class="min-h-[44px] px-4 rounded-xl border border-rose-200 bg-white text-rose-700 text-xs font-semibold hover:bg-rose-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <app-icon name="trash" [size]="15" />
                      <span>Rechazar</span>
                    </button>
                  </div>

                  @if (negotiatingId() === offer.id) {
                    <form
                      [formGroup]="negotiateForm"
                      (ngSubmit)="submitNegotiation(offer.id)"
                      class="p-4 sm:p-5 rounded-2xl bg-orange-50/60 border border-orange-200 space-y-4"
                    >
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <span class="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                            <app-icon name="handshake" [size]="17" />
                          </span>
                          <div>
                            <p class="text-xs font-bold text-zinc-900">Proponer contraoferta al cliente</p>
                            <p class="text-[11px] text-zinc-600">
                              Presupuesto actual del cliente: <strong class="font-mono-tabular">S/ {{ offer.agreedAmount.toFixed(2) }}</strong>
                            </p>
                          </div>
                        </div>
                        <div class="flex items-center gap-1.5">
                          <button
                            type="button"
                            (click)="adjustNegotiateAmount(offer.agreedAmount, 10)"
                            class="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100"
                          >
                            +S/ 10
                          </button>
                          <button
                            type="button"
                            (click)="adjustNegotiateAmount(offer.agreedAmount, 20)"
                            class="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100"
                          >
                            +S/ 20
                          </button>
                          <button
                            type="button"
                            (click)="adjustNegotiateAmount(offer.agreedAmount, 50)"
                            class="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-orange-800 hover:bg-orange-100"
                          >
                            +S/ 50
                          </button>
                        </div>
                      </div>

                      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label for="neg-amount" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                            Tu contraoferta (S/)
                          </label>
                          <input
                            id="neg-amount"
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
                          <label for="neg-comment" class="block text-[11px] font-semibold text-zinc-700 mb-1">
                            Motivo o detalle incluido
                          </label>
                          <input
                            id="neg-comment"
                            type="text"
                            maxlength="200"
                            formControlName="comment"
                            placeholder="Ej. Incluye repuestos originales y garantía de 3 meses"
                            class="w-full min-h-[42px] px-3 rounded-xl border border-orange-200 bg-white text-xs focus:outline-none focus:border-orange-500"
                          />
                        </div>
                      </div>

                      <div class="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          (click)="negotiatingId.set(null)"
                          class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          [disabled]="negotiateForm.invalid"
                          class="min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <app-icon name="send" [size]="14" />
                          <span>Enviar contraoferta</span>
                        </button>
                      </div>
                    </form>
                  }
                </article>
              }
            }
          </div>

          <!-- Active & Completed Jobs column -->
          <div class="lg:col-span-5 space-y-4">
            <h2 class="text-lg font-bold text-zinc-900">
              Agenda y ejecución en campo ({{ activeJobs().length }})
            </h2>

            @if (activeJobs().length === 0) {
              <div class="sh-card p-6 text-center space-y-2">
                <app-icon name="navigation" [size]="24" customClass="mx-auto text-zinc-400" />
                <p class="text-sm font-semibold text-zinc-800">Sin rutas o trabajos en ejecución</p>
                <p class="text-xs text-zinc-500">
                  Acepta una oferta entrante para iniciar el traslado y seguimiento del servicio.
                </p>
              </div>
            } @else {
              @for (job of activeJobs(); track job.id) {
                <div class="sh-card p-4 space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ job.code }}</span>
                    <app-status-badge [status]="job.status" />
                  </div>
                  <p class="text-sm font-bold text-zinc-900">{{ job.title }}</p>
                  <p class="text-xs text-zinc-600">{{ job.clientName }} · {{ job.address }}</p>
                  <div class="flex items-center justify-between pt-2 border-t border-zinc-100">
                    <span class="font-mono-tabular text-sm font-bold text-zinc-900">
                      S/ {{ job.agreedAmount }}
                    </span>
                    <a
                      [routerLink]="['/profesional/ejecucion', job.id]"
                      class="min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                    >
                      <app-icon name="navigation" [size]="14" />
                      <span>Ir al panel de ejecución</span>
                    </a>
                  </div>
                </div>
              }
            }

            @if (finishedJobs().length > 0) {
              <div class="pt-3 space-y-3">
                <h3 class="text-sm font-bold text-zinc-800">Trabajos cerrados ({{ finishedJobs().length }})</h3>
                @for (job of finishedJobs(); track job.id) {
                  <div class="sh-card p-3.5 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-zinc-900 truncate">{{ job.title }}</p>
                      <p class="text-[11px] text-zinc-500">{{ job.clientName }} · {{ job.code }}</p>
                    </div>
                    <a
                      [routerLink]="['/profesional/ejecucion', job.id]"
                      class="text-xs font-semibold text-orange-700 hover:underline shrink-0"
                    >
                      Ver / Calificar
                    </a>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class ProDashboard implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);

  readonly negotiatingId = signal<string | null>(null);

  ngOnInit(): void {
    this.store.syncOwnProFromBackend();
    this.store.syncContractsFromBackend();
    this.store.syncWalletFromBackend();
  }

  readonly incomingOffers = computed(() =>
    this.store
      .proContracts()
      .filter((c) => ['enviada', 'negociacion'].includes(c.status)),
  );

  readonly activeJobs = computed(() =>
    this.store
      .proContracts()
      .filter((c) => ['aceptada', 'en_camino', 'en_ejecucion'].includes(c.status)),
  );

  readonly finishedJobs = computed(() =>
    this.store
      .proContracts()
      .filter((c) => ['completada', 'pagada', 'calificada'].includes(c.status)),
  );

  readonly negotiateForm = this.fb.nonNullable.group({
    amount: [150, [Validators.required, Validators.min(30)]],
    comment: ['Incluye repuestos de calidad y garantía de 3 meses.', [Validators.required]],
  });

  distanceToOffer(a: GeoPoint, b: GeoPoint): number {
    return calculateDistanceKm(a, b);
  }

  openNegotiate(contractId: string, currentAmount: number): void {
    this.negotiatingId.set(contractId);
    this.negotiateForm.patchValue({ amount: currentAmount + 20 });
  }

  adjustNegotiateAmount(baseAmount: number, delta: number): void {
    this.negotiateForm.controls.amount.setValue(Math.max(30, baseAmount + delta));
  }

  blockInvalidKeys(event: KeyboardEvent): void {
    if (['-', '+', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  }

  submitNegotiation(contractId: string): void {
    if (this.negotiateForm.invalid) return;
    const v = this.negotiateForm.getRawValue();
    this.store.sendCounterOffer(contractId, 'profesional', Number(v.amount), v.comment);
    this.negotiatingId.set(null);
  }
}
