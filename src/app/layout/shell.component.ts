import { Component, computed, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { UiService } from '../core/services/ui.service';
import { Rol } from '../core/models/api.models';
import { IconComponent } from '../shared/icon.component';
import { avatarTone, initials } from '../shared/ui-helpers';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  title: string;
  desc: string;
  hideFor?: Rol[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV: NavGroup[] = [
  {
    label: 'Operación',
    items: [
      { path: '/resumen', label: 'Resumen', icon: 'dashboard', title: 'Resumen operativo', desc: 'Estado general del servicio, carga de trabajo y rendimiento.' },
      { path: '/solicitudes', label: 'Solicitudes', icon: 'clipboard', title: 'Solicitudes de servicio', desc: 'Ciclo de vida completo: creación, asignación, diagnóstico y cierre.' }
    ]
  },
  {
    label: 'Gestión',
    items: [
      { path: '/tecnicos', label: 'Técnicos', icon: 'wrench', title: 'Técnicos', desc: 'Disponibilidad, calificaciones y aprobación de nuevas cuentas.' },
      { path: '/clientes', label: 'Clientes', icon: 'users', title: 'Clientes', desc: 'Directorio de clientes y estado de sus cuentas.', hideFor: ['CLIENTE'] },
      { path: '/especialidades', label: 'Especialidades', icon: 'layers', title: 'Especialidades', desc: 'Catálogo de servicios y tarifas base.' }
    ]
  },
  {
    label: 'Desarrollo',
    items: [
      { path: '/consola', label: 'Consola API', icon: 'terminal', title: 'Consola de endpoints', desc: 'Prueba cada ruta documentada en ENDPOINTS.md contra el backend o el modo simulado.' }
    ]
  }
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css'
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  readonly ui = inject(UiService);
  private readonly router = inject(Router);

  readonly roles: { value: Rol; label: string }[] = [
    { value: 'ADMIN', label: 'Admin' },
    { value: 'TECNICO', label: 'Técnico' },
    { value: 'CLIENTE', label: 'Cliente' }
  ];

  readonly groups = computed(() => {
    const role = this.auth.currentRole();
    return NAV.map(g => ({
      label: g.label,
      items: g.items.filter(i => !role || !i.hideFor?.includes(role))
    })).filter(g => g.items.length > 0);
  });

  readonly navItems = computed(() => this.groups().flatMap(g => g.items));

  private readonly url = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(() => this.router.url)
    ),
    { initialValue: this.router.url }
  );

  readonly current = computed(() => {
    const u = this.url();
    return NAV.flatMap(g => g.items).find(i => u.startsWith(i.path)) ?? NAV[0].items[0];
  });

  readonly userName = computed(() => this.auth.currentUser()?.username ?? '');
  readonly userInitials = computed(() => initials(this.userName().replace(/[._]/g, ' ')));
  readonly userTone = computed(() => avatarTone(this.userName()));

  changeRole(role: Rol): void {
    this.auth.switchRole(role);
    this.ui.showToast('Rol cambiado', `Sesión actual: ${role}. Los permisos de la interfaz se actualizaron.`, 'info');
    this.router.navigateByUrl('/resumen');
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  navigate(): void {
    this.ui.mobileMenuOpen.set(false);
  }
}
