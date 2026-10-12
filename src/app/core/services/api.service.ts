import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  ApiCallLog,
  AuthResponse,
  Cliente,
  Especialidad,
  EstadoSolicitud,
  EstadoTecnico,
  LoginRequest,
  Prioridad,
  RegisterRequest,
  Rol,
  Solicitud,
  Tecnico
} from '../models/api.models';
import { AuthService } from './auth.service';
import {
  INITIAL_CLIENTES,
  INITIAL_ESPECIALIDADES,
  INITIAL_SOLICITUDES,
  INITIAL_TECNICOS
} from './mock-data';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  readonly baseUrl = 'http://localhost:8080/api';

  // Reactive state signals
  readonly solicitudes = signal<Solicitud[]>([...INITIAL_SOLICITUDES]);
  readonly tecnicos = signal<Tecnico[]>([...INITIAL_TECNICOS]);
  readonly clientes = signal<Cliente[]>([...INITIAL_CLIENTES]);
  readonly especialidades = signal<Especialidad[]>([...INITIAL_ESPECIALIDADES]);
  readonly apiLogs = signal<ApiCallLog[]>([]);

  // Computed metrics for dashboard
  readonly totalSolicitudes = computed(() => this.solicitudes().length);
  readonly solicitudesActivas = computed(() =>
    this.solicitudes().filter(s => s.estado === 'SOLICITADA' || s.estado === 'ASIGNADA' || s.estado === 'EN_PROCESO').length
  );
  readonly solicitudesCompletadas = computed(() =>
    this.solicitudes().filter(s => s.estado === 'COMPLETADA').length
  );
  readonly tecnicosDisponibles = computed(() =>
    this.tecnicos().filter(t => t.estado === 'DISPONIBLE' && t.activo).length
  );
  readonly tecnicosPendientes = computed(() =>
    this.tecnicos().filter(t => t.estado === 'PENDIENTE').length
  );
  readonly clientesActivos = computed(() =>
    this.clientes().filter(c => c.activo).length
  );

  // Status counters for pipeline
  readonly pipelineStatus = computed(() => {
    const list = this.solicitudes();
    return {
      solicitadas: list.filter(s => s.estado === 'SOLICITADA').length,
      asignadas: list.filter(s => s.estado === 'ASIGNADA').length,
      enProceso: list.filter(s => s.estado === 'EN_PROCESO').length,
      completadas: list.filter(s => s.estado === 'COMPLETADA').length,
      canceladas: list.filter(s => s.estado === 'CANCELADA').length
    };
  });

  constructor() {
    this.checkBackendHealth();
  }

  private getAuthHeaders(): HttpHeaders {
    const token = this.auth.token();
    let headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  private logApiCall(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
    endpoint: string,
    statusCode: number,
    durationMs: number,
    requestBody?: any,
    responseBody?: any,
    isMock: boolean = true
  ): void {
    const token = this.auth.token();
    const headersRecord: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) {
      headersRecord['Authorization'] = `Bearer ${token.substring(0, 18)}...`;
    }

    const newLog: ApiCallLog = {
      id: Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      method,
      endpoint,
      fullUrl: `${this.baseUrl}${endpoint}`,
      statusCode,
      durationMs,
      requestBody,
      responseBody,
      headers: headersRecord,
      isMock
    };

    this.apiLogs.update(prev => [newLog, ...prev.slice(0, 39)]);
  }

  async checkBackendHealth(): Promise<boolean> {
    try {
      await firstValueFrom(this.http.get(`${this.baseUrl}/auth/me`, { observe: 'response' }));
      this.auth.setBackendOnline(true);
      return true;
    } catch {
      this.auth.setBackendOnline(false);
      return false;
    }
  }

  // ==========================================
  // AUTH ENDPOINTS
  // ==========================================
  async login(payload: LoginRequest): Promise<AuthResponse> {
    const startTime = performance.now();
    const endpoint = '/auth/login';

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.post<AuthResponse>(`${this.baseUrl}${endpoint}`, payload)
        );
        this.auth.loginWithSession(
          { id: 0, username: res.username ?? payload.username, email: '', rol: res.role, activo: true },
          res.token
        );
        this.logApiCall('POST', endpoint, 200, Math.round(performance.now() - startTime), payload, res, false);
        return res;
      } catch (err: any) {
        const status = err.status || 401;
        this.logApiCall('POST', endpoint, status, Math.round(performance.now() - startTime), payload, err.error, false);
        throw err;
      }
    }

    // Mock flow
    try {
      const res = this.auth.loginMock(payload.username, payload.password);
      this.logApiCall('POST', endpoint, 200, Math.round(performance.now() - startTime), payload, res, true);
      return res;
    } catch (err: any) {
      this.logApiCall('POST', endpoint, 403, Math.round(performance.now() - startTime), payload, { error: err.message }, true);
      throw err;
    }
  }

  async register(payload: RegisterRequest): Promise<any> {
    const startTime = performance.now();
    const endpoint = '/auth/register';

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.post(`${this.baseUrl}${endpoint}`, payload)
        );
        this.logApiCall('POST', endpoint, 201, Math.round(performance.now() - startTime), payload, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('POST', endpoint, err.status || 400, Math.round(performance.now() - startTime), payload, err.error, false);
        throw err;
      }
    }

    const res = this.auth.registerMock(payload);
    this.logApiCall('POST', endpoint, res.status, Math.round(performance.now() - startTime), payload, res, true);
    return res;
  }

  // ==========================================
  // SOLICITUDES ENDPOINTS (/api/solicitudes)
  // ==========================================
  async getSolicitudes(distrito?: string, estado?: string): Promise<Solicitud[]> {
    const startTime = performance.now();
    let endpoint = '/solicitudes';
    if (distrito && estado) {
      endpoint = `/solicitudes/filtro/estado-distrito?estado=${estado}&distrito=${encodeURIComponent(distrito)}`;
    }

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.get<Solicitud[]>(`${this.baseUrl}${endpoint}`, { headers: this.getAuthHeaders() })
        );
        this.solicitudes.set(res);
        this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('GET', endpoint, err.status || 500, Math.round(performance.now() - startTime), null, err.error, false);
      }
    }

    // Mock logic
    let result = this.solicitudes();
    if (estado) result = result.filter(s => s.estado === estado);
    if (distrito) result = result.filter(s => s.distrito.toLowerCase() === distrito.toLowerCase());

    this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, result, true);
    return result;
  }

  async getMisSolicitudes(): Promise<Solicitud[]> {
    const startTime = performance.now();
    const endpoint = '/solicitudes/mis-solicitudes';
    const user = this.auth.currentUser();

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.get<Solicitud[]>(`${this.baseUrl}${endpoint}`, { headers: this.getAuthHeaders() })
        );
        this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('GET', endpoint, err.status || 500, Math.round(performance.now() - startTime), null, err.error, false);
      }
    }

    // Mock logic based on role
    let result = this.solicitudes();
    if (this.auth.isTecnico()) {
      result = result.filter(s => s.tecnicoNombre?.toLowerCase().includes('carlos') || s.tecnicoId === 1);
    } else if (this.auth.isCliente()) {
      result = result.filter(s => s.clienteNombre.toLowerCase().includes('maría') || s.clienteId === 1);
    }

    this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, result, true);
    return result;
  }

  async createSolicitud(data: {
    descripcion: string;
    direccion: string;
    distrito: string;
    prioridad: Prioridad;
    especialidadId: number;
    clienteId?: number;
  }): Promise<Solicitud> {
    const startTime = performance.now();
    const endpoint = '/solicitudes';

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.post<Solicitud>(`${this.baseUrl}${endpoint}`, data, { headers: this.getAuthHeaders() })
        );
        this.solicitudes.update(prev => [res, ...prev]);
        this.logApiCall('POST', endpoint, 201, Math.round(performance.now() - startTime), data, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('POST', endpoint, err.status || 400, Math.round(performance.now() - startTime), data, err.error, false);
        throw err;
      }
    }

    const esp = this.especialidades().find(e => e.id === Number(data.especialidadId));
    const cli = this.clientes().find(c => c.id === (data.clienteId || 1)) || this.clientes()[0];

    const newSolicitud: Solicitud = {
      id: Math.floor(Math.random() * 900) + 110,
      descripcion: data.descripcion,
      direccion: data.direccion,
      distrito: data.distrito,
      prioridad: data.prioridad,
      estado: 'SOLICITADA',
      clienteId: cli.id,
      clienteNombre: `${cli.nombre} ${cli.apellido}`,
      especialidadId: esp?.id || 1,
      especialidadNombre: esp?.nombre || 'General',
      tecnicoId: null,
      tecnicoNombre: null,
      fechaCreacion: new Date().toISOString()
    };

    this.solicitudes.update(prev => [newSolicitud, ...prev]);
    this.logApiCall('POST', endpoint, 201, Math.round(performance.now() - startTime), data, newSolicitud, true);
    return newSolicitud;
  }

  async asignarTecnico(solicitudId: number, tecnicoId: number): Promise<Solicitud> {
    const startTime = performance.now();
    const endpoint = `/solicitudes/${solicitudId}/asignar`;
    const payload = { tecnicoId };

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.post<Solicitud>(`${this.baseUrl}${endpoint}`, payload, { headers: this.getAuthHeaders() })
        );
        this.updateLocalSolicitud(res);
        this.logApiCall('POST', endpoint, 200, Math.round(performance.now() - startTime), payload, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('POST', endpoint, err.status || 400, Math.round(performance.now() - startTime), payload, err.error, false);
        throw err;
      }
    }

    const tec = this.tecnicos().find(t => t.id === tecnicoId);
    if (!tec) throw new Error('Técnico no encontrado');

    this.solicitudes.update(list =>
      list.map(s => {
        if (s.id === solicitudId) {
          return {
            ...s,
            tecnicoId: tec.id,
            tecnicoNombre: `${tec.nombre} ${tec.apellido}`,
            estado: 'ASIGNADA',
            fechaActualizacion: new Date().toISOString()
          };
        }
        return s;
      })
    );

    const updated = this.solicitudes().find(s => s.id === solicitudId)!;
    this.logApiCall('POST', endpoint, 200, Math.round(performance.now() - startTime), payload, updated, true);
    return updated;
  }

  async asignarAuto(solicitudId: number): Promise<{ solicitud: Solicitud; tecnicoAsignado: string }> {
    const startTime = performance.now();
    const endpoint = `/solicitudes/${solicitudId}/asignar-auto`;

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.post<any>(`${this.baseUrl}${endpoint}`, {}, { headers: this.getAuthHeaders() })
        );
        this.updateLocalSolicitud(res);
        this.logApiCall('POST', endpoint, 200, Math.round(performance.now() - startTime), {}, res, false);
        return { solicitud: res, tecnicoAsignado: res.tecnicoNombre || 'Asignado' };
      } catch (err: any) {
        this.logApiCall('POST', endpoint, err.status || 404, Math.round(performance.now() - startTime), {}, err.error, false);
        throw err;
      }
    }

    // Auto-assignment algorithm based on distrito and highest calificación
    const sol = this.solicitudes().find(s => s.id === solicitudId);
    if (!sol) throw new Error('Solicitud no encontrada');

    // Find available technicians matching specialty
    let candidates = this.tecnicos().filter(t => t.estado === 'DISPONIBLE' && t.activo);
    // Prefer matching district
    const sameDistrict = candidates.find(t => t.distrito.toLowerCase() === sol.distrito.toLowerCase());
    const chosen = sameDistrict || candidates.sort((a, b) => b.calificacion - a.calificacion)[0];

    if (!chosen) {
      this.logApiCall('POST', endpoint, 404, Math.round(performance.now() - startTime), {}, { error: 'No hay técnicos disponibles con esa especialidad en la zona.' }, true);
      throw new Error('No hay técnicos disponibles para asignación automática.');
    }

    this.solicitudes.update(list =>
      list.map(s => {
        if (s.id === solicitudId) {
          return {
            ...s,
            tecnicoId: chosen.id,
            tecnicoNombre: `${chosen.nombre} ${chosen.apellido}`,
            estado: 'ASIGNADA',
            fechaActualizacion: new Date().toISOString()
          };
        }
        return s;
      })
    );

    const updated = this.solicitudes().find(s => s.id === solicitudId)!;
    const responsePayload = {
      mensaje: 'Asignación automática inteligente completada por distrito y calificación.',
      solicitud: updated,
      tecnico: chosen.nombre + ' ' + chosen.apellido
    };

    this.logApiCall('POST', endpoint, 200, Math.round(performance.now() - startTime), {}, responsePayload, true);
    return { solicitud: updated, tecnicoAsignado: `${chosen.nombre} ${chosen.apellido}` };
  }

  async registrarDiagnostico(solicitudId: number, diagnostico: string): Promise<Solicitud> {
    const startTime = performance.now();
    const endpoint = `/solicitudes/${solicitudId}/diagnostico`;
    const payload = { diagnostico };

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.put<Solicitud>(`${this.baseUrl}${endpoint}`, payload, { headers: this.getAuthHeaders() })
        );
        this.updateLocalSolicitud(res);
        this.logApiCall('PUT', endpoint, 200, Math.round(performance.now() - startTime), payload, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('PUT', endpoint, err.status || 400, Math.round(performance.now() - startTime), payload, err.error, false);
        throw err;
      }
    }

    this.solicitudes.update(list =>
      list.map(s => {
        if (s.id === solicitudId) {
          return {
            ...s,
            diagnostico,
            estado: 'EN_PROCESO',
            fechaActualizacion: new Date().toISOString()
          };
        }
        return s;
      })
    );

    const updated = this.solicitudes().find(s => s.id === solicitudId)!;
    this.logApiCall('PUT', endpoint, 200, Math.round(performance.now() - startTime), payload, updated, true);
    return updated;
  }

  async completarSolicitud(solicitudId: number): Promise<Solicitud> {
    const startTime = performance.now();
    const endpoint = `/solicitudes/${solicitudId}/completar`;

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.put<Solicitud>(`${this.baseUrl}${endpoint}`, {}, { headers: this.getAuthHeaders() })
        );
        this.updateLocalSolicitud(res);
        this.logApiCall('PUT', endpoint, 200, Math.round(performance.now() - startTime), {}, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('PUT', endpoint, err.status || 400, Math.round(performance.now() - startTime), {}, err.error, false);
        throw err;
      }
    }

    this.solicitudes.update(list =>
      list.map(s => {
        if (s.id === solicitudId) {
          return {
            ...s,
            estado: 'COMPLETADA',
            fechaActualizacion: new Date().toISOString()
          };
        }
        return s;
      })
    );

    const updated = this.solicitudes().find(s => s.id === solicitudId)!;
    this.logApiCall('PUT', endpoint, 200, Math.round(performance.now() - startTime), {}, updated, true);
    return updated;
  }

  async cancelarSolicitud(solicitudId: number): Promise<void> {
    const startTime = performance.now();
    const endpoint = `/solicitudes/${solicitudId}`;

    if (this.auth.apiMode() === 'live') {
      try {
        await firstValueFrom(
          this.http.delete(`${this.baseUrl}${endpoint}`, { headers: this.getAuthHeaders() })
        );
        this.solicitudes.update(list => list.map(s => s.id === solicitudId ? { ...s, estado: 'CANCELADA' } : s));
        this.logApiCall('DELETE', endpoint, 204, Math.round(performance.now() - startTime), null, null, false);
        return;
      } catch (err: any) {
        this.logApiCall('DELETE', endpoint, err.status || 400, Math.round(performance.now() - startTime), null, err.error, false);
        throw err;
      }
    }

    this.solicitudes.update(list =>
      list.map(s => s.id === solicitudId ? { ...s, estado: 'CANCELADA' } : s)
    );
    this.logApiCall('DELETE', endpoint, 204, Math.round(performance.now() - startTime), null, { mensaje: 'Solicitud cancelada (Baja lógica).' }, true);
  }

  // ==========================================
  // TECNICOS ENDPOINTS (/api/tecnicos)
  // ==========================================
  async getTecnicos(soloDisponibles = false, minCalificacion?: number): Promise<Tecnico[]> {
    const startTime = performance.now();
    let endpoint = '/tecnicos';
    if (soloDisponibles) endpoint = '/tecnicos/disponibles';
    if (minCalificacion) endpoint = `/tecnicos/calificacion-minima?min=${minCalificacion}`;

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.get<Tecnico[]>(`${this.baseUrl}${endpoint}`, { headers: this.getAuthHeaders() })
        );
        this.tecnicos.set(res);
        this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('GET', endpoint, err.status || 500, Math.round(performance.now() - startTime), null, err.error, false);
      }
    }

    let result = this.tecnicos().filter(t => t.estado !== 'INACTIVO');
    if (soloDisponibles) result = result.filter(t => t.estado === 'DISPONIBLE');
    if (minCalificacion) result = result.filter(t => t.calificacion >= minCalificacion);

    this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, result, true);
    return result;
  }

  async getTecnicosPendientes(): Promise<Tecnico[]> {
    const startTime = performance.now();
    const endpoint = '/tecnicos/pendientes';

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.get<Tecnico[]>(`${this.baseUrl}${endpoint}`, { headers: this.getAuthHeaders() })
        );
        this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('GET', endpoint, err.status || 403, Math.round(performance.now() - startTime), null, err.error, false);
      }
    }

    const pending = this.tecnicos().filter(t => t.estado === 'PENDIENTE');
    this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, pending, true);
    return pending;
  }

  async aprobarTecnico(tecnicoId: number): Promise<void> {
    const startTime = performance.now();
    const endpoint = `/tecnicos/${tecnicoId}/aprobar`;

    if (this.auth.apiMode() === 'live') {
      try {
        await firstValueFrom(
          this.http.patch(`${this.baseUrl}${endpoint}`, {}, { headers: this.getAuthHeaders() })
        );
        this.tecnicos.update(list => list.map(t => t.id === tecnicoId ? { ...t, estado: 'DISPONIBLE', activo: true } : t));
        this.logApiCall('PATCH', endpoint, 200, Math.round(performance.now() - startTime), {}, { mensaje: 'Técnico aprobado con éxito' }, false);
        return;
      } catch (err: any) {
        this.logApiCall('PATCH', endpoint, err.status || 403, Math.round(performance.now() - startTime), {}, err.error, false);
        throw err;
      }
    }

    this.tecnicos.update(list =>
      list.map(t => t.id === tecnicoId ? { ...t, estado: 'DISPONIBLE', activo: true } : t)
    );
    this.logApiCall('PATCH', endpoint, 200, Math.round(performance.now() - startTime), {}, { mensaje: 'Técnico aprobado y habilitado como DISPONIBLE.' }, true);
  }

  async rechazarTecnico(tecnicoId: number): Promise<void> {
    const startTime = performance.now();
    const endpoint = `/tecnicos/${tecnicoId}/rechazar`;

    if (this.auth.apiMode() === 'live') {
      try {
        await firstValueFrom(
          this.http.patch(`${this.baseUrl}${endpoint}`, {}, { headers: this.getAuthHeaders() })
        );
        this.tecnicos.update(list => list.map(t => t.id === tecnicoId ? { ...t, estado: 'INACTIVO', activo: false } : t));
        this.logApiCall('PATCH', endpoint, 200, Math.round(performance.now() - startTime), {}, { mensaje: 'Técnico rechazado' }, false);
        return;
      } catch (err: any) {
        this.logApiCall('PATCH', endpoint, err.status || 403, Math.round(performance.now() - startTime), {}, err.error, false);
        throw err;
      }
    }

    this.tecnicos.update(list =>
      list.map(t => t.id === tecnicoId ? { ...t, estado: 'INACTIVO', activo: false } : t)
    );
    this.logApiCall('PATCH', endpoint, 200, Math.round(performance.now() - startTime), {}, { mensaje: 'Técnico rechazado e inactivado.' }, true);
  }

  // ==========================================
  // CLIENTES ENDPOINTS (/api/clientes)
  // ==========================================
  async getClientes(): Promise<Cliente[]> {
    const startTime = performance.now();
    const endpoint = '/clientes';

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.get<Cliente[]>(`${this.baseUrl}${endpoint}`, { headers: this.getAuthHeaders() })
        );
        this.clientes.set(res);
        this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('GET', endpoint, err.status || 500, Math.round(performance.now() - startTime), null, err.error, false);
      }
    }

    const res = this.clientes();
    this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, true);
    return res;
  }

  async reactivarCliente(clienteId: number): Promise<void> {
    const startTime = performance.now();
    const endpoint = `/clientes/${clienteId}/reactivar`;

    if (this.auth.apiMode() === 'live') {
      try {
        await firstValueFrom(
          this.http.patch(`${this.baseUrl}${endpoint}`, {}, { headers: this.getAuthHeaders() })
        );
        this.clientes.update(list => list.map(c => c.id === clienteId ? { ...c, activo: true } : c));
        this.logApiCall('PATCH', endpoint, 200, Math.round(performance.now() - startTime), {}, null, false);
        return;
      } catch (err: any) {
        this.logApiCall('PATCH', endpoint, err.status || 400, Math.round(performance.now() - startTime), {}, err.error, false);
        throw err;
      }
    }

    this.clientes.update(list =>
      list.map(c => c.id === clienteId ? { ...c, activo: true } : c)
    );
    this.logApiCall('PATCH', endpoint, 200, Math.round(performance.now() - startTime), {}, { mensaje: 'Cliente y usuario reactivados (activo = true).' }, true);
  }

  // ==========================================
  // ESPECIALIDADES ENDPOINTS (/api/especialidades)
  // ==========================================
  async getEspecialidades(): Promise<Especialidad[]> {
    const startTime = performance.now();
    const endpoint = '/especialidades';

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.get<Especialidad[]>(`${this.baseUrl}${endpoint}`, { headers: this.getAuthHeaders() })
        );
        this.especialidades.set(res);
        this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('GET', endpoint, err.status || 500, Math.round(performance.now() - startTime), null, err.error, false);
      }
    }

    const res = this.especialidades();
    this.logApiCall('GET', endpoint, 200, Math.round(performance.now() - startTime), null, res, true);
    return res;
  }

  async createEspecialidad(data: { nombre: string; descripcion: string; tarifaBase?: number }): Promise<Especialidad> {
    const startTime = performance.now();
    const endpoint = '/especialidades';

    if (this.auth.apiMode() === 'live') {
      try {
        const res = await firstValueFrom(
          this.http.post<Especialidad>(`${this.baseUrl}${endpoint}`, data, { headers: this.getAuthHeaders() })
        );
        this.especialidades.update(prev => [...prev, res]);
        this.logApiCall('POST', endpoint, 201, Math.round(performance.now() - startTime), data, res, false);
        return res;
      } catch (err: any) {
        this.logApiCall('POST', endpoint, err.status || 400, Math.round(performance.now() - startTime), data, err.error, false);
        throw err;
      }
    }

    const newEsp: Especialidad = {
      id: Math.floor(Math.random() * 900) + 10,
      nombre: data.nombre,
      descripcion: data.descripcion,
      tarifaBase: data.tarifaBase || 60,
      tecnicosCount: 0
    };

    this.especialidades.update(prev => [...prev, newEsp]);
    this.logApiCall('POST', endpoint, 201, Math.round(performance.now() - startTime), data, newEsp, true);
    return newEsp;
  }

  // ==========================================
  // CUSTOM ENDPOINT TESTER EXECUTOR
  // ==========================================
  async executeCustomRequest(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
    endpoint: string,
    body?: any
  ): Promise<any> {
    const startTime = performance.now();

    // Clean endpoint
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

    if (this.auth.apiMode() === 'live') {
      try {
        let reqObservable;
        const options = { headers: this.getAuthHeaders(), observe: 'response' as const };

        switch (method) {
          case 'GET': reqObservable = this.http.get(`${this.baseUrl}${cleanEndpoint}`, options); break;
          case 'POST': reqObservable = this.http.post(`${this.baseUrl}${cleanEndpoint}`, body || {}, options); break;
          case 'PUT': reqObservable = this.http.put(`${this.baseUrl}${cleanEndpoint}`, body || {}, options); break;
          case 'PATCH': reqObservable = this.http.patch(`${this.baseUrl}${cleanEndpoint}`, body || {}, options); break;
          case 'DELETE': reqObservable = this.http.delete(`${this.baseUrl}${cleanEndpoint}`, options); break;
        }

        const res: any = await firstValueFrom(reqObservable);
        this.logApiCall(method, cleanEndpoint, res.status, Math.round(performance.now() - startTime), body, res.body, false);
        return { status: res.status, data: res.body };
      } catch (err: any) {
        const status = err.status || 500;
        const bodyRes = err.error || { message: err.message };
        this.logApiCall(method, cleanEndpoint, status, Math.round(performance.now() - startTime), body, bodyRes, false);
        return { status, data: bodyRes, isError: true };
      }
    }

    // Simulated handler for testing any endpoint dynamically
    await new Promise(r => setTimeout(r, 120)); // Small realistic latency

    let mockResponse: any = { message: `Simulated response for ${method} ${cleanEndpoint}` };
    let status = 200;

    if (cleanEndpoint.includes('/auth/me')) {
      mockResponse = this.auth.currentUser();
    } else if (cleanEndpoint.startsWith('/solicitudes/mis-solicitudes')) {
      mockResponse = await this.getMisSolicitudes();
    } else if (cleanEndpoint.startsWith('/solicitudes')) {
      mockResponse = this.solicitudes();
    } else if (cleanEndpoint.startsWith('/tecnicos/pendientes')) {
      mockResponse = this.tecnicos().filter(t => t.estado === 'PENDIENTE');
    } else if (cleanEndpoint.startsWith('/tecnicos')) {
      mockResponse = this.tecnicos();
    } else if (cleanEndpoint.startsWith('/clientes')) {
      mockResponse = this.clientes();
    } else if (cleanEndpoint.startsWith('/especialidades')) {
      mockResponse = this.especialidades();
    }

    this.logApiCall(method, cleanEndpoint, status, Math.round(performance.now() - startTime), body, mockResponse, true);
    return { status, data: mockResponse };
  }

  private updateLocalSolicitud(updated: Solicitud): void {
    this.solicitudes.update(list => list.map(s => s.id === updated.id ? updated : s));
  }
}
