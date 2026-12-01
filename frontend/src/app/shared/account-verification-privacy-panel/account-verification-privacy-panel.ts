import { ChangeDetectionStrategy, Component, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';

@Component({
  selector: 'app-account-verification-privacy-panel',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Privacidad y Protección de Datos Personales (Ley N° 29733 - Perú) -->
      <div class="sh-card p-6 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-zinc-900">
              Privacidad y Protección de Datos Personales (Ley N° 29733)
            </h2>
            <p class="text-xs text-zinc-600 mt-0.5">
              Consulta el registro de tu consentimiento informado y ejerce tus derechos ARCO de cancelación o supresión.
            </p>
          </div>
          <button
            type="button"
            (click)="showPolicyText.set(!showPolicyText())"
            class="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700"
          >
            {{ showPolicyText() ? 'Ocultar política vigente' : 'Ver política vigente' }}
          </button>
        </div>

        @if (showPolicyText()) {
          <div class="p-4 rounded-xl bg-orange-50/60 border border-orange-200 text-xs text-zinc-800 space-y-1.5 leading-relaxed">
            <p class="font-bold text-orange-900">
              Versión vigente: {{ policyVersion() }} · Ley N° 29733 y D.S. N° 003-2013-JUS (Perú)
            </p>
            <p>{{ store.config().dataProtectionText }}</p>
          </div>
        }

        <div class="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          @if (consentInfo(); as consent) {
            <div>
              <p class="font-bold text-zinc-900">Consentimiento registrado</p>
              <p class="text-zinc-600 mt-0.5">
                Versión <span class="font-mono-tabular font-semibold">{{ consent.policyVersion }}</span> ·
                Fecha: <span class="font-mono-tabular">{{ consent.acceptedAt }}</span> ·
                IP: <span class="font-mono-tabular">{{ consent.ipAddress }}</span>
              </p>
            </div>
          } @else {
            <div>
              <p class="font-bold text-amber-900">Actualización de consentimiento disponible</p>
              <p class="text-zinc-600 mt-0.5">Registra tu aceptación expresa de la versión vigente ({{ policyVersion() }}).</p>
            </div>
          }

          @if (requiresReconsent()) {
            <button
              type="button"
              (click)="acceptCurrentPolicy()"
              class="min-h-[38px] px-4 sh-btn-primary text-xs shrink-0"
            >
              Aceptar versión vigente
            </button>
          }
        </div>

        <!-- Solicitud de eliminación de datos (ARCO) -->
        <div class="pt-3 border-t border-zinc-100 space-y-3">
          @if (pendingDeletion(); as req) {
            <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <p class="font-bold">Solicitud de eliminación en trámite (#{{ req.id }} · {{ req.estado }})</p>
              <p class="mt-0.5">Registrada el {{ req.requestedAt }} — Motivo: {{ req.motivo }}</p>
            </div>
          } @else {
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="text-xs text-zinc-600">
                <span class="font-semibold text-zinc-800">Derecho de cancelación / supresión (ARCO):</span>
                puedes solicitar la anonimización y baja definitiva de tus datos personales.
              </div>
              <button
                type="button"
                (click)="showDeletionForm.set(!showDeletionForm())"
                class="min-h-[38px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold shrink-0"
              >
                Solicitar eliminación de datos
              </button>
            </div>

            @if (showDeletionForm()) {
              <div class="p-4 rounded-xl bg-rose-50/60 border border-rose-200 space-y-3">
                <label for="arco-reason" class="block text-xs font-bold text-rose-900">
                  Motivo de la solicitud de eliminación (Ley N° 29733)
                </label>
                <textarea
                  id="arco-reason"
                  rows="2"
                  [(ngModel)]="deletionReason"
                  placeholder="Indica brevemente el motivo de tu solicitud de supresión de datos..."
                  class="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs"
                ></textarea>
                <div class="flex justify-end gap-2">
                  <button
                    type="button"
                    (click)="showDeletionForm.set(false)"
                    class="min-h-[36px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    (click)="submitDeletionRequest()"
                    [disabled]="submittingDeletion()"
                    class="min-h-[36px] px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {{ submittingDeletion() ? 'Enviando...' : 'Confirmar solicitud ARCO' }}
                  </button>
                </div>
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
})
export class AccountVerificationPrivacyPanel implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);

  readonly email = input<string>('');
  readonly phone = input<string>('');
  readonly emailVerified = input<boolean>(false);
  readonly phoneVerified = input<boolean>(false);
  readonly verifiedChange = output<void>();

  readonly showPolicyText = signal(false);
  readonly policyVersion = signal('v1.0-2026');
  readonly requiresReconsent = signal(false);
  readonly consentInfo = signal<{ policyVersion: string; ipAddress: string; acceptedAt: string } | null>(null);
  readonly pendingDeletion = signal<{ id: number; motivo: string; estado: string; requestedAt: string } | null>(null);

  readonly showDeletionForm = signal(false);
  readonly submittingDeletion = signal(false);
  deletionReason = '';

  ngOnInit(): void {
    this.loadPrivacyStatus();
  }

  loadPrivacyStatus(): void {
    if (!this.store.isAuthenticated()) return;
    this.api.getMyPrivacyStatus().subscribe({
      next: (st) => {
        this.policyVersion.set(st.currentPolicyVersion || 'v1.0-2026');
        this.requiresReconsent.set(!!st.requiresReconsent);
        this.consentInfo.set(st.latestConsent ?? null);
        const pending = st.deletionRequests?.find((r) => r.estado === 'PENDIENTE') ?? null;
        this.pendingDeletion.set(pending);
      },
      error: () => undefined,
    });
  }

  acceptCurrentPolicy(): void {
    this.api.recordPrivacyConsent().subscribe({
      next: () => {
        this.store.pushToast('success', 'Consentimiento de privacidad registrado correctamente.');
        this.loadPrivacyStatus();
      },
      error: (err) => {
        this.store.pushToast('error', err?.error?.error || 'No se pudo registrar el consentimiento.');
      },
    });
  }

  submitDeletionRequest(): void {
    this.submittingDeletion.set(true);
    this.api.requestDataDeletion(this.deletionReason.trim()).subscribe({
      next: () => {
        this.submittingDeletion.set(false);
        this.showDeletionForm.set(false);
        this.deletionReason = '';
        this.store.pushToast('info', 'Solicitud de eliminación de datos registrada (Ley N° 29733).');
        this.loadPrivacyStatus();
      },
      error: (err) => {
        this.submittingDeletion.set(false);
        this.store.pushToast('error', err?.error?.error || 'No se pudo registrar la solicitud.');
      },
    });
  }
}
