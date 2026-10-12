export type Rol = 'ADMIN' | 'TECNICO' | 'CLIENTE';

export type EstadoSolicitud = 'SOLICITADA' | 'ASIGNADA' | 'EN_PROCESO' | 'COMPLETADA' | 'CANCELADA';

export type Prioridad = 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';

export type EstadoTecnico = 'DISPONIBLE' | 'OCUPADO' | 'INACTIVO' | 'PENDIENTE';

export interface Usuario {
  id: number;
  username: string;
  email: string;
  rol: Rol;
  activo: boolean;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  username: string;
  role: Rol;
  tipo?: string;
  mensaje?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
  email: string;
  rol: Rol;
  nombre?: string;
  apellido?: string;
  dni?: string;
  telefono?: string;
  distrito?: string;
}

export interface Especialidad {
  id: number;
  nombre: string;
  descripcion: string;
  tarifaBase?: number;
  tecnicosCount?: number;
}

export interface Tecnico {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string;
  distrito: string;
  calificacion: number;
  estado: EstadoTecnico;
  especialidadId?: number;
  especialidadNombre?: string;
  especialidades?: string[];
  activo: boolean;
  totalTrabajos?: number;
  avatarUrl?: string;
}

export interface Cliente {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string;
  direccion: string;
  distrito: string;
  email: string;
  activo: boolean;
  solicitudesCount?: number;
  avatarUrl?: string;
}

export interface Solicitud {
  id: number;
  descripcion: string;
  direccion: string;
  distrito: string;
  prioridad: Prioridad;
  estado: EstadoSolicitud;
  clienteId: number;
  clienteNombre: string;
  especialidadId: number;
  especialidadNombre: string;
  tecnicoId?: number | null;
  tecnicoNombre?: string | null;
  diagnostico?: string;
  fechaCreacion: string;
  fechaActualizacion?: string;
  fotoUrl?: string;
}

export interface ApiCallLog {
  id: string;
  timestamp: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  endpoint: string;
  fullUrl: string;
  statusCode: number;
  durationMs: number;
  requestBody?: any;
  responseBody?: any;
  headers: Record<string, string>;
  isMock: boolean;
}
