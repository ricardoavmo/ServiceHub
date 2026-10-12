import { Solicitud } from '../core/models/api.models';

export const DISTRITOS = ['Miraflores', 'Surco', 'San Isidro', 'San Borja', 'Jesús María', 'La Molina', 'Pueblo Libre'];

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function avatarTone(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 5;
  return `av-${h}`;
}

export function estadoBadge(estado: Solicitud['estado'] | string): string {
  switch (estado) {
    case 'SOLICITADA': return 'b-warning';
    case 'ASIGNADA': return 'b-info';
    case 'EN_PROCESO': return 'b-violet';
    case 'COMPLETADA': return 'b-success';
    case 'CANCELADA': return 'b-neutral';
    default: return 'b-neutral';
  }
}

export function prioridadBadge(p: string): string {
  switch (p) {
    case 'URGENTE': return 'b-danger';
    case 'ALTA': return 'b-accent';
    case 'MEDIA': return 'b-warning';
    default: return 'b-neutral';
  }
}

export function tecnicoBadge(estado: string): string {
  switch (estado) {
    case 'DISPONIBLE': return 'b-success';
    case 'OCUPADO': return 'b-warning';
    case 'PENDIENTE': return 'b-accent';
    default: return 'b-neutral';
  }
}

export function estadoLabel(estado: string): string {
  return estado.replace('_', ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
}
