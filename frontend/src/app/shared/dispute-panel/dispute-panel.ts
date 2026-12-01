import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-dispute-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (dispute(); as d) {
      <div class="p-4 sm:p-5 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-4 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="font-bold text-rose-900">
              Disputa #{{ d['id'] }} · Estado: {{ d['status'] }}
            </p>
            <p class="text-rose-800 mt-0.5">
              Motivo: {{ d['reason'] }} · Liberación del pago congelada hasta resolución.
            </p>
          </div>
          <span class="font-mono-tabular font-extrabold text-rose-800">
            S/ {{ (+(d['amountInDispute'] ?? 0)).toFixed(2) }}
          </span>
        </div>

        <!-- Evidencias privadas -->
        <div class="space-y-2">
          <p class="font-bold text-zinc-900">Evidencias privadas ({{ asArray(d['evidencias']).length }})</p>
          <div class="space-y-1.5">
            @for (ev of asArray(d['evidencias']); track ev['id']) {
              <div class="p-2.5 rounded-xl bg-white border border-rose-200">
                <p class="font-bold text-zinc-800">{{ ev['authorRole'] }} · {{ ev['authorName'] }}</p>
                @if (ev['texto']) {
                  <p class="text-zinc-600 mt-0.5">{{ ev['texto'] }}</p>
                }
                @if (ev['presignedUrl']) {
                  <a
                    [href]="resolveUrl(ev['presignedUrl'])"
                    target="_blank"
                    rel="noopener"
                    class="inline-block mt-1 text-orange-700 font-semibold hover:underline"
                  >
                    Ver archivo privado (URL prefirmada)
                  </a>
                }
              </div>
            }
          </div>

          @if (d['status'] !== 'RESUELTA') {
            <div class="p-3 rounded-xl bg-white border border-rose-200 space-y-2">
              <p class="font-semibold text-zinc-800">Aportar evidencia adicional (texto y/o foto privada)</p>
              <input
                type="text"
                [value]="evidenceText()"
                (input)="evidenceText.set($any($event.target).value)"
                placeholder="Describe tu descargo o evidencia..."
                class="w-full min-h-[36px] px-3 rounded-lg border border-zinc-200 text-xs"
              />
              <div class="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  (change)="onFileSelected($event)"
                  class="text-[11px] text-zinc-600"
                />
                <button
                  type="button"
                  (click)="submitEvidence(+(d['id'] ?? 0))"
                  class="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  Subir evidencia
                </button>
              </div>
            </div>
          }
        </div>

        <!-- Línea de tiempo visible para cliente, técnico y admin -->
        @if (asArray(d['timeline']).length > 0) {
          <div class="p-3 rounded-xl bg-white border border-rose-200 space-y-1">
            <p class="font-bold text-zinc-900">Línea de tiempo de la disputa</p>
            @for (ev of asArray(d['timeline']); track ev['id']) {
              <p class="text-zinc-600">
                <span class="font-semibold text-zinc-900">[{{ ev['estado'] }}]</span>
                {{ ev['etiqueta'] }} — {{ ev['actor'] }}
                @if (ev['nota']) { · {{ ev['nota'] }} }
              </p>
            }
          </div>
        }

        <!-- Chat de disputa (solo texto) -->
        <div class="p-3 rounded-xl bg-white border border-rose-200 space-y-2">
          <p class="font-bold text-zinc-900">Chat de mediación (solo texto)</p>
          <div class="space-y-1 max-h-36 overflow-y-auto">
            @for (msg of asArray(d['mensajes']); track msg['id']) {
              <p class="text-zinc-700">
                <span class="font-bold text-orange-800">{{ msg['senderRole'] }} ({{ msg['senderName'] }}):</span>
                {{ msg['mensaje'] }}
              </p>
            }
          </div>
          <div class="flex gap-2">
            <input
              type="text"
              [value]="chatText()"
              (input)="chatText.set($any($event.target).value)"
              placeholder="Escribe un mensaje para el equipo de mediación..."
              class="flex-1 min-h-[36px] px-3 rounded-lg border border-zinc-200 text-xs"
            />
            <button
              type="button"
              (click)="sendMessage(+(d['id'] ?? 0))"
              class="px-3.5 rounded-lg bg-zinc-900 text-white font-semibold cursor-pointer"
            >
              Enviar
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class DisputePanel {
  readonly contractId = input<string | null>(null);
  private readonly api = inject(ApiService);
  private readonly store = inject(ServiceHubStore);

  readonly dispute = signal<Record<string, unknown> | null>(null);
  readonly evidenceText = signal('');
  readonly chatText = signal('');
  private selectedFile: File | undefined;

  constructor() {
    effect(() => {
      const cid = Number(this.contractId());
      if (Number.isFinite(cid) && cid > 0) {
        this.loadForContract(cid);
      } else {
        this.dispute.set(null);
      }
    });
  }

  private loadForContract(solicitudId: number): void {
    this.api.getDisputes().subscribe({
      next: (list) => {
        const match = list.find((d) => Number(d['solicitudId']) === solicitudId) ?? null;
        this.dispute.set(match);
      },
      error: () => this.dispute.set(null),
    });
  }

  asArray(val: unknown): Record<string, unknown>[] {
    return Array.isArray(val) ? (val as Record<string, unknown>[]) : [];
  }

  resolveUrl(url: unknown): string {
    const s = String(url ?? '');
    if (s.startsWith('http://') || s.startsWith('https://')) return s;
    const backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');
    return `${backendOrigin}${s.startsWith('/') ? '' : '/'}${s}`;
  }

  onFileSelected(ev: Event): void {
    this.selectedFile = (ev.target as HTMLInputElement).files?.[0];
  }

  submitEvidence(disputaId: number): void {
    const txt = this.evidenceText().trim();
    if (!txt && !this.selectedFile) return;
    this.api.uploadDisputeEvidence(disputaId, txt, this.selectedFile).subscribe({
      next: (updated) => {
        this.dispute.set(updated);
        this.evidenceText.set('');
        this.selectedFile = undefined;
        this.store.pushToast('success', 'Evidencia privada registrada correctamente.');
      },
      error: (err) => this.store.pushToast('error', err?.error?.message || 'No se pudo subir la evidencia.'),
    });
  }

  sendMessage(disputaId: number): void {
    const msg = this.chatText().trim();
    if (!msg) return;
    this.api.sendDisputeMessage(disputaId, msg).subscribe({
      next: () => {
        this.chatText.set('');
        const cid = Number(this.contractId());
        if (Number.isFinite(cid) && cid > 0) this.loadForContract(cid);
      },
      error: () => this.store.pushToast('error', 'No se pudo enviar el mensaje.'),
    });
  }
}
