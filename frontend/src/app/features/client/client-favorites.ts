import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { StatusBadge } from '../../shared/status-badge/status-badge';

@Component({
  selector: 'app-client-favorites',
  imports: [RouterLink, StatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Favoritos y comprobantes</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Tus técnicos de confianza guardados y el historial de pagos realizados.
        </p>
      </div>

      <!-- Favorites -->
      <div class="space-y-4">
        <h2 class="text-base font-bold text-zinc-900">Profesionales favoritos ({{ favoritePros().length }})</h2>
        @if (favoritePros().length === 0) {
          <div class="sh-card p-8 text-center text-sm text-zinc-500">
            Aún no has guardado profesionales favoritos. Marca el corazón en cualquier técnico del catálogo.
          </div>
        } @else {
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            @for (pro of favoritePros(); track pro.id) {
              <div class="sh-card p-4 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  @if (pro.avatarUrl) {
                    <img
                      [src]="pro.avatarUrl"
                      [alt]="pro.name"
                      class="w-12 h-12 rounded-xl object-cover border border-zinc-200 shrink-0"
                      referrerpolicy="no-referrer"
                    />
                  } @else {
                    <div class="w-12 h-12 rounded-xl bg-orange-100 text-orange-800 border border-orange-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {{ pro.name.slice(0, 2).toUpperCase() }}
                    </div>
                  }
                  <div class="min-w-0">
                    <p class="text-sm font-bold text-zinc-900 truncate">{{ pro.name }}</p>
                    <p class="text-xs text-orange-700">{{ pro.primarySpecialty }} · {{ pro.rating.toFixed(1) }}</p>
                  </div>
                </div>
                <a
                  [routerLink]="['/cliente/profesional', pro.id]"
                  class="px-3 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold shrink-0"
                >
                  Contratar
                </a>
              </div>
            }
          </div>
        }
      </div>

      <!-- History & Receipts -->
      <div class="space-y-4">
        <h2 class="text-base font-bold text-zinc-900">Historial de contrataciones y comprobantes</h2>
        <div class="sh-card overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                <tr>
                  <th class="px-4 py-3 font-semibold">Código</th>
                  <th class="px-4 py-3 font-semibold">Servicio</th>
                  <th class="px-4 py-3 font-semibold">Profesional</th>
                  <th class="px-4 py-3 font-semibold">Estado</th>
                  <th class="px-4 py-3 font-semibold">Comprobante</th>
                  <th class="px-4 py-3 font-semibold text-right">Monto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-zinc-100">
                @for (c of store.clientContracts(); track c.id) {
                  <tr class="hover:bg-zinc-50/70">
                    <td class="px-4 py-3 font-mono-tabular font-semibold text-zinc-700">{{ c.code }}</td>
                    <td class="px-4 py-3 font-medium text-zinc-900">{{ c.title }}</td>
                    <td class="px-4 py-3 text-zinc-600">{{ c.proName }}</td>
                    <td class="px-4 py-3"><app-status-badge [status]="c.status" /></td>
                    <td class="px-4 py-3 font-mono-tabular text-orange-700">
                      {{ c.receiptNumber || 'Pendiente' }}
                    </td>
                    <td class="px-4 py-3 font-mono-tabular font-bold text-right text-zinc-900">
                      S/ {{ c.agreedAmount.toFixed(2) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class ClientFavorites {
  readonly store = inject(ServiceHubStore);

  readonly favoritePros = computed(() => {
    const ids = this.store.activeClient()?.favoriteProIds ?? [];
    return this.store.professionals().filter((p) => ids.includes(p.id));
  });
}
