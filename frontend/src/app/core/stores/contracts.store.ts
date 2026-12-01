import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  calculateCommission,
  calculateDistanceKm,
  calculateEtaMinutes,
  calculateNetPayout,
  calculateTotalContractAmount,
  canTransitionStatus,
  getStatusLabel,
  recalculateAverageRating,
  recalculateRecommendRate,
} from '../logic/contract-rules';
import {
  ContractStatus,
  DEFAULT_LIMA_CENTER,
  GeoPoint,
  PaymentMethod,
  ReviewItem,
  ServiceContract,
  UrgencyLevel,
  WORK_SAMPLE_IMAGE,
} from '../models/servicehub.models';
import { environment } from '../../../environments/environment';
import { ApiService, BackendSolicitudResponse } from '../services/api.service';
import { WsService } from '../services/ws.service';
import { AuthStore } from './auth.store';
import { CatalogStore } from './catalog.store';
import { ChatStore } from './chat.store';
import { NotificationsStore } from './notifications.store';
import { WalletStore } from './wallet.store';

const noop = (): void => undefined;

@Injectable({ providedIn: 'root' })
export class ContractsStore {
  private readonly api = inject(ApiService);
  private readonly ws = inject(WsService);
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogStore);
  private readonly chat = inject(ChatStore);
  private readonly wallet = inject(WalletStore);
  private readonly notifications = inject(NotificationsStore);
  private readonly backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');

  private resolveAssetUrl(url?: string): string | undefined {
    if (!url) return undefined;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/assets/')) {
      return url;
    }
    if (url.startsWith('/uploads/public/')) {
      const key = url.replace(/^\/uploads\//, '');
      return `${this.backendOrigin}/api/archivos/publicos/ver?key=${encodeURIComponent(key)}`;
    }
    return `${this.backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  readonly contracts = signal<ServiceContract[]>([]);
  private activeSolicitudTopics: string[] = [];

  constructor() {
    effect(() => {
      this.subscribeToRealtimeSolicitudes();
    });
  }

  readonly clientContracts = computed(() =>
    this.contracts().filter((c) => c.clientId === this.auth.activeClientId()),
  );

  readonly proContracts = computed(() => {
    const pro = this.catalog.activePro();
    const proId = pro?.id ?? this.auth.activeProId();
    return this.contracts().filter(
      (c) =>
        (proId && c.proId === proId) ||
        (!c.proId &&
          c.status === 'enviada' &&
          (!pro || c.proSpecialty.toLowerCase() === pro.primarySpecialty.toLowerCase())),
    );
  });

  getStatusText(status: ContractStatus): string {
    return getStatusLabel(status);
  }

  mapBackendStatus(raw: string): ContractStatus {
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
    return statusMap[raw] ?? 'enviada';
  }

  mapBackendContract(s: BackendSolicitudResponse): ServiceContract {
    const proId = s.tecnicoAsignadoId ? String(s.tecnicoAsignadoId) : '';
    const catalogAvatar = proId
      ? this.catalog.professionals().find((p) => p.id === proId)?.avatarUrl
      : undefined;
    return {
      id: String(s.id),
      code: s.codigo ?? `SH-${s.id}`,
      clientId: String(s.clienteId),
      clientName: s.clienteNombre,
      proId,
      proName: s.tecnicoNombre ?? 'Por asignar',
      proPhone: s.tecnicoTelefono ?? '',
      proSpecialty: s.especialidadNombre,
      proAvatarUrl: this.resolveAssetUrl(s.tecnicoAvatarUrl) ?? catalogAvatar ?? '',
      title: s.titulo,
      description: s.descripcion,
      district: s.distrito,
      address: s.direccionServicio,
      clientLocation: {
        lat: s.clienteLat ?? s.latitudServicio ?? DEFAULT_LIMA_CENTER.lat,
        lng: s.clienteLng ?? s.longitudServicio ?? DEFAULT_LIMA_CENTER.lng,
      },
      proCurrentLocation:
        s.proLat != null && s.proLng != null ? { lat: s.proLat, lng: s.proLng } : null,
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
      status: this.mapBackendStatus(s.estado),
      verificationCode: s.codigoVerificacion ?? '1234',
      problemPhotos: s.fotoUrl ? [s.fotoUrl] : [],
      beforePhotos: [],
      afterPhotos: [],
      checklist: [],
      materials: [],
      diagnosis: s.diagnostico ?? '',
      executionNotes: s.notasEjecucion ?? '',
      negotiationHistory: [],
      paymentMethod: s.metodoPago as PaymentMethod | undefined,
      paidAt: s.fechaPago,
      receiptNumber: s.numeroRecibo,
      paymentStatus: s.estadoPago,
      paymentProvider: s.proveedorPago,
      heldAmount: s.montoRetenido ?? 0,
      refundedAmount: s.montoReembolsado ?? 0,
      releasedAt: s.fechaLiberacion,
      timeline: [],
      createdAt: s.fechaSolicitud,
    };
  }

  subscribeToRealtimeSolicitudes(): void {
    const isAuth = this.auth.isAuthenticated();
    const role = this.auth.activeRole();
    const clientId = Number(this.auth.activeClientId());
    const proId = Number(this.auth.activeProId());
    const specId = this.catalog.activePro()?.primarySpecialtyId;

    const desiredTopics: string[] = [];
    if (isAuth && this.auth.getStoredToken()) {
      if (role === 'admin') {
        desiredTopics.push('/topic/admin/solicitudes');
      } else if (role === 'cliente') {
        if (Number.isFinite(clientId) && clientId > 0) {
          desiredTopics.push(`/topic/clientes/${clientId}/solicitudes`);
        }
      } else if (role === 'profesional') {
        if (Number.isFinite(proId) && proId > 0) {
          desiredTopics.push(`/topic/tecnicos/${proId}/solicitudes`);
        }
        if (specId && Number.isFinite(specId) && specId > 0) {
          desiredTopics.push(`/topic/especialidades/${specId}/solicitudes`);
        }
      }
    }

    for (const prevTopic of this.activeSolicitudTopics) {
      if (!desiredTopics.includes(prevTopic)) {
        this.ws.unsubscribe(prevTopic);
      }
    }

    for (const topic of desiredTopics) {
      if (!this.activeSolicitudTopics.includes(topic)) {
        this.ws.subscribe(topic, (payload: unknown) => {
          if (!this.auth.isAuthenticated()) return;
          const s = payload as BackendSolicitudResponse;
          if (!s || !s.id) return;
          this.applyRealtimeSolicitudUpdate(s);
        });
      }
    }

    this.activeSolicitudTopics = desiredTopics;
  }

  applyRealtimeSolicitudUpdate(s: BackendSolicitudResponse): void {
    const role = this.auth.activeRole();
    const mapped = this.mapBackendContract(s);
    const activePro = this.catalog.activePro();

    const isRelevant =
      role === 'admin' ||
      (role === 'cliente' && mapped.clientId === this.auth.activeClientId()) ||
      (role === 'profesional' &&
        (mapped.proId === (activePro?.id ?? this.auth.activeProId()) ||
          (!mapped.proId &&
            mapped.status === 'enviada' &&
            (!activePro ||
              mapped.proSpecialty.toLowerCase() === activePro.primarySpecialty.toLowerCase()))));

    if (!isRelevant) return;

    const existing = this.contracts().find((c) => c.id === mapped.id);
    const isNew = !existing;
    const statusChanged = !!existing && existing.status !== mapped.status;

    const merged: ServiceContract = existing
      ? {
          ...existing,
          ...mapped,
          verificationCode: s.codigoVerificacion ? s.codigoVerificacion : existing.verificationCode,
          checklist: existing.checklist.length ? existing.checklist : mapped.checklist,
          negotiationHistory: existing.negotiationHistory.length
            ? existing.negotiationHistory
            : mapped.negotiationHistory,
          timeline: existing.timeline.length ? existing.timeline : mapped.timeline,
        }
      : mapped;

    this.contracts.update((list) =>
      existing ? list.map((c) => (c.id === mapped.id ? merged : c)) : [merged, ...list],
    );

    if (isNew && role === 'profesional') {
      this.notifications.pushNotification(
        'profesional',
        'Nueva solicitud recibida',
        `${merged.clientName} solicita "${merged.title}" en ${merged.district} por S/ ${merged.proposedBudget}.`,
        'oferta',
        merged.id,
      );
      this.notifications.pushToast(
        'info',
        `Nueva solicitud ${merged.code} de ${merged.clientName}.`,
      );
    } else if (statusChanged) {
      const label = getStatusLabel(merged.status);
      this.notifications.pushNotification(
        role,
        `Estado actualizado: ${label}`,
        `La solicitud ${merged.code} (${merged.title}) ahora está en estado "${label}".`,
        merged.status === 'cancelada' ? 'sistema' : 'oferta',
        merged.id,
      );
      this.notifications.pushToast(
        merged.status === 'cancelada' ? 'error' : 'info',
        `${merged.code}: ${label}`,
      );
    }

    if (role === 'profesional' && (merged.status === 'pagada' || merged.status === 'calificada')) {
      this.wallet.syncWalletFromBackend();
    }
  }

  syncContractsFromBackend(): void {
    this.api.getMyContracts().subscribe({
      next: (list) => {
        const mapped = list.map((s) => this.mapBackendContract(s));
        mapped.forEach((c) => this.chat.subscribeContractChat(c.id));
        this.contracts.set(mapped);
        mapped.forEach((c) => this.loadContractDetail(c.id));
      },
      error: noop,
    });
  }

  loadContractDetail(contractId: string): void {
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId === null) return;
    this.api.getContractDetail(numericId).subscribe({
      next: (detail) => {
        const mappedBase = this.mapBackendContract(detail.contrato);
        const clientRev = detail.resenas?.find((r) => r.authorRole === 'cliente');
        const proRev = detail.resenas?.find((r) => r.authorRole === 'profesional');
        const hydrated: ServiceContract = {
          ...mappedBase,
          checklist: detail.checklist?.length
            ? detail.checklist.map((item) => ({
                id: String(item.id),
                label: item.label,
                done: item.done,
              }))
            : mappedBase.checklist,
          materials:
            detail.materiales?.map((m) => ({
              id: String(m.id),
              name: m.name,
              cost: Number(m.cost ?? 0),
            })) ?? [],
          beforePhotos:
            detail.evidencias
              ?.filter((e) => (e.tipo ?? '').toUpperCase() === 'ANTES')
              .map((e) => this.resolveAssetUrl(e.url) ?? e.url)
              .filter(Boolean) ?? [],
          afterPhotos:
            detail.evidencias
              ?.filter((e) => (e.tipo ?? '').toUpperCase() === 'DESPUES')
              .map((e) => this.resolveAssetUrl(e.url) ?? e.url)
              .filter(Boolean) ?? [],
          negotiationHistory:
            detail.ofertas?.map((o) => ({
              id: String(o.id),
              byRole: o.byRole,
              byName: o.byName,
              amount: Number(o.amount ?? 0),
              comment: o.comment ?? '',
              estado: o.estado,
              ronda: o.ronda,
              expiresAt: o.expiresAt ?? null,
              respondedAt: o.respondedAt ?? null,
              respondedByRol: o.respondedByRol ?? null,
              remainingSeconds: o.remainingSeconds ?? null,
              createdAt: o.createdAt ? o.createdAt.slice(0, 16).replace('T', ' ') : 'Reciente',
            })) ?? [],
          negotiationState: detail.negociacion
            ? {
                ...detail.negociacion,
                ofertaVigente: detail.negociacion.ofertaVigente
                  ? {
                      id: String(detail.negociacion.ofertaVigente.id),
                      byRole: detail.negociacion.ofertaVigente.byRole,
                      byName: detail.negociacion.ofertaVigente.byName,
                      amount: detail.negociacion.ofertaVigente.amount,
                      comment: detail.negociacion.ofertaVigente.comment,
                      estado: detail.negociacion.ofertaVigente.estado,
                      ronda: detail.negociacion.ofertaVigente.ronda,
                      createdAt: detail.negociacion.ofertaVigente.createdAt ?? '',
                      expiresAt: detail.negociacion.ofertaVigente.expiresAt ?? null,
                      remainingSeconds: detail.negociacion.ofertaVigente.remainingSeconds ?? null,
                    }
                  : null,
                historial: (detail.negociacion.historial ?? []).map((h) => ({
                  id: String(h.id),
                  byRole: h.byRole,
                  byName: h.byName,
                  amount: h.amount,
                  comment: h.comment,
                  estado: h.estado,
                  ronda: h.ronda,
                  createdAt: h.createdAt ?? '',
                })),
              }
            : undefined,
          timeline: detail.timeline?.length
            ? detail.timeline.map((t) => ({
                id: String(t.id),
                status: this.mapBackendStatus(t.status),
                label: t.label,
                actor: t.actor,
                timestamp: t.timestamp ? t.timestamp.slice(0, 16).replace('T', ' ') : 'Reciente',
                note: t.note,
              }))
            : mappedBase.timeline,
          clientRating: clientRev?.rating,
          clientReview: clientRev
            ? {
                id: String(clientRev.id),
                contractId: mappedBase.id,
                authorId: mappedBase.clientId,
                authorName: clientRev.authorName,
                authorRole: 'cliente',
                rating: clientRev.rating,
                comment: clientRev.comment,
                tags: clientRev.tags ? clientRev.tags.split(',').filter(Boolean) : [],
                recommended: clientRev.recommended ?? true,
                createdAt:
                  clientRev.createdAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
              }
            : undefined,
          proRatingToClient: proRev?.rating,
          proCommentToClient: proRev?.comment,
        };
        this.contracts.update((list) =>
          list.some((c) => c.id === hydrated.id)
            ? list.map((c) => (c.id === hydrated.id ? { ...c, ...hydrated } : c))
            : [hydrated, ...list],
        );
      },
      error: noop,
    });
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
    if (!this.auth.isAuthenticated()) {
      const msg = 'Debes iniciar sesión para solicitar un servicio.';
      this.notifications.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }
    if (this.auth.activeRole() !== 'cliente') {
      const msg = 'Solo una cuenta con rol Cliente puede crear solicitudes de servicio.';
      this.notifications.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }
    if (!Number.isFinite(payload.proposedBudget) || payload.proposedBudget <= 0) {
      const msg = 'El presupuesto propuesto debe ser un monto positivo mayor a 0.';
      this.notifications.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }
    const pro = this.catalog.professionals().find((p) => p.id === payload.proId);
    if (!pro) {
      const msg = 'No se encontró el técnico seleccionado.';
      this.notifications.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }
    const activeClient = this.catalog.activeClient();
    if (activeClient?.accountStatus === 'bloqueado') {
      const msg = 'Tu cuenta está bloqueada y no puede generar nuevas solicitudes.';
      this.notifications.pushToast('error', msg);
      callbacks?.onError?.(msg);
      return null;
    }

    const clientId = activeClient?.id || this.auth.activeClientId() || 'cli-local';
    const clientName = activeClient?.name || this.auth.currentUserName() || 'Cliente';

    if (this.auth.getStoredToken()) {
      const prioridadMap: Record<UrgencyLevel, string> = {
        normal: 'MEDIA',
        prioritario: 'ALTA',
        emergencia: 'URGENTE',
      };
      const especialidadId =
        pro.primarySpecialtyId ??
        this.catalog
          .specialtiesList()
          .find((s) => s.nombre.toLowerCase() === pro.primarySpecialty.toLowerCase())?.id ??
        this.catalog.specialtiesList()[0]?.id ??
        1;
      const numericProId = Number(pro.id);
      const numericClientId = Number(this.auth.activeClientId());

      const backendPayload: Record<string, unknown> = {
        titulo: payload.title.trim(),
        descripcion: payload.description.trim(),
        direccionServicio: payload.address.trim(),
        latitudServicio: payload.clientLocation.lat,
        longitudServicio: payload.clientLocation.lng,
        distrito: payload.district,
        prioridad: prioridadMap[payload.urgency] ?? 'MEDIA',
        especialidadRequeridaId: especialidadId,
        fechaProgramada: payload.scheduledDate,
        horaProgramada: payload.scheduledTime,
        presupuestoPropuesto: payload.proposedBudget,
      };
      if (Number.isFinite(numericClientId) && numericClientId > 0) {
        backendPayload['clienteId'] = numericClientId;
      }
      if (Number.isFinite(numericProId) && numericProId > 0) {
        backendPayload['tecnicoId'] = numericProId;
      }

      this.api.createContract(backendPayload).subscribe({
        next: (resp) => {
          const mapped = this.mapBackendContract(resp);
          this.contracts.update((list) => [mapped, ...list.filter((c) => c.id !== mapped.id)]);
          this.notifications.pushNotification(
            'profesional',
            'Nueva solicitud recibida',
            `${clientName} solicita "${payload.title}" en ${payload.district} por S/ ${payload.proposedBudget}.`,
            'oferta',
            mapped.id,
          );
          this.notifications.pushToast('success', `Solicitud ${mapped.code} enviada a ${pro.name}.`);
          callbacks?.onSuccess?.(mapped);
        },
        error: (err) => {
          const msg =
            err?.error?.message ||
            err?.error?.error ||
            'No se pudo enviar la solicitud. Verifica los datos ingresados.';
          this.notifications.pushToast('error', msg);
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
      commissionRate: this.catalog.config().commissionPercent,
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
    this.notifications.pushNotification(
      'profesional',
      'Nueva solicitud recibida',
      `${clientName} solicita "${payload.title}" en ${payload.district} por S/ ${payload.proposedBudget}.`,
      'oferta',
      newContract.id,
    );
    this.notifications.pushToast('success', `Solicitud ${newContract.code} enviada a ${pro.name}.`);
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
      this.notifications.pushToast('error', 'El monto de la oferta debe ser mayor a 0.');
      return;
    }
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'negociacion')) return;

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.sendCounterOffer(numericId, { amount, comment }).subscribe({
        next: () => {
          this.notifications.pushToast('info', `Contraoferta de S/ ${amount} enviada.`);
          this.syncContractsFromBackend();
          this.loadContractDetail(contractId);
        },
        error: (err) => {
          this.notifications.pushToast(
            'error',
            err?.error?.message || err?.error?.error || 'No se pudo enviar la contraoferta.',
          );
          this.syncContractsFromBackend();
          this.loadContractDetail(contractId);
        },
      });
      return;
    }

    const actorName = byRole === 'cliente' ? contract.clientName : contract.proName;
    const lastOffer = contract.negotiationHistory[contract.negotiationHistory.length - 1];
    if (lastOffer && lastOffer.byRole === byRole) {
      this.notifications.pushToast(
        'error',
        'Debes esperar la respuesta de la otra parte antes de volver a contraofertar.',
      );
      return;
    }
    const maxRondas = this.catalog.config().maxContraofertasPorParte ?? 3;
    const usadas = contract.negotiationHistory.filter(
      (o) => (o.ronda ?? 1) > 0 && o.byRole === byRole,
    ).length;
    if (usadas >= maxRondas) {
      this.notifications.pushToast('error', `Límite de ${maxRondas} contraofertas alcanzado.`);
      return;
    }

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'negociacion',
          agreedAmount: amount,
          negotiationHistory: [
            ...c.negotiationHistory.map((o) =>
              o.estado === 'PENDIENTE' ? { ...o, estado: 'REEMPLAZADA' as const } : o,
            ),
            {
              id: `neg-${Date.now()}`,
              byRole,
              byName: actorName,
              amount,
              comment,
              estado: 'PENDIENTE',
              ronda: c.negotiationHistory.length + 1,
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
    this.notifications.pushToast('info', `Contraoferta de S/ ${amount} enviada.`);
  }

  acceptOffer(contractId: string, actorRole: 'cliente' | 'profesional', ofertaId?: number): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'aceptada')) return;

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      const targetOfertaId =
        ofertaId ??
        Number(
          contract.negotiationState?.ofertaVigente?.id ??
            contract.negotiationHistory[contract.negotiationHistory.length - 1]?.id ??
            0,
        );
      this.api.acceptOffer(numericId, targetOfertaId).subscribe({
        next: () => {
          this.notifications.pushToast(
            'success',
            `Contrato ${contract.code} aceptado y precio cerrado.`,
          );
          this.syncContractsFromBackend();
          this.loadContractDetail(contractId);
        },
        error: (err) => {
          this.notifications.pushToast(
            'error',
            err?.error?.message || err?.error?.error || 'No se pudo aceptar la oferta.',
          );
          this.syncContractsFromBackend();
          this.loadContractDetail(contractId);
        },
      });
      return;
    }

    const lastOffer = contract.negotiationHistory[contract.negotiationHistory.length - 1];
    if (lastOffer && lastOffer.byRole === actorRole) {
      this.notifications.pushToast('error', 'No puedes aceptar tu propia oferta.');
      return;
    }

    const actorName = actorRole === 'cliente' ? contract.clientName : contract.proName;
    const confirmedAmount = lastOffer ? lastOffer.amount : contract.agreedAmount;
    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'aceptada',
          agreedAmount: confirmedAmount,
          timeline: [
            ...c.timeline,
            {
              id: `tl-${Date.now()}`,
              status: 'aceptada',
              label: `Aceptada por S/ ${confirmedAmount}`,
              actor: actorName,
              timestamp: 'Ahora',
            },
          ],
        };
      }),
    );
    this.notifications.pushToast('success', `Contrato ${contract.code} aceptado.`);
  }

  rejectNegotiation(contractId: string, motivo?: string): void {
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.rejectNegotiation(numericId, motivo).subscribe({
        next: () => {
          this.notifications.pushToast('info', 'Negociación rechazada y cerrada sin penalidad.');
          this.syncContractsFromBackend();
          this.loadContractDetail(contractId);
        },
        error: (err) => {
          this.notifications.pushToast(
            'error',
            err?.error?.message || err?.error?.error || 'No se pudo cerrar la negociación.',
          );
          this.syncContractsFromBackend();
          this.loadContractDetail(contractId);
        },
      });
      return;
    }
    this.rejectOrCancelContract(contractId, 'Usuario', motivo || 'Negociación rechazada');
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

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.cancelContract(numericId, reason).subscribe({
        error: (err) => {
          const msg =
            err?.error?.message || 'No se pudo cancelar la solicitud. Inténtalo nuevamente.';
          this.notifications.pushToast('error', msg);
          this.syncContractsFromBackend();
        },
      });
    }

    this.notifications.pushToast('info', `Solicitud ${contract.code} cancelada.`);
  }

  startTechnicianRoute(contractId: string): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'en_camino')) return;

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'en_camino',
          routeProgress: 0,
          proCurrentLocation: null,
          etaMinutes: 0,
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

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.startRoute(numericId).subscribe({
        next: (resp) => this.applyRealtimeSolicitudUpdate(resp),
        error: noop,
      });
    }

    this.notifications.pushNotification(
      'cliente',
      'Técnico en camino',
      `${contract.proName} inició el traslado hacia ${contract.address}.`,
      'camino',
      contractId,
    );
    this.notifications.pushToast(
      'success',
      'Ruta iniciada. Activa el GPS para compartir tu avance real con el cliente.',
    );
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
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || contract.status !== 'en_camino') return;

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId === null) return;

    const wasArrived = contract.routeProgress >= 100;
    this.api.updateLocation(numericId, lat, lng).subscribe({
      next: (resp) => {
        const mapped = this.mapBackendContract(resp);
        this.contracts.update((list) =>
          list.map((c) =>
            c.id === contractId
              ? {
                  ...c,
                  routeProgress: mapped.routeProgress,
                  proCurrentLocation: mapped.proCurrentLocation,
                  etaMinutes: mapped.etaMinutes,
                }
              : c,
          ),
        );
        if (!wasArrived && mapped.routeProgress >= 100) {
          this.notifications.pushNotification(
            'cliente',
            'El técnico llegó a tu domicilio',
            `${contract.proName} está en la puerta. Comparte el código ${contract.verificationCode} para iniciar.`,
            'camino',
            contractId,
          );
          this.notifications.pushToast(
            'info',
            'Llegada detectada (< 50 m). Solicita el código de verificación al cliente.',
          );
        }
        callbacks?.onSuccess?.(resp);
      },
      error: (err) => {
        const msg = err?.error?.message || 'No se pudo actualizar la ubicación GPS.';
        callbacks?.onError?.(msg);
      },
    });
  }

  subscribeToContractTracking(contractId: string): void {
    if (!this.auth.isBrowser()) return;
    const numericId = Number(contractId);
    if (!Number.isFinite(numericId) || numericId <= 0) return;
    this.ws.subscribe(`/topic/contratos/${numericId}/tracking`, (payload: unknown) => {
      const resp = payload as BackendSolicitudResponse;
      if (!resp || !resp.id) return;
      const mapped = this.mapBackendContract(resp);
      this.contracts.update((list) =>
        list.map((c) =>
          c.id === mapped.id
            ? {
                ...c,
                status: mapped.status,
                routeProgress: mapped.routeProgress,
                etaMinutes: mapped.etaMinutes,
                proCurrentLocation: mapped.proCurrentLocation,
              }
            : c,
        ),
      );
    });
  }

  startExecution(contractId: string, enteredCode?: string): boolean {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'en_ejecucion')) return false;

    if (contract.routeProgress < 100) {
      this.notifications.pushToast('error', 'Primero debes confirmar que llegaste al domicilio.');
      return false;
    }

    const cleanCode = (enteredCode ?? '').trim();
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      if (cleanCode.length !== 4) {
        this.notifications.pushToast(
          'error',
          'Código incorrecto. Solicita el código de 4 dígitos al cliente.',
        );
        return false;
      }

      this.api.startExecution(numericId, cleanCode).subscribe({
        next: (resp) => {
          this.applyRealtimeSolicitudUpdate(resp);
          this.notifications.pushToast('success', 'Trabajo en ejecución.');
        },
        error: (err) => {
          const msg =
            err?.error?.error ||
            err?.error?.message ||
            'Código incorrecto. Solicita el código de 4 dígitos al cliente.';
          this.notifications.pushToast('error', msg);
        },
      });
      return true;
    }

    if (cleanCode.length !== 4 || cleanCode !== contract.verificationCode) {
      this.notifications.pushToast(
        'error',
        'Código incorrecto. Solicita el código de 4 dígitos al cliente.',
      );
      return false;
    }

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'en_ejecucion',
          routeProgress: 100,
          proCurrentLocation: null,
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

    this.notifications.pushToast('success', 'Trabajo en ejecución.');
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

    const numericContractId = this.auth.hasBackendAuth(contractId);
    const numericItemId = Number(itemId);
    if (numericContractId !== null && Number.isFinite(numericItemId) && numericItemId > 0) {
      this.api.toggleChecklistItem(numericContractId, numericItemId).subscribe({ error: noop });
    }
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
            ? [...c.beforePhotos, this.resolveAssetUrl(payload.beforePhoto) ?? payload.beforePhoto]
            : c.beforePhotos,
          afterPhotos: payload.afterPhoto
            ? [...c.afterPhotos, this.resolveAssetUrl(payload.afterPhoto) ?? payload.afterPhoto]
            : c.afterPhotos,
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

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null && payload.beforePhoto) {
      this.api
        .addExecutionPhoto(numericId, { tipo: 'ANTES', url: payload.beforePhoto })
        .subscribe({
          next: () => this.loadContractDetail(contractId),
          error: (err) =>
            this.notifications.pushToast(
              'error',
              err?.error?.error || 'No se pudo guardar la foto ANTES en la solicitud.',
            ),
        });
    }
    if (numericId !== null && payload.afterPhoto) {
      this.api
        .addExecutionPhoto(numericId, { tipo: 'DESPUES', url: payload.afterPhoto })
        .subscribe({
          next: () => this.loadContractDetail(contractId),
          error: (err) =>
            this.notifications.pushToast(
              'error',
              err?.error?.error || 'No se pudo guardar la foto DESPUÉS en la solicitud.',
            ),
        });
    }
    if (numericId !== null && payload.materialName && payload.materialCost) {
      this.api
        .addMaterial(numericId, {
          name: payload.materialName,
          cost: payload.materialCost,
          reason: payload.adjustmentReason,
        })
        .subscribe({
          next: () => this.loadContractDetail(contractId),
          error: noop,
        });
    }

    this.notifications.pushToast('success', 'Registro técnico de ejecución actualizado.');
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
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api
        .saveExecutionDetail(numericId, {
          diagnostico: payload.diagnosis,
          notasEjecucion: payload.notes,
          ajusteExtraMonto: payload.extraAdjustmentAmount,
          ajusteExtraMotivo: payload.extraAdjustmentReason,
        })
        .subscribe({
          next: (resp) => {
            const mapped = this.mapBackendContract(resp);
            this.contracts.update((list) =>
              list.map((c) =>
                c.id === contractId
                  ? {
                      ...c,
                      ...mapped,
                      materials: c.materials,
                      checklist: c.checklist,
                      negotiationHistory: c.negotiationHistory,
                      timeline: c.timeline,
                      beforePhotos: c.beforePhotos,
                      afterPhotos: c.afterPhotos,
                    }
                  : c,
              ),
            );
            if (!options?.skipReload) {
              this.loadContractDetail(contractId);
            }
            if (!options?.silent) {
              this.notifications.pushToast('success', 'Diagnóstico y detalle técnico guardados.');
            }
            options?.onDone?.(true);
          },
          error: (err) => {
            this.notifications.pushToast(
              'error',
              err?.error?.error || 'No se pudo guardar el detalle técnico.',
            );
            options?.onDone?.(false);
          },
        });
    } else {
      this.contracts.update((list) =>
        list.map((c) => {
          if (c.id !== contractId) return c;
          const matTotal = c.materials.reduce((acc, m) => acc + m.cost, 0);
          return {
            ...c,
            diagnosis: payload.diagnosis ?? c.diagnosis,
            executionNotes: payload.notes ?? c.executionNotes,
            extraAdjustmentAmount:
              payload.extraAdjustmentAmount !== undefined
                ? matTotal + payload.extraAdjustmentAmount
                : c.extraAdjustmentAmount,
            extraAdjustmentReason: payload.extraAdjustmentReason ?? c.extraAdjustmentReason,
          };
        }),
      );
      if (!options?.silent) {
        this.notifications.pushToast('success', 'Diagnóstico y detalle técnico guardados.');
      }
      options?.onDone?.(true);
    }
  }

  addContractMaterial(contractId: string, name: string, cost: number): void {
    const cleanName = name.trim();
    const cleanCost = Math.round(Number(cost) * 100) / 100;
    if (!cleanName || !Number.isFinite(cleanCost) || cleanCost <= 0) {
      this.notifications.pushToast(
        'error',
        'Ingresa el nombre del material y un costo mayor a S/ 0.',
      );
      return;
    }

    const tempId = `mat-${Date.now()}`;
    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        const materials = [...c.materials, { id: tempId, name: cleanName, cost: cleanCost }];
        const totalMat = Math.round(materials.reduce((acc, m) => acc + m.cost, 0) * 100) / 100;
        return {
          ...c,
          materials,
          extraAdjustmentAmount: totalMat,
          extraAdjustmentReason: 'Materiales adicionales',
        };
      }),
    );

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api
        .addMaterial(numericId, {
          name: cleanName,
          cost: cleanCost,
          reason: 'Materiales adicionales',
        })
        .subscribe({
          next: () => {
            this.loadContractDetail(contractId);
            this.notifications.pushToast(
              'success',
              `Material "${cleanName}" agregado (+S/ ${cleanCost.toFixed(2)}).`,
            );
          },
          error: (err) => {
            this.loadContractDetail(contractId);
            this.notifications.pushToast(
              'error',
              err?.error?.error || 'No se pudo agregar el material.',
            );
          },
        });
    } else {
      this.notifications.pushToast(
        'success',
        `Material "${cleanName}" agregado (+S/ ${cleanCost.toFixed(2)}).`,
      );
    }
  }

  removeContractMaterial(contractId: string, materialId: string): void {
    const numericId = this.auth.hasBackendAuth(contractId);
    const numericMatId = Number(materialId);
    if (numericId !== null && Number.isFinite(numericMatId) && numericMatId > 0) {
      this.api.deleteMaterial(numericId, numericMatId).subscribe({
        next: () => {
          this.loadContractDetail(contractId);
          this.notifications.pushToast('info', 'Material eliminado del detalle.');
        },
        error: (err) => {
          this.notifications.pushToast(
            'error',
            err?.error?.error || 'No se pudo eliminar el material.',
          );
        },
      });
    } else {
      this.contracts.update((list) =>
        list.map((c) => {
          if (c.id !== contractId) return c;
          const materials = c.materials.filter((m) => m.id !== materialId);
          const totalMat = materials.reduce((acc, m) => acc + m.cost, 0);
          return {
            ...c,
            materials,
            extraAdjustmentAmount: totalMat,
          };
        }),
      );
      this.notifications.pushToast('info', 'Material eliminado.');
    }
  }

  approveExtraAdjustment(contractId: string): void {
    this.contracts.update((list) =>
      list.map((c) => (c.id === contractId ? { ...c, extraAdjustmentApproved: true } : c)),
    );
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.approveExtraAdjustment(numericId).subscribe({
        next: (resp) => {
          const mapped = this.mapBackendContract(resp);
          this.contracts.update((list) =>
            list.map((c) => (c.id === mapped.id ? { ...c, ...mapped } : c)),
          );
        },
        error: noop,
      });
    }
    this.notifications.pushToast('success', 'Ajuste de monto aprobado por el cliente.');
  }

  completeWork(contractId: string, onDone?: (ok: boolean) => void): void {
    const contract = this.contracts().find((c) => c.id === contractId);
    if (!contract || !canTransitionStatus(contract.status, 'completada')) {
      onDone?.(false);
      return;
    }

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.completeWork(numericId).subscribe({
        next: (resp) => {
          const mapped = this.mapBackendContract(resp);
          this.contracts.update((list) =>
            list.map((c) =>
              c.id === contractId
                ? {
                    ...c,
                    ...mapped,
                    status: 'completada',
                    materials: c.materials,
                    checklist: c.checklist,
                    negotiationHistory: c.negotiationHistory,
                    beforePhotos: c.beforePhotos,
                    afterPhotos: c.afterPhotos,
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
                  }
                : c,
            ),
          );
          this.loadContractDetail(contractId);
          this.notifications.pushNotification(
            'cliente',
            'Trabajo terminado',
            `${contract.proName} marcó ${contract.code} como completado. Confirma y procede al pago.`,
            'completado',
            contractId,
          );
          this.notifications.pushToast('success', 'Servicio marcado como completado.');
          onDone?.(true);
        },
        error: (err) => {
          this.notifications.pushToast(
            'error',
            err?.error?.error || err?.error?.message || 'No se pudo marcar el servicio como completado.',
          );
          this.loadContractDetail(contractId);
          onDone?.(false);
        },
      });
      return;
    }

    this.contracts.update((list) =>
      list.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          status: 'completada',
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

    this.notifications.pushNotification(
      'cliente',
      'Trabajo terminado',
      `${contract.proName} marcó ${contract.code} como completado. Confirma y procede al pago.`,
      'completado',
      contractId,
    );
    this.notifications.pushToast('success', 'Servicio marcado como completado.');
    onDone?.(true);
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

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api
        .payContract(numericId, {
          paymentMethod: payload.paymentMethod,
          paymentToken: payload.paymentToken,
          idempotencyKey: payload.idempotencyKey,
          email: payload.email,
        })
        .subscribe({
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
                error: noop,
              });
          },
          error: (err) => {
            const msg =
              err?.error?.error ||
              err?.error?.message ||
              'No se pudo registrar el pago. Inténtalo nuevamente.';
            this.notifications.pushToast('error', msg);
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

    this.catalog.professionals.update((list) =>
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

    this.wallet.walletTransactions.update((list) => [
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

    this.notifications.pushNotification(
      'profesional',
      'Pago y reseña recibidos',
      `${contract.clientName} pagó S/ ${total.toFixed(2)} y calificó con ${payload.rating} estrellas.`,
      'resena',
      contractId,
    );
    this.notifications.pushToast('success', `Pago confirmado (${receipt}) y reseña publicada.`);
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

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api.reviewFromPro(numericId, { rating, comment }).subscribe({ error: noop });
    }

    this.catalog.clients.update((list) =>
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
    this.notifications.pushToast(
      'success',
      `Calificación de ${rating} estrellas guardada para ${contract.clientName}.`,
    );
  }

  confirmEscrowRelease(contractId: string): void {
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId === null) return;
    this.api.confirmEscrowRelease(numericId).subscribe({
      next: (resp) => {
        const mapped = this.mapBackendContract(resp);
        this.contracts.update((list) =>
          list.map((c) => (c.id === mapped.id ? { ...c, ...mapped } : c)),
        );
        this.notifications.pushToast(
          'success',
          'Conformidad confirmada: los fondos fueron liberados al técnico.',
        );
      },
      error: (err) => {
        this.notifications.pushToast(
          'error',
          err?.error?.error || 'No se pudieron liberar los fondos.',
        );
      },
    });
  }
}
