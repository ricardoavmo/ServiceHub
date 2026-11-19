import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ContractStatus } from '../../core/models/servicehub.models';
import { getStatusLabel } from '../../core/logic/contract-rules';
import { AppIcon } from '../icon/icon';

@Component({
  selector: 'app-status-badge',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="badgeClasses()">
      <app-icon [name]="iconName()" [size]="13" />
      <span>{{ label() }}</span>
    </span>
  `,
})
export class StatusBadge {
  readonly status = input.required<ContractStatus>();

  readonly label = computed(() => getStatusLabel(this.status()));

  readonly iconName = computed(() => {
    switch (this.status()) {
      case 'enviada':
        return 'send';
      case 'negociacion':
        return 'handshake';
      case 'aceptada':
        return 'check-circle';
      case 'en_camino':
        return 'navigation';
      case 'en_ejecucion':
        return 'wrench';
      case 'completada':
        return 'clipboard-check';
      case 'pagada':
        return 'credit-card';
      case 'calificada':
        return 'star-fill';
      case 'cancelada':
        return 'x-circle';
      case 'en_disputa':
        return 'alert-triangle';
    }
  });

  readonly badgeClasses = computed(() => {
    const base =
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap border';
    switch (this.status()) {
      case 'enviada':
        return `${base} bg-orange-50 text-orange-800 border-orange-200`;
      case 'negociacion':
        return `${base} bg-zinc-100 text-zinc-800 border-zinc-300`;
      case 'aceptada':
        return `${base} bg-orange-100 text-orange-900 border-orange-300`;
      case 'en_camino':
        return `${base} bg-orange-600 text-white border-orange-600`;
      case 'en_ejecucion':
        return `${base} bg-orange-500 text-white border-orange-500`;
      case 'completada':
        return `${base} bg-zinc-800 text-white border-zinc-800`;
      case 'pagada':
        return `${base} bg-zinc-100 text-zinc-900 border-zinc-300`;
      case 'calificada':
        return `${base} bg-zinc-900 text-white border-zinc-900`;
      case 'cancelada':
        return `${base} bg-zinc-100 text-zinc-500 border-zinc-200`;
      case 'en_disputa':
        return `${base} bg-rose-50 text-rose-800 border-rose-200`;
    }
  });
}
