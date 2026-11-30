import {
  CatalogFilterState,
  ContractStatus,
  GeoPoint,
  ProfessionalProfile,
  ReviewItem,
} from '../models/servicehub.models';

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  enviada: 'Solicitud enviada',
  negociacion: 'Contraoferta recibida',
  aceptada: 'Aceptada',
  en_camino: 'En camino',
  en_ejecucion: 'En ejecución',
  completada: 'Completada',
  pagada: 'Pagada',
  calificada: 'Calificada',
  cancelada: 'Cancelada',
  en_disputa: 'En disputa',
};

export const VALID_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  enviada: ['negociacion', 'aceptada', 'cancelada'],
  negociacion: ['negociacion', 'aceptada', 'cancelada'],
  aceptada: ['en_camino', 'cancelada', 'en_disputa'],
  en_camino: ['en_ejecucion', 'cancelada', 'en_disputa'],
  en_ejecucion: ['completada', 'en_disputa'],
  completada: ['pagada', 'en_disputa'],
  pagada: ['calificada', 'en_disputa'],
  calificada: ['en_disputa'],
  cancelada: [],
  en_disputa: ['completada', 'pagada', 'cancelada'],
};

export function canTransitionStatus(from: ContractStatus, to: ContractStatus): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

export function getStatusLabel(status: ContractStatus): string {
  return CONTRACT_STATUS_LABELS[status];
}

export function getStatusStepIndex(status: ContractStatus): number {
  const ordered: ContractStatus[] = [
    'enviada',
    'negociacion',
    'aceptada',
    'en_camino',
    'en_ejecucion',
    'completada',
    'pagada',
    'calificada',
  ];
  return ordered.indexOf(status);
}

export function calculateCommission(amount: number, commissionPercent: number): number {
  if (amount <= 0 || commissionPercent <= 0) return 0;
  return Math.round(amount * (commissionPercent / 100) * 100) / 100;
}

export function calculateNetPayout(amount: number, commissionPercent: number): number {
  const commission = calculateCommission(amount, commissionPercent);
  return Math.round((amount - commission) * 100) / 100;
}

export function calculateTotalContractAmount(
  agreedAmount: number,
  extraAdjustmentAmount: number,
  extraAdjustmentApproved: boolean,
  includePendingExtra = false,
): number {
  const base = Math.max(0, agreedAmount);
  const extra =
    extraAdjustmentApproved || includePendingExtra ? Math.max(0, extraAdjustmentAmount) : 0;
  return Math.round((base + extra) * 100) / 100;
}

export function recalculateAverageRating(
  currentAvg: number,
  currentCount: number,
  newRating: number,
): { rating: number; reviewCount: number } {
  const clamped = Math.min(5, Math.max(1, newRating));
  const nextCount = Math.max(0, currentCount) + 1;
  const total = currentAvg * Math.max(0, currentCount) + clamped;
  return {
    rating: Math.round((total / nextCount) * 10) / 10,
    reviewCount: nextCount,
  };
}

export function recalculateRecommendRate(reviews: ReviewItem[]): number {
  if (reviews.length === 0) return 100;
  const recommendedCount = reviews.filter((r) => r.recommended).length;
  return Math.round((recommendedCount / reviews.length) * 100);
}

export function calculateDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const earthRadiusKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  const km = 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(km * 100) / 100;
}

export function calculateDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  return Math.round(calculateDistanceKm(a, b) * 1000);
}

export function calculateEtaMinutes(distanceKm: number, progressPercent: number): number {
  const remainingRatio = Math.max(0, Math.min(1, (100 - progressPercent) / 100));
  const rawMinutes = Math.round((distanceKm / 22) * 60 * remainingRatio);
  return progressPercent >= 100 ? 0 : Math.max(1, rawMinutes);
}

export function interpolateCoordinate(
  start: GeoPoint,
  end: GeoPoint,
  progressPercent: number,
): GeoPoint {
  const t = Math.max(0, Math.min(1, progressPercent / 100));
  return {
    lat: Math.round((start.lat + (end.lat - start.lat) * t) * 1_000_000) / 1_000_000,
    lng: Math.round((start.lng + (end.lng - start.lng) * t) * 1_000_000) / 1_000_000,
  };
}

export function filterAndSortProfessionals(
  pros: ProfessionalProfile[],
  filters: CatalogFilterState,
  clientOrigin: GeoPoint,
  cityDistricts?: string[],
): ProfessionalProfile[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const filtered = pros.filter((pro) => {
    if (pro.approvalStatus !== 'aprobado' || pro.accountStatus !== 'activo') {
      return false;
    }
    if (query) {
      const haystack = [
        pro.name,
        pro.primarySpecialty,
        ...pro.specialties,
        pro.bio,
        pro.primaryDistrict,
        ...pro.coverageDistricts,
      ]
        .join(' ')
        .toLowerCase();
      // Support common Spanish variants like "gasfitero" matching "Gasfitería"
      const normalizedQuery = query
        .replace(/gasfitero/g, 'gasfiter')
        .replace(/electricista/g, 'electric')
        .replace(/soldador/g, 'soldad')
        .replace(/cerrajero/g, 'cerrajer')
        .replace(/pintor/g, 'pintur')
        .replace(/carpintero/g, 'carpinter');
      if (!haystack.includes(query) && !haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    if (filters.specialty && filters.specialty !== 'Todas') {
      const hasSpecialty =
        pro.primarySpecialty === filters.specialty ||
        pro.specialties.includes(filters.specialty);
      if (!hasSpecialty) return false;
    }
    if (filters.city && filters.city !== 'Todas') {
      const targetCity = filters.city.toLowerCase();
      const matchesCity =
        (pro.primaryCity && pro.primaryCity.toLowerCase() === targetCity) ||
        (cityDistricts &&
          cityDistricts.length > 0 &&
          pro.coverageDistricts.some((d) =>
            cityDistricts.some((cd) => cd.toLowerCase() === d.toLowerCase()),
          ));
      if (!matchesCity) return false;
    }
    if (filters.district && filters.district !== 'Todos') {
      if (!pro.coverageDistricts.includes(filters.district)) return false;
    }
    if (filters.minRating > 0 && pro.rating < filters.minRating) {
      return false;
    }
    if (filters.maxPrice > 0 && filters.maxPrice < 300 && pro.baseRate > filters.maxPrice) {
      return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'distance':
        return (
          calculateDistanceKm(clientOrigin, a.location) -
          calculateDistanceKm(clientOrigin, b.location)
        );
      case 'jobs':
        return b.completedJobs - a.completedJobs;
      case 'experience':
        return b.yearsExperience - a.yearsExperience;
      case 'price':
        return a.baseRate - b.baseRate;
      case 'rating':
      default:
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.completedJobs - a.completedJobs;
    }
  });
}
