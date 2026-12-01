import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { calculateDistanceKm } from '../../core/logic/contract-rules';
import { GeoPoint, OpenBroadcastInvitation } from '../../core/models/servicehub.models';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { WsService } from '../../core/services/ws.service';
import { AppIcon } from '../../shared/icon/icon';
import { NegotiationPanel } from '../../shared/negotiation-panel/negotiation-panel';
import { ProWeeklyAgenda } from '../../shared/pro-weekly-agenda/pro-weekly-agenda';
import { ReschedulePanel } from '../../shared/reschedule-panel/reschedule-panel';
import { StatusBadge } from '../../shared/status-badge/status-badge';

@Component({
  selector: 'app-pro-dashboard',
  imports: [ReactiveFormsModule, RouterLink, AppIcon, StatusBadge, NegotiationPanel, ProWeeklyAgenda, ReschedulePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './pro-dashboard.scss',
  template: `
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      @if (store.activePro(); as pro) {
        <!-- Top technician bar + Availability Switch -->
        <div class="sh-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex items-center gap-4">
            @if (pro.avatarUrl) {
              <img
                [src]="pro.avatarUrl"
                [alt]="pro.name"
                class="w-14 h-14 rounded-2xl object-cover border border-zinc-200 shrink-0"
                referrerpolicy="no-referrer"
              />
            } @else {
              <div class="w-14 h-14 rounded-2xl bg-orange-100 text-orange-800 border border-orange-200 font-extrabold text-lg flex items-center justify-center shrink-0">
                {{ pro.name.slice(0, 2).toUpperCase() }}
              </div>
            }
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

        <!-- Solicitudes abiertas multi-técnico (primero que acepta gana) -->
        @if (openInvitations().length > 0) {
          <div class="sh-card p-5 border-2 border-orange-300 bg-orange-50/40 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span class="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <app-icon name="zap" [size]="18" />
                </span>
                <div>
                  <h2 class="text-base font-bold text-zinc-900">
                    Solicitudes abiertas para ti ({{ openInvitations().length }}) · ¡El primero en aceptar gana!
                  </h2>
                  <p class="text-xs text-zinc-600">
                    Fuiste seleccionado entre los mejores técnicos de la zona. Al ganar, iniciarás la confirmación de precio con el cliente.
                  </p>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              @for (inv of openInvitations(); track inv.invitacionId) {
                <div class="p-4 rounded-2xl bg-white border border-orange-200 space-y-3">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span class="font-mono-tabular font-bold text-zinc-500">{{ inv.codigo }}</span>
                        <span class="px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-bold">
                          Puntaje {{ inv.puntaje }} · {{ inv.distanciaKm }} km
                        </span>
                        <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-mono-tabular font-bold">
                          Expira en {{ formatSecs(inv.remainingSeconds) }}
                        </span>
                      </div>
                      <h3 class="text-sm font-bold text-zinc-900 mt-1">{{ inv.titulo }}</h3>
                      <p class="text-xs text-zinc-600 mt-0.5">{{ inv.descripcion }}</p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-[11px] text-zinc-500">Presupuesto</p>
                      <p class="text-lg font-extrabold font-mono-tabular text-orange-700">
                        S/ {{ inv.presupuestoPropuesto }}
                      </p>
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 text-xs text-zinc-600">
                    <span>{{ inv.distrito }} · {{ inv.fechaProgramada }} {{ inv.horaProgramada }}</span>
                    <button
                      type="button"
                      [disabled]="claimingOpenId() === inv.solicitudId"
                      (click)="claimOpenRequest(inv.solicitudId)"
                      class="min-h-[38px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <app-icon name="check" [size]="14" />
                      <span>{{ claimingOpenId() === inv.solicitudId ? 'Reclamando...' : 'Aceptar primero' }}</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>
        }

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

                  <!-- Panel bilateral de negociación (confirmación de ambas partes, turnos y límites) -->
                  <app-negotiation-panel
                    [contract]="offer"
                    viewerRole="profesional"
                  />

                  <app-reschedule-panel
                    [contract]="offer"
                    viewerRole="profesional"
                  />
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

        <!-- Calendario semanal de disponibilidad y bloqueos del técnico -->
        <app-pro-weekly-agenda />
      }
    </section>
  `,
})
export class ProDashboard implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly ws = inject(WsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly negotiatingId = signal<string | null>(null);
  readonly openInvitations = signal<OpenBroadcastInvitation[]>([]);
  readonly claimingOpenId = signal<number | null>(null);

  ngOnInit(): void {
    this.store.syncOwnProFromBackend();
    this.store.syncContractsFromBackend();
    this.store.syncWalletFromBackend();
    this.loadOpenInvitations();
    if (isPlatformBrowser(this.platformId)) {
      const tick = setInterval(() => {
        this.openInvitations.update((list) =>
          list
            .map((i) => ({ ...i, remainingSeconds: Math.max(0, i.remainingSeconds - 1) }))
            .filter((i) => i.remainingSeconds > 0),
        );
      }, 1000);
      const proId = this.store.activeProId();
      const topic = proId ? `/topic/tecnicos/${proId}/ofertas-abiertas` : '';
      if (topic) {
        this.ws.subscribe(topic, () => this.loadOpenInvitations());
      }
      this.destroyRef.onDestroy(() => {
        clearInterval(tick);
        if (topic) this.ws.unsubscribe(topic);
      });
    }
  }

  loadOpenInvitations(): void {
    if (!this.store.isAuthenticated()) return;
    this.api.getOpenBroadcastInvitations().subscribe({
      next: (rawList) => {
        const mapped: OpenBroadcastInvitation[] = (rawList ?? []).map((r) => ({
          invitacionId: Number(r['invitacionId'] ?? 0),
          solicitudId: Number(r['solicitudId'] ?? 0),
          codigo: String(r['codigo'] ?? ''),
          titulo: String(r['titulo'] ?? ''),
          descripcion: String(r['descripcion'] ?? ''),
          distrito: String(r['distrito'] ?? ''),
          direccionServicio: String(r['direccionServicio'] ?? ''),
          especialidadNombre: String(r['especialidadNombre'] ?? ''),
          clienteNombre: String(r['clienteNombre'] ?? ''),
          fechaProgramada: String(r['fechaProgramada'] ?? ''),
          horaProgramada: String(r['horaProgramada'] ?? ''),
          presupuestoPropuesto: Number(r['presupuestoPropuesto'] ?? 0),
          puntaje: Number(r['puntaje'] ?? 0),
          distanciaKm: Number(r['distanciaKm'] ?? 0),
          oleada: Number(r['oleada'] ?? 1),
          estado: String(r['estado'] ?? 'PENDIENTE'),
          expiraEn: String(r['expiraEn'] ?? ''),
          remainingSeconds: Number(r['remainingSeconds'] ?? 0),
        }));
        this.openInvitations.set(mapped);
      },
      error: () => undefined,
    });
  }

  claimOpenRequest(solicitudId: number): void {
    if (this.claimingOpenId() !== null) return;
    this.claimingOpenId.set(solicitudId);
    this.api.acceptOpenBroadcastRequest(solicitudId).subscribe({
      next: () => {
        this.claimingOpenId.set(null);
        this.openInvitations.update((list) => list.filter((i) => i.solicitudId !== solicitudId));
        this.store.syncContractsFromBackend();
        this.store.pushToast(
          'success',
          '¡Ganaste la solicitud abierta! Revisa el panel de negociación para confirmar el precio con el cliente.',
        );
      },
      error: (err) => {
        this.claimingOpenId.set(null);
        const msg =
          err?.error?.message ||
          err?.error?.error ||
          'Otro técnico aceptó primero o existe un conflicto en tu agenda.';
        this.store.pushToast('error', msg);
        this.loadOpenInvitations();
        this.store.syncContractsFromBackend();
      },
    });
  }

  formatSecs(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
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
