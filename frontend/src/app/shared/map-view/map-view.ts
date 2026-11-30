import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type * as LeafletNS from 'leaflet';
import { environment } from '../../../environments/environment';
import { DEFAULT_LIMA_CENTER, GeoPoint } from '../../core/models/servicehub.models';
import { AppIcon } from '../icon/icon';

type LeafletModule = typeof LeafletNS;

@Component({
  selector: 'app-map-view',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="map-frame">
      <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-white border-b border-zinc-200 text-xs">
        <div class="flex items-center gap-2 font-medium text-zinc-800">
          <app-icon name="map-pin" [size]="15" customClass="text-orange-600" />
          <span>{{ title() }}</span>
        </div>
        @if (showRoute() && etaMinutes() >= 0) {
          @if (progress() >= 100) {
            <span class="font-mono-tabular font-semibold text-orange-700">
              En domicilio
            </span>
          } @else if (progress() > 0 || etaMinutes() > 0) {
            <span class="font-mono-tabular font-semibold text-orange-700">
              ETA {{ etaMinutes() }} min · {{ progress() }}%
            </span>
          } @else {
            <span class="font-medium text-zinc-500">
              Esperando señal GPS
            </span>
          }
        } @else if (interactivePin()) {
          <button
            type="button"
            (click)="pickMapCenter()"
            class="px-2.5 py-1 rounded-lg border border-orange-200 bg-orange-50 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 transition-colors cursor-pointer"
          >
            Usar centro del mapa
          </button>
        }
      </div>

      <div
        #mapContainer
        class="leaflet-host"
        role="region"
        [attr.aria-label]="title()"
      ></div>

      @if (footerNote() || clientLocation()) {
        <div class="px-3.5 py-2 bg-zinc-50 border-t border-zinc-200 text-xs text-zinc-600 flex flex-wrap items-center justify-between gap-2">
          <span>{{ footerNote() || 'Mapa interactivo OpenStreetMap' }}</span>
          @if (clientLocation()) {
            <span class="font-mono-tabular text-zinc-500">
              GPS {{ formattedCoords() }}
            </span>
          }
        </div>
      }
    </div>
  `,
  styleUrl: './map-view.scss',
})
export class MapView {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly mapContainer = viewChild<ElementRef<HTMLDivElement>>('mapContainer');

  readonly title = input<string>('Mapa de cobertura y ubicación');
  readonly clientLocation = input<GeoPoint | null>(null);
  readonly proLocation = input<GeoPoint | null>(null);
  readonly proLabel = input<string>('Técnico');
  readonly showRoute = input<boolean>(false);
  readonly showCoverageRadius = input<boolean>(false);
  readonly interactivePin = input<boolean>(false);
  readonly etaMinutes = input<number>(-1);
  readonly progress = input<number>(0);
  readonly footerNote = input<string>('');

  readonly locationPicked = output<GeoPoint>();

  private readonly mapReady = signal(false);
  private L: LeafletModule | null = null;
  private map: LeafletNS.Map | null = null;
  private clientMarker: LeafletNS.Marker | null = null;
  private proMarker: LeafletNS.Marker | null = null;
  private coverageCircle: LeafletNS.Circle | null = null;
  private routeLayer: LeafletNS.Polyline | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private hasInitialFit = false;
  private lastRouteKey = '';

  readonly formattedCoords = computed(() => {
    const loc = this.clientLocation();
    if (!loc) return '';
    return `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`;
  });

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      void this.initMap();
    });

    effect(() => {
      if (!this.mapReady()) return;
      const clientLoc = this.clientLocation();
      const proLoc = this.proLocation();
      const proLbl = this.proLabel();
      const showRt = this.showRoute();
      const showCov = this.showCoverageRadius();
      const interactive = this.interactivePin();

      this.syncLayers(clientLoc, proLoc, proLbl, showRt, showCov, interactive);
    });

    this.destroyRef.onDestroy(() => {
      this.resizeObserver?.disconnect();
      this.resizeObserver = null;
      this.map?.remove();
      this.map = null;
      this.clientMarker = null;
      this.proMarker = null;
      this.coverageCircle = null;
      this.routeLayer = null;
    });
  }

  private async initMap(): Promise<void> {
    const el = this.mapContainer()?.nativeElement;
    if (!el || this.map) return;

    const leafletMod = await import('leaflet');
    const L: LeafletModule = (leafletMod as unknown as { default?: LeafletModule }).default ?? leafletMod;
    this.L = L;

    const initialCenter = this.clientLocation() ?? this.proLocation() ?? DEFAULT_LIMA_CENTER;

    this.map = L.map(el, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: 14,
      scrollWheelZoom: false,
      zoomControl: true,
    });

    L.tileLayer(environment.mapTilesUrl || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(this.map);

    this.map.on('click', (ev: LeafletNS.LeafletMouseEvent) => {
      if (!this.interactivePin()) return;
      this.emitPicked(ev.latlng.lat, ev.latlng.lng);
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.map?.invalidateSize();
      });
      this.resizeObserver.observe(el);
    }

    setTimeout(() => this.map?.invalidateSize(), 150);
    this.mapReady.set(true);
  }

  private buildDivIcon(label: string, variant: 'client' | 'pro'): LeafletNS.DivIcon {
    const safeLabel = label.replace(/[<>&"']/g, '');
    return this.L!.divIcon({
      className: 'sh-map-pin',
      html: `<div class="sh-pin-badge sh-pin-${variant}"><span class="sh-pin-dot"></span><span>${safeLabel}</span></div>`,
      iconSize: [110, 28],
      iconAnchor: [16, 14],
    });
  }

  private syncLayers(
    clientLoc: GeoPoint | null,
    proLoc: GeoPoint | null,
    proLbl: string,
    showRt: boolean,
    showCov: boolean,
    interactive: boolean,
  ): void {
    const L = this.L;
    const map = this.map;
    if (!L || !map) return;

    // 1. Client pin
    if (clientLoc) {
      const latLng: LeafletNS.LatLngExpression = [clientLoc.lat, clientLoc.lng];
      if (!this.clientMarker) {
        this.clientMarker = L.marker(latLng, {
          icon: this.buildDivIcon('Domicilio', 'client'),
          draggable: interactive,
        }).addTo(map);
        this.clientMarker.on('dragend', () => {
          const pos = this.clientMarker?.getLatLng();
          if (pos) this.emitPicked(pos.lat, pos.lng);
        });
      } else {
        this.clientMarker.setLatLng(latLng);
        if (interactive) {
          this.clientMarker.dragging?.enable();
        } else {
          this.clientMarker.dragging?.disable();
        }
      }
    } else if (this.clientMarker) {
      map.removeLayer(this.clientMarker);
      this.clientMarker = null;
    }

    // 2. Technician marker (actualizado con setLatLng sin recrear la capa)
    if (proLoc) {
      const latLng: LeafletNS.LatLngExpression = [proLoc.lat, proLoc.lng];
      if (!this.proMarker) {
        this.proMarker = L.marker(latLng, {
          icon: this.buildDivIcon(proLbl || 'Técnico', 'pro'),
        }).addTo(map);
      } else {
        this.proMarker.setLatLng(latLng);
      }
    } else if (this.proMarker) {
      map.removeLayer(this.proMarker);
      this.proMarker = null;
    }

    // 3. Coverage circle in real meters
    if (showCov && proLoc) {
      const center: LeafletNS.LatLngExpression = [proLoc.lat, proLoc.lng];
      if (!this.coverageCircle) {
        this.coverageCircle = L.circle(center, {
          radius: 3000,
          color: '#ea580c',
          weight: 1.5,
          dashArray: '6, 4',
          fillColor: '#ea580c',
          fillOpacity: 0.08,
        }).addTo(map);
      } else {
        this.coverageCircle.setLatLng(center);
      }
    } else if (this.coverageCircle) {
      map.removeLayer(this.coverageCircle);
      this.coverageCircle = null;
    }

    // 4. Route polyline (OSRM street route with straight dashed line fallback)
    if (showRt && proLoc && clientLoc) {
      const routeKey = `${proLoc.lat.toFixed(4)},${proLoc.lng.toFixed(4)}->${clientLoc.lat.toFixed(4)},${clientLoc.lng.toFixed(4)}`;
      if (routeKey !== this.lastRouteKey) {
        this.lastRouteKey = routeKey;
        this.drawStraightRoute(proLoc, clientLoc);
        void this.tryFetchOsrmRoute(proLoc, clientLoc, routeKey);
      }
    } else if (this.routeLayer) {
      map.removeLayer(this.routeLayer);
      this.routeLayer = null;
      this.lastRouteKey = '';
    }

    // 5. Auto fitBounds (in interactivePin mode, only on first load)
    const shouldFit = !interactive || !this.hasInitialFit;
    if (shouldFit) {
      const points: LeafletNS.LatLngTuple[] = [];
      if (clientLoc) points.push([clientLoc.lat, clientLoc.lng]);
      if (proLoc) points.push([proLoc.lat, proLoc.lng]);

      if (points.length >= 2) {
        map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 16 });
        this.hasInitialFit = true;
      } else if (points.length === 1) {
        map.setView(points[0], interactive ? 15 : 14);
        this.hasInitialFit = true;
      }
    }
  }

  private drawStraightRoute(proLoc: GeoPoint, clientLoc: GeoPoint): void {
    const L = this.L;
    const map = this.map;
    if (!L || !map) return;
    const latlngs: LeafletNS.LatLngExpression[] = [
      [proLoc.lat, proLoc.lng],
      [clientLoc.lat, clientLoc.lng],
    ];
    if (!this.routeLayer) {
      this.routeLayer = L.polyline(latlngs, {
        color: '#ea580c',
        weight: 3.5,
        dashArray: '8, 6',
        opacity: 0.9,
      }).addTo(map);
    } else {
      this.routeLayer.setLatLngs(latlngs);
    }
  }

  private async tryFetchOsrmRoute(proLoc: GeoPoint, clientLoc: GeoPoint, routeKey: string): Promise<void> {
    try {
      const url =
        `https://router.project-osrm.org/route/v1/driving/` +
        `${proLoc.lng},${proLoc.lat};${clientLoc.lng},${clientLoc.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = (await res.json()) as {
        routes?: { geometry?: { coordinates?: [number, number][] } }[];
      };
      const coords = data.routes?.[0]?.geometry?.coordinates;
      if (!coords || coords.length < 2 || routeKey !== this.lastRouteKey || !this.routeLayer) {
        return;
      }
      const latlngs: LeafletNS.LatLngExpression[] = coords.map(([lng, lat]) => [lat, lng]);
      this.routeLayer.setLatLngs(latlngs);
    } catch {
      // Fallback silencioso: ya está dibujada la línea recta punteada
    }
  }

  pickMapCenter(): void {
    if (!this.interactivePin() || !this.map) return;
    const center = this.map.getCenter();
    this.emitPicked(center.lat, center.lng);
  }

  private emitPicked(lat: number, lng: number): void {
    this.locationPicked.emit({
      lat: Math.round(lat * 1_000_000) / 1_000_000,
      lng: Math.round(lng * 1_000_000) / 1_000_000,
    });
  }
}
