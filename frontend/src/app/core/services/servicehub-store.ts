import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ApiService, BackendSolicitudResponse, BackendTecnicoDTO } from './api.service';
import { WsService } from './ws.service';
import { TOKEN_STORAGE_KEY } from '../interceptors/auth.interceptor';
import {
  AppNotification,
  AuditLogEntry,
  CatalogFilterState,
  ChatMessage,
  ClientProfile,
  ClientReport,
  ContractStatus,
  DisputeCase,
  MapCoordinate,
  PaymentMethod,
  PlatformConfig,
  ProApprovalStatus,
  ProfessionalProfile,
  ReviewItem,
  ServiceContract,
  UrgencyLevel,
  UserRole,
  WalletTransaction,
} from '../models/servicehub.models';
import {
  calculateCommission,
  calculateDistanceKm,
  calculateEtaMinutes,
  calculateNetPayout,
  calculateTotalContractAmount,
  canTransitionStatus,
  filterAndSortProfessionals,
  getStatusLabel,
  interpolateCoordinate,
  recalculateAverageRating,
  recalculateRecommendRate,
} from '../logic/contract-rules';
import {
  HERO_BANNER_IMAGE,
  WORK_SAMPLE_IMAGE,
} from '../models/servicehub.models';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

@Injectable({ providedIn: 'root' })
export class ServiceHubStore {
  private readonly api = inject(ApiService);
  private readonly ws = inject(WsService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly activeRole = signal<UserRole>('cliente');
  readonly activeClientId = signal<string>('');
  readonly activeProId = signal<string>('');
  readonly isAuthenticated = signal<boolean>(false);
  readonly currentUserName = signal<string>('Invitado');
  readonly isLoadingCatalog = signal<boolean>(false);

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.bootstrapFromBackend();
    }
  }

  readonly config = signal<PlatformConfig>({
    commissionPercent: 12,
    categories: [],
    coverageZones: [],
    cancellationPolicy: '',
    dataProtectionText: '',
  });
  readonly professionals = signal<ProfessionalProfile[]>([]);
  readonly clients = signal<ClientProfile[]>([]);
  readonly contracts = signal<ServiceContract[]>([]);
  readonly chats = signal<ChatMessage[]>([]);
  readonly notifications = signal<AppNotification[]>([]);
  readonly reports = signal<ClientReport[]>([]);
  readonly disputes = signal<DisputeCase[]>([]);
  readonly walletTransactions = signal<WalletTransaction[]>([]);
  readonly auditLogs = signal<AuditLogEntry[]>([]);
  readonly specialtiesList = signal<{ id: number; nombre: string }[]>([]);
  readonly toasts = signal<ToastMessage[]>([]);

  readonly catalogFilters = signal<CatalogFilterState>({
    searchQuery: '',
    specialty: 'Todas',
    district: 'Todos',
    minRating: 0,
    maxPrice: 250,
    onlyAvailable: false,
    onlyVerified: false,
    sortBy: 'rating',
  });

  readonly activeClient = computed(
    () => this.clients().find((c) => c.id === this.activeClientId()) ?? this.clients()[0],
  );

  readonly activePro = computed(
    () => this.professionals().find((p) => p.id === this.activeProId()) ?? this.professionals()[0],
  );

  readonly approvedProfessionals = computed(() =>
    this.professionals().filter(
      (p) => p.approvalStatus === 'aprobado' && p.accountStatus === 'activo',
    ),
  );

  readonly filteredProfessionals = computed(() => {
    const clientLoc = this.activeClient()?.location ?? { x: 45, y: 63 };
    return filterAndSortProfessionals(this.professionals(), this.catalogFilters(), clientLoc);
  });

  readonly pendingApprovalPros = computed(() =>
    this.professionals().filter(
      (p) => p.approvalStatus === 'pendiente' || p.approvalStatus === 'mas_info',
    ),
  );

  readonly clientContracts = computed(() =>
    this.contracts().filter((c) => c.clientId === this.activeClientId()),
  );

  readonly proContracts = computed(() => {
    const pro = this.activePro();
    const proId = pro?.id ?? this.activeProId();
    return this.contracts().filter(
      (c) =>
        (proId && c.proId === proId) ||
        (!c.proId &&
          c.status === 'enviada' &&
          (!pro || c.proSpecialty.toLowerCase() === pro.primarySpecialty.toLowerCase())),
    );
  });

  readonly proWalletBalance = computed(() => {
    const proId = this.activePro()?.id ?? this.activeProId();
    const total = this.walletTransactions()
      .filter((w) => w.proId === proId)
      .reduce((sum, w) => sum + w.netAmount, 0);
    return Math.round(total * 100) / 100;
  });

  readonly roleNotifications = computed(() => {
    const role = this.activeRole();
    return this.notifications().filter((n) => n.targetRole === role);
  });

  readonly unreadNotificationsCount = computed(
    () => this.roleNotifications().filter((n) => !n.read).length,
  );

  readonly adminStats = computed(() => {
    const allPros = this.professionals();
    const approvedPros = allPros.filter((p) => p.approvalStatus === 'aprobado');
    const activeTodayPros = approvedPros.filter((p) => p.availableNow && p.accountStatus === 'activo');
    const allContracts = this.contracts();
    const completed = allContracts.filter((c) =>
      ['completada', 'pagada', 'calificada'].includes(c.status),
    );
    const paid = allContracts.filter((c) => ['pagada', 'calificada'].includes(c.status));
    const grossRevenue = paid.reduce(
      (acc, c) =>
        acc +
        calculateTotalContractAmount(
          c.agreedAmount,
          c.extraAdjustmentAmount,
          c.extraAdjustmentApproved,
        ),
      0,
    );
    const totalCommissions = paid.reduce(
      (acc, c) =>
        acc +
        calculateCommission(
          calculateTotalContractAmount(
            c.agreedAmount,
            c.extraAdjustmentAmount,
            c.extraAdjustmentApproved,
          ),
          c.commissionRate,
        ),
      0,
    );
    const avgPlatformRating =
      approvedPros.length > 0
        ? Math.round(
            (approvedPros.reduce((acc, p) => acc + p.rating, 0) / approvedPros.length) * 10,
          ) / 10
        : 4.8;

    return {
      totalClients: this.clients().length,
      totalPros: approvedPros.length,
      pendingPros: this.pendingApprovalPros().length,
      activeTodayPros: activeTodayPros.length,
      completedContracts: completed.length,
      totalContracts: allContracts.length,
      grossRevenue: Math.round(grossRevenue * 100) / 100,
      totalCommissions: Math.round(totalCommissions * 100) / 100,
      avgPlatformRating,
      pendingReports: this.reports().filter((r) => r.status === 'pendiente').length,
      openDisputes: this.disputes().filter((d) => d.status === 'abierta').length,
    };
  });

  switchRole(role: UserRole): void {
    this.activeRole.set(role);
    if (role === 'cliente') {
      this.currentUserName.set(this.activeClient()?.name ?? 'Valeria Mendoza Castro');
    } else if (role === 'profesional') {
      this.currentUserName.set(this.activePro()?.name ?? 'Carlos Quispe Huamán');
    } else {
      this.currentUserName.set('Coordinación Admin ServiceHub');
    }
  }

  loginDemo(role: UserRole, email: string): void {
    this.isAuthenticated.set(true);
    this.switchRole(role);
    this.pushToast('success', `Sesión iniciada como ${role} (${email}).`);
  }

  loginWithBackend(username: string, password: string, _fallbackRole?: UserRole, onSuccess?: (role: UserRole) => void): void {
    this.api.login(username, password).subscribe({
      next: (resp) => {
        if (isPlatformBrowser(this.platformId) && resp.token) {
          localStorage.setItem(TOKEN_STORAGE_KEY, resp.token);
        }
        const role: UserRole =
          resp.rol === 'ADMIN' ? 'admin' : resp.rol === 'TECNICO' ? 'profesional' : 'cliente';
        this.isAuthenticated.set(true);
        this.activeRole.set(role);
        this.currentUserName.set(resp.nombre || resp.username);
        if (resp.clienteId) this.activeClientId.set(String(resp.clienteId));
        if (resp.tecnicoId) this.activeProId.set(String(resp.tecnicoId));
        this.syncContractsFromBackend();
        if (role === 'profesional') this.syncWalletFromBackend();
        this.pushToast('success', `Sesión iniciada como ${resp.nombre || resp.username}.`);
        onSuccess?.(role);
      },
      error: (err) => {
        const msg = err?.error?.message || 'Credenciales inválidas o servidor backend no disponible.';
        this.pushToast('error', msg);
      },
    });
  }

  logout(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    this.isAuthenticated.set(false);
    this.activeRole.set('cliente');
    this.currentUserName.set('Invitado');
    this.activeClientId.set('');
    this.activeProId.set('');
    this.contracts.set([]);
    this.walletTransactions.set([]);
    this.pushToast('info', 'Sesión cerrada.');
  }

  registerWithBackend(
    payload: {
      username: string;
      password: string;
      rol: 'CLIENTE' | 'TECNICO';
      nombre: string;
      apellido: string;
      dni: string;
      email: string;
      telefono?: string;
      direccion?: string;
      distrito?: string;
      especialidadId?: number;
    },
    onDone?: (pendingApproval: boolean) => void,
  ): void {
    this.api.register(payload).subscribe({
      next: (resp) => {
        if (resp.token) {
          if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem(TOKEN_STORAGE_KEY, resp.token);
          }
          const role: UserRole =
            resp.rol === 'ADMIN' ? 'admin' : resp.rol === 'TECNICO' ? 'profesional' : 'cliente';
          this.isAuthenticated.set(true);
          this.activeRole.set(role);
          this.currentUserName.set(resp.nombre || resp.username);
          if (resp.clienteId) this.activeClientId.set(String(resp.clienteId));
          if (resp.tecnicoId) this.activeProId.set(String(resp.tecnicoId));
          this.syncContractsFromBackend();
          this.pushToast('success', 'Cuenta registrada e iniciada con JWT correctamente.');
          onDone?.(false);
        } else {
          this.pushToast(
            'info',
            resp.mensaje || 'Registro recibido: tu cuenta de técnico está pendiente de aprobación.',
          );
          onDone?.(true);
        }
      },
      error: (err) => {
        const msg = err?.error?.message || 'Error al registrar usuario. Verifica los datos.';
        this.pushToast('error', msg);
      },
    });
  }

  private bootstrapFromBackend(): void {
    this.subscribeToRealtimeSolicitudes();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.isAuthenticated()) {
          this.syncContractsFromBackend();
          if (this.activeRole() === 'profesional') {
            this.syncWalletFromBackend();
          }
        }
      });
    }

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      this.api.me().subscribe({
        next: (resp) => {
          const role: UserRole =
            resp.rol === 'ADMIN' ? 'admin' : resp.rol === 'TECNICO' ? 'profesional' : 'cliente';
          this.isAuthenticated.set(true);
          this.activeRole.set(role);
          this.currentUserName.set(resp.nombre || resp.username);
          if (resp.clienteId) this.activeClientId.set(String(resp.clienteId));
          if (resp.tecnicoId) this.activeProId.set(String(resp.tecnicoId));
          this.syncContractsFromBackend();
          if (role === 'profesional') this.syncWalletFromBackend();
        },
        error: () => {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
        },
      });
    }

    this.api.getSpecialties().subscribe({
      next: (list) => {
        this.specialtiesList.set(list);
        this.config.update((c) => ({ ...c, categories: list.map((s) => s.nombre) }));
      },
      error: () => {},
    });

    this.api.getDistricts().subscribe({
      next: (list) => {
        this.config.update((c) => ({ ...c, coverageZones: list.map((d) => d.nombre) }));
      },
      error: () => {},
    });

    this.api.getAvailablePros().subscribe({
      next: (pros) => {
        if (pros.length > 0) {
          const mapped = pros.map((p) => this.mapBackendPro(p));
          this.professionals.update((existing) => {
            const existingIds = new Set(mapped.map((m) => m.id));
            return [...mapped, ...existing.filter((e) => !existingIds.has(e.id))];
          });
        }
      },
      error: () => {
        // Backend offline: mantener datos semilla locales
      },
    });
  }

  private subscribeToRealtimeSolicitudes(): void {
    this.ws.subscribe('/topic/solicitudes', (payload: unknown) => {
      if (!this.isAuthenticated()) return;
      const s = payload as BackendSolicitudResponse;
      if (!s || !s.id) return;
      this.applyRealtimeSolicitudUpdate(s);
    });
  }

  private applyRealtimeSolicitudUpdate(s: BackendSolicitudResponse): void {
    const role = this.activeRole();
    const mapped = this.mapBackendContract(s);

    const isRelevant =
      role === 'admin' ||
      (role === 'cliente' && mapped.clientId === this.activeClientId()) ||
      (role === 'profesional' &&
        (mapped.proId === (this.activePro()?.id ?? this.activeProId()) ||
          (!mapped.proId &&
            mapped.status === 'enviada' &&
            (!this.activePro() ||
              mapped.proSpecialty.toLowerCase() ===
                this.activePro()!.primarySpecialty.toLowerCase()))));

    if (!isRelevant) return;

    const existing = this.contracts().find((c) => c.id === mapped.id);
    const isNew = !existing;
    const statusChanged = !!existing && existing.status !== mapped.status;

    const merged: ServiceContract = existing
      ? {
          ...existing,
          ...mapped,
          checklist: existing.checklist.length ? existing.checklist : mapped.checklist,
          negotiationHistory: existing.negotiationHistory.length
            ? existing.negotiationHistory
            : mapped.negotiationHistory,
          timeline: existing.timeline.length ? existing.timeline : mapped.timeline,
        }
      : mapped;

    this.contracts.update((list) =>
      existing
        ? list.map((c) => (c.id === mapped.id ? merged : c))
        : [merged, ...list],
    );

    if (isNew && role === 'profesional') {
      this.pushNotification(
        'profesional',
        'Nueva solicitud recibida',
        `${merged.clientName} solicita "${merged.title}" en ${merged.district} por S/ ${merged.proposedBudget}.`,
        'oferta',
        merged.id,
      );
      this.pushToast('info', `Nueva solicitud ${merged.code} de ${merged.clientName}.`);
    } else if (statusChanged) {
      const label = getStatusLabel(merged.status);
      this.pushNotification(
        role,
        `Estado actualizado: ${label}`,
        `La solicitud ${merged.code} (${merged.title}) ahora está en estado "${label}".`,
        merged.status === 'cancelada' ? 'sistema' : 'oferta',
        merged.id,
      );
      this.pushToast(
        merged.status === 'cancelada' ? 'error' : 'info',
        `${merged.code}: ${label}`,
      );
    }

    if (role === 'profesional' && (merged.status === 'pagada' || merged.status === 'calificada')) {
      this.syncWalletFromBackend();
    }
  }

  syncWalletFromBackend(): void {
    if (!isPlatformBrowser(this.platformId) || !localStorage.getItem(TOKEN_STORAGE_KEY)) return;
    if (this.activeRole() !== 'profesional') return;
    this.api.getWallet().subscribe({
      next: (resp) => {
        const proId = this.activeProId() || this.activePro()?.id || '';
        const mapped: WalletTransaction[] = (resp.transactions ?? []).map((tx) => ({
          id: String(tx.id),
          proId,
          type: tx.type,
          description: tx.description,
          grossAmount: Number(tx.grossAmount ?? 0),
          commissionAmount: Number(tx.commissionAmount ?? 0),
          netAmount: Number(tx.netAmount ?? 0),
          date: tx.date,
          status: tx.status,
        }));
        this.walletTransactions.set(mapped);
      },
      error: () => {
        // Ignorar si no hay sesión técnica activa
      },
    });
  }

  syncContractsFromBackend(): void {
    this.api.getMyContracts().subscribe({
      next: (list) => {
        const mapped = list.map((s) => this.mapBackendContract(s));
        mapped.forEach((c) => {
          this.ws.subscribe(`/topic/contratos/${c.id}/chat`, (msg: unknown) => {
            const m = msg as { id?: number; senderRole: UserRole; senderName: string; text: string; timestamp?: string };
            this.chats.update((prev) => [
              ...prev,
              {
                id: String(m.id ?? Date.now()),
                contractId: c.id,
                senderRole: m.senderRole,
                senderName: m.senderName,
                text: m.text,
                timestamp: m.timestamp ?? new Date().toISOString(),
              },
            ]);
          });
        });
        this.contracts.set(mapped);
      },
      error: () => {
        // Ignorar si no hay sesión backend
      },
    });
  }

  private mapBackendPro(t: BackendTecnicoDTO): ProfessionalProfile {
    return {
      id: String(t.id),
      name: `${t.nombre} ${t.apellido}`.trim(),
      email: t.email ?? '',
      phone: t.telefono ?? '',
      avatarUrl: t.avatarUrl ?? '/assets/images/pro_gasfitero_1794952087926.jpg',
      specialties: [t.especialidadNombre ?? 'General', ...(t.especialidadesAdicionales ?? [])],
      primarySpecialty: t.especialidadNombre ?? 'General',
      primarySpecialtyId: t.especialidadId,
      yearsExperience: t.aniosExperiencia ?? 3,
      verifiedByHub: t.verificadoPorHub ?? false,
      approvalStatus: (t.approvalStatus as ProApprovalStatus) ?? 'aprobado',
      approvalNote: t.approvalNote,
      accountStatus: (t.accountStatus as 'activo' | 'suspendido' | 'bloqueado') ?? 'activo',
      availableNow: t.availableNow ?? t.estado === 'DISPONIBLE',
      rating: t.calificacion ?? 5.0,
      reviewCount: 0,
      recommendPercent: t.porcentajeRecomendacion ?? 100,
      completedJobs: t.serviciosCompletados ?? 0,
      baseRate: t.tarifaBase ?? 75,
      coverageDistricts: t.coverageDistricts?.length ? t.coverageDistricts : [t.distrito],
      primaryDistrict: t.distrito,
      location: { x: t.coordX ?? 45, y: t.coordY ?? 55 },
      bio: t.bio ?? 'Profesional verificado en ServiceHub.',
      schedule: t.horario ?? 'Lun a Sáb · 08:00 - 19:00',
      documents: {
        dniUrl: t.dniUrl ?? 'DNI.pdf',
        dniVerified: t.dniVerified ?? false,
        policeRecordUrl: t.policeRecordUrl ?? 'Antecedentes.pdf',
        policeRecordVerified: t.policeRecordVerified ?? false,
        specialtyCertUrl: t.specialtyCertUrl ?? 'Certificado.pdf',
        specialtyCertVerified: t.specialtyCertVerified ?? false,
        selfieUrl: t.selfieUrl ?? '/assets/images/pro_gasfitero_1794952087926.jpg',
      },
      portfolio: [],
      reviews: [],
      joinedAt: t.joinedAt ?? '2026-11-17',
    };
  }

  private mapBackendContract(s: BackendSolicitudResponse): ServiceContract {
    const statusMap: Record<string, ContractStatus> = {
      SOLICITADA: 'enviada',
      NEGOCIACION: 'negociacion',
      ASIGNADA: 'aceptada',
      EN_CAMINO: 'en_camino',
      EN_PROCESO: 'en_ejecucion',
      COMPLETADA: 'completada',
      PAGADA: 'pagada',
      CALIFICADA: 'calificada',
      CANCELADA: 'cancelada',
      EN_DISPUTA: 'en_disputa',
    };
    return {
      id: String(s.id),
      code: s.codigo ?? `SH-${s.id}`,
      clientId: String(s.clienteId),
      clientName: s.clienteNombre,
      proId: s.tecnicoAsignadoId ? String(s.tecnicoAsignadoId) : '',
      proName: s.tecnicoNombre ?? 'Por asignar',
      proSpecialty: s.especialidadNombre,
      proAvatarUrl: '/assets/images/pro_gasfitero_1794952087926.jpg',
      title: s.titulo,
      description: s.descripcion,
      district: s.distrito,
      address: s.direccionServicio,
      clientLocation: { x: s.coordClienteX ?? 45, y: s.coordClienteY ?? 63 },
      proCurrentLocation: { x: s.coordProX ?? 42, y: s.coordProY ?? 58 },
      routeProgress: s.progresoRuta ?? 0,
      etaMinutes: s.etaMinutos ?? 0,
      scheduledDate: s.fechaProgramada ?? '2026-11-18',
      scheduledTime: s.horaProgramada ?? '10:00',
      urgency: (s.prioridad?.toLowerCase() as UrgencyLevel) ?? 'normal',
      proposedBudget: s.presupuestoPropuesto ?? 80,
      agreedAmount: s.montoAcordado ?? s.presupuestoPropuesto ?? 80,
      extraAdjustmentAmount: s.ajusteExtraMonto ?? 0,
      extraAdjustmentApproved: s.ajusteExtraAprobado ?? false,
      extraAdjustmentReason: s.ajusteExtraMotivo,
      commissionRate: s.tasaComision ?? 12,
      status: statusMap[s.estado] ?? 'enviada',
      verificationCode: s.codigoVerificacion ?? '1234',
      problemPhotos: s.fotoUrl ? [s.fotoUrl] : [],
      beforePhotos: [],
      afterPhotos: [],
      checklist: [],
      materials: [],
      executionNotes: s.notasEjecucion ?? '',
      negotiationHistory: [],
      paymentMethod: s.metodoPago as PaymentMethod | undefined,
      paidAt: s.fechaPago,
      receiptNumber: s.numeroRecibo,
      timeline: [],
      createdAt: s.fechaSolicitud,
    };
  }

  registerClient(payload: {
    name: string;
    email: string;
    phone: string;
    district: string;
    address: string;
  }): ClientProfile {
    const newClient: ClientProfile = {
      id: `cli-${Date.now()}`,
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      district: payload.district,
      address: payload.address,
      location: { x: 46, y: 58 },
      rating: 5.0,
      reviewCount: 0,
      contractsCount: 0,
      accountStatus: 'activo',
      favoriteProIds: [],
      emailVerified: true,
      phoneVerified: true,
      joinedAt: '2026-11-17',
    };
    this.clients.update((list) => [newClient, ...list]);
    this.activeClientId.set(newClient.id);
    this.isAuthenticated.set(true);
    this.switchRole('cliente');
    this.addAudit('Registro de cliente', newClient.name);
    this.pushToast('success', 'Cuenta de cliente creada y verificada correctamente.');
    return newClient;
  }

  registerProfessional(payload: {
    name: string;
    email: string;
    phone: string;
    primarySpecialty: string;
    yearsExperience: number;
    baseRate: number;
    primaryDistrict: string;
    bio: string;
    dniFile: string;
    policeFile: string;
    certFile: string;
    photoFile: string;
  }): ProfessionalProfile {
    const newPro: ProfessionalProfile = {
      id: `pro-${Date.now()}`,
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      avatarUrl: '/assets/images/pro_gasfitero_1794952087926.jpg',
      specialties: [payload.primarySpecialty],
      primarySpecialty: payload.primarySpecialty,
      yearsExperience: payload.yearsExperience,
      verifiedByHub: false,
      approvalStatus: 'pendiente',
      accountStatus: 'activo',
      availableNow: true,
      rating: 5.0,
      reviewCount: 0,
      recommendPercent: 100,
      completedJobs: 0,
      baseRate: payload.baseRate,
      coverageDistricts: [payload.primaryDistrict, 'Miraflores'],
      primaryDistrict: payload.primaryDistrict,
      location: { x: 41, y: 55 },
      bio: payload.bio,
      schedule: 'Lun a Sáb · 08:00 - 19:00',
      documents: {
        dniUrl: payload.dniFile || 'DNI_Adjunto.pdf',
        dniVerified: false,
        policeRecordUrl: payload.policeFile || 'Antecedentes_Adjunto.pdf',
        policeRecordVerified: false,
        specialtyCertUrl: payload.certFile || 'Certificado_Adjunto.pdf',
        specialtyCertVerified: false,
        selfieUrl: payload.photoFile || '/assets/images/pro_gasfitero_1794952087926.jpg',
      },
      portfolio: [],
      reviews: [],
      joinedAt: '2026-11-17',
    };

    this.professionals.update((list) => [newPro, ...list]);
    this.activeProId.set(newPro.id);
    this.pushNotification(
      'admin',
      'Nuevo profesional por aprobar',
      `${newPro.name} (${newPro.primarySpecialty}) subió sus documentos.`,
      'sistema',
    );
    this.addAudit('Solicitud de registro profesional', `${newPro.name} · ${newPro.primarySpecialty}`);
    this.pushToast(
      'info',
      'Registro enviado. Tu perfil quedó en estado "Pendiente de aprobación" hasta validación del administrador.',
    );
    return newPro;
  }

  updateCatalogFilters(partial: Partial<CatalogFilterState>): void {
    this.isLoadingCatalog.set(true);
    this.catalogFilters.update((prev) => ({ ...prev, ...partial }));
    setTimeout(() => this.isLoadingCatalog.set(false), 140);
  }

  resetCatalogFilters(): void {
    this.catalogFilters.set({
      searchQuery: '',
      specialty: 'Todas',
      district: 'Todos',
      minRating: 0,
      maxPrice: 250,
      onlyAvailable: false,
      onlyVerified: false,
      sortBy: 'rating',
    });
  }

  toggleFavoritePro(proId: string): void {
    const clientId = this.activeClientId();
    this.clients.update((list) =>
      list.map((c) => {
        if (c.id !== clientId) return c;
        const exists = c.favoriteProIds.includes(proId);
        return {
          ...c,
          favoriteProIds: exists
            ? c.favoriteProIds.filter((id) => id !== proId)
            : [...c.favoriteProIds, proId],
        };
      }),
    );
  }

  createServiceRequest(
    payload: {
      proId: string;
      title: string;
      description: string;
      district: string;
      address: string;
      clientLocation: MapCoordinate;
      scheduledDate: string;
      scheduledTime: string;
      urgency: UrgencyLevel;
      proposedBudget: number;
      photos: string[];
    },
    callbacks?: {
      onSuccess?: (contract: ServiceContract) => void;
      onError?: (message: string) => void;
    },
  ): ServiceContract | null {
    if (!this.isAuthenticated()) {
      const msg = 'Debes iniciar sesión como cliente para enviar una solicitud.';
      this.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }

    if (this.activeRole() !== 'cliente') {
      const msg = 'Solo una cuenta con rol Cliente puede crear solicitudes de servicio.';
      this.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }

    if (!Number.isFinite(payload.proposedBudget) || payload.proposedBudget <= 0) {
      const msg = 'El presupuesto propuesto debe ser un monto positivo mayor a 0.';
      this.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }

    const pro = this.professionals().find((p) => p.id === payload.proId);
    if (!pro) {
      const msg = 'No se encontró el técnico seleccionado.';
      this.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }

    const activeClient = this.activeClient();
    if (activeClient?.accountStatus === 'bloqueado') {
      const msg = 'Tu cuenta está bloqueada y no puede generar nuevas solicitudes.';
      this.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }

    const clientId = activeClient?.id || this.activeClientId() || 'cli-local';
    const clientName = activeClient?.name || this.currentUserName() || 'Cliente';

    const hasToken = isPlatformBrowser(this.platformId) && !!localStorage.getItem(TOKEN_STORAGE_KEY);
    if (hasToken) {
      const prioridadMap: Record<UrgencyLevel, string> = {
        normal: 'MEDIA',
        prioritario: 'ALTA',
        emergencia: 'URGENTE',
      };
      const especialidadId =
        pro.primarySpecialtyId ??
        this.specialtiesList().find(
          (s) => s.nombre.toLowerCase() === pro.primarySpecialty.toLowerCase(),
        )?.id ??
        this.specialtiesList()[0]?.id ??
        1;
      const numericProId = Number(pro.id);

      const backendPayload: Record<string, unknown> = {
        titulo: payload.title.trim(),
        descripcion: payload.description.trim(),
        direccionServicio: payload.address.trim(),
        distrito: payload.district,
        prioridad: prioridadMap[payload.urgency] ?? 'MEDIA',
        especialidadRequeridaId: especialidadId,
        fechaProgramada: payload.scheduledDate,
        horaProgramada: payload.scheduledTime,
        presupuestoPropuesto: payload.proposedBudget,
      };
      if (Number.isFinite(numericProId) && numericProId > 0) {
        backendPayload['tecnicoId'] = numericProId;
      }

      this.api.createContract(backendPayload).subscribe({
        next: (resp) => {
          const mapped = this.mapBackendContract(resp);
          this.contracts.update((list) => [mapped, ...list.filter((c) => c.id !== mapped.id)]);
          this.pushNotification(
            'profesional',
            'Nueva solicitud recibida',
            `${clientName} solicita "${payload.title}" en ${payload.district} por S/ ${payload.proposedBudget}.`,
            'oferta',
            mapped.id,
          );
          this.pushToast('success', `Solicitud ${mapped.code} enviada a ${pro.name}.`);
          callbacks?.onSuccess?.(mapped);
        },
        error: (err) => {
          const msg =
            err?.error?.message ||
            err?.error?.error ||
            'No se pudo enviar la solicitud. Verifica los datos ingresados.';
          this.pushToast('error', msg);
          callbacks?.onError?.(msg);
        },
      });
      return null;
    }

    const distance = calculateDistanceKm(pro.location, payload.clientLocation);
    const eta = calculateEtaMinutes(distance, 0);
    const codeNum = Math.floor(1000 + Math.random() * 9000);
    const todayIso = new Date().toISOString().slice(0, 10);
    const newContract: ServiceContract = {
      id: `con-${Date.now()}`,
      code: `SH-2611-${Math.floor(11 + Math.random() * 88)}`,
      clientId,
      clientName,
      proId: pro.id,
      proName: pro.name,
      proSpecialty: pro.primarySpecialty,
      proAvatarUrl: pro.avatarUrl,
      title: payload.title.trim(),
      description: payload.description.trim(),
      district: payload.district,
      address: payload.address.trim(),
      clientLocation: payload.clientLocation,
      proCurrentLocation: { ...pro.location },
      routeProgress: 0,
      etaMinutes: eta,
      scheduledDate: payload.scheduledDate,
      scheduledTime: payload.scheduledTime,
      urgency: payload.urgency,
      proposedBudget: payload.proposedBudget,
      agreedAmount: payload.proposedBudget,
      extraAdjustmentAmount: 0,
      extraAdjustmentApproved: false,
      commissionRate: this.config().commissionPercent,
      status: 'enviada',
      verificationCode: `${codeNum}`,
      problemPhotos: payload.photos.length ? payload.photos : [WORK_SAMPLE_IMAGE],
      beforePhotos: [],
      afterPhotos: [],
      checklist: [
        { id: 'ck-a', label: 'Inspección inicial y medidas de seguridad', done: false },
        { id: 'ck-b', label: 'Ejecución técnica del servicio', done: false },
        { id: 'ck-c', label: 'Limpieza final y prueba de funcionamiento', done: false },
      ],
      materials: [],
      executionNotes: '',
      negotiationHistory: [
        {
          id: `neg-${Date.now()}`,
          byRole: 'cliente',
          byName: clientName,
          amount: payload.proposedBudget,
          comment: 'Presupuesto propuesto en la solicitud.',
          createdAt: 'Ahora',
        },
      ],
      timeline: [
        {
          id: `tl-${Date.now()}`,
          status: 'enviada',
          label: 'Solicitud enviada',
          actor: clientName,
          timestamp: 'Ahora',
        },
      ],
      createdAt: todayIso,
    };

    this.contracts.update((list) => [newContract, ...list]);
    this.pushNotification(
      'profesional',
      'Nueva solicitud recibida',
      `${clientName} solicita "${payload.title}" en ${payload.district} por S/ ${payload.proposedBudget}.`,
      'oferta',
      newContract.id,
    );
    this.pushToast('success', `Solicitud ${newContract.code} enviada a ${pro.name}.`);
    callbacks?.onSuccess?.(newContract);
    return newContract;
  }

  sendCounterOffer(
    contractId: string,
    byRole: 'cliente' | 'profesional',
    amount: number,
    comment: string,
  ): void {
    if (!Number.isFinite(amount) || amount <= 0) {
      this.pushToast('error', 'El monto de la oferta debe ser mayor a 0.');
      return;
    }
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'negociacion')) return;

    const actorName = byRole === 'cliente' ? contract.clientName : contract.proName;

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'negociacion',
          agreedAmount: amount,
          negotiationHistory: [
            ...c.negotiationHistory,
            {
              id: `neg-${Date.now()}`,
              byRole,
              byName: actorName,
              amount,
              comment,
              createdAt: 'Ahora',
            },
          ],
          timeline: [
            ...c.timeline,
            {
              id: `tl-${Date.now()}`,
              status: 'negociacion',
              label: `Contraoferta S/ ${amount}`,
              actor: actorName,
              timestamp: 'Ahora',
              note: comment,
            },
          ],
        };
      }),
    );

    const numericId = Number(contractId);
    if (
      Number.isFinite(numericId) &&
      numericId > 0 &&
      isPlatformBrowser(this.platformId) &&
      !!localStorage.getItem(TOKEN_STORAGE_KEY)
    ) {
      this.api
        .sendCounterOffer(numericId, { byRole, byName: actorName, amount, comment })
        .subscribe({ error: () => {} });
    }

    const targetRole: UserRole = byRole === 'profesional' ? 'cliente' : 'profesional';
    this.pushNotification(
      targetRole,
      'Contraoferta recibida',
      `${actorName} propuso S/ ${amount} para ${contract.code}.`,
      'contraoferta',
      contractId,
    );
    this.pushToast('info', `Contraoferta de S/ ${amount} enviada.`);
  }

  acceptOffer(contractId: string, actorRole: 'cliente' | 'profesional'): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'aceptada')) return;

    const actorName = actorRole === 'cliente' ? contract.clientName : contract.proName;
    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'aceptada',
          timeline: [
            ...c.timeline,
            {
              id: `tl-${Date.now()}`,
              status: 'aceptada',
              label: `Aceptada por S/ ${c.agreedAmount}`,
              actor: actorName,
              timestamp: 'Ahora',
            },
          ],
        };
      }),
    );

    const numericId = Number(contractId);
    if (
      Number.isFinite(numericId) &&
      numericId > 0 &&
      isPlatformBrowser(this.platformId) &&
      !!localStorage.getItem(TOKEN_STORAGE_KEY)
    ) {
      this.api
        .acceptOffer(numericId, actorName, contract.agreedAmount)
        .subscribe({ error: () => {} });
    }

    this.pushNotification(
      actorRole === 'cliente' ? 'profesional' : 'cliente',
      'Contrato aceptado',
      `${actorName} confirmó el servicio ${contract.code} por S/ ${contract.agreedAmount}.`,
      'oferta',
      contractId,
    );
    this.pushToast('success', `Contrato ${contract.code} aceptado.`);
  }

  private hasBackendAuth(contractId: string): number | null {
    const numericId = Number(contractId);
    if (
      Number.isFinite(numericId) &&
      numericId > 0 &&
      isPlatformBrowser(this.platformId) &&
      !!localStorage.getItem(TOKEN_STORAGE_KEY)
    ) {
      return numericId;
    }
    return null;
  }

  rejectOrCancelContract(contractId: string, actorName: string, reason: string): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'cancelada')) return;

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'cancelada',
          executionNotes: reason || c.executionNotes,
          timeline: [
            ...c.timeline,
            {
              id: `tl-${Date.now()}`,
              status: 'cancelada',
              label: 'Cancelada',
              actor: actorName,
              timestamp: 'Ahora',
              note: reason,
            },
          ],
        };
      }),
    );

    const numericId = this.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.cancelContract(numericId, reason).subscribe({
        error: (err) => {
          const msg = err?.error?.message || 'No se pudo cancelar la solicitud en el servidor.';
          this.pushToast('error', msg);
          this.syncContractsFromBackend();
        },
      });
    }

    this.pushToast('info', `Solicitud ${contract.code} cancelada.`);
  }

  startTechnicianRoute(contractId: string): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'en_camino')) return;
    const pro = this.professionals().find((p) => p.id === contract.proId);
    const origin = pro?.location ?? contract.proCurrentLocation;
    const distance = calculateDistanceKm(origin, contract.clientLocation);
    const nextProgress = 30;
    const nextCoord = interpolateCoordinate(origin, contract.clientLocation, nextProgress);

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'en_camino',
          routeProgress: nextProgress,
          proCurrentLocation: nextCoord,
          etaMinutes: calculateEtaMinutes(distance, nextProgress),
          timeline: [
            ...c.timeline,
            {
              id: `tl-${Date.now()}`,
              status: 'en_camino',
              label: 'Técnico en camino',
              actor: c.proName,
              timestamp: 'Ahora',
            },
          ],
        };
      }),
    );

    const numericId = this.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.startRoute(numericId).subscribe({ error: () => {} });
    }

    this.pushNotification(
      'cliente',
      'Técnico en camino',
      `${contract.proName} inició el traslado hacia ${contract.address}.`,
      'camino',
      contractId,
    );
    this.pushToast('success', 'Ruta iniciada. El cliente ya ve tu avance en el mapa.');
  }

  advanceTechnicianRoute(contractId: string, progressTarget?: number): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || contract.status !== 'en_camino') return;
    const pro = this.professionals().find((p) => p.id === contract.proId);
    const origin = pro?.location ?? { x: 40, y: 50 };
    const nextProgress = Math.min(100, progressTarget ?? contract.routeProgress + 35);
    const distance = calculateDistanceKm(origin, contract.clientLocation);
    const nextCoord = interpolateCoordinate(origin, contract.clientLocation, nextProgress);
    const eta = calculateEtaMinutes(distance, nextProgress);

    this.contracts.update((list) =>
      list.map((c) =>
        c.id === contractId
          ? {
              ...c,
              routeProgress: nextProgress,
              proCurrentLocation: nextCoord,
              etaMinutes: eta,
            }
          : c,
      ),
    );

    const numericId = this.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api
        .updateLocation(numericId, nextProgress, eta, nextCoord.x, nextCoord.y)
        .subscribe({ error: () => {} });
    }

    if (nextProgress >= 100) {
      this.pushNotification(
        'cliente',
        'El técnico llegó a tu domicilio',
        `${contract.proName} está en la puerta. Comparte el código ${contract.verificationCode} para iniciar.`,
        'camino',
        contractId,
      );
      this.pushToast('info', 'Llegada registrada. Cliente notificado con código de verificación.');
    }
  }

  startExecution(contractId: string, enteredCode?: string): boolean {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'en_ejecucion')) return false;

    if (enteredCode && enteredCode.trim() !== contract.verificationCode) {
      this.pushToast('error', `Código incorrecto. Verifica con el cliente (${contract.verificationCode}).`);
      return false;
    }

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'en_ejecucion',
          routeProgress: 100,
          proCurrentLocation: { ...c.clientLocation },
          etaMinutes: 0,
          timeline: [
            ...c.timeline,
            {
              id: `tl-${Date.now()}`,
              status: 'en_ejecucion',
              label: `Trabajo iniciado (código ${c.verificationCode} verificado)`,
              actor: c.proName,
              timestamp: 'Ahora',
            },
          ],
        };
      }),
    );

    const numericId = this.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.startExecution(numericId, enteredCode).subscribe({ error: () => {} });
    }

    this.pushToast('success', 'Trabajo en ejecución.');
    return true;
  }

  toggleChecklistItem(contractId: string, itemId: string): void {
    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          checklist: c.checklist.map((item) =>
            item.id === itemId ? { ...item, done: !item.done } : item,
          ),
        };
      }),
    );
  }

  addExecutionEvidence(
    contractId: string,
    payload: {
      beforePhoto?: string;
      afterPhoto?: string;
      materialName?: string;
      materialCost?: number;
      notes?: string;
      adjustmentAmount?: number;
      adjustmentReason?: string;
    },
  ): void {
    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        const materials =
          payload.materialName && payload.materialCost
            ? [
                ...c.materials,
                { id: `mat-${Date.now()}`, name: payload.materialName, cost: payload.materialCost },
              ]
            : c.materials;
        return {
          ...c,
          beforePhotos: payload.beforePhoto
            ? [...c.beforePhotos, payload.beforePhoto]
            : c.beforePhotos,
          afterPhotos: payload.afterPhoto ? [...c.afterPhotos, payload.afterPhoto] : c.afterPhotos,
          materials,
          executionNotes: payload.notes ?? c.executionNotes,
          extraAdjustmentAmount:
            payload.adjustmentAmount !== undefined
              ? payload.adjustmentAmount
              : c.extraAdjustmentAmount,
          extraAdjustmentReason: payload.adjustmentReason ?? c.extraAdjustmentReason,
        };
      }),
    );
    this.pushToast('success', 'Registro técnico de ejecución actualizado.');
  }

  approveExtraAdjustment(contractId: string): void {
    this.contracts.update((list) =>
      list.map((c) => (c.id === contractId ? { ...c, extraAdjustmentApproved: true } : c)),
    );
    this.pushToast('success', 'Ajuste de monto aprobado por el cliente.');
  }

  completeWork(contractId: string): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'completada')) return;

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'completada',
          beforePhotos: c.beforePhotos.length ? c.beforePhotos : [HERO_BANNER_IMAGE],
          afterPhotos: c.afterPhotos.length ? c.afterPhotos : [WORK_SAMPLE_IMAGE],
          timeline: [
            ...c.timeline,
            {
              id: `tl-${Date.now()}`,
              status: 'completada',
              label: 'Trabajo completado por técnico',
              actor: c.proName,
              timestamp: 'Ahora',
            },
          ],
        };
      }),
    );

    const numericId = this.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.completeWork(numericId).subscribe({ error: () => {} });
    }

    this.pushNotification(
      'cliente',
      'Trabajo terminado',
      `${contract.proName} marcó ${contract.code} como completado. Confirma y procede al pago.`,
      'completado',
      contractId,
    );
    this.pushToast('success', 'Servicio marcado como completado.');
  }

  payAndRateContract(
    contractId: string,
    payload: {
      paymentMethod: PaymentMethod;
      rating: number;
      comment: string;
      tags: string[];
      recommended: boolean;
      reviewPhoto?: string;
    },
  ): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract) return;
    if (!['completada', 'pagada'].includes(contract.status)) return;

    const total = calculateTotalContractAmount(
      contract.agreedAmount,
      contract.extraAdjustmentAmount,
      contract.extraAdjustmentApproved,
    );
    const commission = calculateCommission(total, contract.commissionRate);
    const net = calculateNetPayout(total, contract.commissionRate);
    const receipt = contract.receiptNumber ?? `BOL-SH-${Math.floor(10000 + Math.random() * 89999)}`;

    const review: ReviewItem = {
      id: `rev-${Date.now()}`,
      contractId,
      authorId: contract.clientId,
      authorName: contract.clientName,
      authorRole: 'cliente',
      rating: payload.rating,
      comment: payload.comment,
      tags: payload.tags,
      recommended: payload.recommended,
      photoUrl: payload.reviewPhoto,
      createdAt: '2026-11-17',
    };

    const numericId = this.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.payContract(numericId, payload.paymentMethod).subscribe({
        next: (paidResp) => {
          const paidMapped = this.mapBackendContract(paidResp);
          this.contracts.update((list) =>
            list.map((c) => (c.id === paidMapped.id ? { ...c, ...paidMapped } : c)),
          );
          this.api
            .reviewFromClient(numericId, {
              rating: payload.rating,
              comment: payload.comment,
              tags: payload.tags,
              recommended: payload.recommended,
            })
            .subscribe({
              next: (ratedResp) => {
                const ratedMapped = this.mapBackendContract(ratedResp);
                this.contracts.update((list) =>
                  list.map((c) => (c.id === ratedMapped.id ? { ...c, ...ratedMapped } : c)),
                );
              },
              error: () => {},
            });
        },
        error: (err) => {
          const msg = err?.error?.message || 'No se pudo registrar el pago en el servidor.';
          this.pushToast('error', msg);
          this.syncContractsFromBackend();
        },
      });
    }

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'calificada',
          paymentMethod: payload.paymentMethod,
          paidAt: '2026-11-17 Ahora',
          receiptNumber: receipt,
          clientRating: payload.rating,
          clientReview: review,
          timeline: [
            ...c.timeline,
            {
              id: `tl-pay-${Date.now()}`,
              status: 'pagada',
              label: `Pagado S/ ${total.toFixed(2)} (${payload.paymentMethod})`,
              actor: c.clientName,
              timestamp: 'Ahora',
            },
            {
              id: `tl-rate-${Date.now() + 1}`,
              status: 'calificada',
              label: `Calificado ${payload.rating}.0 estrellas`,
              actor: c.clientName,
              timestamp: 'Ahora',
            },
          ],
        };
      }),
    );

    // Update Professional stats & review list
    this.professionals.update((list) =>
      list.map((p) => {
        if (p.id !== contract.proId) return p;
        const nextAvg = recalculateAverageRating(p.rating, p.reviewCount, payload.rating);
        const nextReviews = [review, ...p.reviews];
        return {
          ...p,
          rating: nextAvg.rating,
          reviewCount: nextAvg.reviewCount,
          completedJobs: p.completedJobs + 1,
          reviews: nextReviews,
          recommendPercent: recalculateRecommendRate(nextReviews),
        };
      }),
    );

    // Record Wallet Transaction
    this.walletTransactions.update((list) => [
      {
        id: `wt-${Date.now()}`,
        proId: contract.proId,
        type: 'ingreso',
        description: `${contract.code} · ${contract.title} (${contract.clientName})`,
        grossAmount: total,
        commissionAmount: commission,
        netAmount: net,
        date: '2026-11-17',
        status: 'completado',
      },
      ...list,
    ]);

    this.pushNotification(
      'profesional',
      'Pago y reseña recibidos',
      `${contract.clientName} pagó S/ ${total.toFixed(2)} y calificó con ${payload.rating} estrellas.`,
      'resena',
      contractId,
    );
    this.pushToast('success', `Pago confirmado (${receipt}) y reseña publicada.`);
  }

  rateClientFromPro(contractId: string, rating: number, comment: string): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract) return;

    this.contracts.update((list) =>
      list.map((c) =>
        c.id === contractId
          ? { ...c, proRatingToClient: rating, proCommentToClient: comment }
          : c,
      ),
    );

    this.clients.update((list) =>
      list.map((cli) => {
        if (cli.id !== contract.clientId) return cli;
        const nextAvg = recalculateAverageRating(cli.rating, cli.reviewCount, rating);
        return {
          ...cli,
          rating: nextAvg.rating,
          reviewCount: nextAvg.reviewCount,
        };
      }),
    );
    this.pushToast('success', `Calificación de ${rating} estrellas guardada para ${contract.clientName}.`);
  }

  toggleProAvailability(): void {
    const proId = this.activeProId();
    this.professionals.update((list) =>
      list.map((p) => (p.id === proId ? { ...p, availableNow: !p.availableNow } : p)),
    );
  }

  updateProProfile(
    proId: string,
    payload: {
      bio: string;
      baseRate: number;
      schedule: string;
      specialties: string[];
      coverageDistricts: string[];
    },
  ): void {
    this.professionals.update((list) =>
      list.map((p) =>
        p.id === proId
          ? {
              ...p,
              bio: payload.bio,
              baseRate: payload.baseRate,
              schedule: payload.schedule,
              specialties: payload.specialties.length ? payload.specialties : p.specialties,
              primarySpecialty: payload.specialties[0] ?? p.primarySpecialty,
              coverageDistricts: payload.coverageDistricts.length
                ? payload.coverageDistricts
                : p.coverageDistricts,
            }
          : p,
      ),
    );
    this.pushToast('success', 'Perfil profesional y zonas de cobertura actualizados.');
  }

  addPortfolioWork(proId: string, title: string, description: string, district: string): void {
    this.professionals.update((list) =>
      list.map((p) =>
        p.id === proId
          ? {
              ...p,
              portfolio: [
                {
                  id: `pf-${Date.now()}`,
                  title,
                  description,
                  imageUrl: WORK_SAMPLE_IMAGE,
                  completedDate: '2026-11-17',
                  district,
                },
                ...p.portfolio,
              ],
            }
          : p,
      ),
    );
    this.pushToast('success', 'Trabajo agregado a tu galería de portafolio.');
  }

  withdrawFromWallet(amount: number, accountAlias: string): boolean {
    if (!Number.isFinite(amount) || amount <= 0 || amount > this.proWalletBalance()) {
      this.pushToast('error', 'Monto inválido o saldo insuficiente para retiro.');
      return false;
    }

    const hasToken = isPlatformBrowser(this.platformId) && !!localStorage.getItem(TOKEN_STORAGE_KEY);
    if (hasToken) {
      this.api.withdrawWallet(amount, accountAlias).subscribe({
        next: () => {
          this.syncWalletFromBackend();
          this.pushToast('success', `Retiro de S/ ${amount.toFixed(2)} procesado.`);
        },
        error: (err) => {
          const msg = err?.error?.message || 'No se pudo procesar el retiro.';
          this.pushToast('error', msg);
        },
      });
      return true;
    }

    const proId = this.activePro()?.id ?? this.activeProId();
    this.walletTransactions.update((list) => [
      {
        id: `wt-${Date.now()}`,
        proId,
        type: 'retiro',
        description: `Retiro a ${accountAlias}`,
        grossAmount: -amount,
        commissionAmount: 0,
        netAmount: -amount,
        date: new Date().toISOString().slice(0, 10),
        status: 'completado',
      },
      ...list,
    ]);
    this.pushToast('success', `Retiro de S/ ${amount.toFixed(2)} procesado.`);
    return true;
  }

  sendChatMessage(contractId: string, text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    const role = this.activeRole();
    const senderName =
      role === 'cliente'
        ? (this.activeClient()?.name ?? 'Cliente')
        : role === 'profesional'
          ? (this.activePro()?.name ?? 'Profesional')
          : 'Mediación ServiceHub';

    this.chats.update((list) => [
      ...list,
      {
        id: `msg-${Date.now()}`,
        contractId,
        senderRole: role,
        senderName,
        text: trimmed,
        timestamp: 'Ahora',
      },
    ]);
  }

  submitReport(payload: {
    contractId: string;
    reporterRole: 'cliente' | 'profesional';
    reason: string;
    description: string;
    evidenceFiles: string[];
  }): void {
    const contract = this.contracts().find((c) => c.id === payload.contractId);
    if (!contract) return;

    const reporterId = payload.reporterRole === 'cliente' ? contract.clientId : contract.proId;
    const reporterName = payload.reporterRole === 'cliente' ? contract.clientName : contract.proName;
    const reportedId = payload.reporterRole === 'cliente' ? contract.proId : contract.clientId;
    const reportedName = payload.reporterRole === 'cliente' ? contract.proName : contract.clientName;
    const reportedRole = payload.reporterRole === 'cliente' ? 'profesional' : 'cliente';

    const newReport: ClientReport = {
      id: `rep-${Date.now()}`,
      contractId: contract.id,
      reporterRole: payload.reporterRole,
      reporterId,
      reporterName,
      reportedId,
      reportedName,
      reportedRole,
      reason: payload.reason,
      description: payload.description,
      evidenceFiles: payload.evidenceFiles.length ? payload.evidenceFiles : ['evidencia_adjunta.jpg'],
      status: 'pendiente',
      createdAt: '2026-11-17',
    };

    this.reports.update((list) => [newReport, ...list]);
    this.pushNotification(
      'admin',
      'Nuevo reporte para revisión',
      `${reporterName} reportó a ${reportedName}: ${payload.reason}.`,
      'sistema',
      contract.id,
    );
    this.pushToast('info', 'Reporte enviado al equipo de confianza y seguridad.');
  }

  openDispute(contractId: string, reason: string, statement: string): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract) return;
    this.contracts.update((list) =>
      list.map((c) =>
        c.id === contractId
          ? {
              ...c,
              status: 'en_disputa',
              timeline: [
                ...c.timeline,
                {
                  id: `tl-${Date.now()}`,
                  status: 'en_disputa',
                  label: 'Disputa abierta',
                  actor: this.currentUserName(),
                  timestamp: 'Ahora',
                  note: reason,
                },
              ],
            }
          : c,
      ),
    );
    this.disputes.update((list) => [
      {
        id: `disp-${Date.now()}`,
        contractId,
        contractCode: contract.code,
        clientName: contract.clientName,
        proName: contract.proName,
        amountInDispute: contract.agreedAmount,
        reason,
        clientStatement: statement,
        proStatement: 'Pendiente de descargo técnico.',
        status: 'abierta',
        createdAt: '2026-11-17',
      },
      ...list,
    ]);
    this.pushToast('info', `Caso de disputa abierto para ${contract.code}.`);
  }

  // Admin actions
  reviewProfessional(proId: string, decision: ProApprovalStatus, note: string): void {
    this.professionals.update((list) =>
      list.map((p) => {
        if (p.id !== proId) return p;
        const approved = decision === 'aprobado';
        return {
          ...p,
          approvalStatus: decision,
          verifiedByHub: approved,
          approvalNote: note,
          documents: {
            ...p.documents,
            dniVerified: approved || p.documents.dniVerified,
            policeRecordVerified: approved || p.documents.policeRecordVerified,
            specialtyCertVerified: approved || p.documents.specialtyCertVerified,
          },
        };
      }),
    );

    const pro = this.professionals().find((p) => p.id === proId);
    const labelMap: Record<ProApprovalStatus, string> = {
      aprobado: 'Aprobación de profesional',
      rechazado: 'Rechazo de solicitud',
      mas_info: 'Solicitud de información adicional',
      pendiente: 'Pendiente',
    };
    this.addAudit(labelMap[decision], `${pro?.name ?? proId}${note ? ` (${note})` : ''}`);
    this.pushNotification(
      'profesional',
      `Validación: ${labelMap[decision]}`,
      note || `Estado de verificación actualizado a ${decision}.`,
      'sistema',
    );
    this.pushToast('success', `${pro?.name ?? 'Profesional'} actualizado a: ${decision}.`);
  }

  setUserAccountStatus(
    role: 'cliente' | 'profesional',
    userId: string,
    status: 'activo' | 'suspendido' | 'bloqueado',
  ): void {
    if (role === 'cliente') {
      this.clients.update((list) =>
        list.map((c) => (c.id === userId ? { ...c, accountStatus: status } : c)),
      );
    } else {
      this.professionals.update((list) =>
        list.map((p) => (p.id === userId ? { ...p, accountStatus: status } : p)),
      );
    }
    this.addAudit(`Cuenta ${status}`, `${role} ${userId}`);
    this.pushToast('info', `Estado de cuenta actualizado a "${status}".`);
  }

  resolveReport(
    reportId: string,
    resolution: 'sancionado' | 'advertido' | 'descartado',
    note: string,
  ): void {
    const report = this.reports().find((r) => r.id === reportId);
    if (!report) return;

    this.reports.update((list) =>
      list.map((r) =>
        r.id === reportId ? { ...r, status: resolution, adminResolutionNote: note } : r,
      ),
    );

    if (resolution === 'sancionado') {
      this.setUserAccountStatus(report.reportedRole, report.reportedId, 'bloqueado');
    }
    this.addAudit(`Reporte ${resolution}`, `${report.reportedName} · ${note}`);
    this.pushToast('success', `Reporte resuelto: ${resolution}.`);
  }

  resolveDispute(
    disputeId: string,
    status: DisputeCase['status'],
    refundPercent: number,
    note: string,
  ): void {
    const disp = this.disputes().find((d) => d.id === disputeId);
    if (!disp) return;

    this.disputes.update((list) =>
      list.map((d) =>
        d.id === disputeId ? { ...d, status, refundPercent, resolutionNote: note } : d,
      ),
    );
    const nextContractStatus: ContractStatus =
      status === 'resuelta_reembolso' ? 'cancelada' : 'completada';
    this.contracts.update((list) =>
      list.map((c) =>
        c.id === disp.contractId
          ? {
              ...c,
              status: nextContractStatus,
              timeline: [
                ...c.timeline,
                {
                  id: `tl-${Date.now()}`,
                  status: nextContractStatus,
                  label: `Disputa mediada (${refundPercent}% reembolso)`,
                  actor: 'Administrador ServiceHub',
                  timestamp: 'Ahora',
                  note,
                },
              ],
            }
          : c,
      ),
    );
    this.addAudit('Mediación de disputa', `${disp.contractCode} · ${status}`);
    this.pushToast('success', `Disputa ${disp.contractCode} resuelta.`);
  }

  updatePlatformConfig(updated: PlatformConfig): void {
    this.config.set(updated);
    this.addAudit(
      'Configuración actualizada',
      `Comisión ${updated.commissionPercent}% · ${updated.categories.length} categorías`,
    );
    this.pushToast('success', 'Configuración de plataforma guardada.');
  }

  markNotificationsRead(): void {
    const role = this.activeRole();
    this.notifications.update((list) =>
      list.map((n) => (n.targetRole === role ? { ...n, read: true } : n)),
    );
  }

  triggerSosAlert(contractId: string): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    this.addAudit(
      'Alerta SOS activada',
      `Contrato ${contract?.code ?? contractId} · Ubicación compartida con central y contacto de emergencia`,
    );
    this.pushNotification(
      'admin',
      'Alerta SOS de seguridad',
      `Se activó protocolo SOS en ${contract?.code ?? 'servicio activo'}. Ubicación en seguimiento.`,
      'sistema',
      contractId,
    );
    this.pushToast(
      'info',
      'Ubicación en vivo compartida con la central de seguridad ServiceHub y contacto de confianza.',
    );
  }

  getStatusText(status: ContractStatus): string {
    return getStatusLabel(status);
  }

  getDistanceForPro(pro: ProfessionalProfile): number {
    const origin = this.activeClient()?.location ?? { x: 45, y: 63 };
    return calculateDistanceKm(origin, pro.location);
  }

  dismissToast(id: string): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private pushToast(tone: ToastMessage['tone'], text: string): void {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.toasts.update((list) => [...list.slice(-2), { id, tone, text }]);
    setTimeout(() => this.dismissToast(id), 4200);
  }

  private pushNotification(
    targetRole: UserRole,
    title: string,
    message: string,
    type: AppNotification['type'],
    contractId?: string,
  ): void {
    this.notifications.update((list) => [
      {
        id: `not-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        targetRole,
        title,
        message,
        type,
        contractId,
        read: false,
        createdAt: 'Ahora',
      },
      ...list,
    ]);
  }

  private addAudit(action: string, target: string): void {
    this.auditLogs.update((list) => [
      {
        id: `aud-${Date.now()}`,
        actor: this.currentUserName(),
        action,
        target,
        timestamp: '2026-11-17 Ahora',
      },
      ...list,
    ]);
  }
}
