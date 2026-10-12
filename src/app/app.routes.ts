import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { LoginComponent } from './features/login/login.component';
import { ShellComponent } from './layout/shell.component';
import { OverviewComponent } from './features/overview/overview.component';
import { SolicitudesComponent } from './features/solicitudes/solicitudes.component';
import { TecnicosComponent } from './features/tecnicos/tecnicos.component';
import { ClientesComponent } from './features/clientes/clientes.component';
import { EspecialidadesComponent } from './features/especialidades/especialidades.component';
import { ConsolaComponent } from './features/consola/consola.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: 'resumen', component: OverviewComponent },
      { path: 'solicitudes', component: SolicitudesComponent },
      { path: 'tecnicos', component: TecnicosComponent },
      { path: 'clientes', component: ClientesComponent },
      { path: 'especialidades', component: EspecialidadesComponent },
      { path: 'consola', component: ConsolaComponent },
      { path: '', redirectTo: 'resumen', pathMatch: 'full' }
    ]
  },
  { path: '**', redirectTo: '' }
];
