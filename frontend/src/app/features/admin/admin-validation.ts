import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-admin-validation',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Validación de profesionales pendientes</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Revisa y descarga el DNI, certificado de antecedentes policiales, constancia de especialidad y foto antes de aprobar la cuenta.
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
                        Pendiente de aprobación
                      </span>
                    </div>
                    <p class="text-xs font-semibold text-orange-700 mt-0.5">
                      {{ pro.primarySpecialty }} · {{ pro.yearsExperience }} años exp. · Tarifa base S/ {{ pro.baseRate }}
                    </p>
                    <p class="text-xs text-zinc-600 mt-1">
                      {{ pro.email }} · {{ pro.phone }} · Cobertura: {{ pro.coverageDistricts.join(', ') }}
                    </p>
                  </div>
                </div>
                <span class="text-xs text-zinc-500 font-mono-tabular">Postulación: {{ pro.joinedAt }}</span>
              </div>

              <p class="text-sm text-zinc-700">{{ pro.bio }}</p>

              <!-- Document checklist with download icons -->
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                @for (doc of getDocs(pro); track doc.label) {
                  <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-[11px] font-bold text-orange-700">{{ doc.label }}</p>
                      <p class="truncate font-medium text-zinc-800 mt-0.5">{{ formatFileName(doc.url) }}</p>
                    </div>
                    @if (resolveUrl(doc.url); as fileUrl) {
                      <a
                        [href]="fileUrl"
                        [attr.download]="formatFileName(doc.url)"
                        target="_blank"
                        rel="noopener noreferrer"
                        [attr.aria-label]="'Descargar ' + doc.label"
                        [title]="'Descargar ' + doc.label"
                        class="w-9 h-9 rounded-lg bg-white border border-zinc-200 flex items-center justify-center text-zinc-600 hover:text-orange-700 hover:border-orange-300 hover:bg-orange-50 transition-colors shrink-0"
                      >
                        <app-icon name="download" [size]="16" />
                      </a>
                    } @else {
                      <span
                        title="Archivo de demostración no descargable"
                        class="w-9 h-9 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-400 shrink-0"
                      >
                        <app-icon name="download" [size]="16" />
                      </span>
                    }
                  </div>
                }
              </div>

              <!-- Decision controls -->
              <div class="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex-1">
                  <label [for]="'note-' + pro.id" class="sr-only">Observación o motivo</label>
                  <input
                    [id]="'note-' + pro.id"
                    type="text"
                    [value]="getNote(pro.id)"
                    (input)="setNote(pro.id, $event)"
                    placeholder="Observación o motivo (opcional para aprobar, recomendado al rechazar)"
                    class="w-full min-h-[40px] px-3.5 rounded-xl border border-zinc-200 text-xs"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    (click)="store.reviewProfessional(pro.id, 'aprobado', notesMap()[pro.id] || 'Documentación completa y verificada')"
                    class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                  >
                    <app-icon name="check-circle" [size]="15" />
                    <span>Aprobar</span>
                  </button>
                  <button
                    type="button"
                    (click)="store.reviewProfessional(pro.id, 'rechazado', notesMap()[pro.id] || 'Documentación no cumple requisitos')"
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
    </section>
  `,
})
export class AdminValidation implements OnInit {
  readonly store = inject(ServiceHubStore);
  readonly notesMap = signal<Record<string, string>>({});
  private readonly backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');

  ngOnInit(): void {
    this.store.syncPendingProsFromBackend();
  }

  getDocs(pro: { documents: { dniUrl: string; policeRecordUrl: string; specialtyCertUrl: string; selfieUrl: string } }) {
    return [
      { label: 'DNI', url: pro.documents.dniUrl },
      { label: 'Antecedentes', url: pro.documents.policeRecordUrl },
      { label: 'Certificado', url: pro.documents.specialtyCertUrl },
      { label: 'Foto perfil', url: pro.documents.selfieUrl },
    ];
  }

  resolveUrl(raw?: string): string | null {
    if (!raw) return null;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    if (raw.startsWith('/uploads/')) return `${this.backendOrigin}${raw}`;
    return null;
  }

  formatFileName(raw?: string): string {
    if (!raw) return 'No adjuntado';
    const last = raw.split('/').pop() ?? raw;
    return last.replace(/^[a-f0-9]{8}_/i, '');
  }

  getNote(proId: string): string {
    return this.notesMap()[proId] ?? '';
  }

  setNote(proId: string, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.notesMap.update((m) => ({ ...m, [proId]: val }));
  }
}
