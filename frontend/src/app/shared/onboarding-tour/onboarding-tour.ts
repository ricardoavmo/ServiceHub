import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../icon/icon';

interface TourStep {
  badge: string;
  title: string;
  description: string;
  icon: string;
  route: string;
  routeLabel: string;
  tips: string[];
}

const CLIENT_STEPS: TourStep[] = [
  {
    badge: 'Paso 1 · Catálogo de técnicos',
    title: 'Encuentra al especialista ideal',
    description:
      'Explora profesionales reales registrados en ServiceHub filtrando por especialidad, distrito, calificación o tarifa base.',
    icon: 'search',
    route: '/cliente',
    routeLabel: 'Catálogo',
    tips: [
      'Usa el buscador o filtros por distrito y categoría.',
      'Revisa el perfil completo, tarifa base y calificaciones del técnico.',
      'Guarda tus técnicos preferidos tocando el ícono de corazón.',
    ],
  },
  {
    badge: 'Paso 2 · Solicitar servicio',
    title: 'Envía tu solicitud con fecha y presupuesto',
    description:
      'Desde la ficha de cualquier técnico, abre "Solicitar servicio", describe el problema, marca tu ubicación en el mapa y propón tu presupuesto.',
    icon: 'calendar',
    route: '/cliente',
    routeLabel: 'Solicitar servicio',
    tips: [
      'Tu solicitud queda registrada y llega al instante al técnico.',
      'Puedes negociar con contraofertas antes de confirmar el contrato.',
    ],
  },
  {
    badge: 'Paso 3 · Seguimiento y chat en vivo',
    title: 'Controla el avance en tiempo real',
    description:
      'En "Solicitudes" verás cuando el técnico acepta, inicia ruta hacia tu domicilio y llega a tu puerta. También puedes chatear y aprobar materiales adicionales.',
    icon: 'navigation',
    route: '/cliente/solicitudes',
    routeLabel: 'Mis solicitudes',
    tips: [
      'Comparte tu código PIN de verificación cuando el técnico llegue.',
      'Usa el chat integrado para coordinar detalles en vivo.',
    ],
  },
  {
    badge: 'Paso 4 · Pago protegido y reseña',
    title: 'Paga al finalizar y califica el servicio',
    description:
      'Cuando el técnico marque el trabajo como completado, confirma tu método de pago (Yape/Plin, tarjeta o efectivo) y deja tu calificación.',
    icon: 'credit-card',
    route: '/cliente/favoritos',
    routeLabel: 'Favoritos y cierre',
    tips: [
      'Se genera un recibo automático y se acredita el pago en la billetera del técnico.',
      'Tu reseña actualiza el puntaje del profesional en la plataforma.',
    ],
  },
];

const PRO_STEPS: TourStep[] = [
  {
    badge: 'Paso 1 · Panel operativo',
    title: 'Activa tu disponibilidad y recibe solicitudes',
    description:
      'Tu cuenta de técnico ya está activa en el catálogo. Desde tu panel puedes cambiar tu estado de disponibilidad y ver nuevas solicitudes en tiempo real.',
    icon: 'briefcase',
    route: '/profesional',
    routeLabel: 'Panel del técnico',
    tips: [
      'Verás solicitudes directas dirigidas a ti y oportunidades abiertas de tu especialidad.',
      'Acepta el presupuesto propuesto o envía una contraoferta al cliente.',
    ],
  },
  {
    badge: 'Paso 2 · Ruta y ejecución en domicilio',
    title: 'Gestiona cada etapa del trabajo',
    description:
      'Una vez aceptado el contrato, inicia ruta, actualiza tu avance, ingresa el código PIN del cliente al llegar y completa el checklist técnico.',
    icon: 'clipboard-check',
    route: '/profesional',
    routeLabel: 'Ejecución de servicios',
    tips: [
      'Registra materiales adicionales si hace falta un ajuste aprobado por el cliente.',
      'Al terminar, marca el servicio como "Completado" para habilitar el pago.',
    ],
  },
  {
    badge: 'Paso 3 · Tu perfil profesional',
    title: 'Destaca tu experiencia y zonas de cobertura',
    description:
      'Mantén actualizada tu biografía, tarifa base, horario, especialidades y galería de portafolio para atraer más clientes.',
    icon: 'user',
    route: '/profesional/perfil',
    routeLabel: 'Editar perfil',
    tips: [
      'Todos los cambios se guardan automáticamente en tu perfil.',
      'Agrega trabajos completados a tu portafolio para generar mayor confianza.',
    ],
  },
  {
    badge: 'Paso 4 · Billetera y retiros',
    title: 'Revisa tus ingresos y solicita retiros',
    description:
      'Cada pago confirmado por un cliente se refleja automáticamente en tu billetera descontando la comisión de la plataforma.',
    icon: 'wallet',
    route: '/profesional/billetera',
    routeLabel: 'Billetera',
    tips: [
      'Consulta el desglose de monto bruto, comisión y neto por servicio.',
      'Solicita retiros a tu cuenta bancaria o billetera digital cuando desees.',
    ],
  },
];

@Component({
  selector: 'app-onboarding-tour',
  imports: [AppIcon, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.onboardingActive()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Tutorial de bienvenida de ServiceHub"
        cdkTrapFocus
        [cdkTrapFocusAutoCapture]="true"
        (keydown.escape)="finish()"
      >
        <div class="w-full max-w-xl bg-white rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden animate-fade-in">
          <!-- Top accent header -->
          <div class="px-6 pt-6 pb-5 bg-gradient-to-br from-[#FAF6F2] via-white to-orange-50/70 border-b border-zinc-100">
            <div class="flex items-start justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="w-11 h-11 rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <app-icon [name]="currentStep().icon" [size]="20" />
                </div>
                <div>
                  <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-700">
                    <app-icon name="sparkles" [size]="12" />
                    <span>{{ currentStep().badge }}</span>
                  </span>
                  <h2 class="text-lg sm:text-xl font-bold text-zinc-900 mt-0.5 leading-snug">
                    {{ currentStep().title }}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                (click)="finish()"
                aria-label="Cerrar tutorial"
                class="min-h-[36px] min-w-[36px] rounded-xl border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50 flex items-center justify-center shrink-0"
              >
                <app-icon name="x" [size]="16" />
              </button>
            </div>

            <!-- Progress bar -->
            <div class="mt-4 flex items-center gap-2">
              @for (s of steps(); track s.title; let i = $index) {
                <button
                  type="button"
                  (click)="goToStep(i)"
                  [attr.aria-label]="'Ir al paso ' + (i + 1)"
                  class="h-1.5 flex-1 rounded-full transition-all"
                  [class.bg-orange-600]="i <= stepIndex()"
                  [class.bg-zinc-200]="i > stepIndex()"
                ></button>
              }
            </div>
          </div>

          <!-- Body -->
          <div class="p-6 space-y-5">
            <p class="text-sm text-zinc-600 leading-relaxed">
              {{ currentStep().description }}
            </p>

            <div class="rounded-2xl bg-zinc-50 border border-zinc-200/80 p-4 space-y-2.5">
              <p class="text-xs font-bold text-zinc-800 uppercase tracking-wide">
                Qué puedes hacer aquí
              </p>
              @for (tip of currentStep().tips; track tip) {
                <div class="flex items-start gap-2.5 text-xs text-zinc-700 leading-relaxed">
                  <app-icon name="check-circle" [size]="15" customClass="text-orange-600 shrink-0 mt-0.5" />
                  <span>{{ tip }}</span>
                </div>
              }
            </div>

            <!-- Footer controls -->
            <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="finish()"
                  class="px-3 py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-800"
                >
                  Omitir guía
                </button>
                <span class="text-xs font-mono-tabular text-zinc-400">
                  {{ stepIndex() + 1 }} / {{ steps().length }}
                </span>
              </div>

              <div class="flex items-center gap-2">
                @if (stepIndex() > 0) {
                  <button
                    type="button"
                    (click)="prev()"
                    class="min-h-[40px] px-4 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1.5"
                  >
                    <app-icon name="arrow-left" [size]="14" />
                    <span>Anterior</span>
                  </button>
                }

                @if (stepIndex() < steps().length - 1) {
                  <button
                    type="button"
                    (click)="next()"
                    class="min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                  >
                    <span>Siguiente</span>
                    <app-icon name="arrow-right" [size]="14" />
                  </button>
                } @else {
                  <button
                    type="button"
                    (click)="finish()"
                    class="min-h-[40px] px-5 sh-btn-primary text-xs inline-flex items-center gap-1.5"
                  >
                    <app-icon name="check-circle" [size]="15" />
                    <span>Empezar a usar ServiceHub</span>
                  </button>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class OnboardingTour {
  readonly store = inject(ServiceHubStore);
  private readonly router = inject(Router);

  readonly steps = computed(() =>
    this.store.onboardingRole() === 'profesional' ? PRO_STEPS : CLIENT_STEPS,
  );

  readonly stepIndex = computed(() => {
    const idx = this.store.onboardingStep();
    const max = this.steps().length - 1;
    return Math.min(Math.max(0, idx), max);
  });

  readonly currentStep = computed(() => this.steps()[this.stepIndex()]);

  goToStep(index: number): void {
    this.store.setOnboardingStep(index);
    const target = this.steps()[index];
    if (target?.route) {
      this.router.navigateByUrl(target.route);
    }
  }

  next(): void {
    const nextIdx = this.stepIndex() + 1;
    if (nextIdx < this.steps().length) {
      this.goToStep(nextIdx);
    }
  }

  prev(): void {
    const prevIdx = this.stepIndex() - 1;
    if (prevIdx >= 0) {
      this.goToStep(prevIdx);
    }
  }

  finish(): void {
    const home = this.store.onboardingRole() === 'profesional' ? '/profesional' : '/cliente';
    this.store.closeOnboarding();
    this.router.navigateByUrl(home);
  }
}
