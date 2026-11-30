import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { ProfessionalProfile } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-admin-validation',
  imports: [AppIcon, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Validación de profesionales pendientes</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Verifica correo y teléfono (OTP), consulta identidad por DNI y revisa los documentos privados firmados antes de aprobar.
        </p>
      </div>

      @if (store.pendingApprovalPros().length === 0) {
        <div class="sh-card p-10 text-center space-y-2">
          <app-icon name="shield-check" [size]="28" customClass="mx-auto text-orange-600" />
          <h2 class="text-base font-bold text-zinc-900">Cola de validación al día</h2>
          <p class="text-sm text-zinc-600">No hay solicitudes de técnicos pendientes en este momento.</p>
        </div>
      } @else {
        <div class="space-y-4">
          @for (pro of store.pendingApprovalPros(); track pro.id) {
            <article class="sh-card p-6 space-y-4">
              <div class="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div class="flex items-start gap-4">
                  <img
                    [src]="resolveUrl(pro.documents.selfieUrl) || pro.avatarUrl"
                    [alt]="pro.name"
                    class="w-16 h-16 rounded-2xl object-cover border border-zinc-200 shrink-0"
                    referrerpolicy="no-referrer"
                  />
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <h2 class="text-lg font-bold text-zinc-900">{{ pro.name }}</h2>
                      <span class="px-2.5 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-xs font-semibold text-orange-800">
                        {{ pro.approvalStatus === 'observado' ? 'Observado · Subsanación' : 'Pendiente de aprobación' }}
                      </span>
                      @if ((pro.resubmissionCount ?? 0) > 0) {
                        <span class="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-bold text-blue-700">
                          Reenvío #{{ pro.resubmissionCount }}
                        </span>
                      }
                    </div>
                    <p class="text-xs font-semibold text-orange-700 mt-0.5">
                      DNI {{ pro.dni || '—' }} · {{ pro.primarySpecialty }} · {{ pro.yearsExperience }} años exp. · Tarifa S/ {{ pro.baseRate }}
                    </p>
                    <p class="text-xs text-zinc-600 mt-1">
                      {{ pro.email }} · {{ pro.phone }} · Cobertura: {{ pro.coverageDistricts.join(', ') }}
                    </p>
                  </div>
                </div>
                <span class="text-xs text-zinc-500 font-mono-tabular">Postulación: {{ pro.joinedAt }}</span>
              </div>

              <!-- Verificación de contacto + Proveedor de identidad -->
              <div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="px-2.5 py-1 rounded-lg font-bold border"
                    [class.bg-emerald-50]="pro.emailVerified"
                    [class.border-emerald-200]="pro.emailVerified"
                    [class.text-emerald-700]="pro.emailVerified"
                    [class.bg-amber-50]="!pro.emailVerified"
                    [class.border-amber-200]="!pro.emailVerified"
                    [class.text-amber-800]="!pro.emailVerified"
                  >
                    Correo: {{ pro.emailVerified ? 'Verificado' : 'Sin verificar' }}
                  </span>
                  <span
                    class="px-2.5 py-1 rounded-lg font-bold border"
                    [class.bg-emerald-50]="pro.phoneVerified"
                    [class.border-emerald-200]="pro.phoneVerified"
                    [class.text-emerald-700]="pro.phoneVerified"
                    [class.bg-amber-50]="!pro.phoneVerified"
                    [class.border-amber-200]="!pro.phoneVerified"
                    [class.text-amber-800]="!pro.phoneVerified"
                  >
                    Teléfono: {{ pro.phoneVerified ? 'Verificado' : 'Sin verificar' }}
                  </span>
                  <span class="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700">
                    DNI ({{ pro.identityProvider || 'stub' }}): {{ pro.identityStatus || 'Sin consultar' }}
                    @if (pro.identityVerifiedName) {
                      · {{ pro.identityVerifiedName }}
                    }
                  </span>
                </div>

                <button
                  type="button"
                  (click)="store.verifyProIdentity(pro.id)"
                  class="min-h-[34px] px-3 rounded-lg bg-white border border-zinc-300 hover:border-orange-400 font-semibold text-zinc-800"
                >
                  Validar DNI (Stub)
                </button>
              </div>

              @if (!pro.emailVerified || !pro.phoneVerified) {
                <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                  No se puede aprobar a este técnico hasta que haya verificado tanto su correo electrónico como su teléfono celular con código OTP.
                </div>
              }

              <p class="text-sm text-zinc-700">{{ pro.bio }}</p>

              <!-- Document checklist with inline viewer + signed download -->
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                @for (doc of getDocs(pro); track doc.label) {
                  <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-col justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-[11px] font-bold text-orange-700">{{ doc.label }}</p>
                      <p class="truncate font-medium text-zinc-800 mt-0.5">
                        {{ doc.url ? 'URL privada firmada (10m)' : 'No adjuntado' }}
                      </p>
                    </div>
                    @if (resolveUrl(doc.url); as fileUrl) {
                      <div class="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          (click)="openViewer(pro.name + ' · ' + doc.label, fileUrl)"
                          class="flex-1 min-h-[32px] px-2.5 rounded-lg bg-white border border-zinc-200 hover:border-orange-300 hover:bg-orange-50 text-zinc-700 font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <app-icon name="eye" [size]="14" />
                          <span>Ver</span>
                        </button>
                        <a
                          [href]="fileUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          [attr.aria-label]="'Abrir ' + doc.label"
                          class="w-8 h-8 rounded-lg bg-white border border-zinc-200 flex items-center justify-center text-zinc-600 hover:text-orange-700 hover:border-orange-300 shrink-0"
                        >
                          <app-icon name="download" [size]="14" />
                        </a>
                      </div>
                    } @else {
                      <span class="text-[11px] text-zinc-400 italic">Sin archivo privado</span>
                    }
                  </div>
                }
              </div>

              <!-- Decision controls -->
              <div class="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex-1">
                  <label [for]="'note-' + pro.id" class="sr-only">Observación o motivo de rechazo</label>
                  <input
                    [id]="'note-' + pro.id"
                    type="text"
                    [value]="getNote(pro.id)"
                    (input)="setNote(pro.id, $event)"
                    placeholder="Motivo obligatorio para observar o rechazar (mín. 5 caracteres)"
                    class="w-full min-h-[40px] px-3.5 rounded-xl border border-zinc-200 text-xs"
                  />
                  @if (noteErrorProId() === pro.id) {
                    <p class="text-[11px] text-rose-600 font-semibold mt-1">
                      Indica un motivo claro (mínimo 5 caracteres) para que el técnico pueda corregir y reenviar sus documentos.
                    </p>
                  }
                </div>
                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    [disabled]="!pro.emailVerified || !pro.phoneVerified"
                    (click)="approve(pro)"
                    class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <app-icon name="check-circle" [size]="15" />
                    <span>Aprobar</span>
                  </button>
                  <button
                    type="button"
                    (click)="rejectOrObserve(pro, 'observado')"
                    class="min-h-[42px] px-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 inline-flex items-center gap-1.5"
                  >
                    <span>Pedir reenvío</span>
                  </button>
                  <button
                    type="button"
                    (click)="rejectOrObserve(pro, 'rechazado')"
                    class="min-h-[42px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 inline-flex items-center gap-1.5"
                  >
                    <app-icon name="trash" [size]="15" />
                    <span>Rechazar</span>
                  </button>
                </div>
              </div>
            </article>
          }
        </div>
      }

      <!-- Visor modal de documentos privados firmados -->
      @if (viewerUrl()) {
        <div
          class="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="viewerTitle()"
          cdkTrapFocus
          [cdkTrapFocusAutoCapture]="true"
          (keydown.escape)="closeViewer()"
        >
          <div class="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-zinc-200 flex flex-col max-h-[90vh]">
            <div class="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between gap-3">
              <div>
                <h3 class="text-sm font-bold text-zinc-900">{{ viewerTitle() }}</h3>
                <p class="text-[11px] text-zinc-500">Acceso protegido mediante URL privada firmada de corta duración</p>
              </div>
              <div class="flex items-center gap-2">
                <a
                  [href]="viewerUrl()"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Abrir en pestaña
                </a>
                <button
                  type="button"
                  (click)="closeViewer()"
                  class="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800"
                >
                  Cerrar
                </button>
              </div>
            </div>
            <div class="p-4 bg-zinc-100 flex-1 overflow-auto flex items-center justify-center min-h-[380px]">
              @if (viewerIsPdf()) {
                <iframe
                  [src]="safeViewerResourceUrl()"
                  title="Visor de documento PDF privado"
                  class="w-full h-[65vh] rounded-xl border border-zinc-300 bg-white"
                ></iframe>
              } @else {
                <img
                  [src]="viewerUrl()"
                  [alt]="viewerTitle()"
                  class="max-h-[65vh] max-w-full object-contain rounded-xl shadow-sm bg-white"
                />
              }
            </div>
          </div>
        </div>
      }
    </section>
  `,
})
export class AdminValidation implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly sanitizer = inject(DomSanitizer);
  readonly notesMap = signal<Record<string, string>>({});
  readonly noteErrorProId = signal<string>('');
  readonly viewerTitle = signal<string>('');
  readonly viewerUrl = signal<string>('');
  private readonly backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');

  readonly viewerIsPdf = computed(() => {
    const u = this.viewerUrl().toLowerCase();
    return u.includes('.pdf');
  });

  readonly safeViewerResourceUrl = computed<SafeResourceUrl | null>(() => {
    const u = this.viewerUrl();
    return u ? this.sanitizer.bypassSecurityTrustResourceUrl(u) : null;
  });

  ngOnInit(): void {
    this.store.syncPendingProsFromBackend();
  }

  getDocs(pro: ProfessionalProfile) {
    return [
      { label: 'DNI (Frente)', url: pro.documents.dniUrl },
      { label: 'DNI (Reverso)', url: pro.documents.dniBackUrl ?? '' },
      { label: 'Selfie con DNI', url: pro.documents.selfieUrl },
      { label: 'Antecedentes', url: pro.documents.policeRecordUrl },
      { label: 'Certificado', url: pro.documents.specialtyCertUrl },
    ];
  }

  resolveUrl(raw?: string): string | null {
    if (!raw) return null;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    if (raw.startsWith('/api/archivos/privados') || raw.startsWith('/uploads/')) {
      return `${this.backendOrigin}${raw}`;
    }
    return null;
  }

  openViewer(title: string, url: string): void {
    this.viewerTitle.set(title);
    this.viewerUrl.set(url);
  }

  closeViewer(): void {
    this.viewerUrl.set('');
    this.viewerTitle.set('');
  }

  approve(pro: ProfessionalProfile): void {
    if (!pro.emailVerified || !pro.phoneVerified) {
      this.store.pushToast('error', 'El técnico debe verificar su correo y teléfono antes de ser aprobado.');
      return;
    }
    this.noteErrorProId.set('');
    this.store.reviewProfessional(
      pro.id,
      'aprobado',
      this.notesMap()[pro.id]?.trim() || 'Documentación privada e identidad verificadas',
    );
  }

  rejectOrObserve(pro: ProfessionalProfile, decision: 'rechazado' | 'observado'): void {
    const note = (this.notesMap()[pro.id] ?? '').trim();
    if (note.length < 5) {
      this.noteErrorProId.set(pro.id);
      return;
    }
    this.noteErrorProId.set('');
    this.store.reviewProfessional(pro.id, decision, note);
  }

  getNote(proId: string): string {
    return this.notesMap()[proId] ?? '';
  }

  setNote(proId: string, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.notesMap.update((m) => ({ ...m, [proId]: val }));
    if (this.noteErrorProId() === proId && val.trim().length >= 5) {
      this.noteErrorProId.set('');
    }
  }
}
