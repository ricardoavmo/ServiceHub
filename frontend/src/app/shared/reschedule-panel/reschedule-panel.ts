import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RescheduleProposal, ServiceContract } from '../../core/models/servicehub.models';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { WsService } from '../../core/services/ws.service';
import { AppIcon } from '../icon/icon';

@Component({
  selector: 'app-reschedule-panel',
  imports: [FormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <app-icon name="calendar" [size]="16" customClass="text-orange-600" />
          <div>
            <p class="font-bold text-zinc-900">Horario acordado y reprogramación</p>
            <p class="text-[11px] text-zinc-600">
              Cita vigente: <strong class="font-mono-tabular text-zinc-900">{{ contract().scheduledDate }} · {{ contract().scheduledTime }}</strong>
            </p>
          </div>
        </div>
        @if (!pendingProposal() && canPropose()) {
          <button
            type="button"
            (click)="toggleForm()"
            class="min-h-[36px] px-3 rounded-xl border border-zinc-200 bg-white font-semibold text-zinc-800 hover:bg-orange-50 hover:border-orange-200 cursor-pointer"
          >
            {{ showForm() ? 'Cancelar' : 'Proponer nuevo horario' }}
          </button>
        }
      </div>

      @if (errorBanner()) {
        <div role="alert" class="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
          {{ errorBanner() }}
        </div>
      }

      @if (pendingProposal(); as prop) {
        <div class="p-3.5 rounded-xl bg-white border border-orange-200 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold uppercase">
                Propuesta pendiente
              </span>
              <p class="font-bold text-zinc-900 mt-1">
                Nuevo horario propuesto: <span class="font-mono-tabular text-orange-700">{{ prop.nuevaFecha }} a las {{ prop.nuevaHora }}</span>
              </p>
              <p class="text-[11px] text-zinc-600">
                Propuesto por <strong>{{ prop.proposedByName }}</strong> ({{ prop.proposedByRole === 'cliente' ? 'Cliente' : 'Técnico' }})
                @if (prop.motivo) { · "{{ prop.motivo }}" }
              </p>
            </div>
          </div>

          @if (prop.proposedByRole === viewerRole()) {
            <div class="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
              Esperando confirmación de {{ viewerRole() === 'cliente' ? 'el técnico' : 'el cliente' }}. Nadie puede confirmar su propia propuesta.
            </div>
          } @else {
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                [disabled]="busy()"
                (click)="respond(prop.id, true)"
                class="min-h-[38px] px-3.5 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <app-icon name="check" [size]="14" />
                <span>Confirmar nuevo horario</span>
              </button>
              <button
                type="button"
                [disabled]="busy()"
                (click)="respond(prop.id, false)"
                class="min-h-[38px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
              >
                Rechazar y mantener cita
              </button>
            </div>
          }
        </div>
      }

      @if (showForm() && canPropose()) {
        <div class="p-3.5 rounded-xl bg-white border border-orange-200 space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label [attr.for]="'resc-date-' + contract().id" class="block text-[11px] font-semibold text-zinc-700 mb-1">Nueva fecha</label>
              <input
                [id]="'resc-date-' + contract().id"
                type="date"
                [(ngModel)]="newDate"
                aria-label="Nueva fecha de reprogramación"
                class="w-full min-h-[38px] px-2.5 rounded-lg border border-zinc-200 font-mono-tabular text-xs"
              />
            </div>
            <div>
              <label [attr.for]="'resc-time-' + contract().id" class="block text-[11px] font-semibold text-zinc-700 mb-1">Nueva hora</label>
              <input
                [id]="'resc-time-' + contract().id"
                type="time"
                [(ngModel)]="newTime"
                aria-label="Nueva hora de reprogramación"
                class="w-full min-h-[38px] px-2.5 rounded-lg border border-zinc-200 font-mono-tabular text-xs"
              />
            </div>
          </div>
          <div>
            <label [attr.for]="'resc-reason-' + contract().id" class="block text-[11px] font-semibold text-zinc-700 mb-1">Motivo</label>
            <input
              [id]="'resc-reason-' + contract().id"
              type="text"
              [(ngModel)]="reason"
              maxlength="220"
              placeholder="Ej. Surgió un imprevisto laboral, propongo mover 2 horas..."
              aria-label="Motivo de reprogramación"
              class="w-full min-h-[38px] px-3 rounded-lg border border-zinc-200 text-xs"
            />
          </div>
          <div class="flex justify-end gap-2">
            <button
              type="button"
              [disabled]="busy()"
              (click)="submitProposal()"
              class="min-h-[38px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <app-icon name="send" [size]="13" />
              <span>Enviar propuesta</span>
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class ReschedulePanel {
  readonly contract = input.required<ServiceContract>();
  readonly viewerRole = input.required<'cliente' | 'profesional'>();

  private readonly api = inject(ApiService);
  private readonly store = inject(ServiceHubStore);
  private readonly ws = inject(WsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly proposals = signal<RescheduleProposal[]>([]);
  readonly showForm = signal(false);
  readonly busy = signal(false);
  readonly errorBanner = signal('');

  newDate = '';
  newTime = '';
  reason = '';

  private boundContractId = '';
  private unsubWs: (() => void) | null = null;

  readonly canPropose = computed(() =>
    ['enviada', 'negociacion', 'aceptada'].includes(this.contract().status),
  );

  readonly pendingProposal = computed(
    () =>
      [...this.proposals()]
        .reverse()
        .find((p) => p.estado === 'PENDIENTE') ?? null,
  );

  constructor() {
    effect(() => {
      const c = this.contract();
      if (c.id !== this.boundContractId) {
        this.boundContractId = c.id;
        this.errorBanner.set('');
        this.loadProposals();
        this.bindWs(c.id);
      }
    });
    this.destroyRef.onDestroy(() => this.unsubWs?.());
  }

  toggleForm(): void {
    const next = !this.showForm();
    this.showForm.set(next);
    if (next) {
      this.newDate = this.contract().scheduledDate;
      this.newTime = this.contract().scheduledTime;
      this.reason = '';
    }
  }

  loadProposals(): void {
    const id = Number(this.contract().id);
    if (!Number.isFinite(id) || id <= 0 || !this.store.isAuthenticated()) return;
    this.api.getContractReschedules(id).subscribe({
      next: (list) => this.proposals.set(list ?? []),
      error: () => undefined,
    });
  }

  private bindWs(contractId: string): void {
    this.unsubWs?.();
    const id = Number(contractId);
    if (!isPlatformBrowser(this.platformId) || !Number.isFinite(id) || id <= 0) return;
    const topic = `/topic/contratos/${id}/reprogramaciones`;
    this.ws.subscribe(topic, (body) => {
      if (Array.isArray(body)) {
        this.proposals.set(body as RescheduleProposal[]);
      }
    });
    this.unsubWs = () => this.ws.unsubscribe(topic);
  }

  submitProposal(): void {
    const id = Number(this.contract().id);
    if (!Number.isFinite(id) || id <= 0 || !this.newDate || !this.newTime) {
      this.errorBanner.set('Selecciona una fecha y hora válidas.');
      return;
    }
    this.busy.set(true);
    this.errorBanner.set('');
    this.api
      .proposeContractReschedule(id, {
        nuevaFecha: this.newDate,
        nuevaHora: this.newTime.slice(0, 5),
        motivo: this.reason.trim() || 'Propuesta de cambio de horario',
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.showForm.set(false);
          this.loadProposals();
          this.store.loadContractDetail(this.contract().id);
          this.store.pushToast('success', 'Propuesta de reprogramación enviada a la contraparte.');
        },
        error: (err) => {
          this.busy.set(false);
          const msg = err?.error?.message || err?.error?.error || 'No se pudo enviar la reprogramación.';
          this.errorBanner.set(msg);
          this.loadProposals();
        },
      });
  }

  respond(propuestaId: number, aceptar: boolean): void {
    const id = Number(this.contract().id);
    if (!Number.isFinite(id) || id <= 0) return;
    this.busy.set(true);
    this.errorBanner.set('');
    this.api.respondContractReschedule(id, propuestaId, aceptar).subscribe({
      next: () => {
        this.busy.set(false);
        this.loadProposals();
        this.store.syncContractsFromBackend();
        this.store.loadContractDetail(this.contract().id);
        this.store.pushToast(
          aceptar ? 'success' : 'info',
          aceptar ? 'Nuevo horario confirmado por ambas partes.' : 'Propuesta rechazada; se mantiene el horario actual.',
        );
      },
      error: (err) => {
        this.busy.set(false);
        const msg = err?.error?.message || err?.error?.error || 'Conflicto al procesar la reprogramación.';
        this.errorBanner.set(msg);
        this.loadProposals();
      },
    });
  }
}
