import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-pro-profile-editor',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Perfil profesional, tarifas y portafolio</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Mantén actualizadas tus especialidades, zonas de cobertura, horarios y documentos.
        </p>
      </div>

      @if (store.activePro(); as pro) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            [formGroup]="profileForm"
            (ngSubmit)="saveProfile(pro.id)"
            class="lg:col-span-7 sh-card p-6 space-y-5"
          >
            <h2 class="text-base font-bold text-zinc-900">Información operativa</h2>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="pe-rate" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Tarifa referencial (S/)
                </label>
                <input
                  id="pe-rate"
                  type="number"
                  formControlName="baseRate"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label for="pe-sched" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Horario de atención
                </label>
                <input
                  id="pe-sched"
                  type="text"
                  formControlName="schedule"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label for="pe-bio" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Presentación profesional
              </label>
              <textarea
                id="pe-bio"
                rows="3"
                formControlName="bio"
                class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm"
              ></textarea>
            </div>

            <div>
              <span class="block text-xs font-semibold text-zinc-700 mb-2">Especialidades</span>
              <div class="flex flex-wrap gap-2">
                @for (cat of store.config().categories; track cat) {
                  <button
                    type="button"
                    (click)="toggleSpecialty(cat)"
                    class="px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors"
                    [class.bg-orange-600]="selectedSpecialties().includes(cat)"
                    [class.text-white]="selectedSpecialties().includes(cat)"
                    [class.border-orange-600]="selectedSpecialties().includes(cat)"
                    [class.bg-white]="!selectedSpecialties().includes(cat)"
                    [class.border-zinc-200]="!selectedSpecialties().includes(cat)"
                  >
                    {{ cat }}
                  </button>
                }
              </div>
            </div>

            <div>
              <span class="block text-xs font-semibold text-zinc-700 mb-2">Distritos de cobertura</span>
              <div class="flex flex-wrap gap-2">
                @for (dist of store.config().coverageZones; track dist) {
                  <button
                    type="button"
                    (click)="toggleDistrict(dist)"
                    class="px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors"
                    [class.bg-fuchsia-700]="selectedDistricts().includes(dist)"
                    [class.text-white]="selectedDistricts().includes(dist)"
                    [class.border-fuchsia-700]="selectedDistricts().includes(dist)"
                    [class.bg-white]="!selectedDistricts().includes(dist)"
                    [class.border-zinc-200]="!selectedDistricts().includes(dist)"
                  >
                    {{ dist }}
                  </button>
                }
              </div>
            </div>

            <button type="submit" class="min-h-[44px] px-6 sh-btn-primary text-xs inline-flex items-center gap-2">
              <app-icon name="check" [size]="15" />
              <span>Guardar cambios del perfil</span>
            </button>
          </form>

          <!-- Documents & Portfolio add -->
          <div class="lg:col-span-5 space-y-5">
            <div class="sh-card p-5 space-y-3">
              <h2 class="text-base font-bold text-zinc-900">Documentos validados</h2>
              <div class="space-y-2 text-xs">
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span class="truncate">{{ pro.documents.dniUrl }}</span>
                  <span class="font-semibold text-emerald-700 shrink-0">
                    {{ pro.documents.dniVerified ? 'Verificado' : 'Pendiente' }}
                  </span>
                </div>
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span class="truncate">{{ pro.documents.policeRecordUrl }}</span>
                  <span class="font-semibold text-emerald-700 shrink-0">
                    {{ pro.documents.policeRecordVerified ? 'Verificado' : 'Pendiente' }}
                  </span>
                </div>
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span class="truncate">{{ pro.documents.specialtyCertUrl }}</span>
                  <span class="font-semibold text-emerald-700 shrink-0">
                    {{ pro.documents.specialtyCertVerified ? 'Verificado' : 'Pendiente' }}
                  </span>
                </div>
              </div>
            </div>

            <form
              [formGroup]="portfolioForm"
              (ngSubmit)="addWork(pro.id)"
              class="sh-card p-5 space-y-3"
            >
              <h2 class="text-base font-bold text-zinc-900">Agregar trabajo a galería</h2>
              <input
                type="text"
                formControlName="title"
                placeholder="Título del trabajo"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs"
              />
              <input
                type="text"
                formControlName="district"
                placeholder="Distrito"
                class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs"
              />
              <textarea
                rows="2"
                formControlName="description"
                placeholder="Descripción técnica"
                class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs"
              ></textarea>
              <button type="submit" class="w-full min-h-[42px] sh-btn-accent text-xs">
                Publicar en portafolio ({{ pro.portfolio.length }})
              </button>
            </form>
          </div>
        </div>
      }
    </section>
  `,
})
export class ProProfileEditor {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);

  private readonly initialPro = this.store.activePro();
  readonly selectedSpecialties = signal<string[]>(this.initialPro?.specialties ?? ['Gasfitería']);
  readonly selectedDistricts = signal<string[]>(
    this.initialPro?.coverageDistricts ?? ['Miraflores'],
  );

  readonly profileForm = this.fb.nonNullable.group({
    baseRate: [this.initialPro?.baseRate ?? 85, [Validators.required, Validators.min(30)]],
    schedule: [this.initialPro?.schedule ?? 'Lun a Sáb · 08:00 - 19:00', [Validators.required]],
    bio: [this.initialPro?.bio ?? '', [Validators.required, Validators.minLength(10)]],
  });

  readonly portfolioForm = this.fb.nonNullable.group({
    title: ['', [Validators.required]],
    district: ['Miraflores', [Validators.required]],
    description: ['', [Validators.required]],
  });

  toggleSpecialty(cat: string): void {
    this.selectedSpecialties.update((list) =>
      list.includes(cat) ? list.filter((i) => i !== cat) : [...list, cat],
    );
  }

  toggleDistrict(dist: string): void {
    this.selectedDistricts.update((list) =>
      list.includes(dist) ? list.filter((i) => i !== dist) : [...list, dist],
    );
  }

  saveProfile(proId: string): void {
    if (this.profileForm.invalid) return;
    const v = this.profileForm.getRawValue();
    this.store.updateProProfile(proId, {
      bio: v.bio,
      baseRate: Number(v.baseRate),
      schedule: v.schedule,
      specialties: this.selectedSpecialties(),
      coverageDistricts: this.selectedDistricts(),
    });
  }

  addWork(proId: string): void {
    if (this.portfolioForm.invalid) return;
    const v = this.portfolioForm.getRawValue();
    this.store.addPortfolioWork(proId, v.title, v.description, v.district);
    this.portfolioForm.reset({ title: '', district: 'Miraflores', description: '' });
  }
}
