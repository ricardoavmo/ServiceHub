import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';
import { MapView } from '../../shared/map-view/map-view';
import { RequestServiceModal } from './request-service-modal';

@Component({
  selector: 'app-professional-detail',
  imports: [RouterLink, AppIcon, MapView, RequestServiceModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <a
        routerLink="/cliente"
        class="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-orange-600"
      >
        <app-icon name="arrow-left" [size]="15" />
        <span>Volver al catálogo de profesionales</span>
      </a>

      @if (pro(); as p) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Main column -->
          <div class="lg:col-span-8 space-y-6">
            <div class="sh-card p-6 space-y-5">
              <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div class="flex items-start gap-4">
                  <img
                    [src]="p.avatarUrl"
                    [alt]="p.name"
                    class="w-20 h-20 rounded-2xl object-cover border border-zinc-200 shrink-0"
                    referrerpolicy="no-referrer"
                  />
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <h1 class="text-xl sm:text-2xl font-bold text-zinc-900">{{ p.name }}</h1>
                      @if (p.verifiedByHub) {
                        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-fuchsia-50 border border-fuchsia-200 text-xs font-semibold text-fuchsia-800">
                          <app-icon name="shield-check" [size]="13" />
                          <span>Verificado por ServiceHub</span>
                        </span>
                      }
                    </div>
                    <p class="text-sm font-semibold text-orange-700 mt-1">
                      {{ p.specialties.join(' · ') }}
                    </p>
                    <p class="text-xs text-zinc-600 mt-1.5">
                      {{ p.yearsExperience }} años de experiencia · {{ p.schedule }}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  (click)="store.toggleFavoritePro(p.id)"
                  class="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 self-start"
                  [class.bg-fuchsia-50]="isFav()"
                  [class.text-fuchsia-800]="isFav()"
                  [class.border-fuchsia-200]="isFav()"
                >
                  <app-icon [name]="isFav() ? 'heart-fill' : 'heart'" [size]="15" />
                  <span>{{ isFav() ? 'En favoritos' : 'Guardar' }}</span>
                </button>
              </div>

              <p class="text-sm text-zinc-700 leading-relaxed">{{ p.bio }}</p>

              <!-- Stats grid -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-zinc-100">
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                  <p class="text-xs text-zinc-500">Calificación</p>
                  <p class="text-lg font-bold text-fuchsia-700 font-mono-tabular mt-0.5 flex items-center gap-1">
                    <app-icon name="star-fill" [size]="16" />
                    {{ p.rating.toFixed(1) }}
                  </p>
                </div>
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                  <p class="text-xs text-zinc-500">Recomendación</p>
                  <p class="text-lg font-bold text-zinc-900 font-mono-tabular mt-0.5">
                    {{ p.recommendPercent }}%
                  </p>
                </div>
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                  <p class="text-xs text-zinc-500">Trabajos</p>
                  <p class="text-lg font-bold text-zinc-900 font-mono-tabular mt-0.5">
                    {{ p.completedJobs }}
                  </p>
                </div>
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70">
                  <p class="text-xs text-zinc-500">Tarifa ref.</p>
                  <p class="text-lg font-bold text-orange-700 font-mono-tabular mt-0.5">
                    S/ {{ p.baseRate }}
                  </p>
                </div>
              </div>
            </div>

            <!-- Portfolio gallery -->
            <div class="sh-card p-6 space-y-4">
              <h2 class="text-base font-bold text-zinc-900">Historial y galería de trabajos</h2>
              @if (p.portfolio.length === 0) {
                <p class="text-sm text-zinc-500">
                  Este profesional tiene {{ p.completedJobs }} trabajos completados verificados en plataforma.
                </p>
              } @else {
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  @for (work of p.portfolio; track work.id) {
                    <div class="rounded-xl border border-zinc-200 overflow-hidden bg-white">
                      <img
                        [src]="work.imageUrl"
                        [alt]="work.title"
                        class="w-full h-40 object-cover"
                        referrerpolicy="no-referrer"
                      />
                      <div class="p-3.5">
                        <p class="text-sm font-bold text-zinc-900">{{ work.title }}</p>
                        <p class="text-xs text-zinc-600 mt-1">{{ work.description }}</p>
                        <p class="text-[11px] text-zinc-500 mt-2">
                          {{ work.district }} · {{ work.completedDate }}
                        </p>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Reviews -->
            <div class="sh-card p-6 space-y-4">
              <h2 class="text-base font-bold text-zinc-900">
                Reseñas de clientes ({{ p.reviews.length }})
              </h2>
              @if (p.reviews.length === 0) {
                <p class="text-sm text-zinc-500">Aún no tiene reseñas escritas en esta cuenta demo.</p>
              } @else {
                <div class="space-y-4 divide-y divide-zinc-100">
                  @for (rev of p.reviews; track rev.id) {
                    <div class="pt-4 first:pt-0 space-y-2">
                      <div class="flex items-center justify-between">
                        <div>
                          <p class="text-sm font-bold text-zinc-900">{{ rev.authorName }}</p>
                          <p class="text-xs text-zinc-500">{{ rev.createdAt }}</p>
                        </div>
                        <span class="inline-flex items-center gap-1 text-xs font-bold text-fuchsia-700 font-mono-tabular">
                          <app-icon name="star-fill" [size]="14" />
                          {{ rev.rating }}.0
                        </span>
                      </div>
                      <p class="text-sm text-zinc-700">{{ rev.comment }}</p>
                      @if (rev.tags.length > 0) {
                        <p class="text-xs font-medium text-orange-700">
                          {{ rev.tags.join(' · ') }}
                        </p>
                      }
                      @if (rev.photoUrl) {
                        <img
                          [src]="rev.photoUrl"
                          alt="Evidencia del trabajo terminado"
                          class="w-36 h-24 rounded-lg object-cover border border-zinc-200 mt-2"
                          referrerpolicy="no-referrer"
                        />
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </div>

          <!-- Right sticky CTA & coverage map -->
          <aside class="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
            <div class="sh-card p-6 space-y-4">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-zinc-500">Tarifa referencial</span>
                <span class="text-2xl font-extrabold text-zinc-900 font-mono-tabular">
                  S/ {{ p.baseRate }}
                </span>
              </div>
              <p class="text-xs text-zinc-600 leading-relaxed">
                Puedes proponer tu propio presupuesto al enviar la solicitud. El pago se libera al confirmar que el trabajo quedó terminado.
              </p>

              <button
                type="button"
                (click)="showRequestModal.set(true)"
                class="w-full min-h-[48px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
              >
                <app-icon name="calendar" [size]="17" />
                <span>Solicitar servicio</span>
              </button>

              <div class="pt-3 border-t border-zinc-100 text-xs text-zinc-600 space-y-1.5">
                <p class="font-semibold text-zinc-800">Zonas de cobertura</p>
                <p>{{ p.coverageDistricts.join(', ') }}</p>
              </div>
            </div>

            <app-map-view
              title="Zona de cobertura del profesional"
              [proLocation]="p.location"
              [proLabel]="p.name.split(' ')[0]"
              [showCoverageRadius]="true"
              [footerNote]="'Base operativa en ' + p.primaryDistrict"
            />
          </aside>
        </div>

        @if (showRequestModal()) {
          <app-request-service-modal [professional]="p" (closed)="showRequestModal.set(false)" />
        }
      } @else {
        <div class="sh-card p-8 text-center">
          <p class="text-sm text-zinc-600">Profesional no encontrado.</p>
        </div>
      }
    </section>
  `,
})
export class ProfessionalDetail {
  readonly store = inject(ServiceHubStore);
  private readonly route = inject(ActivatedRoute);

  readonly showRequestModal = signal(false);

  readonly pro = computed(() => {
    const id = this.route.snapshot.paramMap.get('id');
    return this.store.professionals().find((p) => p.id === id) ?? null;
  });

  readonly isFav = computed(() => {
    const p = this.pro();
    if (!p) return false;
    return this.store.activeClient()?.favoriteProIds.includes(p.id) ?? false;
  });
}
