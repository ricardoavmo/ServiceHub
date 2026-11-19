import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  calculateCommission,
  calculateDistanceKm,
  calculateEtaMinutes,
  calculateNetPayout,
  calculateTotalContractAmount,
  canTransitionStatus,
  filterAndSortProfessionals,
  getStatusStepIndex,
  interpolateCoordinate,
  recalculateAverageRating,
  recalculateRecommendRate,
} from './contract-rules';
import { ProfessionalProfile } from '../models/servicehub.models';

test('contract state machine enforces valid transitions', () => {
  assert.equal(canTransitionStatus('enviada', 'negociacion'), true);
  assert.equal(canTransitionStatus('negociacion', 'aceptada'), true);
  assert.equal(canTransitionStatus('aceptada', 'en_camino'), true);
  assert.equal(canTransitionStatus('en_camino', 'en_ejecucion'), true);
  assert.equal(canTransitionStatus('en_ejecucion', 'completada'), true);
  assert.equal(canTransitionStatus('completada', 'pagada'), true);
  assert.equal(canTransitionStatus('pagada', 'calificada'), true);
  // Invalid skip
  assert.equal(canTransitionStatus('enviada', 'pagada'), false);
  assert.equal(canTransitionStatus('cancelada', 'aceptada'), false);
});

test('status step index maps lifecycle cleanly', () => {
  assert.equal(getStatusStepIndex('enviada'), 0);
  assert.equal(getStatusStepIndex('calificada'), 7);
});

test('commission and net payout math stays accurate', () => {
  assert.equal(calculateCommission(200, 12), 24);
  assert.equal(calculateNetPayout(200, 12), 176);
  assert.equal(calculateTotalContractAmount(180, 45, true), 225);
  assert.equal(calculateTotalContractAmount(180, 45, false), 180);
});

test('bidirectional rating recalculation updates average', () => {
  const res = recalculateAverageRating(4.8, 10, 5.0);
  assert.equal(res.reviewCount, 11);
  assert.equal(res.rating, 4.8);

  const low = recalculateAverageRating(5.0, 1, 3.0);
  assert.equal(low.reviewCount, 2);
  assert.equal(low.rating, 4.0);
});

test('recommend rate calculates percentage from reviews', () => {
  const rate = recalculateRecommendRate([
    {
      id: '1',
      contractId: 'c1',
      authorId: 'u1',
      authorName: 'Ana',
      authorRole: 'cliente',
      rating: 5,
      comment: 'Excelente',
      tags: ['Puntual'],
      recommended: true,
      createdAt: '2026-11-10',
    },
    {
      id: '2',
      contractId: 'c2',
      authorId: 'u2',
      authorName: 'Luis',
      authorRole: 'cliente',
      rating: 3,
      comment: 'Regular',
      tags: [],
      recommended: false,
      createdAt: '2026-11-11',
    },
  ]);
  assert.equal(rate, 50);
});

test('distance, interpolation, and ETA calculations work deterministically', () => {
  const start = { x: 20, y: 20 };
  const end = { x: 50, y: 60 };
  assert.equal(calculateDistanceKm(start, end), 7);
  const mid = interpolateCoordinate(start, end, 50);
  assert.deepEqual(mid, { x: 35, y: 40 });
  assert.equal(calculateEtaMinutes(7, 0), 29);
  assert.equal(calculateEtaMinutes(7, 100), 0);
});

test('catalog filter matches Spanish trade aliases like gasfitero and respects approval', () => {
  const mockPros: ProfessionalProfile[] = [
    {
      id: 'p1',
      name: 'Carlos Quispe',
      email: 'c@test.pe',
      phone: '999111222',
      avatarUrl: '',
      specialties: ['Gasfitería'],
      primarySpecialty: 'Gasfitería',
      yearsExperience: 9,
      verifiedByHub: true,
      approvalStatus: 'aprobado',
      accountStatus: 'activo',
      availableNow: true,
      rating: 4.9,
      reviewCount: 40,
      recommendPercent: 98,
      completedJobs: 120,
      baseRate: 90,
      coverageDistricts: ['Miraflores', 'Surco'],
      primaryDistrict: 'Miraflores',
      location: { x: 40, y: 50 },
      bio: 'Especialista en tuberías y termas',
      schedule: 'Lun-Sab 08:00-20:00',
      documents: {
        dniUrl: 'dni.pdf',
        dniVerified: true,
        policeRecordUrl: 'pol.pdf',
        policeRecordVerified: true,
        specialtyCertUrl: 'cert.pdf',
        specialtyCertVerified: true,
        selfieUrl: 'selfie.jpg',
      },
      portfolio: [],
      reviews: [],
      joinedAt: '2025-01-10',
    },
    {
      id: 'p2',
      name: 'Pendiente Pro',
      email: 'p@test.pe',
      phone: '999333444',
      avatarUrl: '',
      specialties: ['Gasfitería'],
      primarySpecialty: 'Gasfitería',
      yearsExperience: 2,
      verifiedByHub: false,
      approvalStatus: 'pendiente',
      accountStatus: 'activo',
      availableNow: true,
      rating: 5.0,
      reviewCount: 1,
      recommendPercent: 100,
      completedJobs: 1,
      baseRate: 70,
      coverageDistricts: ['Miraflores'],
      primaryDistrict: 'Miraflores',
      location: { x: 42, y: 52 },
      bio: 'En revisión',
      schedule: 'Lun-Vie',
      documents: {
        dniUrl: 'dni.pdf',
        dniVerified: false,
        policeRecordUrl: 'pol.pdf',
        policeRecordVerified: false,
        specialtyCertUrl: 'cert.pdf',
        specialtyCertVerified: false,
        selfieUrl: 'selfie.jpg',
      },
      portfolio: [],
      reviews: [],
      joinedAt: '2026-11-15',
    },
  ];

  const results = filterAndSortProfessionals(
    mockPros,
    {
      searchQuery: 'gasfitero',
      specialty: 'Todas',
      district: 'Miraflores',
      minRating: 4,
      maxPrice: 150,
      onlyAvailable: true,
      onlyVerified: true,
      sortBy: 'rating',
    },
    { x: 40, y: 50 },
  );

  assert.equal(results.length, 1);
  assert.equal(results[0]?.id, 'p1');
});
