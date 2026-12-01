import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { ProfessionalProfile } from '../../core/models/servicehub.models';
import { ApiService, BackendTecnicoDTO } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

interface ValidationAuditEvent {
  id: number;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

@Component({
  selector: 'app-admin-validation',
  imports: [AppIcon, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-zinc-900">Validación de profesionales</h1>
          <p class="text-sm text-zinc-600 mt-1">
            Consulta la identidad por DNI, revisa documentos privados firmados y audita el historial de decisiones.
          </p>
        </div>

        <!-- Tabs: Pendientes / Historial -->
        <div class="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200 self-start sm:self-auto">
          <button
            type="button"
            (click)="activeTab.set('pending')"
            class="px-3.5 py-2 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
            [class.bg-white]="activeTab() === 'pending'"
            [class.text-zinc-900]="activeTab() === 'pending'"
            [class.shadow-xs]="activeTab() === 'pending'"
            [class.text-zinc-600]="activeTab() !== 'pending'"
          >
            <span>Pendientes</span>
            <span class="px-1.5 py-0.5 rounded-md bg-orange-100 text-orange-800 font-mono-tabular text-[11px]">
              {{ store.pendingApprovalPros().length }}
            </span>
          </button>
          <button
            type="button"
            (click)="switchToHistory()"
            class="px-3.5 py-2 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
            [class.bg-white]="activeTab() === 'history'"
            [class.text-zinc-900]="activeTab() === 'history'"
            [class.shadow-xs]="activeTab() === 'history'"
            [class.text-zinc-600]="activeTab() !== 'history'"
          >
            <span>Historial de validaciones</span>
            <span class="px-1.5 py-0.5 rounded-md bg-zinc-200 text-zinc-800 font-mono-tabular text-[11px]">
              {{ historyPros().length }}
            </span>
          </button>
        </div>
      </div>

      @if (activeTab() === 'pending') {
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
                  @if (resolveUrl(pro.documents.selfieUrl) || pro.avatarUrl; as thumbUrl) {
                    <img
                      [src]="thumbUrl"
                      [alt]="pro.name"
                      class="w-16 h-16 rounded-2xl object-cover border border-zinc-200 shrink-0"
                      referrerpolicy="no-referrer"
                    />
                  } @else {
                    <div class="w-16 h-16 rounded-2xl bg-orange-100 text-orange-800 border border-orange-200 font-extrabold text-lg flex items-center justify-center shrink-0">
                      {{ pro.name.slice(0, 2).toUpperCase() }}
                    </div>
                  }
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

              <!-- Proveedor de identidad -->
              <div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs">
                <div class="flex flex-wrap items-center gap-2">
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
                    (click)="approve(pro)"
                    class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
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
      }

      @if (activeTab() === 'history') {
        <div class="space-y-6">
          <!-- Filtros del historial -->
          <div class="sh-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-1.5">
              @for (f of statusFilters; track f.value) {
                <button
                  type="button"
                  (click)="historyStatusFilter.set(f.value)"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors"
                  [class.bg-zinc-900]="historyStatusFilter() === f.value"
                  [class.text-white]="historyStatusFilter() === f.value"
                  [class.border-zinc-900]="historyStatusFilter() === f.value"
                  [class.bg-white]="historyStatusFilter() !== f.value"
                  [class.text-zinc-700]="historyStatusFilter() !== f.value"
                  [class.border-zinc-200]="historyStatusFilter() !== f.value"
                >
                  {{ f.label }}
                </button>
              }
            </div>
            <div class="flex items-center gap-2">
              <input
                type="search"
                [value]="historySearch()"
                (input)="historySearch.set($any($event.target).value)"
                placeholder="Buscar por nombre, DNI o especialidad..."
                aria-label="Buscar en historial de validaciones"
                class="w-full md:w-72 min-h-[38px] px-3 rounded-xl border border-zinc-200 text-xs"
              />
              <button
                type="button"
                (click)="loadValidationHistory()"
                [disabled]="loadingHistory()"
                class="min-h-[38px] px-3 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 shrink-0 disabled:opacity-50"
              >
                {{ loadingHistory() ? 'Actualizando...' : 'Actualizar' }}
              </button>
            </div>
          </div>

          <!-- Técnicos evaluados -->
          @if (loadingHistory() && historyPros().length === 0) {
            <div class="sh-card p-8 text-center text-sm text-zinc-500">
              Cargando historial de validaciones...
            </div>
          } @else if (filteredHistoryPros().length === 0) {
            <div class="sh-card p-8 text-center space-y-1.5">
              <p class="text-sm font-bold text-zinc-900">Sin registros para este filtro</p>
              <p class="text-xs text-zinc-500">
                Aquí aparecerán todos los técnicos aprobados, observados o rechazados por los administradores.
              </p>
            </div>
          } @else {
            <div class="space-y-3">
              @for (pro of filteredHistoryPros(); track pro.id) {
                <article class="sh-card p-5 space-y-3">
                  <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div class="flex items-start gap-3.5 min-w-0">
                      @if (resolveUrl(pro.avatarUrl) || resolveUrl(pro.dniUrl); as thumb) {
                        <img
                          [src]="thumb"
                          [alt]="pro.nombre + ' ' + pro.apellido"
                          class="w-12 h-12 rounded-xl object-cover border border-zinc-200 shrink-0"
                          referrerpolicy="no-referrer"
                        />
                      } @else {
                        <div class="w-12 h-12 rounded-xl bg-orange-100 text-orange-800 border border-orange-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                          {{ ((pro.nombre || '') + ' ' + (pro.apellido || '')).trim().slice(0, 2).toUpperCase() }}
                        </div>
                      }
                      <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                          <h3 class="text-sm font-bold text-zinc-900">{{ pro.nombre }} {{ pro.apellido }}</h3>
                          <span
                            class="px-2 py-0.5 rounded-md text-[11px] font-bold border"
                            [class.bg-emerald-50]="pro.approvalStatus === 'aprobado'"
                            [class.border-emerald-200]="pro.approvalStatus === 'aprobado'"
                            [class.text-emerald-700]="pro.approvalStatus === 'aprobado'"
                            [class.bg-amber-50]="pro.approvalStatus === 'observado' || pro.approvalStatus === 'mas_info'"
                            [class.border-amber-200]="pro.approvalStatus === 'observado' || pro.approvalStatus === 'mas_info'"
                            [class.text-amber-800]="pro.approvalStatus === 'observado' || pro.approvalStatus === 'mas_info'"
                            [class.bg-rose-50]="pro.approvalStatus === 'rechazado'"
                            [class.border-rose-200]="pro.approvalStatus === 'rechazado'"
                            [class.text-rose-700]="pro.approvalStatus === 'rechazado'"
                          >
                            {{ formatStatusLabel(pro.approvalStatus) }}
                          </span>
                          @if ((pro.resubmissionCount ?? 0) > 0) {
                            <span class="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-700">
                              Reenvíos: {{ pro.resubmissionCount }}
                            </span>
                          }
                        </div>
                        <p class="text-xs text-zinc-600 mt-0.5">
                          DNI {{ pro.dni || '—' }} · {{ pro.especialidadNombre || 'General' }} · {{ pro.distrito || 'Lima' }} · {{ pro.email }}
                        </p>
                      </div>
                    </div>
                    <span class="text-[11px] text-zinc-500 font-mono-tabular shrink-0">
                      Registro: {{ pro.joinedAt || '—' }}
                    </span>
                  </div>

                  @if (pro.approvalNote) {
                    <div class="px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-700">
                      <span class="font-bold text-zinc-900">Observación / Nota:</span>
                      {{ pro.approvalNote }}
                    </div>
                  }

                  <!-- Acceso rápido a documentos privados firmados -->
                  <div class="flex flex-wrap items-center gap-2 pt-1">
                    @for (doc of getHistoryDocs(pro); track doc.label) {
                      @if (resolveUrl(doc.url); as fileUrl) {
                        <button
                          type="button"
                          (click)="openViewer(pro.nombre + ' ' + pro.apellido + ' · ' + doc.label, fileUrl)"
                          class="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 hover:border-orange-300 hover:bg-orange-50 text-[11px] font-semibold text-zinc-700 inline-flex items-center gap-1"
                        >
                          <app-icon name="eye" [size]="13" />
                          <span>{{ doc.label }}</span>
                        </button>
                      }
                    }
                  </div>
                </article>
              }
            </div>
          }

          <!-- Bitácora cronológica de eventos de validación -->
          <div class="sh-card p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-bold text-zinc-900">Bitácora cronológica de validaciones</h2>
                <p class="text-xs text-zinc-500">Registro de quién aprobó, observó, rechazó o verificó DNI en el sistema.</p>
              </div>
              <span class="text-xs font-mono-tabular text-zinc-500">{{ historyEvents().length }} eventos</span>
            </div>

            @if (historyEvents().length === 0) {
              <p class="text-xs text-zinc-500 py-4 text-center">Aún no hay eventos de validación registrados.</p>
            } @else {
              <div class="divide-y divide-zinc-100">
                @for (ev of historyEvents(); track ev.id) {
                  <div class="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
                    <div class="flex flex-wrap items-center gap-2 min-w-0">
                      <span class="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800 font-bold shrink-0">
                        {{ ev.actor }}
                      </span>
                      <span
                        class="px-2 py-0.5 rounded-md font-semibold shrink-0"
                        [class.bg-emerald-50]="ev.action.includes('aprobado')"
                        [class.text-emerald-700]="ev.action.includes('aprobado')"
                        [class.bg-rose-50]="ev.action.includes('rechazado')"
                        [class.text-rose-700]="ev.action.includes('rechazado')"
                        [class.bg-amber-50]="ev.action.includes('observado') || ev.action.includes('mas_info')"
                        [class.text-amber-800]="ev.action.includes('observado') || ev.action.includes('mas_info')"
                        [class.bg-blue-50]="!ev.action.includes('aprobado') && !ev.action.includes('rechazado') && !ev.action.includes('observado') && !ev.action.includes('mas_info')"
                        [class.text-blue-700]="!ev.action.includes('aprobado') && !ev.action.includes('rechazado') && !ev.action.includes('observado') && !ev.action.includes('mas_info')"
                      >
                        {{ ev.action }}
                      </span>
                      <span class="text-zinc-700 truncate">{{ ev.target }}</span>
                    </div>
                    <span class="text-[11px] text-zinc-500 font-mono-tabular shrink-0">
                      {{ formatTimestamp(ev.timestamp) }}
                    </span>
                  </div>
                }
              </div>
            }
          </div>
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
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly activeTab = signal<'pending' | 'history'>('pending');
  readonly historyPros = signal<BackendTecnicoDTO[]>([]);
  readonly historyEvents = signal<ValidationAuditEvent[]>([]);
  readonly loadingHistory = signal<boolean>(false);
  readonly historyStatusFilter = signal<'all' | 'aprobado' | 'observado' | 'rechazado'>('all');
  readonly historySearch = signal<string>('');

  readonly statusFilters: readonly { value: 'all' | 'aprobado' | 'observado' | 'rechazado'; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'aprobado', label: 'Aprobados' },
    { value: 'observado', label: 'Observados' },
    { value: 'rechazado', label: 'Rechazados' },
  ];

  readonly filteredHistoryPros = computed(() => {
    const status = this.historyStatusFilter();
    const q = this.historySearch().trim().toLowerCase();
    return this.historyPros().filter((p) => {
      const st = (p.approvalStatus ?? '').toLowerCase();
      if (status !== 'all') {
        if (status === 'observado') {
          if (st !== 'observado' && st !== 'mas_info') return false;
        } else if (st !== status) {
          return false;
        }
      }
      if (!q) return true;
      const haystack = `${p.nombre} ${p.apellido} ${p.dni ?? ''} ${p.especialidadNombre ?? ''} ${p.email ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  });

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
    this.loadValidationHistory();
  }

  switchToHistory(): void {
    this.activeTab.set('history');
    this.loadValidationHistory();
  }

  loadValidationHistory(): void {
    this.loadingHistory.set(true);
    this.api.getAdminValidationHistory().subscribe({
      next: (res) => {
        this.historyPros.set(res.tecnicos ?? []);
        this.historyEvents.set(res.eventos ?? []);
        this.loadingHistory.set(false);
      },
      error: () => {
        this.loadingHistory.set(false);
      },
    });
  }

  getHistoryDocs(pro: BackendTecnicoDTO) {
    return [
      { label: 'DNI (Frente)', url: pro.dniUrl ?? '' },
      { label: 'DNI (Reverso)', url: pro.dniBackUrl ?? '' },
      { label: 'Selfie', url: pro.selfieUrl ?? '' },
      { label: 'Antecedentes', url: pro.policeRecordUrl ?? '' },
      { label: 'Certificado', url: pro.specialtyCertUrl ?? '' },
    ];
  }

  formatStatusLabel(status?: string): string {
    const st = (status ?? '').toLowerCase();
    if (st === 'aprobado') return 'Aprobado';
    if (st === 'rechazado') return 'Rechazado';
    if (st === 'observado' || st === 'mas_info') return 'Observado';
    return 'Pendiente';
  }

  formatTimestamp(ts?: string): string {
    if (!ts) return '—';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return ts.replace('T', ' ').slice(0, 16);
    return d.toLocaleString('es-PE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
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
    if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/assets/')) return raw;
    if (raw.startsWith('/api/archivos/privados') || raw.startsWith('/api/archivos/publicos/ver') || raw.startsWith('/uploads/')) {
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
    this.noteErrorProId.set('');
    this.store.reviewProfessional(
      pro.id,
      'aprobado',
      this.notesMap()[pro.id]?.trim() || 'Documentación privada e identidad verificadas',
    );
    setTimeout(() => this.loadValidationHistory(), 600);
  }

  rejectOrObserve(pro: ProfessionalProfile, decision: 'rechazado' | 'observado'): void {
    const note = (this.notesMap()[pro.id] ?? '').trim();
    if (note.length < 5) {
      this.noteErrorProId.set(pro.id);
      return;
    }
    this.noteErrorProId.set('');
    this.store.reviewProfessional(pro.id, decision, note);
    setTimeout(() => this.loadValidationHistory(), 600);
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
