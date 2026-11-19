import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MapCoordinate } from '../../core/models/servicehub.models';
import { AppIcon } from '../icon/icon';

@Component({
  selector: 'app-map-view',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="map-frame">
      <div class="flex items-center justify-between px-3.5 py-2.5 bg-white border-b border-zinc-200 text-xs">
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
              Pendiente de salida
            </span>
          }
        } @else if (interactivePin()) {
          <span class="text-zinc-500">Haz clic en el mapa para fijar el pin</span>
        }
      </div>

      <svg
        viewBox="0 0 100 90"
        preserveAspectRatio="xMidYMid slice"
        class="map-svg"
        [class.cursor-crosshair]="interactivePin()"
        role="img"
        [attr.tabindex]="interactivePin() ? 0 : null"
        [attr.aria-label]="title()"
        (click)="onSvgClick($event)"
        (keydown.enter)="onKeyboardCenterPick()"
      >
        <!-- Urban base canvas -->
        <rect x="0" y="0" width="100" height="90" fill="#f7f6f4" />

        <!-- Coastal strip (warm stone, zero blue) -->
        <path d="M 0 65 Q 25 75 55 86 L 0 90 Z" fill="#e4e4e7" />
        <path d="M 0 68 Q 25 78 52 88" fill="none" stroke="#d4d4d8" stroke-width="0.6" />

        <!-- Urban green parks -->
        <rect x="37" y="42" width="7" height="5" rx="1.2" fill="#dcfce7" />
        <rect x="44" y="60" width="5" height="4" rx="1" fill="#dcfce7" />
        <rect x="57" y="48" width="6" height="4" rx="1" fill="#dcfce7" />

        <!-- Arterial avenues -->
        <g stroke="#e4e4e7" stroke-width="0.9">
          <line x1="10" y1="22" x2="90" y2="22" />
          <line x1="12" y1="38" x2="92" y2="38" />
          <line x1="16" y1="54" x2="90" y2="54" />
          <line x1="28" y1="70" x2="86" y2="70" />
          <line x1="24" y1="12" x2="24" y2="72" />
          <line x1="42" y1="10" x2="42" y2="82" />
          <line x1="58" y1="12" x2="58" y2="82" />
          <line x1="74" y1="16" x2="74" y2="78" />
        </g>

        <!-- Primary expressway -->
        <line x1="46" y1="8" x2="52" y2="85" stroke="#d4d4d8" stroke-width="1.5" />
        <line x1="14" y1="47" x2="88" y2="43" stroke="#d4d4d8" stroke-width="1.3" />

        <!-- District labels -->
        <g fill="#71717a" font-size="3" font-weight="600" font-family="sans-serif">
          <text x="16" y="34">Magdalena</text>
          <text x="31" y="29">Jesús María</text>
          <text x="43" y="33">Lince</text>
          <text x="38" y="47">San Isidro</text>
          <text x="58" y="44">San Borja</text>
          <text x="38" y="64">Miraflores</text>
          <text x="64" y="61">Surco</text>
          <text x="45" y="78">Barranco</text>
        </g>

        <!-- Coverage circle around pro if enabled -->
        @if (showCoverageRadius() && proLocation()) {
          <circle
            [attr.cx]="proLocation()!.x"
            [attr.cy]="proLocation()!.y"
            r="16"
            fill="#ea580c"
            fill-opacity="0.07"
            stroke="#ea580c"
            stroke-opacity="0.35"
            stroke-width="0.5"
            stroke-dasharray="2 1.5"
          />
        }

        <!-- Live route line -->
        @if (showRoute() && proLocation() && clientLocation()) {
          <line
            [attr.x1]="proLocation()!.x"
            [attr.y1]="proLocation()!.y"
            [attr.x2]="clientLocation()!.x"
            [attr.y2]="clientLocation()!.y"
            stroke="#ea580c"
            stroke-width="1.3"
            stroke-dasharray="3 2"
            class="route-pulse"
          />
        }

        <!-- Client Destination Pin -->
        @if (clientLocation()) {
          <g [attr.transform]="'translate(' + clientLocation()!.x + ',' + clientLocation()!.y + ')'">
            <circle cx="0" cy="0" r="4.2" fill="#27272a" fill-opacity="0.18" />
            <circle cx="0" cy="0" r="2.5" fill="#18181b" stroke="#ffffff" stroke-width="0.8" />
            <text
              x="3.6"
              y="1.2"
              fill="#18181b"
              font-size="3"
              font-weight="700"
            >
              Domicilio
            </text>
          </g>
        }

        <!-- Technician Live Marker -->
        @if (proLocation()) {
          <g [attr.transform]="'translate(' + proLocation()!.x + ',' + proLocation()!.y + ')'">
            <circle cx="0" cy="0" r="4.5" fill="#ea580c" fill-opacity="0.22" />
            <circle cx="0" cy="0" r="2.8" fill="#ea580c" stroke="#ffffff" stroke-width="0.9" />
            <text
              x="3.8"
              y="-2.2"
              fill="#9a3412"
              font-size="3"
              font-weight="700"
            >
              {{ proLabel() }}
            </text>
          </g>
        }
      </svg>

      @if (footerNote()) {
        <div class="px-3.5 py-2 bg-zinc-50 border-t border-zinc-200 text-xs text-zinc-600 flex items-center justify-between">
          <span>{{ footerNote() }}</span>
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
  readonly title = input<string>('Mapa de cobertura y ubicación');
  readonly clientLocation = input<MapCoordinate | null>(null);
  readonly proLocation = input<MapCoordinate | null>(null);
  readonly proLabel = input<string>('Técnico');
  readonly showRoute = input<boolean>(false);
  readonly showCoverageRadius = input<boolean>(false);
  readonly interactivePin = input<boolean>(false);
  readonly etaMinutes = input<number>(-1);
  readonly progress = input<number>(0);
  readonly footerNote = input<string>('');

  readonly locationPicked = output<MapCoordinate>();

  readonly formattedCoords = computed(() => {
    const loc = this.clientLocation();
    if (!loc) return '';
    return `${(-12.08 - loc.y * 0.0012).toFixed(4)}, ${(-77.06 + loc.x * 0.0011).toFixed(4)}`;
  });

  onSvgClick(event: MouseEvent): void {
    if (!this.interactivePin()) return;
    const svg = event.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const x = Math.round(((event.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((event.clientY - rect.top) / rect.height) * 900) / 10;
    this.locationPicked.emit({
      x: Math.max(8, Math.min(92, x)),
      y: Math.max(10, Math.min(82, y)),
    });
  }

  onKeyboardCenterPick(): void {
    if (!this.interactivePin()) return;
    this.locationPicked.emit({ x: 45, y: 58 });
  }
}
