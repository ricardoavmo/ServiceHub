import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface BackendAuthResponse {
  token: string | null;
  type: string;
  username: string;
  rol: string;
  clienteId?: number;
  tecnicoId?: number;
  nombre?: string;
  mensaje?: string;
}

export interface BackendTecnicoDTO {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono?: string;
  email?: string;
  especialidadId: number;
  especialidadNombre?: string;
  estado: string;
  distrito: string;
  calificacion?: number;
  serviciosCompletados?: number;
  avatarUrl?: string;
  bio?: string;
  aniosExperiencia?: number;
  tarifaBase?: number;
  horario?: string;
  coverageDistricts?: string[];
  especialidadesAdicionales?: string[];
  coordX?: number;
  coordY?: number;
  verificadoPorHub?: boolean;
  porcentajeRecomendacion?: number;
  availableNow?: boolean;
  approvalStatus?: string;
  approvalNote?: string;
  accountStatus?: string;
  dniUrl?: string;
  dniVerified?: boolean;
  policeRecordUrl?: string;
  policeRecordVerified?: boolean;
  specialtyCertUrl?: string;
  specialtyCertVerified?: boolean;
  selfieUrl?: string;
  joinedAt?: string;
}

export interface BackendSolicitudResponse {
  id: number;
  titulo: string;
  descripcion: string;
  direccionServicio: string;
  distrito: string;
  prioridad: string;
  estado: string;
  fechaSolicitud: string;
  fechaAsignacion?: string;
  fechaCompletada?: string;
  clienteId: number;
  clienteNombre: string;
  clienteTelefono?: string;
  especialidadRequeridaId: number;
  especialidadNombre: string;
  tecnicoAsignadoId?: number;
  tecnicoNombre?: string;
  tecnicoTelefono?: string;
  diagnostico?: string;
  fotoUrl?: string;
  codigo?: string;
  fechaProgramada?: string;
  horaProgramada?: string;
  presupuestoPropuesto?: number;
  montoAcordado?: number;
  ajusteExtraMonto?: number;
  ajusteExtraAprobado?: boolean;
  ajusteExtraMotivo?: string;
  tasaComision?: number;
  codigoVerificacion?: string;
  notasEjecucion?: string;
  coordClienteX?: number;
  coordClienteY?: number;
  coordProX?: number;
  coordProY?: number;
  progresoRuta?: number;
  etaMinutos?: number;
  metodoPago?: string;
  fechaPago?: string;
  numeroRecibo?: string;
}

export interface BackendWalletTx {
  id: number;
  type: 'ingreso' | 'comision' | 'retiro';
  description: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  date: string;
  status: 'completado' | 'pendiente';
}

export interface BackendWalletResponse {
  balance: number;
  transactions: BackendWalletTx[];
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  login(username: string, password: string): Observable<BackendAuthResponse> {
    return this.http.post<BackendAuthResponse>(`${this.base}/auth/login`, { username, password });
  }

  register(payload: Record<string, unknown>): Observable<BackendAuthResponse> {
    return this.http.post<BackendAuthResponse>(`${this.base}/auth/register`, payload);
  }

  me(): Observable<BackendAuthResponse> {
    return this.http.get<BackendAuthResponse>(`${this.base}/auth/me`);
  }

  getAvailablePros(): Observable<BackendTecnicoDTO[]> {
    return this.http.get<BackendTecnicoDTO[]>(`${this.base}/tecnicos/disponibles`);
  }

  getSpecialties(): Observable<{ id: number; nombre: string; descripcion?: string }[]> {
    return this.http.get<{ id: number; nombre: string; descripcion?: string }[]>(`${this.base}/especialidades`);
  }

  getDistricts(): Observable<{ id: number; nombre: string; zona?: string }[]> {
    return this.http.get<{ id: number; nombre: string; zona?: string }[]>(`${this.base}/distritos`);
  }

  getPendingPros(): Observable<BackendTecnicoDTO[]> {
    return this.http.get<BackendTecnicoDTO[]>(`${this.base}/tecnicos/pendientes`);
  }

  toggleProAvailability(id: number): Observable<BackendTecnicoDTO> {
    return this.http.patch<BackendTecnicoDTO>(`${this.base}/tecnicos/${id}/disponibilidad`, {});
  }

  updateProProfile(id: number, dto: Partial<BackendTecnicoDTO>): Observable<BackendTecnicoDTO> {
    return this.http.put<BackendTecnicoDTO>(`${this.base}/tecnicos/${id}`, dto);
  }

  getMyContracts(): Observable<BackendSolicitudResponse[]> {
    return this.http.get<BackendSolicitudResponse[]>(`${this.base}/solicitudes/mis-solicitudes`);
  }

  createContract(payload: Record<string, unknown>): Observable<BackendSolicitudResponse> {
    return this.http.post<BackendSolicitudResponse>(`${this.base}/solicitudes`, payload);
  }

  sendCounterOffer(id: number, payload: { byRole: string; byName: string; amount: number; comment: string }): Observable<BackendSolicitudResponse> {
    return this.http.post<BackendSolicitudResponse>(`${this.base}/contratos/${id}/contraoferta`, payload);
  }

  acceptOffer(id: number, actor: string, montoAcordado?: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/aceptar`, { actor, montoAcordado });
  }

  startRoute(id: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/iniciar-ruta`, {});
  }

  updateLocation(id: number, progresoRuta: number, etaMinutos: number, coordProX: number, coordProY: number): Observable<BackendSolicitudResponse> {
    return this.http.patch<BackendSolicitudResponse>(`${this.base}/contratos/${id}/ubicacion`, {
      progresoRuta,
      etaMinutos,
      coordProX,
      coordProY,
    });
  }

  startExecution(id: number, codigoVerificacion?: string): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/iniciar-ejecucion`, { codigoVerificacion });
  }

  completeWork(id: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/solicitudes/${id}/completar`, {});
  }

  payContract(id: number, paymentMethod: string): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/pagar`, { paymentMethod });
  }

  reviewFromClient(id: number, payload: { rating: number; comment: string; tags: string[]; recommended: boolean }): Observable<BackendSolicitudResponse> {
    return this.http.post<BackendSolicitudResponse>(`${this.base}/contratos/${id}/resena-cliente`, payload);
  }

  cancelContract(id: number, reason?: string): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/solicitudes/${id}/cancelar`, {
      reason: reason ?? '',
    });
  }

  sendChatMessage(id: number, payload: { senderRole: string; senderName: string; text: string }): Observable<unknown> {
    return this.http.post(`${this.base}/contratos/${id}/chat`, payload);
  }

  getChatMessages(id: number): Observable<unknown[]> {
    return this.http.get<unknown[]>(`${this.base}/contratos/${id}/chat`);
  }

  getWallet(): Observable<BackendWalletResponse> {
    return this.http.get<BackendWalletResponse>(`${this.base}/billetera/mis-movimientos`);
  }

  withdrawWallet(amount: number, accountAlias: string): Observable<BackendWalletTx> {
    return this.http.post<BackendWalletTx>(`${this.base}/billetera/retirar`, { amount, accountAlias });
  }

  getNotifications(role: string): Observable<unknown[]> {
    return this.http.get<unknown[]>(`${this.base}/notificaciones?role=${role}`);
  }

  markNotificationsRead(role: string): Observable<void> {
    return this.http.patch<void>(`${this.base}/notificaciones/leer-todas?role=${role}`, {});
  }

  triggerSos(contractId: number): Observable<unknown> {
    return this.http.post(`${this.base}/contratos/${contractId}/sos`, {});
  }

  validatePro(id: number, decision: string, note: string): Observable<BackendTecnicoDTO> {
    return this.http.patch<BackendTecnicoDTO>(`${this.base}/admin/tecnicos/${id}/validar`, { decision, note });
  }

  getPublicConfig(): Observable<unknown> {
    return this.http.get(`${this.base}/config/public`);
  }
}
