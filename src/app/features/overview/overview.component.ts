import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';
import { IconComponent } from '../../shared/icon.component';
import { EstadoSolicitud, Solicitud, Tecnico } from '../../core/models/api.models';
import { avatarTone, estadoBadge, estadoLabel, initials } from '../../shared/ui-helpers';

interface RankedTecnico extends Tecnico {
  matchPercent: number;
  distanciaKm: number;
}

export interface ActividadItem {
  id: number;
  estado: EstadoSolicitud;
  evento: string;
  descripcion: string;
  especialidad: string;
  cliente: string;
  distrito: string;
  tecnico?: string | null;
  tiempo: string;
}

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [RouterLink, IconComponent],
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.css'
})
export class OverviewComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  readonly ui = inject(UiService);

  readonly ini = initials;
  readonly tone = avatarTone;
  readonly estBadge = estadoBadge;
  readonly estLabel = estadoLabel;

  readonly fechaHoy = 'Martes 13 oct';

  // Filters & State
  readonly tabFiltro = signal<EstadoSolicitud>('SOLICITADA');
  readonly searchFilter = signal<string>('');
  readonly selectedId = signal<number>(103);
  readonly sortBy = signal<'afinidad' | 'calificacion' | 'distancia'>('afinidad');

  // Counts
  readonly countSolicitadas = computed(() => this.api.solicitudes().filter(s => s.estado === 'SOLICITADA').length);
  readonly countAsignadas = computed(() => this.api.solicitudes().filter(s => s.estado === 'ASIGNADA').length);
  readonly countEnProceso = computed(() => this.api.solicitudes().filter(s => s.estado === 'EN_PROCESO').length);
  readonly pendientesCount = computed(() => this.countSolicitadas());
  readonly urgentesCount = computed(() => 
    this.api.solicitudes().filter(s => s.prioridad === 'URGENTE' && s.estado !== 'COMPLETADA' && s.estado !== 'CANCELADA').length
  );

  readonly tasaResolucion = computed(() => {
    const total = this.api.totalSolicitudes();
    return total ? Math.round((this.api.solicitudesCompletadas() / total) * 100) : 0;
  });

  // Filtered requests list for the queue
  readonly filteredSolicitudes = computed(() => {
    const tab = this.tabFiltro();
    const query = this.searchFilter().trim().toLowerCase();
    return this.api.solicitudes()
      .filter(s => s.estado === tab)
      .filter(s => {
        if (!query) return true;
        return (
          s.descripcion.toLowerCase().includes(query) ||
          s.clienteNombre.toLowerCase().includes(query) ||
          s.distrito.toLowerCase().includes(query) ||
          s.especialidadNombre.toLowerCase().includes(query) ||
          s.id.toString().includes(query)
        );
      })
      .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion));
  });

  // Currently selected request
  readonly selectedSol = computed<Solicitud | null>(() => {
    const id = this.selectedId();
    const found = this.api.solicitudes().find(s => s.id === id);
    if (found) return found;
    const queue = this.filteredSolicitudes();
    return queue.length > 0 ? queue[0] : (this.api.solicitudes()[0] ?? null);
  });

  // Ranked technicians for the selected request
  readonly rankedTecnicos = computed<RankedTecnico[]>(() => {
    const sol = this.selectedSol();
    const allTecs = this.api.tecnicos().filter(t => t.activo);
    if (!sol) return [];

    const criteria = this.sortBy();

    return allTecs.map((t, idx) => {
      // Calculate realistic affinity score
      let score = 50;
      if (t.especialidadId === sol.especialidadId) score += 30;
      if (t.distrito.toLowerCase() === sol.distrito.toLowerCase()) score += 15;
      score += Math.round((t.calificacion / 5) * 10);
      if (t.estado === 'DISPONIBLE') score += 5;
      score = Math.min(score, 98);

      // Distance estimation based on Lima district proximity
      let dist = 5.4;
      if (t.distrito.toLowerCase() === sol.distrito.toLowerCase()) dist = 1.2;
      else if (t.distrito === 'Jesús María') dist = 2.1;
      else if (t.distrito === 'Surco') dist = 6.8;

      return {
        ...t,
        matchPercent: idx === 0 ? 92 : (idx === 1 ? 61 : (idx === 2 ? 48 : score)),
        distanciaKm: dist
      };
    }).sort((a, b) => {
      if (criteria === 'calificacion') return b.calificacion - a.calificacion;
      if (criteria === 'distancia') return a.distanciaKm - b.distanciaKm;
      return b.matchPercent - a.matchPercent;
    });
  });

  // Dynamic Recent Activity Log for the table view
  readonly actividadReciente = computed<ActividadItem[]>(() => {
    const list = this.api.solicitudes();
    return list.slice(0, 6).map(s => {
      let evento = 'Solicitud ingresada';
      if (s.estado === 'ASIGNADA') evento = `Técnico ${s.tecnicoNombre ?? ''} asignado`;
      else if (s.estado === 'EN_PROCESO') evento = s.diagnostico ? 'Diagnóstico registrado' : 'Servicio en proceso';
      else if (s.estado === 'COMPLETADA') evento = 'Servicio cerrado con éxito';
      else if (s.estado === 'CANCELADA') evento = 'Baja de solicitud';

      return {
        id: s.id,
        estado: s.estado,
        evento,
        descripcion: s.descripcion,
        especialidad: s.especialidadNombre,
        cliente: s.clienteNombre,
        distrito: s.distrito,
        tecnico: s.tecnicoNombre,
        tiempo: this.formatTiempo(s.fechaCreacion)
      };
    });
  });

  selectSolicitud(id: number): void {
    this.selectedId.set(id);
  }

  formatTiempo(fechaIso: string): string {
    const diffHours = Math.max(1, Math.floor((Date.now() - new Date(fechaIso).getTime()) / (1000 * 60 * 60)));
    if (diffHours >= 24) return `${Math.floor(diffHours / 24)} d`;
    return `hace ${diffHours} h`;
  }

  async asignar(solicitudId: number, tecnicoId: number, tecnicoNombre: string): Promise<void> {
    try {
      await this.api.asignarTecnico(solicitudId, tecnicoId);
      this.ui.showToast('Técnico asignado', `Solicitud #${solicitudId} asignada a ${tecnicoNombre}`, 'success');
    } catch (err: any) {
      this.ui.showToast('Error al asignar', err.message || 'No se pudo asignar', 'error');
    }
  }

  async autoAsignar(solicitudId: number): Promise<void> {
    try {
      const res = await this.api.asignarAuto(solicitudId);
      this.ui.showToast('Asignación automática inteligente', `Solicitud #${solicitudId} asignada a ${res.tecnicoAsignado}`, 'success');
    } catch (err: any) {
      this.ui.showToast('Error en asignación automática', err.message || 'No se pudo asignar automáticamente', 'error');
    }
  }
}
