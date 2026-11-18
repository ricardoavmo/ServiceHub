import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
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
          Revisa DNI, certificado de antecedentes policiales y constancias de especialidad antes de publicar en catálogo.
        </p>
      </div>

      @if (store.pendingApprovalPros().length === 0) {
        <div class="sh-card p-10 text-center space-y-2">
          <app-icon name="shield-check" [size]="28" customClass="mx-auto text-emerald-600" />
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
                    [src]="pro.avatarUrl"
                    [alt]="pro.name"
                    class="w-16 h-16 rounded-2xl object-cover border border-zinc-200 shrink-0"
                    referrerpolicy="no-referrer"
                  />
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <h2 class="text-lg font-bold text-zinc-900">{{ pro.name }}</h2>
                      <span class="px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                        {{ pro.approvalStatus === 'mas_info' ? 'Más info solicitada' : 'Pendiente de aprobación' }}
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

              <!-- Document checklist -->
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between">
                  <span class="truncate font-medium">{{ pro.documents.dniUrl }}</span>
                  <span class="text-fuchsia-700 font-semibold shrink-0">DNI</span>
                </div>
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between">
                  <span class="truncate font-medium">{{ pro.documents.policeRecordUrl }}</span>
                  <span class="text-fuchsia-700 font-semibold shrink-0">Antecedentes</span>
                </div>
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between">
                  <span class="truncate font-medium">{{ pro.documents.specialtyCertUrl }}</span>
                  <span class="text-fuchsia-700 font-semibold shrink-0">Certificado</span>
                </div>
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
                    (click)="store.reviewProfessional(pro.id, 'mas_info', notesMap()[pro.id] || 'Adjuntar certificado legible')"
                    class="min-h-[42px] px-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold"
                  >
                    Solicitar más info
                  </button>
                  <button
                    type="button"
                    (click)="store.reviewProfessional(pro.id, 'rechazado', notesMap()[pro.id] || 'Documentación no cumple requisitos')"
                    class="min-h-[42px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold"
                  >
                    Rechazar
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
export class AdminValidation {
  readonly store = inject(ServiceHubStore);
  readonly notesMap = signal<Record<string, string>>({});

  getNote(proId: string): string {
    return this.notesMap()[proId] ?? '';
  }

  setNote(proId: string, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.notesMap.update((m) => ({ ...m, [proId]: val }));
  }
}
