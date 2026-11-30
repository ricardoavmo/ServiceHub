import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PwaService } from '../../core/services/pwa.service';
import { AppIcon } from '../icon/icon';

@Component({
  selector: 'app-pwa-banner',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!pwa.isOnline()) {
      <div
        role="status"
        aria-live="assertive"
        class="bg-amber-950 text-amber-50 px-4 py-2.5 text-xs font-medium flex items-center justify-center gap-2"
      >
        <app-icon name="alert-triangle" [size]="15" customClass="text-amber-300 shrink-0" />
        <span>Modo sin conexión activo · Mostrando interfaz y datos básicos en caché hasta recuperar señal.</span>
      </div>
    }

    @if (!pwa.installDismissed() && (pwa.canInstall() || pwa.isIosInstallable())) {
      <div class="bg-orange-600 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <app-icon name="smartphone" [size]="16" customClass="shrink-0" />
          @if (pwa.canInstall()) {
            <span>Instala <strong>ServiceHub</strong> en tu pantalla de inicio para acceso rápido y avisos en vivo.</span>
          } @else {
            <span>En iPhone/iPad: toca <strong>Compartir</strong> y elige <strong>"Agregar a inicio"</strong> para instalar la app.</span>
          }
        </div>
        <div class="flex items-center gap-2 ml-auto">
          @if (pwa.canInstall()) {
            <button
              type="button"
              (click)="pwa.promptInstall()"
              class="min-h-[36px] px-3.5 rounded-lg bg-white text-orange-700 font-bold hover:bg-orange-50 cursor-pointer"
            >
              Instalar app
            </button>
          }
          <button
            type="button"
            (click)="pwa.dismissInstallBanner()"
            aria-label="Ocultar aviso de instalación"
            class="min-h-[36px] px-2 rounded-lg hover:bg-orange-700 cursor-pointer"
          >
            <app-icon name="x" [size]="14" />
          </button>
        </div>
      </div>
    }
  `,
})
export class PwaBanner {
  readonly pwa = inject(PwaService);
}
