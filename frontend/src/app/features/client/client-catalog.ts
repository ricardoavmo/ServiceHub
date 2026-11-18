import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HERO_BANNER_IMAGE } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-client-catalog',
  imports: [RouterLink, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './client-catalog.scss',
  template: `
    <!-- Hero split -->
    <section class="catalog-hero">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div class="lg:col-span-7 flex flex-col justify-center space-y-5">
            <div class="space-y-3">
              <p class="text-xs font-semibold text-fuchsia-700 tracking-wide">
                Lima Metropolitana · Profesionales con antecedentes verificados
              </p>
              <h1 class="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-zinc-900 tracking-tight leading-[1.1] text-balance">
                Técnicos confiables para tu hogar, con ruta en tiempo real
              </h1>
              <p class="text-sm sm:text-base text-zinc-600 max-w-2xl leading-relaxed">
                Compara tarifas transparentes, negocia presupuestos directamente y sigue la llegada de tu gasfitero, electricista, soldador o técnico de redes sin intermediarios.
              </p>
            </div>

            <!-- Primary search bar -->
            <div class="flex flex-col sm:flex-row gap-2.5 pt-1">
              <div class="relative flex-1">
                <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none">
                  <app-icon name="search" [size]="18" />
                </span>
                <label for="catalog-search" class="sr-only">Buscar por especialidad o nombre</label>
                <input
                  id="catalog-search"
                  type="search"
                  [value]="store.catalogFilters().searchQuery"
                  (input)="onSearchInput($event)"
                  placeholder="Busca gasfitero, electricidad, soldador, cerradura..."
                  class="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-white border border-zinc-200 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-orange-500 shadow-xs"
                />
              </div>
              <a
                routerLink="/cliente/solicitudes"
                class="min-h-[48px] px-5 sh-btn-primary text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <app-icon name="navigation" [size]="16" />
                <span>Mis solicitudes ({{ store.clientContracts().length }})</span>
              </a>
            </div>

            <!-- Specialty quick tabs -->
            <div class="flex items-center sm:flex-wrap gap-2 overflow-x-auto sm:overflow-visible pb-1">
              <button
                type="button"
                (click)="setSpecialty('Todas')"
                class="min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors"
                [class.bg-orange-600]="store.catalogFilters().specialty === 'Todas'"
                [class.text-white]="store.catalogFilters().specialty === 'Todas'"
                [class.border-orange-600]="store.catalogFilters().specialty === 'Todas'"
                [class.bg-white]="store.catalogFilters().specialty !== 'Todas'"
                [class.text-zinc-700]="store.catalogFilters().specialty !== 'Todas'"
                [class.border-zinc-200]="store.catalogFilters().specialty !== 'Todas'"
              >
                Todas
              </button>
              @for (cat of store.config().categories; track cat) {
                <button
                  type="button"
                  (click)="setSpecialty(cat)"
                  class="min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors"
                  [class.bg-orange-600]="store.catalogFilters().specialty === cat"
                  [class.text-white]="store.catalogFilters().specialty === cat"
                  [class.border-orange-600]="store.catalogFilters().specialty === cat"
                  [class.bg-white]="store.catalogFilters().specialty !== cat"
                  [class.text-zinc-700]="store.catalogFilters().specialty !== cat"
                  [class.border-zinc-200]="store.catalogFilters().specialty !== cat"
                >
                  {{ cat }}
                </button>
              }
            </div>
          </div>

          <div class="lg:col-span-5">
            <div class="h-48 sm:h-64 lg:h-full min-h-[192px] lg:min-h-[260px] rounded-2xl overflow-hidden border border-zinc-200 relative bg-zinc-100">
              <img
                [src]="heroImg"
                alt="Técnico certificado ServiceHub instalando un interruptor en hogar"
                class="w-full h-full object-cover"
                referrerpolicy="no-referrer"
              />
              <div class="absolute inset-0 bg-gradient-to-t from-zinc-950/70 via-zinc-950/15 to-transparent"></div>
              <div class="absolute bottom-4 left-4 right-4 text-white flex items-end justify-between gap-4">
                <div>
                  <p class="text-xs font-semibold text-orange-300">Código de llegada seguro</p>
                  <p class="text-sm font-bold mt-0.5">Verificación presencial y garantía en cada visita</p>
                </div>
                <span class="font-mono-tabular text-xs font-semibold bg-white/15 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-white/20 shrink-0">
                  {{ store.approvedProfessionals().length }} activos
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Filters & Results -->
    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <!-- Filter bar -->
      <div class="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label for="f-district" class="block text-xs font-semibold text-zinc-700 mb-1">Distrito</label>
          <select
            id="f-district"
            [value]="store.catalogFilters().district"
            (change)="onSelectFilter('district', $event)"
            class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
          >
            <option value="Todos">Todos los distritos</option>
            @for (d of store.config().coverageZones; track d) {
              <option [value]="d">{{ d }}</option>
            }
          </select>
        </div>

        <div>
          <label for="f-rating" class="block text-xs font-semibold text-zinc-700 mb-1">Calificación mín.</label>
          <select
            id="f-rating"
            [value]="store.catalogFilters().minRating"
            (change)="onNumericFilter('minRating', $event)"
            class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
          >
            <option value="0">Cualquiera</option>
            <option value="4.5">4.5 o más</option>
            <option value="4.8">4.8 o más</option>
          </select>
        </div>

        <div>
          <label for="f-price" class="block text-xs font-semibold text-zinc-700 mb-1">
            Tarifa máx. (S/ {{ store.catalogFilters().maxPrice }})
          </label>
          <input
            id="f-price"
            type="range"
            min="60"
            max="250"
            step="10"
            [value]="store.catalogFilters().maxPrice"
            (input)="onNumericFilter('maxPrice', $event)"
            class="w-full accent-orange-600 cursor-pointer"
          />
        </div>

        <div>
          <label for="f-sort" class="block text-xs font-semibold text-zinc-700 mb-1">Ordenar por</label>
          <select
            id="f-sort"
            [value]="store.catalogFilters().sortBy"
            (change)="onSelectFilter('sortBy', $event)"
            class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium"
          >
            <option value="rating">Mejor calificados</option>
            <option value="distance">Más cercanos</option>
            <option value="jobs">Más trabajos</option>
            <option value="price">Menor tarifa base</option>
          </select>
        </div>

        <div class="flex items-center gap-4 lg:col-span-2 justify-between sm:justify-start lg:justify-end">
          <label class="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              [checked]="store.catalogFilters().onlyAvailable"
              (change)="onBoolFilter('onlyAvailable', $event)"
              class="rounded border-zinc-300 accent-orange-600 w-4 h-4"
            />
            <span>Disponibles hoy</span>
          </label>
          <label class="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              [checked]="store.catalogFilters().onlyVerified"
              (change)="onBoolFilter('onlyVerified', $event)"
              class="rounded border-zinc-300 accent-fuchsia-700 w-4 h-4"
            />
            <span>Verificados</span>
          </label>
        </div>
      </div>

      <!-- Results count -->
      <div class="flex items-center justify-between text-sm">
        <p class="text-zinc-600">
          Mostrando <span class="font-bold text-zinc-900 font-mono-tabular">{{ store.filteredProfessionals().length }}</span> profesionales disponibles
        </p>
        @if (store.catalogFilters().searchQuery || store.catalogFilters().specialty !== 'Todas' || store.catalogFilters().district !== 'Todos') {
          <button
            type="button"
            (click)="store.resetCatalogFilters()"
            class="text-xs font-semibold text-fuchsia-700 hover:underline"
          >
            Restablecer filtros
          </button>
        }
      </div>

      <!-- Loading state -->
      @if (store.isLoadingCatalog()) {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          @for (item of [1, 2, 3]; track item) {
            <div class="sh-card p-5 animate-pulse space-y-4">
              <div class="flex items-center gap-4">
                <div class="w-16 h-16 rounded-xl bg-zinc-200"></div>
                <div class="flex-1 space-y-2">
                  <div class="h-4 bg-zinc-200 rounded w-2/3"></div>
                  <div class="h-3 bg-zinc-100 rounded w-1/2"></div>
                </div>
              </div>
              <div class="h-10 bg-zinc-100 rounded"></div>
            </div>
          }
        </div>
      } @else if (store.filteredProfessionals().length === 0) {
        <!-- Empty state -->
        <div class="sh-card p-10 text-center space-y-3">
          <app-icon name="search" [size]="28" customClass="mx-auto text-zinc-400" />
          <h3 class="text-base font-bold text-zinc-900">No encontramos profesionales con esos criterios</h3>
          <p class="text-sm text-zinc-600 max-w-md mx-auto">
            Prueba ampliar el rango de tarifa, cambiar de distrito o limpiar los filtros activos.
          </p>
          <button
            type="button"
            (click)="store.resetCatalogFilters()"
            class="min-h-[42px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
          >
            <span>Mostrar todos los profesionales</span>
          </button>
        </div>
      } @else {
        <!-- Professional cards grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          @for (pro of store.filteredProfessionals(); track pro.id) {
            <article class="sh-card p-5 flex flex-col justify-between gap-4">
              <div class="space-y-3.5">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-start gap-3.5 min-w-0">
                    <img
                      [src]="pro.avatarUrl"
                      [alt]="pro.name"
                      class="pro-avatar shrink-0"
                      referrerpolicy="no-referrer"
                    />
                    <div class="min-w-0">
                      <h3 class="text-base font-bold text-zinc-900 truncate">{{ pro.name }}</h3>
                      <p class="text-xs font-semibold text-orange-700 mt-0.5">
                        {{ pro.primarySpecialty }} · {{ pro.yearsExperience }} años exp.
                      </p>
                      <div class="flex items-center gap-2 text-xs text-zinc-600 mt-1.5 font-mono-tabular">
                        <span class="inline-flex items-center gap-1 font-semibold text-fuchsia-700">
                          <app-icon name="star-fill" [size]="13" />
                          {{ pro.rating.toFixed(1) }}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{{ pro.completedJobs }} trabajos</span>
                        <span aria-hidden="true">·</span>
                        <span>{{ store.getDistanceForPro(pro) }} km</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    (click)="store.toggleFavoritePro(pro.id)"
                    [attr.aria-label]="'Guardar a ' + pro.name + ' en favoritos'"
                    class="min-h-[38px] min-w-[38px] rounded-lg border border-zinc-200 flex items-center justify-center transition-colors shrink-0"
                    [class.text-fuchsia-700]="isFav(pro.id)"
                    [class.bg-fuchsia-50]="isFav(pro.id)"
                    [class.border-fuchsia-200]="isFav(pro.id)"
                    [class.text-zinc-400]="!isFav(pro.id)"
                  >
                    <app-icon [name]="isFav(pro.id) ? 'heart-fill' : 'heart'" [size]="16" />
                  </button>
                </div>

                <p class="text-xs text-zinc-600 line-clamp-2 leading-relaxed">{{ pro.bio }}</p>

                <div class="flex items-center justify-between text-xs text-zinc-600 pt-2 border-t border-zinc-100">
                  <span class="inline-flex items-center gap-1.5">
                    @if (pro.verifiedByHub) {
                      <app-icon name="shield-check" [size]="14" customClass="text-fuchsia-700" />
                      <span class="font-semibold text-zinc-800">Verificado</span>
                      <span aria-hidden="true">·</span>
                    }
                    <span>{{ pro.primaryDistrict }}</span>
                  </span>
                  <span class="font-mono-tabular font-bold text-zinc-900">
                    Desde S/ {{ pro.baseRate }}
                  </span>
                </div>
              </div>

              <div class="flex items-center gap-2 pt-1">
                <a
                  [routerLink]="['/cliente/profesional', pro.id]"
                  class="flex-1 min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>Ver perfil y solicitar</span>
                  <app-icon name="chevron-right" [size]="15" />
                </a>
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
})
export class ClientCatalog {
  readonly store = inject(ServiceHubStore);
  readonly heroImg = HERO_BANNER_IMAGE;

  isFav(proId: string): boolean {
    return this.store.activeClient()?.favoriteProIds.includes(proId) ?? false;
  }

  onSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.store.updateCatalogFilters({ searchQuery: val });
  }

  setSpecialty(specialty: string): void {
    this.store.updateCatalogFilters({ specialty });
  }

  onSelectFilter(field: 'district' | 'sortBy', event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    if (field === 'district') {
      this.store.updateCatalogFilters({ district: val });
    } else {
      this.store.updateCatalogFilters({
        sortBy: val as 'rating' | 'distance' | 'jobs' | 'price',
      });
    }
  }

  onNumericFilter(field: 'minRating' | 'maxPrice', event: Event): void {
    const val = Number((event.target as HTMLInputElement | HTMLSelectElement).value);
    this.store.updateCatalogFilters({ [field]: val });
  }

  onBoolFilter(field: 'onlyAvailable' | 'onlyVerified', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.store.updateCatalogFilters({ [field]: checked });
  }
}
