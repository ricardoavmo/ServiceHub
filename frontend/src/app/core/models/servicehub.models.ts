export const HERO_BANNER_IMAGE = '/assets/images/hero_home_service_1794952087666.jpg';
export const WORK_SAMPLE_IMAGE = '/assets/images/work_plumbing_repair_1794952089375.jpg';

export type UserRole = 'cliente' | 'profesional' | 'admin';

export type ContractStatus =
  | 'enviada'
  | 'negociacion'
  | 'aceptada'
  | 'en_camino'
  | 'en_ejecucion'
  | 'completada'
  | 'pagada'
  | 'calificada'
  | 'cancelada'
  | 'en_disputa';

export type ProApprovalStatus = 'pendiente' | 'aprobado' | 'rechazado' | 'mas_info';

export type AccountStatus = 'activo' | 'suspendido' | 'bloqueado';

export type UrgencyLevel = 'normal' | 'prioritario' | 'emergencia';

export type PaymentMethod = 'Yape / Plin' | 'Tarjeta' | 'Efectivo';

export type ReportStatus = 'pendiente' | 'sancionado' | 'advertido' | 'descartado';

export type DisputeStatus = 'abierta' | 'resuelta_reembolso' | 'resuelta_tecnico' | 'cerrada';

export interface GeoPoint {
  lat: number; // WGS84 latitude (-90..90)
  lng: number; // WGS84 longitude (-180..180)
}

export const DEFAULT_LIMA_CENTER: GeoPoint = {
  lat: -12.1244,
  lng: -77.0295,
};

export interface PortfolioWork {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  completedDate: string;
  district: string;
}

export interface ProDocumentSet {
  dniUrl: string;
  dniVerified: boolean;
  policeRecordUrl: string;
  policeRecordVerified: boolean;
  specialtyCertUrl: string;
  specialtyCertVerified: boolean;
  selfieUrl: string;
}

export interface ReviewItem {
  id: string;
  contractId: string;
  authorId: string;
  authorName: string;
  authorRole: 'cliente' | 'profesional';
  rating: number; // 1..5
  comment: string;
  tags: string[];
  recommended: boolean;
  photoUrl?: string;
  createdAt: string;
}

export interface ProfessionalProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl: string;
  specialties: string[];
  primarySpecialty: string;
  primarySpecialtyId?: number;
  yearsExperience: number;
  verifiedByHub: boolean;
  approvalStatus: ProApprovalStatus;
  approvalNote?: string;
  accountStatus: AccountStatus;
  availableNow: boolean;
  rating: number;
  reviewCount: number;
  recommendPercent: number;
  completedJobs: number;
  baseRate: number; // S/ per visit/hour
  coverageDistricts: string[];
  primaryDistrict: string;
  primaryCity?: string;
  address?: string;
  username?: string;
  dni?: string;
  location: GeoPoint;
  bio: string;
  schedule: string;
  documents: ProDocumentSet;
  portfolio: PortfolioWork[];
  reviews: ReviewItem[];
  joinedAt: string;
}

export interface ClientProfile {
  id: string;
  name: string;
  dni?: string;
  username?: string;
  avatarUrl?: string;
  email: string;
  phone: string;
  city?: string;
  district: string;
  address: string;
  location: GeoPoint;
  rating: number;
  reviewCount: number;
  contractsCount: number;
  accountStatus: AccountStatus;
  favoriteProIds: string[];
  emailVerified: boolean;
  phoneVerified: boolean;
  joinedAt: string;
}

export interface NegotiationOffer {
  id: string;
  byRole: 'cliente' | 'profesional';
  byName: string;
  amount: number;
  comment: string;
  createdAt: string;
}

export interface ExecutionChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface AdditionalMaterial {
  id: string;
  name: string;
  cost: number;
}

export interface ChatMessage {
  id: string;
  contractId: string;
  senderRole: UserRole;
  senderName: string;
  text: string;
  timestamp: string;
}

export interface ContractTimelineEvent {
  id: string;
  status: ContractStatus;
  label: string;
  actor: string;
  timestamp: string;
  note?: string;
}

export interface ServiceContract {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  proId: string;
  proName: string;
  proPhone?: string;
  proSpecialty: string;
  proAvatarUrl: string;
  title: string;
  description: string;
  district: string;
  address: string;
  clientLocation: GeoPoint;
  proCurrentLocation: GeoPoint | null;
  routeProgress: number; // 0..100
  etaMinutes: number;
  scheduledDate: string;
  scheduledTime: string;
  urgency: UrgencyLevel;
  proposedBudget: number;
  agreedAmount: number;
  extraAdjustmentAmount: number;
  extraAdjustmentApproved: boolean;
  extraAdjustmentReason?: string;
  commissionRate: number;
  status: ContractStatus;
  verificationCode: string;
  problemPhotos: string[];
  beforePhotos: string[];
  afterPhotos: string[];
  checklist: ExecutionChecklistItem[];
  materials: AdditionalMaterial[];
  diagnosis?: string;
  executionNotes: string;
  negotiationHistory: NegotiationOffer[];
  paymentMethod?: PaymentMethod;
  paidAt?: string;
  receiptNumber?: string;
  paymentStatus?: string;
  paymentProvider?: string;
  heldAmount?: number;
  refundedAmount?: number;
  releasedAt?: string;
  clientRating?: number;
  clientReview?: ReviewItem;
  proRatingToClient?: number;
  proCommentToClient?: string;
  timeline: ContractTimelineEvent[];
  createdAt: string;
}

export interface AppNotification {
  id: string;
  targetRole: UserRole;
  title: string;
  message: string;
  type: 'oferta' | 'contraoferta' | 'camino' | 'completado' | 'resena' | 'sistema';
  contractId?: string;
  read: boolean;
  createdAt: string;
}

export interface ClientReport {
  id: string;
  contractId: string;
  reporterRole: 'cliente' | 'profesional';
  reporterId: string;
  reporterName: string;
  reportedId: string;
  reportedName: string;
  reportedRole: 'cliente' | 'profesional';
  reason: string;
  description: string;
  evidenceFiles: string[];
  status: ReportStatus;
  adminResolutionNote?: string;
  createdAt: string;
}

export interface DisputeCase {
  id: string;
  contractId: string;
  contractCode: string;
  clientName: string;
  proName: string;
  amountInDispute: number;
  reason: string;
  clientStatement: string;
  proStatement: string;
  status: DisputeStatus;
  resolutionNote?: string;
  refundPercent?: number;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  proId: string;
  type: 'ingreso' | 'comision' | 'retiro' | 'retiro_pendiente' | 'reverso_retiro';
  description: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
  date: string;
  status: 'completado' | 'pendiente' | 'rechazado';
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface PlatformConfig {
  commissionPercent: number;
  categories: string[];
  coverageZones: string[];
  cancellationPolicy: string;
  dataProtectionText: string;
}

export interface CatalogFilterState {
  searchQuery: string;
  specialty: string;
  city: string;
  district: string;
  minRating: number;
  maxPrice: number;
  onlyAvailable: boolean;
  onlyVerified: boolean;
  sortBy: 'rating' | 'distance' | 'jobs' | 'price' | 'experience';
}
