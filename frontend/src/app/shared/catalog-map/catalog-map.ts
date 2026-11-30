import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import type * as LeafletNS from 'leaflet';
import { environment } from '../../../environments/environment';
import { DEFAULT_LIMA_CENTER, GeoPoint, ProfessionalProfile } from '../../core/models/servicehub.models';
import { AppIcon } from '../icon/icon';

type LeafletModule = typeof LeafletNS & {
  markerClusterGroup?: (options?: Record<string, unknown>) => LeafletNS.LayerGroup;
};

@Component({
  selector: 'app-catalog-map',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .catalog-map-frame {
        border-radius: 1rem;
        overflow: hidden;
        border: 1px solid #e4e4e7;
        background: #fafafa;
      }
      .catalog-leaflet-host {
        width: 100%;
        height: 320px;
        z-index: 1;
      }
      :host ::ng-deep .sh-cat-pin {
        background: transparent;
        border: none;
      }
      :host ::ng-deep .sh-cat-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 9999px;
        background: #ea580c;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        border: 2px solid #ffffff;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
        white-space: nowrap;
      }
    `,
  ],
  template: `
    <div class="catalog-map-frame">
      <div class="px-4 py-2.5 bg-white border-b border-zinc-200 flex items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 font-semibold text-zinc-800">
          <app-icon name="map-pin" [size]="15" customClass="text-orange-600" />
          <span>Mapa de técnicos disponibles ({{ professionals().length }})</span>
        </div>
        <span class="text-zinc-500">Haz clic en un marcador para ver detalles</span>
      </div>
      <div
        #mapEl
        class="catalog-leaflet-host"
        role="region"
        aria-label="Mapa de técnicos filtrados"
      ></div>
    </div>
  `,
})
export class CatalogMap {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  readonly mapEl = viewChild<ElementRef<HTMLDivElement>>('mapEl');

  readonly professionals = input<ProfessionalProfile[]>([]);
  readonly clientOrigin = input<GeoPoint | null>(null);

  private readonly ready = signal(false);
  private L: LeafletModule | null = null;
  private map: LeafletNS.Map | null = null;
  private clusterLayer: LeafletNS.LayerGroup | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      void this.initMap();
    });

    effect(() => {
      if (!this.ready()) return;
      const pros = this.professionals();
      const origin = this.clientOrigin();
      this.renderMarkers(pros, origin);
    });

    this.destroyRef.onDestroy(() => {
      this.resizeObserver?.disconnect();
      this.resizeObserver = null;
      this.map?.remove();
      this.map = null;
      this.clusterLayer = null;
    });
  }

  private async initMap(): Promise<void> {
    const el = this.mapEl()?.nativeElement;
    if (!el || this.map) return;

    const leafletMod = await import('leaflet');
    const L: LeafletModule = (leafletMod as unknown as { default?: LeafletModule }).default ?? leafletMod;
    // Cargar plugin MarkerCluster dinámicamente solo en navegador
    (globalThis as unknown as { L?: LeafletModule }).L = L;
    await import('leaflet.markercluster');
    this.L = L;

    const center = this.clientOrigin() ?? DEFAULT_LIMA_CENTER;
    this.map = L.map(el, {
      center: [center.lat, center.lng],
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer(environment.mapTilesUrl || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(this.map);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.map?.invalidateSize();
      });
      this.resizeObserver.observe(el);
    }

    setTimeout(() => this.map?.invalidateSize(), 150);
    this.ready.set(true);
  }

  private renderMarkers(pros: ProfessionalProfile[], origin: GeoPoint | null): void {
    const L = this.L;
    const map = this.map;
    if (!L || !map) return;

    if (this.clusterLayer) {
      map.removeLayer(this.clusterLayer);
      this.clusterLayer = null;
    }

    const group: LeafletNS.LayerGroup =
      typeof L.markerClusterGroup === 'function'
        ? L.markerClusterGroup({ maxClusterRadius: 45 })
        : L.layerGroup();

    const bounds: LeafletNS.LatLngTuple[] = [];

    for (const pro of pros) {
      if (!pro.location || !Number.isFinite(pro.location.lat) || !Number.isFinite(pro.location.lng)) {
        continue;
      }
      const pos: LeafletNS.LatLngTuple = [pro.location.lat, pro.location.lng];
      bounds.push(pos);

      const icon = L.divIcon({
        className: 'sh-cat-pin',
        html: `<div class="sh-cat-badge"><span>S/ ${pro.baseRate}</span></div>`,
        iconSize: [72, 26],
        iconAnchor: [36, 13],
      });

      const marker = L.marker(pos, { icon });
      const popupContainer = document.createElement('div');
      popupContainer.style.minWidth = '180px';
      popupContainer.style.fontFamily = 'inherit';

      const nameEl = document.createElement('div');
      nameEl.style.fontWeight = '700';
      nameEl.style.fontSize = '13px';
      nameEl.style.color = '#18181b';
      nameEl.textContent = pro.name;

      const metaEl = document.createElement('div');
      metaEl.style.fontSize = '11px';
      metaEl.style.color = '#52525b';
      metaEl.style.marginTop = '2px';
      metaEl.textContent = `${pro.primarySpecialty} · ★ ${pro.rating.toFixed(1)} · Desde S/ ${pro.baseRate}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Ver perfil';
      btn.style.marginTop = '8px';
      btn.style.width = '100%';
      btn.style.padding = '6px 10px';
      btn.style.borderRadius = '8px';
      btn.style.border = 'none';
      btn.style.background = '#ea580c';
      btn.style.color = '#ffffff';
      btn.style.fontSize = '12px';
      btn.style.fontWeight = '600';
      btn.style.cursor = 'pointer';
      btn.addEventListener('click', () => {
        void this.router.navigate(['/cliente/profesional', pro.id]);
      });

      popupContainer.appendChild(nameEl);
      popupContainer.appendChild(metaEl);
      popupContainer.appendChild(btn);
      marker.bindPopup(popupContainer);
      group.addLayer(marker);
    }

    this.clusterLayer = group.addTo(map);

    if (bounds.length >= 2) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [32, 32], maxZoom: 15 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else if (origin) {
      map.setView([origin.lat, origin.lng], 12);
    }
  }
}
