import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PortfolioWork } from '../../core/models/servicehub.models';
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
                  @if (p.avatarUrl) {
                    <img
                      [src]="p.avatarUrl"
                      [alt]="p.name"
                      class="w-20 h-20 rounded-2xl object-cover border border-zinc-200 shrink-0"
                      referrerpolicy="no-referrer"
                    />
                  } @else {
                    <div class="w-20 h-20 rounded-2xl bg-orange-100 text-orange-800 border border-orange-200 font-extrabold text-xl flex items-center justify-center shrink-0">
                      {{ p.name.slice(0, 2).toUpperCase() }}
                    </div>
                  }
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <h1 class="text-xl sm:text-2xl font-bold text-zinc-900">{{ p.name }}</h1>
                      @if (p.verifiedByHub) {
                        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-xs font-semibold text-orange-800">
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
                  [class.bg-orange-50]="isFav()"
                  [class.text-orange-800]="isFav()"
                  [class.border-orange-200]="isFav()"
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
                  <p class="text-lg font-bold text-orange-700 font-mono-tabular mt-0.5 flex items-center gap-1">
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
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-base font-bold text-zinc-900">Historial y galería de trabajos</h2>
                  <p class="text-xs text-zinc-500 mt-0.5">
                    Evidencias reales de servicios finalizados por este profesional.
                  </p>
                </div>
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800">
                  <app-icon name="check-circle" [size]="13" />
                  <span>{{ p.portfolio.length }} en galería · {{ p.completedJobs }} completados</span>
                </span>
              </div>

              @if (p.portfolio.length === 0) {
                <div class="p-6 rounded-xl bg-zinc-50 border border-dashed border-zinc-200 text-center space-y-1.5">
                  <app-icon name="camera" [size]="22" customClass="mx-auto text-zinc-400" />
                  <p class="text-xs font-semibold text-zinc-700">
                    Este profesional cuenta con {{ p.completedJobs }} servicios verificados
                  </p>
                  <p class="text-[11px] text-zinc-500">
                    Aún no ha publicado fotografías adicionales en su galería.
                  </p>
                </div>
              } @else {
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  @for (work of showAllPortfolio() ? p.portfolio : p.portfolio.slice(0, 4); track work.id) {
                    <button
                      type="button"
                      (click)="selectedWork.set(work)"
                      class="group text-left rounded-2xl border border-zinc-200 overflow-hidden bg-white hover:border-orange-300 hover:shadow-md transition-all cursor-pointer flex flex-col"
                    >
                      <div class="relative h-40 w-full overflow-hidden bg-zinc-100">
                        <img
                          [src]="work.imageUrl"
                          [alt]="work.title"
                          class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          referrerpolicy="no-referrer"
                        />
                        <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/75 via-zinc-950/25 to-transparent p-2.5 flex items-center justify-between text-[11px] text-white">
                          <span class="inline-flex items-center gap-1 font-medium">
                            <app-icon name="map-pin" [size]="12" />
                            <span>{{ work.district }}</span>
                          </span>
                          <span class="font-mono-tabular opacity-90">{{ work.completedDate }}</span>
                        </div>
                      </div>
                      <div class="p-3.5 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <p class="text-sm font-bold text-zinc-900 group-hover:text-orange-700 transition-colors">
                            {{ work.title }}
                          </p>
                          <p class="text-xs text-zinc-600 mt-1 line-clamp-2 leading-relaxed">
                            {{ work.description }}
                          </p>
                        </div>
                        <span class="text-[11px] font-semibold text-orange-700 inline-flex items-center gap-1">
                          <span>Ver detalle del trabajo</span>
                          <app-icon name="chevron-right" [size]="13" />
                        </span>
                      </div>
                    </button>
                  }
                </div>
                @if (p.portfolio.length > 4) {
                  <div class="pt-1 text-center">
                    <button
                      type="button"
                      (click)="showAllPortfolio.set(!showAllPortfolio())"
                      class="min-h-[38px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200 transition-colors"
                    >
                      {{ showAllPortfolio() ? 'Mostrar menos' : 'Ver todos los trabajos (' + p.portfolio.length + ')' }}
                    </button>
                  </div>
                }
              }
            </div>

            <!-- Reviews -->
            <div class="sh-card p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-base font-bold text-zinc-900">
                  Reseñas de clientes ({{ p.reviews.length }})
                </h2>
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-800">
                  <app-icon name="shield-check" [size]="13" />
                  <span>Solo clientes con servicio completado</span>
                </span>
              </div>
              <p class="text-xs text-zinc-500">
                Para garantizar opiniones reales, únicamente los clientes que contrataron y finalizaron un servicio con este profesional pueden publicar una reseña desde «Mis solicitudes».
              </p>
              @if (p.reviews.length === 0) {
                <p class="text-sm text-zinc-500">Aún no tiene reseñas publicadas.</p>
              } @else {
                <div class="space-y-4 divide-y divide-zinc-100">
                  @for (rev of p.reviews; track rev.id) {
                    <div class="pt-4 first:pt-0 space-y-2">
                      <div class="flex items-center justify-between">
                        <div>
                          <p class="text-sm font-bold text-zinc-900">{{ rev.authorName }}</p>
                          <p class="text-xs text-zinc-500">{{ rev.createdAt }}</p>
                        </div>
                        <span class="inline-flex items-center gap-1 text-xs font-bold text-orange-700 font-mono-tabular">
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

        @if (selectedWork(); as w) {
          <div
            class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-label="Detalle del trabajo realizado"
            tabindex="0"
            (click)="selectedWork.set(null)"
            (keydown.escape)="selectedWork.set(null)"
          >
            <div
              class="w-full max-w-lg bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden"
              role="document"
              tabindex="-1"
              (click)="$event.stopPropagation()"
              (keydown)="$event.stopPropagation()"
            >
              <div class="relative h-64 bg-zinc-100">
                <img
                  [src]="w.imageUrl"
                  [alt]="w.title"
                  class="w-full h-full object-cover"
                  referrerpolicy="no-referrer"
                />
                <button
                  type="button"
                  (click)="selectedWork.set(null)"
                  aria-label="Cerrar detalle"
                  class="absolute top-3 right-3 w-9 h-9 rounded-full bg-zinc-950/65 text-white flex items-center justify-center hover:bg-zinc-950"
                >
                  <app-icon name="x" [size]="16" />
                </button>
              </div>
              <div class="p-5 space-y-3">
                <div class="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 font-semibold">
                    <app-icon name="map-pin" [size]="12" />
                    <span>{{ w.district }}</span>
                  </span>
                  <span class="font-mono-tabular">{{ w.completedDate }}</span>
                </div>
                <h3 class="text-lg font-bold text-zinc-900">{{ w.title }}</h3>
                <p class="text-sm text-zinc-600 leading-relaxed">{{ w.description }}</p>
              </div>
            </div>
          </div>
        }
      } @else {
        <div class="sh-card p-8 text-center">
          <p class="text-sm text-zinc-600">Profesional no encontrado.</p>
        </div>
      }
    </section>
  `,
})
export class ProfessionalDetail implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly route = inject(ActivatedRoute);

  readonly showRequestModal = signal(false);
  readonly selectedWork = signal<PortfolioWork | null>(null);
  readonly showAllPortfolio = signal(false);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.store.syncProByIdFromBackend(id);
      this.store.syncProPortfolioFromBackend(id);
      this.store.syncProReviewsFromBackend(id);
    }
  }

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
