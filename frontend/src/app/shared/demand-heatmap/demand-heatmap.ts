import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import type * as LeafletNS from 'leaflet';
import { environment } from '../../../environments/environment';
import { DEFAULT_LIMA_CENTER } from '../../core/models/servicehub.models';
import { AppIcon } from '../icon/icon';

export interface DemandHeatPoint {
  lat: number;
  lng: number;
  distrito: string;
  solicitudes: number;
  intensidad: number; // 0..1
}

@Component({
  selector: 'app-demand-heatmap',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .heat-frame {
        position: relative;
        border-radius: 1rem;
        overflow: hidden;
        border: 1px solid #e4e4e7;
        background: #fafafa;
      }
      .heat-leaflet-host {
        width: 100%;
        height: 320px;
        z-index: 1;
      }
      .heat-canvas-overlay {
        position: absolute;
        inset: 42px 0 0 0;
        width: 100%;
        height: 320px;
        pointer-events: none;
        z-index: 400;
      }
    `,
  ],
  template: `
    <div class="heat-frame">
      <div class="px-4 py-2.5 bg-white border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 font-bold text-zinc-900">
          <app-icon name="map-pin" [size]="15" customClass="text-orange-600" />
          <span>Mapa de calor de demanda por zona ({{ points().length }} focos)</span>
        </div>
        <div class="flex items-center gap-2 text-[11px] text-zinc-600">
          <span>Baja</span>
          <span class="w-20 h-2.5 rounded-full bg-gradient-to-r from-amber-300 via-orange-500 to-rose-600 inline-block"></span>
          <span>Alta</span>
        </div>
      </div>
      <div
        #mapEl
        class="heat-leaflet-host"
        role="region"
        aria-label="Mapa de calor de demanda de servicios"
      ></div>
      <canvas #heatCanvas class="heat-canvas-overlay"></canvas>
    </div>
  `,
})
export class DemandHeatmap {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly mapEl = viewChild<ElementRef<HTMLDivElement>>('mapEl');
  readonly heatCanvas = viewChild<ElementRef<HTMLCanvasElement>>('heatCanvas');
  readonly points = input<DemandHeatPoint[]>([]);

  private L: typeof LeafletNS | null = null;
  private map: LeafletNS.Map | null = null;
  private markersLayer: LeafletNS.LayerGroup | null = null;
  private readonly ready = signal(false);

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      afterNextRender(() => {
        void this.initLeaflet();
      });
    }
    effect(() => {
      const pts = this.points();
      if (this.ready()) {
        this.renderHeatmap(pts);
      }
    });
    this.destroyRef.onDestroy(() => {
      this.map?.remove();
      this.map = null;
    });
  }

  private async initLeaflet(): Promise<void> {
    const host = this.mapEl()?.nativeElement;
    if (!host || !isPlatformBrowser(this.platformId)) return;
    try {
      const mod = await import('leaflet');
      this.L = (mod.default ?? mod) as typeof LeafletNS;
      this.map = this.L.map(host, {
        center: [DEFAULT_LIMA_CENTER.lat, DEFAULT_LIMA_CENTER.lng],
        zoom: 12,
        scrollWheelZoom: false,
      });
      this.L.tileLayer(
        environment.mapTilesUrl || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        { attribution: '&copy; OpenStreetMap' },
      ).addTo(this.map);
      this.markersLayer = this.L.layerGroup().addTo(this.map);
      this.map.on('move zoom moveend zoomend resize', () => this.paintCanvas(this.points()));
      this.ready.set(true);
      this.renderHeatmap(this.points());
    } catch {
      // Entorno sin DOM gráfico (jsdom/SSR)
    }
  }

  private renderHeatmap(pts: DemandHeatPoint[]): void {
    if (!this.map || !this.L || !this.markersLayer) return;
    this.markersLayer.clearLayers();
    for (const p of pts) {
      const circle = this.L.circleMarker([p.lat, p.lng], {
        radius: 6 + Math.round(p.intensidad * 10),
        color: '#ea580c',
        weight: 1,
        fillColor: p.intensidad > 0.7 ? '#e11d48' : '#f97316',
        fillOpacity: 0.28,
      });
      circle.bindTooltip(`${p.distrito}: ${p.solicitudes} solicitud(es)`, { direction: 'top' });
      this.markersLayer.addLayer(circle);
    }
    if (pts.length > 0) {
      const bounds = this.L.latLngBounds(pts.map((p) => [p.lat, p.lng] as [number, number]));
      this.map.fitBounds(bounds.pad(0.25), { maxZoom: 13 });
    }
    this.paintCanvas(pts);
  }

  private paintCanvas(pts: DemandHeatPoint[]): void {
    const canvas = this.heatCanvas()?.nativeElement;
    if (!canvas || !this.map) return;
    const size = this.map.getSize();
    canvas.width = size.x;
    canvas.height = size.y;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const p of pts) {
      const pt = this.map.latLngToContainerPoint([p.lat, p.lng]);
      const radius = 32 + p.intensidad * 28;
      const grad = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, radius);
      const alpha = Math.min(0.68, 0.22 + p.intensidad * 0.48);
      grad.addColorStop(0, `rgba(225, 29, 72, ${alpha})`);
      grad.addColorStop(0.5, `rgba(249, 115, 22, ${alpha * 0.65})`);
      grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
