import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ApiService } from '../../core/services/api.service';
import { PwaService } from '../../core/services/pwa.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../icon/icon';

interface PrefItem {
  canal: string;
  tipoEvento: string;
  habilitado: boolean;
}

const EVENT_LABELS: Record<string, string> = {
  SOLICITUD_NUEVA: 'Solicitud nueva',
  CONTRAOFERTA: 'Contraofertas',
  ACEPTACION: 'Aceptación de propuesta',
  TECNICO_EN_CAMINO: 'Técnico en camino',
  TECNICO_LLEGO: 'Llegada del técnico (código)',
  SERVICIO_COMPLETADO: 'Servicio completado',
  PAGO_CONFIRMADO: 'Pago confirmado / escrow',
  RETIRO_APROBADO: 'Retiro de billetera aprobado',
  DISPUTA_ABIERTA: 'Disputa abierta',
  DISPUTA_RESUELTA: 'Disputa resuelta',
  VALIDACION_TECNICO: 'Validación de perfil técnico',
};

@Component({
  selector: 'app-notification-preferences-panel',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sh-card p-5 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-bold text-zinc-900">Preferencias de notificaciones externas</h2>
          <p class="text-xs text-zinc-500 mt-0.5">
            Elige por qué canal (Correo, Push Web o WhatsApp) deseas recibir avisos de cada evento.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="activatePush()"
            [disabled]="pwa.pushBusy()"
            class="min-h-[42px] px-3.5 rounded-xl border border-orange-200 bg-orange-50 text-xs font-semibold text-orange-800 hover:bg-orange-100 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <app-icon name="bell" [size]="14" />
            <span>{{ pwa.pushSubscribed() ? 'Web Push vinculado' : 'Activar Push en este dispositivo' }}</span>
          </button>
          <button
            type="button"
            (click)="save()"
            [disabled]="saving()"
            class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <app-icon name="check" [size]="14" />
            <span>{{ saving() ? 'Guardando...' : 'Guardar preferencias' }}</span>
          </button>
        </div>
      </div>

      @if (loading()) {
        <p class="text-xs text-zinc-500 py-4">Cargando preferencias de notificación...</p>
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-y border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-3 py-2.5 font-semibold">Evento</th>
                <th class="px-3 py-2.5 font-semibold text-center">Correo</th>
                <th class="px-3 py-2.5 font-semibold text-center">Push Web</th>
                <th class="px-3 py-2.5 font-semibold text-center">WhatsApp</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @for (ev of eventTypes(); track ev) {
                <tr class="hover:bg-zinc-50/70">
                  <td class="px-3 py-2.5 font-medium text-zinc-800">{{ labelFor(ev) }}</td>
                  @for (ch of channels; track ch) {
                    <td class="px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        [checked]="isEnabled(ch, ev)"
                        (change)="toggle(ch, ev)"
                        [attr.aria-label]="labelFor(ev) + ' por ' + ch"
                        class="w-4 h-4 accent-orange-600 cursor-pointer"
                      />
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class NotificationPreferencesPanel implements OnInit {
  private readonly api = inject(ApiService);
  private readonly store = inject(ServiceHubStore);
  readonly pwa = inject(PwaService);

  readonly channels = ['EMAIL', 'WEB_PUSH', 'WHATSAPP'];
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly prefs = signal<PrefItem[]>([]);

  readonly eventTypes = computed(() => {
    const seen = new Set<string>();
    for (const p of this.prefs()) {
      seen.add(p.tipoEvento);
    }
    return Array.from(seen);
  });

  ngOnInit(): void {
    this.loading.set(true);
    this.api.getNotificationPreferences().subscribe({
      next: (res) => {
        this.prefs.set(res.preferencias ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  labelFor(ev: string): string {
    return EVENT_LABELS[ev] ?? ev;
  }

  isEnabled(canal: string, tipoEvento: string): boolean {
    return this.prefs().find((p) => p.canal === canal && p.tipoEvento === tipoEvento)?.habilitado ?? true;
  }

  toggle(canal: string, tipoEvento: string): void {
    this.prefs.update((list) =>
      list.map((p) =>
        p.canal === canal && p.tipoEvento === tipoEvento
          ? { ...p, habilitado: !p.habilitado }
          : p,
      ),
    );
  }

  save(): void {
    this.saving.set(true);
    this.api.updateNotificationPreferences(this.prefs()).subscribe({
      next: (updated) => {
        this.prefs.set(updated);
        this.saving.set(false);
        this.store.pushToast('success', 'Preferencias de notificaciones guardadas.');
      },
      error: () => {
        this.saving.set(false);
        this.store.pushToast('error', 'No se pudieron guardar las preferencias.');
      },
    });
  }

  async activatePush(): Promise<void> {
    const res = await this.pwa.enableWebPush();
    this.store.pushToast(res.ok ? 'success' : 'error', res.message);
  }
}
