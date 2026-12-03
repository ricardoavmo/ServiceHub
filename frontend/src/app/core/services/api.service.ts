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
  emailVerified?: boolean;
  phoneVerified?: boolean;
  preferredLanguage?: 'es' | 'en' | string;
}

export interface BackendTecnicoDTO {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  username?: string;
  especialidadId: number;
  especialidadNombre?: string;
  estado: string;
  distrito: string;
  ciudad?: string;
  calificacion?: number;
  serviciosCompletados?: number;
  avatarUrl?: string;
  bio?: string;
  aniosExperiencia?: number;
  tarifaBase?: number;
  horario?: string;
  coverageDistricts?: string[];
  especialidadesAdicionales?: string[];
  latitud?: number;
  longitud?: number;
  verificadoPorHub?: boolean;
  porcentajeRecomendacion?: number;
  availableNow?: boolean;
  approvalStatus?: string;
  approvalNote?: string;
  accountStatus?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  dniUrl?: string;
  dniVerified?: boolean;
  dniBackUrl?: string;
  dniBackVerified?: boolean;
  policeRecordUrl?: string;
  policeRecordVerified?: boolean;
  specialtyCertUrl?: string;
  specialtyCertVerified?: boolean;
  selfieUrl?: string;
  selfieVerified?: boolean;
  identityProvider?: string;
  identityStatus?: string;
  identityVerifiedName?: string;
  identityCheckedAt?: string;
  resubmittedAt?: string;
  resubmissionCount?: number;
  joinedAt?: string;
}

export interface BackendSolicitudResponse {
  id: number;
  titulo: string;
  descripcion: string;
  direccionServicio: string;
  latitudServicio?: number;
  longitudServicio?: number;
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
  tecnicoAvatarUrl?: string;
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
  clienteLat?: number;
  clienteLng?: number;
  proLat?: number;
  proLng?: number;
  progresoRuta?: number;
  etaMinutos?: number;
  metodoPago?: string;
  fechaPago?: string;
  numeroRecibo?: string;
  estadoPago?: string;
  proveedorPago?: string;
  montoRetenido?: number;
  montoReembolsado?: number;
  fechaLiberacion?: string;
}

export interface BackendWalletTx {
  id: number;
  type: 'ingreso' | 'comision' | 'retiro' | 'retiro_pendiente' | 'reverso_retiro';
  description: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  date: string;
  status: 'completado' | 'pendiente' | 'rechazado';
}

export interface BackendBankAccount {
  id: number;
  banco: string;
  tipoCuenta: string;
  ultimosCuatro: string;
  cuentaEnmascarada: string;
  titular: string;
  documentoTitular: string;
  activa: boolean;
}

export interface BackendWithdrawalRequest {
  id: number;
  tecnicoId: number;
  tecnicoNombre: string;
  tecnicoDni: string;
  monto: number;
  estado: 'PENDIENTE' | 'APROBADO' | 'PAGADO' | 'RECHAZADO';
  notaAdmin?: string | null;
  numeroOperacion?: string | null;
  fechaSolicitud: string;
  fechaResolucion?: string | null;
  cuentaId?: number;
  banco?: string;
  tipoCuenta?: string;
  cuentaEnmascarada?: string;
  titular?: string;
}

export interface BackendWalletResponse {
  balance: number;
  disponible?: number;
  retenido?: number;
  enRetiro?: number;
  minWithdrawalAmount?: number;
  transactions: BackendWalletTx[];
  bankAccounts?: BackendBankAccount[];
  withdrawals?: BackendWithdrawalRequest[];
}

export interface BackendClienteDTO {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono?: string;
  email: string;
  activo?: boolean;
  direccion?: string;
  distrito?: string;
  ciudad?: string;
  avatarUrl?: string;
  username?: string;
  calificacion?: number;
  reviewCount?: number;
  latitud?: number;
  longitud?: number;
  accountStatus?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  joinedAt?: string;
}

export interface BackendPortfolioWork {
  id: number;
  title: string;
  description: string;
  imageUrl?: string;
  completedDate?: string;
  distrito?: { id?: number; nombre?: string } | null;
}

export interface BackendNegotiationOffer {
  id: number;
  byRole: 'cliente' | 'profesional';
  byName: string;
  amount: number;
  comment: string;
  estado?: 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'REEMPLAZADA' | 'EXPIRADA';
  ronda?: number;
  createdAt?: string;
  expiresAt?: string | null;
  respondedAt?: string | null;
  respondedByRol?: string | null;
  remainingSeconds?: number | null;
}

export interface BackendNegotiationState {
  solicitudId: number;
  estadoContrato: string;
  ofertaVigente: BackendNegotiationOffer | null;
  turnoDe: 'cliente' | 'profesional' | 'cualquiera' | 'ninguno';
  maxContraofertasPorParte: number;
  vigenciaOfertaMinutos: number;
  minPresupuesto: number;
  maxPresupuesto: number;
  commissionPercent: number;
  rondasUsadasCliente: number;
  rondasRestantesCliente: number;
  rondasUsadasProfesional: number;
  rondasRestantesProfesional: number;
  historial: BackendNegotiationOffer[];
}

export interface BackendContractDetail {
  contrato: BackendSolicitudResponse;
  ofertas: BackendNegotiationOffer[];
  negociacion?: BackendNegotiationState;
  checklist: { id: number; label: string; done: boolean }[];
  materiales: { id: number; name: string; cost: number }[];
  evidencias?: { id: number; tipo: string; url: string; fechaSubida?: string }[];
  timeline: {
    id: number;
    status: string;
    label: string;
    actor: string;
    timestamp?: string;
    note?: string;
  }[];
  resenas: {
    id: number;
    authorName: string;
    authorRole: 'cliente' | 'profesional';
    rating: number;
    comment: string;
    tags?: string;
    recommended?: boolean;
    createdAt?: string;
  }[];
}

export interface BackendNotification {
  id: number;
  targetRole: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt?: string;
  solicitud?: { id?: number } | null;
}

export interface BackendChatMessage {
  id: number;
  senderRole: string;
  senderName: string;
  text: string;
  timestamp?: string;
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

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.base}/auth/forgot-password`, { email });
  }

  resetPassword(token: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.base}/auth/reset-password`, {
      token,
      newPassword,
    });
  }

  uploadVerificationDocument(file: File): Observable<{ url: string; objectKey?: string; fileName: string }> {
    const formData = new FormData();
    formData.append('archivo', file);
    return this.http.post<{ url: string; objectKey?: string; fileName: string }>(`${this.base}/auth/documentos`, formData);
  }

  uploadPublicFile(
    file: File,
    categoria = 'portafolio',
  ): Observable<{ objectKey: string; thumbnailKey?: string; url: string; thumbnailUrl?: string }> {
    const formData = new FormData();
    formData.append('archivo', file);
    formData.append('categoria', categoria);
    return this.http.post<{ objectKey: string; thumbnailKey?: string; url: string; thumbnailUrl?: string }>(
      `${this.base}/archivos/publicos`,
      formData,
    );
  }

  uploadPrivateFile(
    file: File,
    categoria = 'evidencias',
    permitirPdf = true,
  ): Observable<{ objectKey: string; thumbnailKey?: string; url: string; expiresInSeconds?: number }> {
    const formData = new FormData();
    formData.append('archivo', file);
    formData.append('categoria', categoria);
    formData.append('permitirPdf', String(permitirPdf));
    return this.http.post<{ objectKey: string; thumbnailKey?: string; url: string; expiresInSeconds?: number }>(
      `${this.base}/archivos/privados`,
      formData,
    );
  }

  getPresignedFileUrl(objectKey: string, ttlMinutes = 10): Observable<{ objectKey: string; url: string; expiresInSeconds: number }> {
    return this.http.get<{ objectKey: string; url: string; expiresInSeconds: number }>(
      `${this.base}/archivos/presign?key=${encodeURIComponent(objectKey)}&ttlMinutes=${ttlMinutes}`,
    );
  }

  me(): Observable<BackendAuthResponse> {
    return this.http.get<BackendAuthResponse>(`${this.base}/auth/me`);
  }

  updatePreferredLanguage(preferredLanguage: 'es' | 'en'): Observable<{ preferredLanguage: string }> {
    return this.http.patch<{ preferredLanguage: string }>(`${this.base}/auth/idioma`, { preferredLanguage });
  }

  getAvailablePros(): Observable<BackendTecnicoDTO[]> {
    return this.http.get<BackendTecnicoDTO[]>(`${this.base}/tecnicos/disponibles`);
  }

  getProById(id: number): Observable<BackendTecnicoDTO> {
    return this.http.get<BackendTecnicoDTO>(`${this.base}/tecnicos/${id}`);
  }

  getMyProProfile(): Observable<BackendTecnicoDTO> {
    return this.http.get<BackendTecnicoDTO>(`${this.base}/tecnicos/mi-perfil`);
  }

  getSpecialties(): Observable<{ id: number; nombre: string; descripcion?: string }[]> {
    return this.http.get<{ id: number; nombre: string; descripcion?: string }[]>(`${this.base}/especialidades`);
  }

  createSpecialty(payload: { nombre: string; descripcion?: string }): Observable<{ id: number; nombre: string; descripcion?: string }> {
    return this.http.post<{ id: number; nombre: string; descripcion?: string }>(`${this.base}/especialidades`, payload);
  }

  updateSpecialty(id: number, payload: { nombre: string; descripcion?: string }): Observable<{ id: number; nombre: string; descripcion?: string }> {
    return this.http.put<{ id: number; nombre: string; descripcion?: string }>(`${this.base}/especialidades/${id}`, payload);
  }

  deleteSpecialty(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/especialidades/${id}`);
  }

  getDistricts(): Observable<{ id: number; nombre: string; zona?: string }[]> {
    return this.http.get<{ id: number; nombre: string; zona?: string }[]>(`${this.base}/distritos`);
  }

  createDistrict(payload: { nombre: string; zona: string }): Observable<{ id: number; nombre: string; zona?: string }> {
    return this.http.post<{ id: number; nombre: string; zona?: string }>(`${this.base}/distritos`, payload);
  }

  deleteDistrict(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/distritos/${id}`);
  }

  deleteCity(ciudad: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/distritos/ciudad/${encodeURIComponent(ciudad)}`);
  }

  getAllPros(incluirInactivos = true): Observable<BackendTecnicoDTO[]> {
    return this.http.get<BackendTecnicoDTO[]>(`${this.base}/tecnicos?incluirInactivos=${incluirInactivos}`);
  }

  createPro(dto: Record<string, unknown>): Observable<BackendTecnicoDTO> {
    return this.http.post<BackendTecnicoDTO>(`${this.base}/tecnicos`, dto);
  }

  deletePro(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/tecnicos/${id}`);
  }

  reactivatePro(id: number): Observable<BackendTecnicoDTO> {
    return this.http.patch<BackendTecnicoDTO>(`${this.base}/tecnicos/${id}/reactivar`, {});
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

  getAllClients(incluirInactivos = true): Observable<BackendClienteDTO[]> {
    return this.http.get<BackendClienteDTO[]>(`${this.base}/clientes?incluirInactivos=${incluirInactivos}`);
  }

  getClientById(id: number): Observable<BackendClienteDTO> {
    return this.http.get<BackendClienteDTO>(`${this.base}/clientes/${id}`);
  }

  createClient(dto: Record<string, unknown>): Observable<BackendClienteDTO> {
    return this.http.post<BackendClienteDTO>(`${this.base}/clientes`, dto);
  }

  updateClient(id: number, dto: Record<string, unknown>): Observable<BackendClienteDTO> {
    return this.http.put<BackendClienteDTO>(`${this.base}/clientes/${id}`, dto);
  }

  deleteClient(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/clientes/${id}`);
  }

  reactivateClient(id: number): Observable<BackendClienteDTO> {
    return this.http.patch<BackendClienteDTO>(`${this.base}/clientes/${id}/reactivar`, {});
  }

  getFavorites(): Observable<number[]> {
    return this.http.get<number[]>(`${this.base}/clientes/favoritos`);
  }

  addFavorite(tecnicoId: number): Observable<number[]> {
    return this.http.post<number[]>(`${this.base}/clientes/favoritos/${tecnicoId}`, {});
  }

  removeFavorite(tecnicoId: number): Observable<number[]> {
    return this.http.delete<number[]>(`${this.base}/clientes/favoritos/${tecnicoId}`);
  }

  getProPortfolio(tecnicoId: number): Observable<BackendPortfolioWork[]> {
    return this.http.get<BackendPortfolioWork[]>(`${this.base}/tecnicos/${tecnicoId}/portafolio`);
  }

  getProReviews(tecnicoId: number): Observable<{
    id: number;
    authorName: string;
    authorRole: string;
    rating: number;
    comment: string;
    tags?: string;
    recommended: boolean;
    createdAt?: string;
  }[]> {
    return this.http.get<{
      id: number;
      authorName: string;
      authorRole: string;
      rating: number;
      comment: string;
      tags?: string;
      recommended: boolean;
      createdAt?: string;
    }[]>(`${this.base}/tecnicos/${tecnicoId}/resenas`);
  }

  addProPortfolio(
    tecnicoId: number,
    payload: { title: string; description: string; district: string; imageUrl?: string },
  ): Observable<BackendPortfolioWork> {
    return this.http.post<BackendPortfolioWork>(`${this.base}/tecnicos/${tecnicoId}/portafolio`, payload);
  }

  updateProPortfolio(
    tecnicoId: number,
    workId: number,
    payload: { title: string; description: string; district: string; imageUrl?: string },
  ): Observable<BackendPortfolioWork> {
    return this.http.put<BackendPortfolioWork>(
      `${this.base}/tecnicos/${tecnicoId}/portafolio/${workId}`,
      payload,
    );
  }

  deleteProPortfolio(tecnicoId: number, workId: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/tecnicos/${tecnicoId}/portafolio/${workId}`);
  }

  getMyContracts(): Observable<BackendSolicitudResponse[]> {
    return this.http.get<BackendSolicitudResponse[]>(`${this.base}/solicitudes/mis-solicitudes`);
  }

  getContractDetail(id: number): Observable<BackendContractDetail> {
    return this.http.get<BackendContractDetail>(`${this.base}/contratos/${id}/detalle`);
  }

  createContract(payload: Record<string, unknown>): Observable<BackendSolicitudResponse> {
    return this.http.post<BackendSolicitudResponse>(`${this.base}/solicitudes`, payload);
  }

  getContractNegotiation(id: number): Observable<BackendNegotiationState> {
    return this.http.get<BackendNegotiationState>(`${this.base}/contratos/${id}/negociacion`);
  }

  sendCounterOffer(id: number, payload: { amount: number; comment: string }): Observable<BackendSolicitudResponse> {
    return this.http.post<BackendSolicitudResponse>(`${this.base}/contratos/${id}/contraoferta`, payload);
  }

  acceptOffer(id: number, ofertaId: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/aceptar`, { ofertaId });
  }

  rejectNegotiation(id: number, motivo?: string): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/rechazar`, {
      motivo: motivo ?? '',
    });
  }

  startRoute(id: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/iniciar-ruta`, {});
  }

  updateLocation(id: number, lat: number, lng: number): Observable<BackendSolicitudResponse> {
    return this.http.patch<BackendSolicitudResponse>(`${this.base}/contratos/${id}/ubicacion`, {
      lat,
      lng,
    });
  }

  startExecution(id: number, codigoVerificacion?: string): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/iniciar-ejecucion`, { codigoVerificacion });
  }

  toggleChecklistItem(contractId: number, itemId: number): Observable<{ id: number; label: string; done: boolean }> {
    return this.http.patch<{ id: number; label: string; done: boolean }>(
      `${this.base}/contratos/${contractId}/checklist/${itemId}`,
      {},
    );
  }

  addMaterial(
    contractId: number,
    payload: { name: string; cost: number; reason?: string },
  ): Observable<{ id: number; name: string; cost: number }> {
    return this.http.post<{ id: number; name: string; cost: number }>(
      `${this.base}/contratos/${contractId}/materiales`,
      payload,
    );
  }

  deleteMaterial(contractId: number, materialId: number): Observable<BackendSolicitudResponse> {
    return this.http.delete<BackendSolicitudResponse>(
      `${this.base}/contratos/${contractId}/materiales/${materialId}`,
    );
  }

  addExecutionPhoto(
    contractId: number,
    payload: { tipo: 'ANTES' | 'DESPUES'; url: string },
  ): Observable<{ id: number; tipo: string; url: string; fechaSubida?: string }> {
    return this.http.post<{ id: number; tipo: string; url: string; fechaSubida?: string }>(
      `${this.base}/contratos/${contractId}/evidencias`,
      payload,
    );
  }

  saveExecutionDetail(
    contractId: number,
    payload: {
      diagnostico?: string;
      notasEjecucion?: string;
      ajusteExtraMonto?: number;
      ajusteExtraMotivo?: string;
    },
  ): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(
      `${this.base}/contratos/${contractId}/ejecucion-detalle`,
      payload,
    );
  }

  getMyClientProfile(): Observable<BackendClienteDTO> {
    return this.http.get<BackendClienteDTO>(`${this.base}/clientes/mi-perfil`);
  }

  updateMyProfile(payload: {
    username?: string;
    email?: string;
    telefono?: string;
    direccion?: string;
    ciudad?: string;
    distrito?: string;
    avatarUrl?: string;
    bio?: string;
    tarifaBase?: number;
    horario?: string;
    aniosExperiencia?: number;
    specialties?: string[];
    coverageDistricts?: string[];
  }): Observable<BackendAuthResponse> {
    return this.http.put<BackendAuthResponse>(`${this.base}/auth/mi-perfil`, payload);
  }

  approveExtraAdjustment(contractId: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(
      `${this.base}/contratos/${contractId}/ajuste-extra/aprobar`,
      {},
    );
  }

  completeWork(id: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/solicitudes/${id}/completar`, {});
  }

  payContract(
    id: number,
    payload: {
      paymentMethod: string;
      paymentToken?: string;
      idempotencyKey?: string;
      email?: string;
    },
  ): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/pagar`, payload);
  }

  confirmEscrowRelease(id: number): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/contratos/${id}/confirmar-liberacion`, {});
  }

  reviewFromClient(id: number, payload: { rating: number; comment: string; tags: string[]; recommended: boolean }): Observable<BackendSolicitudResponse> {
    return this.http.post<BackendSolicitudResponse>(`${this.base}/contratos/${id}/resena-cliente`, payload);
  }

  reviewFromPro(id: number, payload: { rating: number; comment: string }): Observable<unknown> {
    return this.http.post(`${this.base}/contratos/${id}/resena-tecnico`, payload);
  }

  cancelContract(id: number, reason?: string): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(`${this.base}/solicitudes/${id}/cancelar`, {
      reason: reason ?? '',
    });
  }

  getCancellationPreview(id: number): Observable<{
    solicitudId: number;
    window: string;
    penaltyPercent: number;
    baseAmount: number;
    paidAmount: number;
    penaltyAmount: number;
    refundAmount: number;
    technicianCompensation: number;
    minutesUntilScheduled?: number | null;
    explanation: string;
  }> {
    return this.http.get<{
      solicitudId: number;
      window: string;
      penaltyPercent: number;
      baseAmount: number;
      paidAmount: number;
      penaltyAmount: number;
      refundAmount: number;
      technicianCompensation: number;
      minutesUntilScheduled?: number | null;
      explanation: string;
    }>(`${this.base}/contratos/${id}/cancelacion-preview`);
  }

  cancelContractWithPolicy(id: number, motivo?: string): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/contratos/${id}/cancelar-con-politica`, {
      motivo: motivo ?? '',
    });
  }

  reportTechNoShow(id: number, motivo?: string): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/contratos/${id}/no-show/tecnico`, {
      motivo: motivo ?? '',
    });
  }

  reportClientNoShow(id: number, lat: number, lng: number, motivo?: string): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/contratos/${id}/no-show/cliente`, {
      lat,
      lng,
      motivo: motivo ?? '',
    });
  }

  updateAdminConfig(payload: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.base}/admin/config`, payload);
  }

  getDisputes(): Observable<Record<string, unknown>[]> {
    return this.http.get<Record<string, unknown>[]>(`${this.base}/disputas`);
  }

  getDisputeDetail(id: number): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.base}/disputas/${id}`);
  }

  openDispute(payload: {
    solicitudId: number;
    reason: string;
    statement: string;
    evidenceStorageKey?: string;
  }): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/disputas`, payload);
  }

  uploadDisputeEvidence(disputaId: number, texto: string, file?: File): Observable<Record<string, unknown>> {
    const fd = new FormData();
    if (texto) fd.append('texto', texto);
    if (file) fd.append('archivo', file);
    return this.http.post<Record<string, unknown>>(`${this.base}/disputas/${disputaId}/evidencias`, fd);
  }

  markDisputeInReview(disputaId: number, nota?: string): Observable<Record<string, unknown>> {
    return this.http.patch<Record<string, unknown>>(`${this.base}/disputas/${disputaId}/en-revision`, {
      nota: nota ?? '',
    });
  }

  sendDisputeMessage(disputaId: number, mensaje: string): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/disputas/${disputaId}/mensajes`, { mensaje });
  }

  resolveDisputeBackend(
    disputaId: number,
    payload: { resultado: 'FAVOR_CLIENTE' | 'FAVOR_TECNICO' | 'PARCIAL'; refundPercent?: number; nota?: string },
  ): Observable<Record<string, unknown>> {
    return this.http.patch<Record<string, unknown>>(`${this.base}/disputas/${disputaId}/resolver`, payload);
  }

  getAdminDisputeMetrics(): Observable<Record<string, unknown>[]> {
    return this.http.get<Record<string, unknown>[]>(`${this.base}/disputas/admin/metricas-tecnicos`);
  }

  sendChatMessage(id: number, payload: { senderRole: string; senderName: string; text: string }): Observable<BackendChatMessage> {
    return this.http.post<BackendChatMessage>(`${this.base}/contratos/${id}/chat`, payload);
  }

  getChatMessages(id: number): Observable<BackendChatMessage[]> {
    return this.http.get<BackendChatMessage[]>(`${this.base}/contratos/${id}/chat`);
  }

  getWallet(): Observable<BackendWalletResponse> {
    return this.http.get<BackendWalletResponse>(`${this.base}/billetera/mis-movimientos`);
  }

  registerBankAccount(payload: {
    banco: string;
    tipoCuenta: string;
    numeroCuenta: string;
    titular: string;
    documentoTitular: string;
  }): Observable<BackendBankAccount> {
    return this.http.post<BackendBankAccount>(`${this.base}/billetera/cuentas`, payload);
  }

  withdrawWallet(
    amount: number,
    accountAlias?: string,
    cuentaBancariaId?: number,
  ): Observable<BackendWithdrawalRequest> {
    return this.http.post<BackendWithdrawalRequest>(`${this.base}/billetera/retirar`, {
      amount,
      cuentaBancariaId: cuentaBancariaId ?? null,
      accountAlias: accountAlias ?? null,
    });
  }

  getAdminWithdrawals(estado?: string): Observable<BackendWithdrawalRequest[]> {
    const query = estado && estado !== 'TODOS' ? `?estado=${encodeURIComponent(estado)}` : '';
    return this.http.get<BackendWithdrawalRequest[]>(`${this.base}/admin/retiros${query}`);
  }

  approveWithdrawal(id: number, notaAdmin?: string): Observable<BackendWithdrawalRequest> {
    return this.http.patch<BackendWithdrawalRequest>(`${this.base}/admin/retiros/${id}/aprobar`, {
      notaAdmin: notaAdmin ?? '',
    });
  }

  rejectWithdrawal(id: number, notaAdmin?: string): Observable<BackendWithdrawalRequest> {
    return this.http.patch<BackendWithdrawalRequest>(`${this.base}/admin/retiros/${id}/rechazar`, {
      notaAdmin: notaAdmin ?? '',
    });
  }

  payWithdrawal(
    id: number,
    numeroOperacion: string,
    notaAdmin?: string,
  ): Observable<BackendWithdrawalRequest> {
    return this.http.patch<BackendWithdrawalRequest>(`${this.base}/admin/retiros/${id}/pagar`, {
      numeroOperacion,
      notaAdmin: notaAdmin ?? '',
    });
  }

  exportWithdrawalsCsv(estado?: string): Observable<Blob> {
    const query = estado && estado !== 'TODOS' ? `?estado=${encodeURIComponent(estado)}` : '';
    return this.http.get(`${this.base}/admin/retiros/export-csv${query}`, { responseType: 'blob' });
  }

  downloadServiceReceiptPdf(solicitudId: number): Observable<Blob> {
    return this.http.get(`${this.base}/comprobantes/solicitud/${solicitudId}/pdf`, { responseType: 'blob' });
  }

  downloadCommissionInvoicePdf(solicitudId: number): Observable<Blob> {
    return this.http.get(`${this.base}/comprobantes/comision/${solicitudId}/pdf`, { responseType: 'blob' });
  }

  downloadMonthlyBillingReportCsv(year: number, month: number): Observable<Blob> {
    return this.http.get(`${this.base}/comprobantes/admin/reporte-mensual?year=${year}&month=${month}`, {
      responseType: 'blob',
    });
  }

  getNotifications(role: string): Observable<BackendNotification[]> {
    return this.http.get<BackendNotification[]>(`${this.base}/notificaciones?role=${role}`);
  }

  markNotificationsRead(role: string): Observable<void> {
    return this.http.patch<void>(`${this.base}/notificaciones/leer-todas?role=${role}`, {});
  }

  getNotificationPreferences(): Observable<{
    preferencias: { canal: string; tipoEvento: string; habilitado: boolean }[];
    vapidPublicKey: string;
  }> {
    return this.http.get<{
      preferencias: { canal: string; tipoEvento: string; habilitado: boolean }[];
      vapidPublicKey: string;
    }>(`${this.base}/notificaciones/preferencias`);
  }

  updateNotificationPreferences(
    items: { canal: string; tipoEvento: string; habilitado: boolean }[],
  ): Observable<{ canal: string; tipoEvento: string; habilitado: boolean }[]> {
    return this.http.put<{ canal: string; tipoEvento: string; habilitado: boolean }[]>(
      `${this.base}/notificaciones/preferencias`,
      items,
    );
  }

  registerWebPushSubscription(payload: {
    endpoint: string;
    p256dh: string;
    authSecret: string;
  }): Observable<{ id: number; endpoint: string }> {
    return this.http.post<{ id: number; endpoint: string }>(
      `${this.base}/notificaciones/push-subscription`,
      payload,
    );
  }

  triggerSos(contractId: number): Observable<unknown> {
    return this.http.post(`${this.base}/contratos/${contractId}/sos`, {});
  }

  validatePro(id: number, decision: string, note: string): Observable<BackendTecnicoDTO> {
    return this.http.patch<BackendTecnicoDTO>(`${this.base}/admin/tecnicos/${id}/validar`, { decision, note });
  }

  verifyProIdentityAdmin(id: number): Observable<BackendTecnicoDTO> {
    return this.http.post<BackendTecnicoDTO>(`${this.base}/admin/tecnicos/${id}/verificar-identidad`, {});
  }

  getAdminValidationHistory(): Observable<{
    tecnicos: BackendTecnicoDTO[];
    eventos: {
      id: number;
      actor: string;
      action: string;
      target: string;
      timestamp: string;
    }[];
  }> {
    return this.http.get<{
      tecnicos: BackendTecnicoDTO[];
      eventos: {
        id: number;
        actor: string;
        action: string;
        target: string;
        timestamp: string;
      }[];
    }>(`${this.base}/admin/tecnicos/historial-validaciones`);
  }

  getPendingApplicationStatus(
    username: string,
    password: string,
  ): Observable<{
    tecnicoId: number;
    nombre: string;
    approvalStatus: string;
    approvalNote?: string | null;
    maskedEmail: string;
    maskedPhone: string;
    resubmissionCount: number;
    resubmittedAt?: string | null;
    identityStatus?: string | null;
    documents: {
      dniUrl?: string | null;
      dniBackUrl?: string | null;
      selfieUrl?: string | null;
      policeRecordUrl?: string | null;
      specialtyCertUrl?: string | null;
    };
  }> {
    return this.http.post<{
      tecnicoId: number;
      nombre: string;
      approvalStatus: string;
      approvalNote?: string | null;
      maskedEmail: string;
      maskedPhone: string;
      resubmissionCount: number;
      resubmittedAt?: string | null;
      identityStatus?: string | null;
      documents: {
        dniUrl?: string | null;
        dniBackUrl?: string | null;
        selfieUrl?: string | null;
        policeRecordUrl?: string | null;
        specialtyCertUrl?: string | null;
      };
    }>(`${this.base}/auth/verificacion/estado-postulacion`, { username, password });
  }

  resubmitVerificationDocuments(payload: {
    username?: string;
    password?: string;
    dniUrl?: string;
    dniBackUrl?: string;
    selfieUrl?: string;
    policeRecordUrl?: string;
    specialtyCertUrl?: string;
  }): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/auth/verificacion/reenviar-documentos`, payload);
  }

  getPrivacyPolicy(): Observable<{ policyVersion: string; dataProtectionText: string; lawReference: string }> {
    return this.http.get<{ policyVersion: string; dataProtectionText: string; lawReference: string }>(
      `${this.base}/privacidad/politica`,
    );
  }

  getMyPrivacyStatus(): Observable<{
    currentPolicyVersion: string;
    lawReference: string;
    requiresReconsent: boolean;
    latestConsent?: {
      id: number;
      accepted: boolean;
      policyVersion: string;
      ipAddress: string;
      acceptedAt: string;
    } | null;
    deletionRequests: {
      id: number;
      motivo: string;
      estado: string;
      requestedAt: string;
      processedAt?: string | null;
      resolutionNote?: string | null;
    }[];
  }> {
    return this.http.get<{
      currentPolicyVersion: string;
      lawReference: string;
      requiresReconsent: boolean;
      latestConsent?: {
        id: number;
        accepted: boolean;
        policyVersion: string;
        ipAddress: string;
        acceptedAt: string;
      } | null;
      deletionRequests: {
        id: number;
        motivo: string;
        estado: string;
        requestedAt: string;
        processedAt?: string | null;
        resolutionNote?: string | null;
      }[];
    }>(`${this.base}/privacidad/mi-estado`);
  }

  recordPrivacyConsent(): Observable<{ id: number; accepted: boolean; policyVersion: string; acceptedAt: string }> {
    return this.http.post<{ id: number; accepted: boolean; policyVersion: string; acceptedAt: string }>(
      `${this.base}/privacidad/consentimiento`,
      {},
    );
  }

  requestDataDeletion(motivo: string): Observable<{ id: number; estado: string; requestedAt: string }> {
    return this.http.post<{ id: number; estado: string; requestedAt: string }>(
      `${this.base}/privacidad/solicitar-eliminacion`,
      { motivo },
    );
  }

  getOpenBroadcastInvitations(): Observable<Record<string, unknown>[]> {
    return this.http.get<Record<string, unknown>[]>(`${this.base}/solicitudes/abiertas-invitadas`);
  }

  acceptOpenBroadcastRequest(solicitudId: number): Observable<BackendSolicitudResponse> {
    return this.http.post<BackendSolicitudResponse>(`${this.base}/solicitudes/${solicitudId}/aceptar-abierta`, {});
  }

  getTechnicianAgenda(tecnicoId: number): Observable<{
    tecnicoId: number;
    estimatedServiceDurationMinutes: number;
    travelBufferMinutes: number;
    disponibilidad: { id?: number; diaSemana: number; horaInicio: string; horaFin: string; activo: boolean }[];
    bloqueos: { id: number; fechaInicio: string; fechaFin: string; motivo: string }[];
    citasActivas: {
      solicitudId: number;
      codigo: string;
      titulo: string;
      estado: string;
      fechaProgramada: string;
      horaProgramada: string;
      duracionEstimadaMin: number;
      distrito: string;
      direccion: string;
    }[];
  }> {
    return this.http.get<{
      tecnicoId: number;
      estimatedServiceDurationMinutes: number;
      travelBufferMinutes: number;
      disponibilidad: { id?: number; diaSemana: number; horaInicio: string; horaFin: string; activo: boolean }[];
      bloqueos: { id: number; fechaInicio: string; fechaFin: string; motivo: string }[];
      citasActivas: {
        solicitudId: number;
        codigo: string;
        titulo: string;
        estado: string;
        fechaProgramada: string;
        horaProgramada: string;
        duracionEstimadaMin: number;
        distrito: string;
        direccion: string;
      }[];
    }>(`${this.base}/agenda/tecnico/${tecnicoId}`);
  }

  getMyAgenda(): Observable<{
    tecnicoId: number;
    estimatedServiceDurationMinutes: number;
    travelBufferMinutes: number;
    disponibilidad: { id?: number; diaSemana: number; horaInicio: string; horaFin: string; activo: boolean }[];
    bloqueos: { id: number; fechaInicio: string; fechaFin: string; motivo: string }[];
    citasActivas: {
      solicitudId: number;
      codigo: string;
      titulo: string;
      estado: string;
      fechaProgramada: string;
      horaProgramada: string;
      duracionEstimadaMin: number;
      distrito: string;
      direccion: string;
    }[];
  }> {
    return this.http.get<{
      tecnicoId: number;
      estimatedServiceDurationMinutes: number;
      travelBufferMinutes: number;
      disponibilidad: { id?: number; diaSemana: number; horaInicio: string; horaFin: string; activo: boolean }[];
      bloqueos: { id: number; fechaInicio: string; fechaFin: string; motivo: string }[];
      citasActivas: {
        solicitudId: number;
        codigo: string;
        titulo: string;
        estado: string;
        fechaProgramada: string;
        horaProgramada: string;
        duracionEstimadaMin: number;
        distrito: string;
        direccion: string;
      }[];
    }>(`${this.base}/agenda/mi-agenda`);
  }

  updateMyWeeklyAvailability(
    slots: { diaSemana: number; horaInicio: string; horaFin: string; activo: boolean }[],
  ): Observable<{ id?: number; diaSemana: number; horaInicio: string; horaFin: string; activo: boolean }[]> {
    return this.http.put<{ id?: number; diaSemana: number; horaInicio: string; horaFin: string; activo: boolean }[]>(
      `${this.base}/agenda/mi-disponibilidad`,
      slots,
    );
  }

  createAgendaBlockout(payload: {
    fechaInicio: string;
    fechaFin: string;
    motivo: string;
  }): Observable<{ id: number; fechaInicio: string; fechaFin: string; motivo: string }> {
    return this.http.post<{ id: number; fechaInicio: string; fechaFin: string; motivo: string }>(
      `${this.base}/agenda/bloqueos`,
      payload,
    );
  }

  deleteAgendaBlockout(id: number): Observable<{ status: string }> {
    return this.http.delete<{ status: string }>(`${this.base}/agenda/bloqueos/${id}`);
  }

  getContractReschedules(contractId: number): Observable<{
    id: number;
    solicitudId: number;
    proposedByRole: 'cliente' | 'profesional';
    proposedByName: string;
    nuevaFecha: string;
    nuevaHora: string;
    motivo?: string;
    estado: 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'REEMPLAZADA';
    createdAt: string;
    respondedAt?: string | null;
    respondedByRol?: string | null;
  }[]> {
    return this.http.get<{
      id: number;
      solicitudId: number;
      proposedByRole: 'cliente' | 'profesional';
      proposedByName: string;
      nuevaFecha: string;
      nuevaHora: string;
      motivo?: string;
      estado: 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'REEMPLAZADA';
      createdAt: string;
      respondedAt?: string | null;
      respondedByRol?: string | null;
    }[]>(`${this.base}/contratos/${contractId}/reprogramaciones`);
  }

  proposeContractReschedule(
    contractId: number,
    payload: { nuevaFecha: string; nuevaHora: string; motivo: string },
  ): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/contratos/${contractId}/reprogramar`, payload);
  }

  respondContractReschedule(
    contractId: number,
    propuestaId: number,
    aceptar: boolean,
    motivo?: string,
  ): Observable<BackendSolicitudResponse> {
    return this.http.put<BackendSolicitudResponse>(
      `${this.base}/contratos/${contractId}/reprogramar/${propuestaId}/responder`,
      { aceptar, motivo },
    );
  }

  getAdminDashboardMetrics(params: {
    desde?: string;
    hasta?: string;
    agrupacion?: 'DIA' | 'SEMANA' | 'MES';
  }): Observable<Record<string, unknown>> {
    const qs = new URLSearchParams();
    if (params.desde) qs.set('desde', params.desde);
    if (params.hasta) qs.set('hasta', params.hasta);
    if (params.agrupacion) qs.set('agrupacion', params.agrupacion);
    const query = qs.toString();
    return this.http.get<Record<string, unknown>>(
      `${this.base}/admin/metricas/dashboard${query ? '?' + query : ''}`,
    );
  }

  downloadAdminReportExcel(tipo: string, desde?: string, hasta?: string): Observable<Blob> {
    const qs = new URLSearchParams({ tipo });
    if (desde) qs.set('desde', desde);
    if (hasta) qs.set('hasta', hasta);
    return this.http.get(`${this.base}/admin/metricas/export/excel?${qs.toString()}`, {
      responseType: 'blob',
    });
  }

  downloadAdminReportPdf(tipo: string, desde?: string, hasta?: string): Observable<Blob> {
    const qs = new URLSearchParams({ tipo });
    if (desde) qs.set('desde', desde);
    if (hasta) qs.set('hasta', hasta);
    return this.http.get(`${this.base}/admin/metricas/export/pdf?${qs.toString()}`, {
      responseType: 'blob',
    });
  }

  getAdminUsersPaged(params: {
    page: number;
    size: number;
    rol?: string;
    estado?: string;
    q?: string;
  }): Observable<{
    content: Record<string, unknown>[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  }> {
    const qs = new URLSearchParams({
      page: String(params.page),
      size: String(params.size),
    });
    if (params.rol) qs.set('rol', params.rol);
    if (params.estado) qs.set('estado', params.estado);
    if (params.q) qs.set('q', params.q);
    return this.http.get<{
      content: Record<string, unknown>[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`${this.base}/admin/listados/usuarios?${qs.toString()}`);
  }

  getAdminContractsPaged(params: {
    page: number;
    size: number;
    estado?: string;
    distrito?: string;
    especialidadId?: number | null;
    desde?: string;
    hasta?: string;
    q?: string;
  }): Observable<{
    content: Record<string, unknown>[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  }> {
    const qs = new URLSearchParams({
      page: String(params.page),
      size: String(params.size),
    });
    if (params.estado) qs.set('estado', params.estado);
    if (params.distrito) qs.set('distrito', params.distrito);
    if (params.especialidadId) qs.set('especialidadId', String(params.especialidadId));
    if (params.desde) qs.set('desde', params.desde);
    if (params.hasta) qs.set('hasta', params.hasta);
    if (params.q) qs.set('q', params.q);
    return this.http.get<{
      content: Record<string, unknown>[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`${this.base}/admin/listados/contratos?${qs.toString()}`);
  }

  getAdminWithdrawalsPaged(params: {
    page: number;
    size: number;
    estado?: string;
    desde?: string;
    hasta?: string;
    q?: string;
  }): Observable<{
    content: BackendWithdrawalRequest[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  }> {
    const qs = new URLSearchParams({
      page: String(params.page),
      size: String(params.size),
    });
    if (params.estado) qs.set('estado', params.estado);
    if (params.desde) qs.set('desde', params.desde);
    if (params.hasta) qs.set('hasta', params.hasta);
    if (params.q) qs.set('q', params.q);
    return this.http.get<{
      content: BackendWithdrawalRequest[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`${this.base}/admin/listados/retiros?${qs.toString()}`);
  }

  getAdminAuditPaged(params: {
    page: number;
    size: number;
    actor?: string;
    accion?: string;
    desde?: string;
    hasta?: string;
  }): Observable<{
    content: { id: number; actor: string; action: string; target: string; timestamp: string }[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  }> {
    const qs = new URLSearchParams({
      page: String(params.page),
      size: String(params.size),
    });
    if (params.actor) qs.set('actor', params.actor);
    if (params.accion) qs.set('accion', params.accion);
    if (params.desde) qs.set('desde', params.desde);
    if (params.hasta) qs.set('hasta', params.hasta);
    return this.http.get<{
      content: { id: number; actor: string; action: string; target: string; timestamp: string }[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`${this.base}/admin/listados/auditoria?${qs.toString()}`);
  }

  getPublicConfig(): Observable<{
    commissionPercent: number;
    categories: string[];
    coverageZones: string[];
    cancellationPolicy: string;
    dataProtectionText: string;
    privacyPolicyVersion?: string;
    maxContraofertasPorParte?: number;
    vigenciaOfertaMinutos?: number;
    minPresupuestoPlataforma?: number;
    maxPresupuestoPlataforma?: number;
  }> {
    return this.http.get<{
      commissionPercent: number;
      categories: string[];
      coverageZones: string[];
      cancellationPolicy: string;
      dataProtectionText: string;
      privacyPolicyVersion?: string;
      maxContraofertasPorParte?: number;
      vigenciaOfertaMinutos?: number;
      minPresupuestoPlataforma?: number;
      maxPresupuestoPlataforma?: number;
    }>(`${this.base}/config/public`);
  }
}
