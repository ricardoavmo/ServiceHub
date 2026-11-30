import { CdkTrapFocus } from '@angular/cdk/a11y';
import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ContractNegotiationState, NegotiationOffer, ServiceContract } from '../../core/models/servicehub.models';
import { ApiService, BackendNegotiationOffer, BackendNegotiationState } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { WsService } from '../../core/services/ws.service';
import { AppIcon } from '../icon/icon';

@Component({
  selector: 'app-negotiation-panel',
  imports: [FormsModule, AppIcon, CdkTrapFocus, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="p-4 sm:p-5 rounded-2xl bg-orange-50/50 border border-orange-200 space-y-4">
      <!-- Encabezado + contadores de rondas por parte -->
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
            <app-icon name="handshake" [size]="18" />
          </span>
          <div>
            <p class="text-sm font-bold text-zinc-900">{{ 'negotiation.title' | t }}</p>
            <p class="text-[11px] text-zinc-600">
              {{ 'negotiation.subtitle' | t }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-[11px]">
          <span class="px-2.5 py-1 rounded-lg bg-white border border-orange-200 font-bold text-orange-900">
            {{ 'negotiation.clientRound' | t: { used: state().rondasUsadasCliente, max: state().maxContraofertasPorParte } }}
          </span>
          <span class="px-2.5 py-1 rounded-lg bg-white border border-orange-200 font-bold text-orange-900">
            {{ 'negotiation.proRound' | t: { used: state().rondasUsadasProfesional, max: state().maxContraofertasPorParte } }}
          </span>
        </div>
      </div>

      @if (conflictBanner()) {
        <div
          role="alert"
          aria-live="assertive"
          class="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 font-semibold flex items-start justify-between gap-2"
        >
          <span>{{ conflictBanner() }}</span>
          <button
            type="button"
            (click)="conflictBanner.set('')"
            class="text-amber-800 hover:text-amber-950 font-bold shrink-0"
          >
            ✕
          </button>
        </div>
      }

      <!-- Oferta vigente + cuenta regresiva -->
      @if (state().ofertaVigente; as vig) {
        <div class="p-4 rounded-xl bg-white border border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded bg-orange-100 text-orange-900 text-[11px] font-bold uppercase">
                Oferta vigente · {{ vig.byRole === 'cliente' ? 'Cliente' : 'Técnico' }}
              </span>
              <span class="text-xs font-semibold text-zinc-700">{{ vig.byName }}</span>
              @if (countdownLabel()) {
                <span class="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 font-mono-tabular text-[11px] font-bold text-zinc-700">
                  Vence en {{ countdownLabel() }}
                </span>
              }
            </div>
            <p class="text-xs text-zinc-600">{{ vig.comment }}</p>
          </div>
          <div class="text-left sm:text-right shrink-0">
            <p class="text-[11px] text-zinc-500">Monto propuesto</p>
            <p class="text-2xl font-extrabold font-mono-tabular text-orange-700">
              S/ {{ vig.amount.toFixed(2) }}
            </p>
          </div>
        </div>
      } @else {
        <div class="p-3.5 rounded-xl bg-white border border-zinc-200 text-xs text-zinc-600">
          No hay una oferta pendiente en este momento. Puedes enviar una propuesta dentro de los límites (S/ {{ state().minPresupuesto }} – S/ {{ state().maxPresupuesto }}).
        </div>
      }

      <!-- Controles según turno -->
      @if (isNegotiationOpen()) {
        @if (isWaitingForOtherParty()) {
          <div
            data-testid="waiting-turn-banner"
            class="p-3.5 rounded-xl bg-orange-100/70 border border-orange-200 text-xs text-orange-950 font-semibold flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-2">
              <app-icon name="clock" [size]="16" customClass="text-orange-700 shrink-0" />
              <span>
                Esperando respuesta de {{ otherPartyLabel() }}
              </span>
            </div>
            <button
              type="button"
              (click)="openRejectForm.set(!openRejectForm())"
              class="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-[11px] font-bold hover:bg-rose-50 shrink-0"
            >
              Cancelar / Cerrar
            </button>
          </div>
        } @else {
          @if (myRemainingRounds() === 0 && state().ofertaVigente) {
            <div
              data-testid="exhausted-rounds-banner"
              class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium"
            >
              Alcanzaste el límite de <strong>{{ state().maxContraofertasPorParte }} contraofertas</strong>. Ya no puedes enviar más contraofertas: elige <strong>Aceptar</strong> para cerrar el precio o <strong>Rechazar y cerrar</strong> sin penalidad.
            </div>
          }

          <div class="flex flex-wrap items-center gap-2 pt-1">
            @if (state().ofertaVigente; as vig) {
              <button
                type="button"
                data-testid="btn-open-accept-confirm"
                (click)="openConfirmModal()"
                [disabled]="busy()"
                class="w-full sm:w-auto min-h-[48px] px-4 sh-btn-primary text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <app-icon name="check" [size]="15" />
                <span>Aceptar (S/ {{ vig.amount.toFixed(2) }})</span>
              </button>
            }

            @if (myRemainingRounds() > 0) {
              <button
                type="button"
                data-testid="btn-toggle-counter"
                (click)="toggleCounterOfferForm()"
                [disabled]="busy()"
                class="w-full sm:w-auto min-h-[48px] px-4 rounded-xl border border-orange-200 bg-white text-xs font-semibold text-orange-800 hover:bg-orange-100/70 inline-flex items-center justify-center gap-1.5"
              >
                <app-icon name="handshake" [size]="15" />
                <span>
                  Contraofertar ({{ myUsedRounds() + 1 }} de {{ state().maxContraofertasPorParte }})
                </span>
              </button>
            }

            <button
              type="button"
              data-testid="btn-reject-negotiation"
              (click)="openRejectForm.set(!openRejectForm())"
              [disabled]="busy()"
              class="w-full sm:w-auto min-h-[48px] px-4 rounded-xl border border-rose-200 bg-white text-rose-700 text-xs font-semibold hover:bg-rose-50 inline-flex items-center justify-center gap-1.5"
            >
              <app-icon name="trash" [size]="14" />
              <span>{{ myRemainingRounds() === 0 ? 'Rechazar y cerrar' : 'Rechazar' }}</span>
            </button>
          </div>
        }

        <!-- Formulario de contraoferta -->
        @if (showCounterForm() && myRemainingRounds() > 0 && !isWaitingForOtherParty()) {
          <div
            data-testid="counteroffer-form"
            class="p-4 rounded-xl bg-white border border-orange-200 space-y-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-bold text-zinc-900">
                Enviar contraoferta {{ myUsedRounds() + 1 }} de {{ state().maxContraofertasPorParte }}
              </span>
              <span class="text-[11px] text-zinc-500 font-mono-tabular">
                Rango permitido: S/ {{ state().minPresupuesto }} – S/ {{ state().maxPresupuesto }}
              </span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label [attr.for]="'neg-amt-' + contract().id" class="block text-[11px] font-semibold text-zinc-700 mb-1">Nuevo monto (S/)</label>
                <input
                  [id]="'neg-amt-' + contract().id"
                  type="number"
                  [min]="state().minPresupuesto"
                  [max]="state().maxPresupuesto"
                  step="1"
                  [(ngModel)]="counterAmount"
                  aria-label="Monto de contraoferta en soles"
                  class="w-full min-h-[40px] px-3 rounded-xl border border-orange-200 text-sm font-bold font-mono-tabular"
                />
              </div>
              <div class="sm:col-span-2">
                <label [attr.for]="'neg-cmt-' + contract().id" class="block text-[11px] font-semibold text-zinc-700 mb-1">Detalle o justificación</label>
                <input
                  [id]="'neg-cmt-' + contract().id"
                  type="text"
                  maxlength="240"
                  [(ngModel)]="counterComment"
                  aria-label="Comentario de contraoferta"
                  placeholder="Ej. Incluye materiales y garantía por escrito"
                  class="w-full min-h-[40px] px-3 rounded-xl border border-orange-200 text-xs"
                />
              </div>
            </div>
            <div class="flex justify-end gap-2">
              <button
                type="button"
                (click)="showCounterForm.set(false)"
                class="min-h-[38px] px-3.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                (click)="submitCounterOffer()"
                [disabled]="busy()"
                class="min-h-[38px] px-4 sh-btn-primary text-xs disabled:opacity-50"
              >
                {{ busy() ? 'Enviando...' : 'Enviar contraoferta' }}
              </button>
            </div>
          </div>
        }

        <!-- Formulario de rechazo y cierre -->
        @if (openRejectForm()) {
          <div class="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-3 text-xs">
            <p class="font-bold text-rose-900">
              Rechazar oferta y cerrar negociación sin penalidad
            </p>
            <input
              type="text"
              maxlength="240"
              [(ngModel)]="rejectReason"
              aria-label="Motivo de rechazo de la negociación"
              placeholder="Motivo opcional para informar a la otra parte..."
              class="w-full min-h-[38px] px-3 rounded-lg border border-rose-200 bg-white text-xs"
            />
            <div class="flex justify-end gap-2">
              <button
                type="button"
                (click)="openRejectForm.set(false)"
                class="min-h-[36px] px-3 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700"
              >
                Volver
              </button>
              <button
                type="button"
                (click)="submitReject()"
                [disabled]="busy()"
                class="min-h-[36px] px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-50"
              >
                Confirmar rechazo y cerrar
              </button>
            </div>
          </div>
        }
      }

      <!-- Historial completo de ofertas con rol y hora -->
      @if (state().historial.length > 0) {
        <div class="space-y-2 pt-2 border-t border-orange-200/60">
          <p class="text-[11px] font-bold text-zinc-700 uppercase tracking-wide">
            Historial de ofertas ({{ state().historial.length }})
          </p>
          <div class="space-y-1.5 max-h-52 overflow-y-auto pr-1 text-xs">
            @for (item of state().historial; track item.id) {
              <div class="px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-bold text-zinc-900">
                      {{ item.byRole === 'cliente' ? 'Cliente' : 'Técnico' }} ({{ item.byName }})
                    </span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 font-semibold">
                      {{ (item.ronda ?? 0) === 0 ? 'Propuesta inicial' : 'Ronda #' + item.ronda }}
                    </span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 font-bold">
                      {{ item.estado || 'PENDIENTE' }}
                    </span>
                  </div>
                  <p class="text-zinc-600 truncate mt-0.5">{{ item.comment }}</p>
                  <p class="text-[10px] text-zinc-400 font-mono-tabular mt-0.5">{{ formatTimestamp(item.createdAt) }}</p>
                </div>
                <span class="font-mono-tabular font-extrabold text-zinc-900 shrink-0">
                  S/ {{ item.amount.toFixed(2) }}
                </span>
              </div>
            }
          </div>
        </div>
      }

      <!-- Diálogo modal de confirmación final de precio -->
      @if (showConfirmDialog() && state().ofertaVigente; as vig) {
        <div
          data-testid="accept-confirmation-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-price-title"
          cdkTrapFocus
          [cdkTrapFocusAutoCapture]="true"
          (keydown.escape)="showConfirmDialog.set(false)"
          class="fixed inset-0 z-50 bg-zinc-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div class="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border border-zinc-200">
            <div class="flex items-center gap-3">
              <span class="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                <app-icon name="shield-check" [size]="20" />
              </span>
              <div>
                <h3 id="confirm-price-title" class="text-base font-extrabold text-zinc-900">
                  {{ 'negotiation.confirmTitle' | t }}
                </h3>
                <p class="text-xs text-zinc-600">{{ 'negotiation.confirmSubtitle' | t }}</p>
              </div>
            </div>

            <div class="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-zinc-700">{{ 'negotiation.agreedAmount' | t }}</span>
                <span class="font-mono-tabular font-bold text-zinc-900">S/ {{ vig.amount.toFixed(2) }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-zinc-700">{{ 'negotiation.platformCommission' | t: { pct: state().commissionPercent } }}</span>
                <span class="font-mono-tabular font-semibold text-zinc-800">- S/ {{ commissionAmount().toFixed(2) }}</span>
              </div>
              <div class="pt-2 border-t border-zinc-200 flex items-center justify-between text-sm">
                <span class="font-bold text-zinc-900">{{ 'negotiation.proReceives' | t }}</span>
                <span class="font-mono-tabular font-extrabold text-emerald-700">S/ {{ proNetAmount().toFixed(2) }}</span>
              </div>
            </div>

            <p class="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs font-semibold text-orange-950 leading-relaxed">
              {{ 'negotiation.commitmentNotice' | t }}
            </p>

            <div class="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                (click)="showConfirmDialog.set(false)"
                class="min-h-[42px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {{ 'negotiation.back' | t }}
              </button>
              <button
                type="button"
                data-testid="btn-confirm-final-accept"
                (click)="confirmAcceptOffer()"
                [disabled]="busy()"
                class="min-h-[42px] px-5 sh-btn-primary text-xs font-bold disabled:opacity-50"
              >
                {{ busy() ? ('negotiation.confirming' | t) : ('negotiation.confirmAndAccept' | t: { amount: vig.amount.toFixed(2) }) }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class NegotiationPanel implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly ws = inject(WsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly contract = input.required<ServiceContract>();
  readonly viewerRole = input.required<'cliente' | 'profesional'>();
  readonly initialState = input<ContractNegotiationState | null>(null);

  readonly remoteState = signal<ContractNegotiationState | null>(null);
  readonly remainingSecs = signal<number | null>(null);
  readonly showCounterForm = signal(false);
  readonly openRejectForm = signal(false);
  readonly showConfirmDialog = signal(false);
  readonly conflictBanner = signal('');
  readonly busy = signal(false);

  counterAmount = 100;
  counterComment = 'Propuesta ajustada de servicio.';
  rejectReason = '';
  private hydratedContractId = '';
  private unsubWs: (() => void) | null = null;

  readonly state = computed<ContractNegotiationState>(() => {
    const explicit = this.remoteState() ?? this.initialState() ?? this.contract().negotiationState;
    if (explicit) return explicit;
    const c = this.contract();
    const cfg = this.store.config();
    const maxR = cfg.maxContraofertasPorParte ?? 3;
    const hist = c.negotiationHistory ?? [];
    const last = hist.length > 0 ? hist[hist.length - 1] : null;
    const vig: NegotiationOffer | null =
      last ??
      (c.proposedBudget > 0
        ? {
            id: '0',
            byRole: 'cliente',
            byName: c.clientName,
            amount: c.agreedAmount || c.proposedBudget,
            comment: 'Propuesta inicial de presupuesto',
            estado: 'PENDIENTE',
            ronda: 0,
            createdAt: c.createdAt,
          }
        : null);
    const usadasCli = hist.filter((o) => (o.ronda ?? 1) > 0 && o.byRole === 'cliente').length;
    const usadasPro = hist.filter((o) => (o.ronda ?? 1) > 0 && o.byRole === 'profesional').length;
    return {
      solicitudId: Number(c.id) || 0,
      estadoContrato: c.status === 'negociacion' ? 'NEGOCIACION' : 'SOLICITADA',
      ofertaVigente: vig,
      turnoDe: vig ? (vig.byRole === 'cliente' ? 'profesional' : 'cliente') : 'cualquiera',
      maxContraofertasPorParte: maxR,
      vigenciaOfertaMinutos: cfg.vigenciaOfertaMinutos ?? 60,
      minPresupuesto: cfg.minPresupuestoPlataforma ?? 30,
      maxPresupuesto: cfg.maxPresupuestoPlataforma ?? 50000,
      commissionPercent: cfg.commissionPercent ?? 12,
      rondasUsadasCliente: usadasCli,
      rondasRestantesCliente: Math.max(0, maxR - usadasCli),
      rondasUsadasProfesional: usadasPro,
      rondasRestantesProfesional: Math.max(0, maxR - usadasPro),
      historial: hist,
    };
  });

  readonly isNegotiationOpen = computed(() => {
    const st = this.state().estadoContrato;
    return st === 'SOLICITADA' || st === 'NEGOCIACION';
  });

  readonly isWaitingForOtherParty = computed(() => {
    const vig = this.state().ofertaVigente;
    return !!vig && vig.byRole === this.viewerRole();
  });

  readonly otherPartyLabel = computed(() =>
    this.viewerRole() === 'cliente' ? 'el técnico' : 'el cliente',
  );

  readonly myUsedRounds = computed(() =>
    this.viewerRole() === 'cliente'
      ? this.state().rondasUsadasCliente
      : this.state().rondasUsadasProfesional,
  );

  readonly myRemainingRounds = computed(() =>
    this.viewerRole() === 'cliente'
      ? this.state().rondasRestantesCliente
      : this.state().rondasRestantesProfesional,
  );

  readonly commissionAmount = computed(() => {
    const amount = this.state().ofertaVigente?.amount ?? 0;
    const pct = this.state().commissionPercent ?? 12;
    return Math.round(amount * (pct / 100) * 100) / 100;
  });

  readonly proNetAmount = computed(() => {
    const amount = this.state().ofertaVigente?.amount ?? 0;
    return Math.round((amount - this.commissionAmount()) * 100) / 100;
  });

  readonly countdownLabel = computed(() => {
    const secs = this.remainingSecs();
    if (secs === null || secs < 0) return '';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  });

  constructor() {
    effect(() => {
      const c = this.contract();
      if (c && c.id !== this.hydratedContractId) {
        this.hydratedContractId = c.id;
        this.refreshFromBackend();
        this.bindRealtimeTopic(c.id);
      }
    });

    if (isPlatformBrowser(this.platformId)) {
      const timer = setInterval(() => {
        const cur = this.remainingSecs();
        if (cur !== null && cur > 0) {
          this.remainingSecs.set(cur - 1);
          if (cur - 1 === 0) {
            this.refreshFromBackend();
          }
        }
      }, 1000);
      this.destroyRef.onDestroy(() => {
        clearInterval(timer);
        this.unsubWs?.();
      });
    }
  }

  ngOnInit(): void {
    const init = this.initialState();
    if (init) {
      this.remoteState.set(init);
      this.remainingSecs.set(init.ofertaVigente?.remainingSeconds ?? null);
    }
  }

  refreshFromBackend(): void {
    const numericId = Number(this.contract().id);
    if (!Number.isFinite(numericId) || numericId <= 0 || !this.store.isAuthenticated()) return;
    this.api.getContractNegotiation(numericId).subscribe({
      next: (raw) => this.applyBackendState(raw),
      error: () => undefined,
    });
  }

  private bindRealtimeTopic(contractId: string): void {
    this.unsubWs?.();
    const numericId = Number(contractId);
    if (!isPlatformBrowser(this.platformId) || !Number.isFinite(numericId) || numericId <= 0) return;
    const topic = `/topic/contratos/${numericId}/negociacion`;
    this.ws.subscribe(topic, (payload) => {
      if (payload && typeof payload === 'object') {
        this.applyBackendState(payload as BackendNegotiationState);
      }
    });
    this.unsubWs = () => this.ws.unsubscribe(topic);
  }

  applyBackendState(raw: BackendNegotiationState): void {
    const mapOffer = (o: BackendNegotiationOffer): NegotiationOffer => ({
      id: String(o.id),
      byRole: o.byRole,
      byName: o.byName,
      amount: o.amount,
      comment: o.comment,
      estado: o.estado,
      ronda: o.ronda,
      createdAt: o.createdAt ?? '',
      expiresAt: o.expiresAt ?? null,
      respondedAt: o.respondedAt ?? null,
      respondedByRol: o.respondedByRol ?? null,
      remainingSeconds: o.remainingSeconds ?? null,
    });
    const mapped: ContractNegotiationState = {
      solicitudId: raw.solicitudId,
      estadoContrato: raw.estadoContrato,
      ofertaVigente: raw.ofertaVigente ? mapOffer(raw.ofertaVigente) : null,
      turnoDe: raw.turnoDe,
      maxContraofertasPorParte: raw.maxContraofertasPorParte,
      vigenciaOfertaMinutos: raw.vigenciaOfertaMinutos,
      minPresupuesto: raw.minPresupuesto,
      maxPresupuesto: raw.maxPresupuesto,
      commissionPercent: raw.commissionPercent,
      rondasUsadasCliente: raw.rondasUsadasCliente,
      rondasRestantesCliente: raw.rondasRestantesCliente,
      rondasUsadasProfesional: raw.rondasUsadasProfesional,
      rondasRestantesProfesional: raw.rondasRestantesProfesional,
      historial: (raw.historial ?? []).map(mapOffer),
    };
    this.remoteState.set(mapped);
    this.remainingSecs.set(mapped.ofertaVigente?.remainingSeconds ?? null);
  }

  toggleCounterOfferForm(): void {
    const next = !this.showCounterForm();
    this.showCounterForm.set(next);
    if (next) {
      const base = this.state().ofertaVigente?.amount ?? this.contract().proposedBudget;
      const delta = this.viewerRole() === 'profesional' ? 15 : -10;
      this.counterAmount = Math.max(this.state().minPresupuesto, Math.round(base + delta));
    }
  }

  openConfirmModal(): void {
    if (!this.state().ofertaVigente) return;
    this.showConfirmDialog.set(true);
  }

  confirmAcceptOffer(): void {
    const vig = this.state().ofertaVigente;
    if (!vig) return;
    const numericId = Number(this.contract().id);
    if (!Number.isFinite(numericId) || numericId <= 0 || !this.store.isAuthenticated()) {
      this.showConfirmDialog.set(false);
      this.store.acceptOffer(this.contract().id, this.viewerRole(), Number(vig.id));
      return;
    }
    this.busy.set(true);
    this.api.acceptOffer(numericId, Number(vig.id)).subscribe({
      next: () => {
        this.busy.set(false);
        this.showConfirmDialog.set(false);
        this.conflictBanner.set('');
        this.store.pushToast('success', `Precio confirmado en S/ ${vig.amount.toFixed(2)}. Contrato asignado.`);
        this.store.syncContractsFromBackend();
        this.store.loadContractDetail(this.contract().id);
        this.refreshFromBackend();
      },
      error: (err) => {
        this.busy.set(false);
        this.showConfirmDialog.set(false);
        this.handleConflictOrError(err);
      },
    });
  }

  submitCounterOffer(): void {
    const numericId = Number(this.contract().id);
    const amount = Number(this.counterAmount);
    const comment = this.counterComment.trim() || 'Contraoferta de precio';
    if (!Number.isFinite(numericId) || numericId <= 0 || !this.store.isAuthenticated()) {
      this.showCounterForm.set(false);
      this.store.sendCounterOffer(this.contract().id, this.viewerRole(), amount, comment);
      return;
    }
    this.busy.set(true);
    this.api.sendCounterOffer(numericId, { amount, comment }).subscribe({
      next: () => {
        this.busy.set(false);
        this.showCounterForm.set(false);
        this.conflictBanner.set('');
        this.store.pushToast('info', `Contraoferta de S/ ${amount.toFixed(2)} enviada.`);
        this.store.syncContractsFromBackend();
        this.store.loadContractDetail(this.contract().id);
        this.refreshFromBackend();
      },
      error: (err) => {
        this.busy.set(false);
        this.handleConflictOrError(err);
      },
    });
  }

  submitReject(): void {
    const numericId = Number(this.contract().id);
    const motivo = this.rejectReason.trim() || 'Negociación cerrada sin acuerdo de precio';
    if (!Number.isFinite(numericId) || numericId <= 0 || !this.store.isAuthenticated()) {
      this.openRejectForm.set(false);
      this.store.rejectNegotiation(this.contract().id, motivo);
      return;
    }
    this.busy.set(true);
    this.api.rejectNegotiation(numericId, motivo).subscribe({
      next: () => {
        this.busy.set(false);
        this.openRejectForm.set(false);
        this.conflictBanner.set('');
        this.store.pushToast('info', 'Negociación rechazada y cerrada sin penalidad.');
        this.store.syncContractsFromBackend();
        this.store.loadContractDetail(this.contract().id);
        this.refreshFromBackend();
      },
      error: (err) => {
        this.busy.set(false);
        this.handleConflictOrError(err);
      },
    });
  }

  private handleConflictOrError(err: { status?: number; error?: { message?: string; error?: string } }): void {
    const msg =
      err?.error?.message ||
      err?.error?.error ||
      'El estado de la negociación cambió. Se actualizó la información.';
    if (err?.status === 409) {
      this.conflictBanner.set(msg);
      this.refreshFromBackend();
      this.store.syncContractsFromBackend();
      this.store.loadContractDetail(this.contract().id);
    }
    this.store.pushToast('error', msg);
  }

  formatTimestamp(raw?: string): string {
    if (!raw) return '';
    return raw.replace('T', ' ').slice(0, 16);
  }
}
