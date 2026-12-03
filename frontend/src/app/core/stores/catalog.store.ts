import { Injectable, computed, inject, signal } from '@angular/core';
import { calculateDistanceKm, filterAndSortProfessionals } from '../logic/contract-rules';
import {
  CatalogFilterState,
  ClientProfile,
  DEFAULT_LIMA_CENTER,
  PlatformConfig,
  ProApprovalStatus,
  ProfessionalProfile,
  ReviewItem,
  WORK_SAMPLE_IMAGE,
} from '../models/servicehub.models';
import { ApiService, BackendClienteDTO, BackendTecnicoDTO } from '../services/api.service';
import { environment } from '../../../environments/environment';
import { AuthStore } from './auth.store';
import { NotificationsStore } from './notifications.store';

const noop = (): void => undefined;

@Injectable({ providedIn: 'root' })
export class CatalogStore {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthStore);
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

  readonly isLoadingCatalog = signal<boolean>(false);
  readonly config = signal<PlatformConfig>({
    commissionPercent: 12,
    categories: [],
    coverageZones: [],
    cancellationPolicy: '',
    dataProtectionText: '',
  });
  readonly professionals = signal<ProfessionalProfile[]>([]);
  readonly clients = signal<ClientProfile[]>([]);
  readonly specialtiesList = signal<{ id: number; nombre: string }[]>([]);
  readonly districtsList = signal<{ id: number; nombre: string; zona: string }[]>([]);

  readonly catalogFilters = signal<CatalogFilterState>({
    searchQuery: '',
    specialty: 'Todas',
    city: 'Todas',
    district: 'Todos',
    minRating: 0,
    maxPrice: 300,
    onlyAvailable: false,
    onlyVerified: false,
    sortBy: 'rating',
  });

  readonly citiesList = computed(() => {
    const cities = Array.from(
      new Set(this.districtsList().map((d) => (d.zona || 'Lima').trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));
    return cities.length > 0 ? cities : ['Lima', 'Piura', 'Arequipa', 'Trujillo', 'Cusco', 'Chiclayo'];
  });

  readonly activeClient = computed(() => {
    if (this.auth.activeRole() !== 'cliente' || !this.auth.activeClientId()) return undefined;
    return this.clients().find((c) => c.id === this.auth.activeClientId());
  });

  readonly activePro = computed(() => {
    if (this.auth.activeRole() !== 'profesional' || !this.auth.activeProId()) return undefined;
    return this.professionals().find((p) => p.id === this.auth.activeProId());
  });

  readonly approvedProfessionals = computed(() =>
    this.professionals().filter((p) => p.approvalStatus === 'aprobado' && p.accountStatus === 'activo'),
  );

  readonly filteredProfessionals = computed(() => {
    const clientLoc = this.activeClient()?.location ?? DEFAULT_LIMA_CENTER;
    const filters = this.catalogFilters();
    const cityDistricts =
      filters.city && filters.city !== 'Todas' ? this.getDistrictsByCity(filters.city) : undefined;
    return filterAndSortProfessionals(this.professionals(), filters, clientLoc, cityDistricts);
  });

  readonly pendingApprovalPros = computed(() =>
    this.professionals().filter(
      (p) => p.approvalStatus === 'pendiente' || p.approvalStatus === 'mas_info',
    ),
  );

  getDistrictsByCity(city: string): string[] {
    const clean = city?.trim().toLowerCase();
    const list = this.districtsList();
    if (!clean || clean === 'todas') {
      return list.length > 0 ? list.map((d) => d.nombre) : this.config().coverageZones;
    }
    const filtered = list
      .filter((d) => (d.zona || 'Lima').trim().toLowerCase() === clean)
      .map((d) => d.nombre);
    return filtered.length > 0 ? filtered : this.config().coverageZones;
  }

  getCityForDistrict(district: string): string {
    const clean = district?.trim().toLowerCase();
    const found = this.districtsList().find((d) => d.nombre.trim().toLowerCase() === clean);
    return found?.zona || 'Lima';
  }

  getDistanceForPro(pro: ProfessionalProfile): number {
    const origin = this.activeClient()?.location ?? DEFAULT_LIMA_CENTER;
    return calculateDistanceKm(origin, pro.location);
  }

  loadPublicMetadata(): void {
    this.api.getPublicConfig().subscribe({
      next: (cfg) => {
        this.config.update((prev) => ({
          ...prev,
          commissionPercent: cfg.commissionPercent ?? prev.commissionPercent,
          categories: cfg.categories?.length ? cfg.categories : prev.categories,
          coverageZones: cfg.coverageZones?.length ? cfg.coverageZones : prev.coverageZones,
          cancellationPolicy: cfg.cancellationPolicy || prev.cancellationPolicy,
          dataProtectionText: cfg.dataProtectionText || prev.dataProtectionText,
          privacyPolicyVersion: cfg.privacyPolicyVersion || prev.privacyPolicyVersion,
          maxContraofertasPorParte: cfg.maxContraofertasPorParte ?? prev.maxContraofertasPorParte ?? 3,
          vigenciaOfertaMinutos: cfg.vigenciaOfertaMinutos ?? prev.vigenciaOfertaMinutos ?? 60,
          minPresupuestoPlataforma: cfg.minPresupuestoPlataforma ?? prev.minPresupuestoPlataforma ?? 30,
          maxPresupuestoPlataforma: cfg.maxPresupuestoPlataforma ?? prev.maxPresupuestoPlataforma ?? 50000,
        }));
      },
      error: noop,
    });

    this.api.getSpecialties().subscribe({
      next: (list) => {
        this.specialtiesList.set(list);
        if (list.length > 0) {
          this.config.update((c) => ({ ...c, categories: list.map((s) => s.nombre) }));
        }
      },
      error: noop,
    });

    this.api.getDistricts().subscribe({
      next: (list) => {
        if (list.length > 0) {
          this.districtsList.set(
            list.map((d) => ({ id: d.id, nombre: d.nombre, zona: d.zona || 'Lima' })),
          );
          this.config.update((c) => ({ ...c, coverageZones: list.map((d) => d.nombre) }));
        }
      },
      error: noop,
    });
  }

  syncOwnProFromBackend(): void {
    if (!this.auth.getStoredToken()) return;
    this.api.getMyProProfile().subscribe({
      next: (dto) => {
        const mapped = this.mapBackendPro(dto);
        this.auth.activeProId.set(mapped.id);
        this.professionals.update((list) => {
          const prev = list.find((p) => p.id === mapped.id);
          const merged = prev
            ? {
                ...mapped,
                portfolio: prev.portfolio,
                reviews: prev.reviews,
                reviewCount: prev.reviews.length > 0 ? prev.reviewCount : mapped.reviewCount,
              }
            : mapped;
          return prev ? list.map((p) => (p.id === mapped.id ? merged : p)) : [merged, ...list];
        });
      },
      error: noop,
    });
  }

  syncAvailableProsFromBackend(): void {
    this.api.getAvailablePros().subscribe({
      next: (pros) => {
        if (pros.length > 0) {
          this.professionals.update((prevList) => {
            const prevById = new Map(prevList.map((p) => [p.id, p]));
            return pros.map((dto) => {
              const mapped = this.mapBackendPro(dto);
              const prev = prevById.get(mapped.id);
              return prev
                ? {
                    ...mapped,
                    portfolio: prev.portfolio,
                    reviews: prev.reviews,
                    reviewCount: prev.reviews.length > 0 ? prev.reviewCount : mapped.reviewCount,
                  }
                : mapped;
            });
          });
        }
      },
      error: noop,
    });
  }

  syncProByIdFromBackend(proId: string): void {
    const numericId = Number(proId);
    if (!Number.isFinite(numericId) || numericId <= 0) return;
    this.api.getProById(numericId).subscribe({
      next: (dto) => {
        const mapped = this.mapBackendPro(dto);
        this.professionals.update((list) => {
          const existing = list.find((p) => p.id === mapped.id);
          const merged: ProfessionalProfile = existing
            ? {
                ...mapped,
                portfolio: existing.portfolio.length ? existing.portfolio : mapped.portfolio,
                reviews: existing.reviews.length ? existing.reviews : mapped.reviews,
                reviewCount: existing.reviews.length ? existing.reviewCount : mapped.reviewCount,
              }
            : mapped;
          return existing
            ? list.map((p) => (p.id === mapped.id ? merged : p))
            : [...list, merged];
        });
      },
      error: noop,
    });
  }

  syncActiveClientFromBackend(clientId: number): void {
    this.api.getClientById(clientId).subscribe({
      next: (cli) => this.applyBackendClient(cli),
      error: noop,
    });
  }

  syncOwnClientFromBackend(): void {
    if (!this.auth.getStoredToken()) return;
    if (this.auth.activeRole() !== 'cliente') return;
    this.api.getMyClientProfile().subscribe({
      next: (cli) => this.applyBackendClient(cli),
      error: noop,
    });
  }

  applyBackendClient(cli: BackendClienteDTO): void {
    const mapped: ClientProfile = {
      id: String(cli.id),
      name: `${cli.nombre} ${cli.apellido}`.trim(),
      dni: cli.dni,
      username: cli.username,
      avatarUrl: this.resolveAssetUrl(cli.avatarUrl),
      email: cli.email,
      phone: cli.telefono ?? '',
      city: cli.ciudad || (cli.distrito ? this.getCityForDistrict(cli.distrito) : 'Lima'),
      district: cli.distrito ?? 'Miraflores',
      address: cli.direccion ?? '',
      location: {
        lat: cli.latitud ?? DEFAULT_LIMA_CENTER.lat,
        lng: cli.longitud ?? DEFAULT_LIMA_CENTER.lng,
      },
      rating: cli.calificacion ?? 5.0,
      reviewCount: cli.reviewCount ?? 0,
      contractsCount: 0,
      emailVerified: cli.emailVerified ?? false,
      phoneVerified: cli.phoneVerified ?? false,
      favoriteProIds: this.clients().find((c) => c.id === String(cli.id))?.favoriteProIds ?? [],
      accountStatus: (cli.accountStatus as 'activo' | 'suspendido' | 'bloqueado') ?? 'activo',
      joinedAt: cli.joinedAt ?? new Date().toISOString().slice(0, 10),
    };
    this.clients.update((list) => {
      const exists = list.some((c) => c.id === mapped.id);
      return exists ? list.map((c) => (c.id === mapped.id ? mapped : c)) : [mapped, ...list];
    });
    this.syncFavoritesFromBackend();
  }

  syncFavoritesFromBackend(): void {
    if (!this.auth.getStoredToken()) return;
    if (this.auth.activeRole() !== 'cliente') return;
    this.api.getFavorites().subscribe({
      next: (ids) => {
        const favIds = ids.map((id) => String(id));
        const clientId = this.auth.activeClientId();
        this.clients.update((list) =>
          list.map((c) => (c.id === clientId ? { ...c, favoriteProIds: favIds } : c)),
        );
      },
      error: noop,
    });
  }

  syncProPortfolioFromBackend(proId: string): void {
    const numericId = Number(proId);
    if (!Number.isFinite(numericId) || numericId <= 0) return;
    this.api.getProPortfolio(numericId).subscribe({
      next: (list) => {
        const mapped = list.map((w) => {
          const raw = w as unknown as {
            id: number;
            title: string;
            description: string;
            imageUrl?: string;
            completedDate?: string;
            district?: string;
            distrito?: { nombre?: string };
          };
          return {
            id: String(raw.id),
            title: raw.title,
            description: raw.description,
            imageUrl: this.resolveAssetUrl(raw.imageUrl) || WORK_SAMPLE_IMAGE,
            completedDate: raw.completedDate || '',
            district: raw.distrito?.nombre || raw.district || 'Lima',
          };
        });
        this.professionals.update((pros) =>
          pros.map((p) => (p.id === String(numericId) ? { ...p, portfolio: mapped } : p)),
        );
      },
      error: noop,
    });
  }

  syncProReviewsFromBackend(proId: string): void {
    const numericId = Number(proId);
    if (!Number.isFinite(numericId) || numericId <= 0) return;
    this.api.getProReviews(numericId).subscribe({
      next: (list) => {
        const mapped: ReviewItem[] = list.map((r) => ({
          id: String(r.id),
          contractId: '',
          authorId: '',
          authorName: r.authorName,
          authorRole: r.authorRole === 'profesional' ? 'profesional' : 'cliente',
          rating: r.rating,
          comment: r.comment,
          tags: r.tags ? r.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
          recommended: r.recommended,
          createdAt: r.createdAt ? r.createdAt.slice(0, 10) : '',
        }));
        this.professionals.update((pros) =>
          pros.map((p) =>
            p.id === String(numericId) ? { ...p, reviews: mapped, reviewCount: mapped.length } : p,
          ),
        );
      },
      error: noop,
    });
  }

  mapBackendPro(t: BackendTecnicoDTO): ProfessionalProfile {
    return {
      id: String(t.id),
      name: `${t.nombre} ${t.apellido}`.trim(),
      email: t.email ?? '',
      phone: t.telefono ?? '',
      avatarUrl: this.resolveAssetUrl(t.avatarUrl) ?? '',
      specialties: [t.especialidadNombre ?? 'General', ...(t.especialidadesAdicionales ?? [])],
      primarySpecialty: t.especialidadNombre ?? 'General',
      primarySpecialtyId: t.especialidadId,
      yearsExperience: t.aniosExperiencia ?? 3,
      verifiedByHub: t.verificadoPorHub ?? false,
      approvalStatus: (t.approvalStatus as ProApprovalStatus) ?? 'aprobado',
      approvalNote: t.approvalNote,
      accountStatus: (t.accountStatus as ProfessionalProfile['accountStatus']) ?? 'activo',
      emailVerified: t.emailVerified ?? false,
      phoneVerified: t.phoneVerified ?? false,
      identityProvider: t.identityProvider,
      identityStatus: t.identityStatus,
      identityVerifiedName: t.identityVerifiedName,
      resubmissionCount: t.resubmissionCount ?? 0,
      resubmittedAt: t.resubmittedAt,
      availableNow: t.availableNow ?? t.estado === 'DISPONIBLE',
      rating: t.calificacion ?? 5.0,
      reviewCount: 0,
      recommendPercent: t.porcentajeRecomendacion ?? 100,
      completedJobs: t.serviciosCompletados ?? 0,
      baseRate: t.tarifaBase ?? 75,
      coverageDistricts: t.coverageDistricts?.length ? t.coverageDistricts : [t.distrito],
      primaryDistrict: t.distrito,
      primaryCity: t.ciudad || this.getCityForDistrict(t.distrito),
      address: t.direccion ?? '',
      username: t.username,
      dni: t.dni,
      location: {
        lat: t.latitud ?? DEFAULT_LIMA_CENTER.lat,
        lng: t.longitud ?? DEFAULT_LIMA_CENTER.lng,
      },
      bio: t.bio ?? 'Profesional verificado en ServiceHub.',
      schedule: t.horario ?? 'Lun a Sáb · 08:00 - 19:00',
      documents: {
        dniUrl: t.dniUrl ?? '',
        dniVerified: t.dniVerified ?? false,
        dniBackUrl: t.dniBackUrl ?? '',
        dniBackVerified: t.dniBackVerified ?? false,
        policeRecordUrl: t.policeRecordUrl ?? '',
        policeRecordVerified: t.policeRecordVerified ?? false,
        specialtyCertUrl: t.specialtyCertUrl ?? '',
        specialtyCertVerified: t.specialtyCertVerified ?? false,
        selfieUrl: t.selfieUrl ?? '',
        selfieVerified: t.selfieVerified ?? false,
      },
      portfolio: [],
      reviews: [],
      joinedAt: t.joinedAt ?? '2026-11-17',
    };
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
      city: 'Todas',
      district: 'Todos',
      minRating: 0,
      maxPrice: 300,
      onlyAvailable: false,
      onlyVerified: false,
      sortBy: 'rating',
    });
  }

  toggleFavoritePro(proId: string): void {
    const clientId = this.auth.activeClientId();
    const currentlyFav = this.activeClient()?.favoriteProIds.includes(proId) ?? false;
    this.clients.update((list) =>
      list.map((c) => {
        if (c.id !== clientId) return c;
        return {
          ...c,
          favoriteProIds: currentlyFav
            ? c.favoriteProIds.filter((id) => id !== proId)
            : [...c.favoriteProIds, proId],
        };
      }),
    );

    const numericProId = this.auth.hasBackendAuth(proId);
    if (numericProId !== null && this.auth.activeRole() === 'cliente') {
      const req$ = currentlyFav
        ? this.api.removeFavorite(numericProId)
        : this.api.addFavorite(numericProId);
      req$.subscribe({
        next: (ids) => {
          const favIds = ids.map((id) => String(id));
          this.clients.update((list) =>
            list.map((c) => (c.id === clientId ? { ...c, favoriteProIds: favIds } : c)),
          );
        },
        error: noop,
      });
    }
  }

  toggleProAvailability(): void {
    const proId = this.auth.activeProId();
    this.professionals.update((list) =>
      list.map((p) => (p.id === proId ? { ...p, availableNow: !p.availableNow } : p)),
    );
    const numericId = this.auth.hasBackendAuth(proId);
    if (numericId !== null) {
      this.api.toggleProAvailability(numericId).subscribe({
        next: (updated) => {
          const mapped = this.mapBackendPro(updated);
          this.professionals.update((list) =>
            list.map((p) => (p.id === mapped.id ? { ...p, availableNow: mapped.availableNow } : p)),
          );
        },
        error: noop,
      });
    }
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
    const current = this.professionals().find((p) => p.id === proId);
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

    const numericId = this.auth.hasBackendAuth(proId);
    if (numericId !== null && current) {
      const matchedSpec = this.specialtiesList().find(
        (s) => s.nombre.toLowerCase() === (payload.specialties[0] ?? current.primarySpecialty).toLowerCase(),
      );
      const parts = current.name.trim().split(/\s+/);
      this.api
        .updateProProfile(numericId, {
          nombre: parts[0] || current.name,
          apellido: parts.slice(1).join(' ') || 'Profesional',
          email: current.email,
          telefono: current.phone,
          distrito: payload.coverageDistricts[0] ?? current.primaryDistrict,
          especialidadId: matchedSpec?.id ?? current.primarySpecialtyId ?? 1,
          bio: payload.bio,
          tarifaBase: payload.baseRate,
          horario: payload.schedule,
          coverageDistricts: payload.coverageDistricts,
          especialidadesAdicionales: payload.specialties.slice(1),
        })
        .subscribe({ error: noop });
    }

    this.notifications.pushToast('success', 'Perfil profesional y zonas de cobertura actualizados.');
  }

  addPortfolioWork(
    proId: string,
    title: string,
    description: string,
    district: string,
    imageUrl?: string,
  ): void {
    const today = new Date().toISOString().slice(0, 10);
    const resolvedImage = imageUrl && imageUrl.trim() ? imageUrl.trim() : WORK_SAMPLE_IMAGE;
    const tempId = `pf-${Date.now()}`;
    this.professionals.update((list) =>
      list.map((p) =>
        p.id === proId
          ? {
              ...p,
              portfolio: [
                {
                  id: tempId,
                  title,
                  description,
                  imageUrl: resolvedImage,
                  completedDate: today,
                  district,
                },
                ...p.portfolio,
              ],
            }
          : p,
      ),
    );

    const numericId = this.auth.hasBackendAuth(proId);
    if (numericId !== null) {
      this.api
        .addProPortfolio(numericId, { title, description, district, imageUrl: resolvedImage })
        .subscribe({
          next: (saved) => {
            this.professionals.update((list) =>
              list.map((p) =>
                p.id === proId
                  ? {
                      ...p,
                      portfolio: p.portfolio.map((w) =>
                        w.id === tempId
                          ? {
                              id: String(saved.id),
                              title: saved.title,
                              description: saved.description,
                              imageUrl: saved.imageUrl || resolvedImage,
                              completedDate: saved.completedDate || today,
                              district: saved.distrito?.nombre || district,
                            }
                          : w,
                      ),
                    }
                  : p,
              ),
            );
          },
          error: () => {
            this.syncProPortfolioFromBackend(proId);
            this.notifications.pushToast('error', 'No se pudo guardar el trabajo en el servidor.');
          },
        });
    }

    this.notifications.pushToast('success', 'Trabajo agregado a tu galería de portafolio.');
  }

  updatePortfolioWork(
    proId: string,
    workId: string,
    title: string,
    description: string,
    district: string,
    imageUrl?: string,
  ): void {
    const resolvedImage = imageUrl && imageUrl.trim() ? imageUrl.trim() : undefined;
    this.professionals.update((list) =>
      list.map((p) =>
        p.id === proId
          ? {
              ...p,
              portfolio: p.portfolio.map((w) =>
                w.id === workId
                  ? {
                      ...w,
                      title,
                      description,
                      district,
                      imageUrl: resolvedImage ?? w.imageUrl,
                    }
                  : w,
              ),
            }
          : p,
      ),
    );

    const numericProId = this.auth.hasBackendAuth(proId);
    const numericWorkId = Number(workId);
    if (numericProId !== null && Number.isFinite(numericWorkId) && numericWorkId > 0) {
      this.api
        .updateProPortfolio(numericProId, numericWorkId, {
          title,
          description,
          district,
          imageUrl: resolvedImage,
        })
        .subscribe({
          next: () => {
            this.notifications.pushToast('success', 'Trabajo del portafolio actualizado.');
          },
          error: (err) => {
            this.syncProPortfolioFromBackend(proId);
            this.notifications.pushToast(
              'error',
              err?.error?.error || 'No se pudo actualizar el trabajo del portafolio.',
            );
          },
        });
    } else {
      this.notifications.pushToast('success', 'Trabajo del portafolio actualizado.');
    }
  }

  deletePortfolioWork(proId: string, workId: string): void {
    this.professionals.update((list) =>
      list.map((p) =>
        p.id === proId
          ? { ...p, portfolio: p.portfolio.filter((w) => w.id !== workId) }
          : p,
      ),
    );

    const numericProId = this.auth.hasBackendAuth(proId);
    const numericWorkId = Number(workId);
    if (numericProId !== null && Number.isFinite(numericWorkId) && numericWorkId > 0) {
      this.api.deleteProPortfolio(numericProId, numericWorkId).subscribe({
        next: () => {
          this.notifications.pushToast('info', 'Trabajo eliminado de tu portafolio.');
        },
        error: (err) => {
          this.syncProPortfolioFromBackend(proId);
          this.notifications.pushToast(
            'error',
            err?.error?.error || 'No se pudo eliminar el trabajo del portafolio.',
          );
        },
      });
    } else {
      this.notifications.pushToast('info', 'Trabajo eliminado de tu portafolio.');
    }
  }

  deleteDistrict(id: number, nombre: string): void {
    this.api.deleteDistrict(id).subscribe({
      next: () => {
        this.districtsList.update((list) => list.filter((d) => d.id !== id));
        this.config.update((cfg) => ({
          ...cfg,
          coverageZones: this.districtsList().map((d) => d.nombre),
        }));
        this.notifications.pushToast('info', `Distrito "${nombre}" quitado de la cobertura.`);
      },
      error: (err) => {
        this.notifications.pushToast('error', err?.error?.error || 'No se pudo quitar el distrito.');
      },
    });
  }

  deleteCity(ciudad: string): void {
    this.api.deleteCity(ciudad).subscribe({
      next: () => {
        const clean = ciudad.trim().toLowerCase();
        this.districtsList.update((list) =>
          list.filter((d) => (d.zona || 'Lima').trim().toLowerCase() !== clean),
        );
        this.config.update((cfg) => ({
          ...cfg,
          coverageZones: this.districtsList().map((d) => d.nombre),
        }));
        this.notifications.pushToast(
          'info',
          `Ciudad "${ciudad}" y sus distritos quitados de la cobertura.`,
        );
      },
      error: (err) => {
        this.notifications.pushToast('error', err?.error?.error || 'No se pudo quitar la ciudad.');
      },
    });
  }
}
