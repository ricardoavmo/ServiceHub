import { Injectable, computed, inject } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import {
  CatalogFilterState,
  ClientProfile,
  ContractStatus,
  DEFAULT_LIMA_CENTER,
  DisputeCase,
  GeoPoint,
  PaymentMethod,
  PlatformConfig,
  ProApprovalStatus,
  ProfessionalProfile,
  ServiceContract,
  UrgencyLevel,
  UserRole,
} from '../models/servicehub.models';
import { AdminStore } from '../stores/admin.store';
import { AuthStore } from '../stores/auth.store';
import { CatalogStore } from '../stores/catalog.store';
import { ChatStore } from '../stores/chat.store';
import { ContractsStore } from '../stores/contracts.store';
import { NotificationsStore, ToastMessage } from '../stores/notifications.store';
import { WalletStore } from '../stores/wallet.store';
import { ApiService, BackendSolicitudResponse } from './api.service';
import { WsService } from './ws.service';

export type { ToastMessage } from '../stores/notifications.store';

/**
 * Fachada de compatibilidad de ServiceHub que coordina los 7 stores por dominio:
 * AuthStore, CatalogStore, ContractsStore, ChatStore, WalletStore, AdminStore y NotificationsStore.
 */
@Injectable({ providedIn: 'root' })
export class ServiceHubStore {
  private readonly api = inject(ApiService);
  private readonly ws = inject(WsService);
  private readonly i18n = inject(I18nService);

  readonly authStore = inject(AuthStore);
  readonly catalogStore = inject(CatalogStore);
  readonly contractsStore = inject(ContractsStore);
  readonly chatStore = inject(ChatStore);
  readonly walletStore = inject(WalletStore);
  readonly adminStore = inject(AdminStore);
  readonly notificationsStore = inject(NotificationsStore);

  // Señales re-expuestas de AuthStore
  readonly activeRole = this.authStore.activeRole;
  readonly activeClientId = this.authStore.activeClientId;
  readonly activeProId = this.authStore.activeProId;
  readonly isAuthenticated = this.authStore.isAuthenticated;
  readonly currentUserName = this.authStore.currentUserName;
  readonly onboardingActive = this.authStore.onboardingActive;
  readonly onboardingRole = this.authStore.onboardingRole;
  readonly onboardingStep = this.authStore.onboardingStep;

  // Señales re-expuestas de CatalogStore
  readonly isLoadingCatalog = this.catalogStore.isLoadingCatalog;
  readonly config = this.catalogStore.config;
  readonly professionals = this.catalogStore.professionals;
  readonly clients = this.catalogStore.clients;
  readonly specialtiesList = this.catalogStore.specialtiesList;
  readonly districtsList = this.catalogStore.districtsList;
  readonly catalogFilters = this.catalogStore.catalogFilters;
  readonly citiesList = this.catalogStore.citiesList;
  readonly activeClient = this.catalogStore.activeClient;
  readonly activePro = this.catalogStore.activePro;
  readonly approvedProfessionals = this.catalogStore.approvedProfessionals;
  readonly filteredProfessionals = this.catalogStore.filteredProfessionals;
  readonly pendingApprovalPros = this.catalogStore.pendingApprovalPros;

  // Señales re-expuestas de ContractsStore, ChatStore, WalletStore, AdminStore y NotificationsStore
  readonly contracts = this.contractsStore.contracts;
  readonly clientContracts = this.contractsStore.clientContracts;
  readonly proContracts = this.contractsStore.proContracts;
  readonly chats = this.chatStore.chats;

  readonly walletTransactions = this.walletStore.walletTransactions;
  readonly proWalletAvailableBackend = this.walletStore.proWalletAvailableBackend;
  readonly proWalletHeld = this.walletStore.proWalletHeld;
  readonly proWalletInWithdrawal = this.walletStore.proWalletInWithdrawal;
  readonly proMinWithdrawal = this.walletStore.proMinWithdrawal;
  readonly proBankAccounts = this.walletStore.proBankAccounts;
  readonly proWithdrawals = this.walletStore.proWithdrawals;
  readonly proWalletBalance = this.walletStore.proWalletBalance;

  readonly notifications = this.notificationsStore.notifications;
  readonly toasts = this.notificationsStore.toasts;
  readonly roleNotifications = this.notificationsStore.createRoleNotificationsComputed(
    this.activeRole,
  );
  readonly unreadNotificationsCount = computed(
    () => this.roleNotifications().filter((n) => !n.read).length,
  );

  readonly reports = this.adminStore.reports;
  readonly disputes = this.adminStore.disputes;
  readonly auditLogs = this.adminStore.auditLogs;
  readonly adminStats = this.adminStore.adminStats;

  constructor() {
    if (this.authStore.isBrowser()) {
      this.bootstrapFromBackend();
    } else {
      this.authStore.markSessionReady();
    }
  }

  ensureSessionReady(): Promise<void> {
    return this.authStore.ensureSessionReady();
  }

  getHomeRouteForRole(role: UserRole = this.activeRole()): string {
    return this.authStore.getHomeRouteForRole(role);
  }

  startOnboarding(role: 'cliente' | 'profesional'): void {
    this.authStore.startOnboarding(role);
  }

  closeOnboarding(): void {
    this.authStore.closeOnboarding();
  }

  setOnboardingStep(step: number): void {
    this.authStore.setOnboardingStep(step);
  }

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

  loginWithBackend(
    username: string,
    password: string,
    _fallbackRole?: UserRole,
    onSuccess?: (role: UserRole) => void,
    onError?: (info: {
      message: string;
      status?: number;
      remainingAttempts?: number;
      maxAttempts?: number;
      retryAfterSeconds?: number;
    }) => void,
  ): void {
    this.api.login(username, password).subscribe({
      next: (resp) => {
        if (resp.token) {
          this.authStore.setStoredToken(resp.token);
        }
        const role: UserRole =
          resp.rol === 'ADMIN' ? 'admin' : resp.rol === 'TECNICO' ? 'profesional' : 'cliente';
        this.isAuthenticated.set(true);
        this.activeRole.set(role);
        this.currentUserName.set(resp.nombre || resp.username);
        this.i18n.hydrateFromProfile(resp.preferredLanguage);
        if (resp.clienteId) {
          this.activeClientId.set(String(resp.clienteId));
          this.activeProId.set('');
          this.syncActiveClientFromBackend(resp.clienteId);
          this.syncAvailableProsFromBackend();
        } else if (resp.tecnicoId) {
          this.activeProId.set(String(resp.tecnicoId));
          this.activeClientId.set('');
          this.syncOwnProFromBackend();
        } else {
          this.activeClientId.set('');
          this.activeProId.set('');
          this.syncAvailableProsFromBackend();
        }
        this.syncContractsFromBackend();
        this.syncNotificationsFromBackend(role);
        if (role === 'profesional') this.syncWalletFromBackend();
        this.authStore.markSessionReady();
        this.pushToast('success', `Sesión iniciada como ${resp.nombre || resp.username}.`);
        onSuccess?.(role);
      },
      error: (err) => {
        const body = err?.error ?? {};
        const retryHeader = err?.headers?.get?.('Retry-After');
        const retryAfterSeconds =
          typeof body.retryAfterSeconds === 'number'
            ? body.retryAfterSeconds
            : retryHeader
              ? Number(retryHeader)
              : undefined;
        const msg =
          body.message ||
          body.error ||
          'Credenciales inválidas o no se pudo conectar. Inténtalo nuevamente.';
        this.pushToast('error', msg);
        onError?.({
          message: msg,
          status: err?.status,
          remainingAttempts: typeof body.remainingAttempts === 'number' ? body.remainingAttempts : undefined,
          maxAttempts: typeof body.maxAttempts === 'number' ? body.maxAttempts : undefined,
          retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
        });
      },
    });
  }

  logout(): void {
    this.authStore.clearStoredToken();
    this.ws.disconnect(true);
    this.isAuthenticated.set(false);
    this.onboardingActive.set(false);
    this.activeRole.set('cliente');
    this.currentUserName.set('Invitado');
    this.activeClientId.set('');
    this.activeProId.set('');
    this.contracts.set([]);
    this.walletTransactions.set([]);
    this.chats.set([]);
    this.syncAvailableProsFromBackend();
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
      bio?: string;
      aniosExperiencia?: number;
      tarifaBase?: number;
      horario?: string;
      dniUrl?: string;
      dniBackUrl?: string;
      policeRecordUrl?: string;
      specialtyCertUrl?: string;
      selfieUrl?: string;
      privacyAccepted?: boolean;
      privacyPolicyVersion?: string;
    },
    onDone?: (pendingApproval: boolean, registeredRole?: UserRole) => void,
  ): void {
    this.api.register(payload).subscribe({
      next: (resp) => {
        if (resp.token) {
          this.authStore.setStoredToken(resp.token);
          const role: UserRole =
            resp.rol === 'ADMIN' ? 'admin' : resp.rol === 'TECNICO' ? 'profesional' : 'cliente';
          this.isAuthenticated.set(true);
          this.activeRole.set(role);
          this.currentUserName.set(resp.nombre || resp.username);
          this.i18n.hydrateFromProfile(resp.preferredLanguage);
          if (resp.clienteId) {
            this.activeClientId.set(String(resp.clienteId));
            this.activeProId.set('');
            this.syncActiveClientFromBackend(resp.clienteId);
            this.syncAvailableProsFromBackend();
          } else if (resp.tecnicoId) {
            this.activeProId.set(String(resp.tecnicoId));
            this.activeClientId.set('');
            this.syncOwnProFromBackend();
          } else {
            this.syncAvailableProsFromBackend();
          }
          this.syncContractsFromBackend();
          this.syncNotificationsFromBackend(role);
          if (role === 'profesional') {
            this.syncWalletFromBackend();
          }
          this.authStore.markSessionReady();
          if (role === 'cliente' || role === 'profesional') {
            this.startOnboarding(role);
          }
          this.pushToast(
            'success',
            resp.mensaje || 'Cuenta registrada e iniciada correctamente.',
          );
          onDone?.(false, role);
        } else {
          this.pushToast(
            'info',
            resp.mensaje || 'Registro recibido: tu cuenta de técnico está pendiente de aprobación.',
          );
          onDone?.(true, 'profesional');
        }
      },
      error: (err) => {
        const msg =
          err?.error?.error ||
          err?.error?.message ||
          'Error al registrar usuario. Verifica los datos.';
        this.pushToast('error', msg);
      },
    });
  }

  updateMyAccountProfile(
    payload: {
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
    },
    onDone?: (ok: boolean, errorMessage?: string) => void,
  ): void {
    this.api.updateMyProfile(payload).subscribe({
      next: (resp) => {
        if (resp.token) {
          this.authStore.setStoredToken(resp.token);
        }
        if (this.activeRole() === 'cliente') {
          this.syncOwnClientFromBackend();
        } else if (this.activeRole() === 'profesional') {
          this.syncOwnProFromBackend();
        }
        this.pushToast('success', 'Tu perfil se actualizó correctamente.');
        onDone?.(true);
      },
      error: (err) => {
        const msg =
          err?.error?.error ||
          err?.error?.message ||
          'No se pudieron guardar los cambios del perfil.';
        this.pushToast('error', msg);
        onDone?.(false, msg);
      },
    });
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
      location: { ...DEFAULT_LIMA_CENTER },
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
    this.adminStore.addAudit('Registro de cliente', newClient.name);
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
      avatarUrl: '',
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
      location: { ...DEFAULT_LIMA_CENTER },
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
    this.notificationsStore.pushNotification(
      'admin',
      'Nuevo profesional por aprobar',
      `${newPro.name} (${newPro.primarySpecialty}) subió sus documentos.`,
      'sistema',
    );
    this.adminStore.addAudit(
      'Solicitud de registro profesional',
      `${newPro.name} · ${newPro.primarySpecialty}`,
    );
    this.pushToast(
      'info',
      'Registro enviado. Tu perfil quedó en estado "Pendiente de aprobación" hasta validación del administrador.',
    );
    return newPro;
  }

  private bootstrapFromBackend(): void {
    this.contractsStore.subscribeToRealtimeSolicitudes();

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

    if (this.authStore.getStoredToken()) {
      this.api.me().subscribe({
        next: (resp) => {
          const role: UserRole =
            resp.rol === 'ADMIN' ? 'admin' : resp.rol === 'TECNICO' ? 'profesional' : 'cliente';
          this.isAuthenticated.set(true);
          this.activeRole.set(role);
          this.currentUserName.set(resp.nombre || resp.username);
          this.i18n.hydrateFromProfile(resp.preferredLanguage);
          if (resp.clienteId) {
            this.activeClientId.set(String(resp.clienteId));
            this.activeProId.set('');
            this.syncActiveClientFromBackend(resp.clienteId);
            this.syncAvailableProsFromBackend();
          } else if (resp.tecnicoId) {
            this.activeProId.set(String(resp.tecnicoId));
            this.activeClientId.set('');
            this.syncOwnProFromBackend();
          } else {
            this.syncAvailableProsFromBackend();
          }
          this.syncContractsFromBackend();
          this.syncNotificationsFromBackend(role);
          if (role === 'profesional') this.syncWalletFromBackend();
          this.authStore.markSessionReady();
        },
        error: () => {
          this.authStore.clearStoredToken();
          this.syncAvailableProsFromBackend();
          this.authStore.markSessionReady();
        },
      });
    } else {
      this.syncAvailableProsFromBackend();
      this.authStore.markSessionReady();
    }

    this.catalogStore.loadPublicMetadata();
  }

  // Delegaciones a CatalogStore
  getDistrictsByCity(city: string): string[] {
    return this.catalogStore.getDistrictsByCity(city);
  }
  getCityForDistrict(district: string): string {
    return this.catalogStore.getCityForDistrict(district);
  }
  getDistanceForPro(pro: ProfessionalProfile): number {
    return this.catalogStore.getDistanceForPro(pro);
  }
  syncOwnProFromBackend(): void {
    this.catalogStore.syncOwnProFromBackend();
  }
  syncAvailableProsFromBackend(): void {
    this.catalogStore.syncAvailableProsFromBackend();
  }
  syncProByIdFromBackend(proId: string): void {
    this.catalogStore.syncProByIdFromBackend(proId);
  }
  syncActiveClientFromBackend(clientId: number): void {
    this.catalogStore.syncActiveClientFromBackend(clientId);
  }
  syncOwnClientFromBackend(): void {
    this.catalogStore.syncOwnClientFromBackend();
  }
  syncFavoritesFromBackend(): void {
    this.catalogStore.syncFavoritesFromBackend();
  }
  syncProPortfolioFromBackend(proId: string): void {
    this.catalogStore.syncProPortfolioFromBackend(proId);
  }
  syncProReviewsFromBackend(proId: string): void {
    this.catalogStore.syncProReviewsFromBackend(proId);
  }
  updateCatalogFilters(partial: Partial<CatalogFilterState>): void {
    this.catalogStore.updateCatalogFilters(partial);
  }
  resetCatalogFilters(): void {
    this.catalogStore.resetCatalogFilters();
  }
  toggleFavoritePro(proId: string): void {
    this.catalogStore.toggleFavoritePro(proId);
  }
  toggleProAvailability(): void {
    this.catalogStore.toggleProAvailability();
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
    this.catalogStore.updateProProfile(proId, payload);
  }
  addPortfolioWork(
    proId: string,
    title: string,
    description: string,
    district: string,
    imageUrl?: string,
  ): void {
    this.catalogStore.addPortfolioWork(proId, title, description, district, imageUrl);
  }
  updatePortfolioWork(
    proId: string,
    workId: string,
    title: string,
    description: string,
    district: string,
    imageUrl?: string,
  ): void {
    this.catalogStore.updatePortfolioWork(proId, workId, title, description, district, imageUrl);
  }
  deletePortfolioWork(proId: string, workId: string): void {
    this.catalogStore.deletePortfolioWork(proId, workId);
  }
  deleteDistrict(id: number, nombre: string): void {
    this.catalogStore.deleteDistrict(id, nombre);
  }
  deleteCity(ciudad: string): void {
    this.catalogStore.deleteCity(ciudad);
  }

  // Delegaciones a ContractsStore
  syncContractsFromBackend(): void {
    this.contractsStore.syncContractsFromBackend();
  }
  loadContractDetail(contractId: string): void {
    this.contractsStore.loadContractDetail(contractId);
  }
  createServiceRequest(
    payload: {
      proId: string;
      title: string;
      description: string;
      district: string;
      address: string;
      clientLocation: GeoPoint;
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
    return this.contractsStore.createServiceRequest(payload, callbacks);
  }
  sendCounterOffer(
    contractId: string,
    byRole: 'cliente' | 'profesional',
    amount: number,
    comment: string,
  ): void {
    this.contractsStore.sendCounterOffer(contractId, byRole, amount, comment);
  }
  acceptOffer(contractId: string, actorRole: 'cliente' | 'profesional', ofertaId?: number): void {
    this.contractsStore.acceptOffer(contractId, actorRole, ofertaId);
  }
  rejectNegotiation(contractId: string, motivo?: string): void {
    this.contractsStore.rejectNegotiation(contractId, motivo);
  }
  rejectOrCancelContract(contractId: string, actorName: string, reason: string): void {
    this.contractsStore.rejectOrCancelContract(contractId, actorName, reason);
  }
  startTechnicianRoute(contractId: string): void {
    this.contractsStore.startTechnicianRoute(contractId);
  }
  sendTechnicianLocation(
    contractId: string,
    lat: number,
    lng: number,
    callbacks?: {
      onSuccess?: (resp: BackendSolicitudResponse) => void;
      onError?: (msg: string) => void;
    },
  ): void {
    this.contractsStore.sendTechnicianLocation(contractId, lat, lng, callbacks);
  }
  subscribeToContractTracking(contractId: string): void {
    this.contractsStore.subscribeToContractTracking(contractId);
  }
  startExecution(contractId: string, enteredCode?: string): boolean {
    return this.contractsStore.startExecution(contractId, enteredCode);
  }
  toggleChecklistItem(contractId: string, itemId: string): void {
    this.contractsStore.toggleChecklistItem(contractId, itemId);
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
    this.contractsStore.addExecutionEvidence(contractId, payload);
  }
  saveExecutionDetail(
    contractId: string,
    payload: {
      diagnosis?: string;
      notes?: string;
      extraAdjustmentAmount?: number;
      extraAdjustmentReason?: string;
    },
    options?: { silent?: boolean; skipReload?: boolean; onDone?: (ok: boolean) => void },
  ): void {
    this.contractsStore.saveExecutionDetail(contractId, payload, options);
  }
  addContractMaterial(contractId: string, name: string, cost: number): void {
    this.contractsStore.addContractMaterial(contractId, name, cost);
  }
  removeContractMaterial(contractId: string, materialId: string): void {
    this.contractsStore.removeContractMaterial(contractId, materialId);
  }
  approveExtraAdjustment(contractId: string): void {
    this.contractsStore.approveExtraAdjustment(contractId);
  }
  completeWork(contractId: string, onDone?: (ok: boolean) => void): void {
    this.contractsStore.completeWork(contractId, onDone);
  }
  payAndRateContract(
    contractId: string,
    payload: {
      paymentMethod: PaymentMethod;
      paymentToken?: string;
      idempotencyKey?: string;
      email?: string;
      rating: number;
      comment: string;
      tags: string[];
      recommended: boolean;
      reviewPhoto?: string;
    },
  ): void {
    this.contractsStore.payAndRateContract(contractId, payload);
  }
  rateClientFromPro(contractId: string, rating: number, comment: string): void {
    this.contractsStore.rateClientFromPro(contractId, rating, comment);
  }
  confirmEscrowRelease(contractId: string): void {
    this.contractsStore.confirmEscrowRelease(contractId);
  }
  getStatusText(status: ContractStatus): string {
    return this.contractsStore.getStatusText(status);
  }

  // Delegaciones a ChatStore
  loadChatMessages(contractId: string): void {
    this.chatStore.loadChatMessages(contractId);
  }
  sendChatMessage(contractId: string, text: string): void {
    this.chatStore.sendChatMessage(contractId, text);
  }

  // Delegaciones a WalletStore
  syncWalletFromBackend(): void {
    this.walletStore.syncWalletFromBackend();
  }
  registerBankAccount(
    payload: {
      banco: string;
      tipoCuenta: string;
      numeroCuenta: string;
      titular: string;
      documentoTitular: string;
    },
    onDone?: (ok: boolean, errorMessage?: string) => void,
  ): void {
    this.walletStore.registerBankAccount(payload, onDone);
  }
  withdrawFromWallet(amount: number, accountAlias?: string, cuentaBancariaId?: number): boolean {
    return this.walletStore.withdrawFromWallet(amount, accountAlias, cuentaBancariaId);
  }

  // Delegaciones a NotificationsStore
  syncNotificationsFromBackend(role: UserRole): void {
    this.notificationsStore.syncNotificationsFromBackend(role, !!this.authStore.getStoredToken());
  }
  markNotificationsRead(): void {
    this.notificationsStore.markNotificationsRead(
      this.activeRole(),
      !!this.authStore.getStoredToken(),
    );
  }
  dismissToast(id: string): void {
    this.notificationsStore.dismissToast(id);
  }
  pushToast(tone: ToastMessage['tone'], text: string): void {
    this.notificationsStore.pushToast(tone, text);
  }

  // Delegaciones a AdminStore
  syncPendingProsFromBackend(): void {
    this.adminStore.syncPendingProsFromBackend();
  }
  reviewProfessional(proId: string, decision: ProApprovalStatus, note: string): void {
    this.adminStore.reviewProfessional(proId, decision, note);
  }
  verifyProIdentity(proId: string): void {
    this.adminStore.verifyProIdentity(proId);
  }
  setUserAccountStatus(
    role: 'cliente' | 'profesional',
    userId: string,
    status: 'activo' | 'suspendido' | 'bloqueado',
  ): void {
    this.adminStore.setUserAccountStatus(role, userId, status);
  }
  submitReport(payload: {
    contractId: string;
    reporterRole: 'cliente' | 'profesional';
    reason: string;
    description: string;
    evidenceFiles: string[];
  }): void {
    this.adminStore.submitReport(payload);
  }
  openDispute(contractId: string, reason: string, statement: string): void {
    this.adminStore.openDispute(contractId, reason, statement);
  }
  resolveReport(
    reportId: string,
    resolution: 'sancionado' | 'advertido' | 'descartado',
    note: string,
  ): void {
    this.adminStore.resolveReport(reportId, resolution, note);
  }
  resolveDispute(
    disputeId: string,
    status: DisputeCase['status'],
    refundPercent: number,
    note: string,
  ): void {
    this.adminStore.resolveDispute(disputeId, status, refundPercent, note);
  }
  updatePlatformConfig(updated: PlatformConfig): void {
    this.adminStore.updatePlatformConfig(updated);
  }
  triggerSosAlert(contractId: string): void {
    this.adminStore.triggerSosAlert(contractId);
  }
}
