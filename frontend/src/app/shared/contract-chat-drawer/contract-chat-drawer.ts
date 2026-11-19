import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ServiceContract } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../icon/icon';
import { StatusBadge } from '../status-badge/status-badge';

@Component({
  selector: 'app-contract-chat-drawer',
  imports: [ReactiveFormsModule, AppIcon, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (contract(); as c) {
      <div
        class="fixed inset-0 z-50 flex justify-end bg-zinc-950/40 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label="Chat y seguridad del contrato"
      >
        <div class="w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl">
          <!-- Header -->
          <div class="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono-tabular text-xs font-semibold text-zinc-500">{{ c.code }}</span>
                <app-status-badge [status]="c.status" />
              </div>
              <h3 class="text-base font-bold text-zinc-900 truncate mt-1">{{ c.title }}</h3>
            </div>
            <button
              type="button"
              (click)="closed.emit()"
              aria-label="Cerrar panel de chat"
              class="min-h-[40px] min-w-[40px] rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-600 hover:bg-zinc-50"
            >
              <app-icon name="x" [size]="18" />
            </button>
          </div>

          <!-- Safety & Verification Strip -->
          <div class="px-5 py-3 bg-orange-50/60 border-b border-orange-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-2 text-zinc-800">
              <app-icon name="key" [size]="15" customClass="text-orange-600" />
              <span>Código de llegada:</span>
              <span class="font-mono-tabular font-bold text-orange-700 bg-white px-2 py-0.5 rounded border border-orange-200">
                {{ c.verificationCode }}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="triggerSos(c.id)"
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 transition-colors"
              >
                <app-icon name="shield-alert" [size]="14" />
                <span>SOS / Ubicación</span>
              </button>
              <button
                type="button"
                (click)="showPolicy.set(!showPolicy())"
                class="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              >
                <app-icon name="file-text" [size]="14" />
                <span>Política</span>
              </button>
            </div>
          </div>

          @if (showPolicy()) {
            <div class="px-5 py-3 bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600 space-y-1.5">
              <p class="font-semibold text-zinc-800">Política de cancelación y protección de datos</p>
              <p>{{ store.config().cancellationPolicy }}</p>
              <p class="text-zinc-500">{{ store.config().dataProtectionText }}</p>
            </div>
          }

          <!-- Messages -->
          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            @if (messages().length === 0) {
              <div class="text-center py-10 text-sm text-zinc-500">
                <app-icon name="message-square" [size]="24" customClass="mx-auto mb-2 text-zinc-400" />
                <p>Aún no hay mensajes en este contrato. Coordina detalles de acceso o materiales aquí.</p>
              </div>
            }
            @for (msg of messages(); track msg.id) {
              <div
                class="flex flex-col max-w-[85%]"
                [class.ml-auto]="msg.senderRole === store.activeRole()"
                [class.items-end]="msg.senderRole === store.activeRole()"
              >
                <span class="text-[11px] text-zinc-500 mb-1">
                  {{ msg.senderName }} · {{ msg.timestamp }}
                </span>
                <div
                  class="px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed"
                  [class.bg-orange-600]="msg.senderRole === store.activeRole()"
                  [class.text-white]="msg.senderRole === store.activeRole()"
                  [class.bg-zinc-100]="msg.senderRole !== store.activeRole()"
                  [class.text-zinc-900]="msg.senderRole !== store.activeRole()"
                >
                  {{ msg.text }}
                </div>
              </div>
            }
          </div>

          <!-- Send input -->
          <form
            [formGroup]="chatForm"
            (ngSubmit)="send()"
            class="p-4 border-t border-zinc-200 bg-white flex items-center gap-2"
          >
            <label for="chat-msg-input" class="sr-only">Escribir mensaje</label>
            <input
              id="chat-msg-input"
              type="text"
              formControlName="text"
              placeholder="Escribe un mensaje al chat..."
              class="flex-1 min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              [disabled]="chatForm.invalid"
              aria-label="Enviar mensaje"
              class="min-h-[44px] px-4 sh-btn-primary inline-flex items-center gap-1.5 text-sm"
            >
              <app-icon name="send" [size]="16" />
              <span>Enviar</span>
            </button>
          </form>
        </div>
      </div>
    }
  `,
})
export class ContractChatDrawer {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);

  readonly contractId = input<string | null>(null);
  readonly closed = output<void>();

  readonly showPolicy = signal(false);

  constructor() {
    effect(() => {
      const id = this.contractId();
      if (id) {
        this.store.loadChatMessages(id);
      }
    });
  }

  readonly contract = computed<ServiceContract | null>(() => {
    const id = this.contractId();
    if (!id) return null;
    return this.store.contracts().find((c) => c.id === id) ?? null;
  });

  readonly messages = computed(() => {
    const id = this.contractId();
    if (!id) return [];
    return this.store.chats().filter((m) => m.contractId === id);
  });

  readonly chatForm = this.fb.nonNullable.group({
    text: ['', [Validators.required, Validators.minLength(1)]],
  });

  send(): void {
    const id = this.contractId();
    if (!id || this.chatForm.invalid) return;
    this.store.sendChatMessage(id, this.chatForm.controls.text.value);
    this.chatForm.reset();
  }

  triggerSos(id: string): void {
    this.store.triggerSosAlert(id);
  }
}
