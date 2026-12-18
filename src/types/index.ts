export interface Photo {
  id: string;
  url: string; // High-resolution clean URL
  thumbnailUrl?: string;
  title: string;
  caption?: string;
  width?: number;
  height?: number;
  aspectRatio?: 'square' | 'portrait' | 'landscape';
  exif?: {
    camera?: string;
    lens?: string;
    aperture?: string;
    shutterSpeed?: string;
    iso?: string;
  };
  driveFileId?: string;
  mediaType?: 'image' | 'video';
  videoPreviewUrl?: string;
  dateAdded: string;
}

export type PhotoSortOrder = 'default' | 'newest' | 'oldest' | 'name-asc' | 'random';

export type WatermarkStyle =
  | 'diagonal-pattern'
  | 'center-stamp'
  | 'center-text'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left'
  | 'random';

export type WatermarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  subtext?: string;
  opacity: number; // 0.1 to 1.0
  style: WatermarkStyle;
  size?: WatermarkSize;
  color?: string;
}

export type PrivateGalleryVisibility = 'slide' | 'blurred' | 'hidden';

export interface Gallery {
  id: string;
  photographerId?: string;
  title: string;
  slug: string;
  clientName?: string;
  clientEmail?: string;
  eventDate?: string;
  location?: string;
  category: string; // Dynamic categories editable by admin
  coverPhotoUrl: string;
  description: string;
  accessPin?: string; // PIN de apertura para entrar a la galería privada en el portal
  downloadPin?: string; // PIN para descargar fotos limpias o ZIP
  watermark: WatermarkConfig;
  photos: Photo[];
  isPrivate: boolean; // Si es privada, requiere PIN de apertura para acceder
  privateVisibility?: PrivateGalleryVisibility; // Cómo se muestra en Colecciones si es privada: 'slide' (hasta 10 fotos), 'blurred' (difuminada) o 'hidden' (oculta)
  driveFolderId?: string;
  createdAt: string;
  viewsCount?: number;
  expiresAt?: string;
  displayOrder?: number;
}

export interface InstagramPost {
  id: string;
  imageUrl: string;
  caption: string;
  likes: number;
  comments: number;
  postUrl: string;
  date?: string;
}

export interface BookingInquiry {
  id: string;
  photographerId?: string;
  clientName: string;
  email: string;
  phone: string;
  serviceType: string;
  eventDate?: string;
  location?: string;
  budgetRange?: string;
  message: string;
  createdAt: string;
  status: 'nuevo' | 'contactado' | 'confirmado';
}

export interface UserProfile {
  id: string;
  photographerId?: string;
  name: string;
  email: string;
  role: 'fotografo' | 'cliente' | 'admin' | 'colaborador' | 'asistente' | 'editor';
  password?: string;
  pin?: string;
  avatarUrl?: string;
  phone?: string;
  whatsapp?: string;
  instagram?: string;
  location?: string;
  bio?: string;
  detailedBio?: string;
  specialties?: string[];
  equipmentList?: string[];
  website?: string;
  assignedGalleries?: string[]; // Gallery IDs accessible by this client
  createdAt: string;
}

export interface PhotographerTenant {
  id: string;
  slug: string; // Path segment on studiophotomx.vercel.app/<slug>
  name: string;
  brandName: string;
  email: string;
  reportEmail?: string;
  phone?: string;
  whatsapp?: string;
  instagramHandle?: string;
  location?: string;
  active: boolean;
  isDefault?: boolean;
  validFrom?: string; // YYYY-MM-DD
  validUntil?: string; // YYYY-MM-DD (empty = sin vencimiento)
  customDomain?: string;
  driveScriptUrl?: string;
  driveApiKey?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DriveFolderItem {
  id: string;
  name: string;
  mimeType: string;
  hasThumbnail?: boolean;
  thumbnailLink?: string;
}

export interface DriveApiImageItem {
  id: string;
  name: string;
  type: string;
  url: string;
}

export interface PricingPackage {
  id: string;
  name: string;
  price: string;
  description: string;
}

export interface SitePrinciple {
  number: string;
  title: string;
  description: string;
}

export interface GearSection {
  title: string;
  items: string[];
}

export type ThemePresetId =
  | 'default'
  | 'navidad'
  | 'halloween'
  | 'san-valentin'
  | 'primavera'
  | 'minimal-claro'
  | 'custom';

export interface SiteAppearanceConfig {
  preset: ThemePresetId;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  headingColor: string;
  mutedTextColor: string;
  accentColor: string;
}

export interface AdminNotificationsState {
  clearedBeforeMs: number;
  readIds: string[];
}

export interface PlatformPlanConfig {
  id: 'mensual' | 'trimestral' | 'semestral' | 'anual';
  name: string;
  basePrice: number;
  monthsCount: number;
  periodLabel: string;
  summary: string;
  highlight?: boolean;
  features: string[];
}

export interface PlatformDiscountConfig {
  enabled: boolean;
  percentage: number;
  validUntil: string; // YYYY-MM-DD or '' for open-ended
  badgeLabel?: string;
}

export interface PlatformPricingConfig {
  currency: string;
  sectionEyebrow: string;
  sectionTitle: string;
  sectionSubtitle: string;
  discount: PlatformDiscountConfig;
  plans: PlatformPlanConfig[];
  updatedAt?: string;
}

export interface SiteContentConfig {
  id?: string;
  photographerId?: string;
  galleriesInitialized?: boolean;
  appearance?: SiteAppearanceConfig;
  general?: {
    pageTitle: string;
    pageDescription: string;
    brandName: string;
    brandTagline: string;
    faviconUrl?: string;
    logoIconUrl?: string;
    footerDescription?: string;
    footerSecurityText?: string;
  };
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    clientPortalCta: string;
  };
  announcement: {
    enabled: boolean;
    text: string;
    badgeText?: string;
  };
  biography: {
    photographerName: string;
    tagline: string;
    quote: string;
    portraitUrl: string;
    introParagraph: string;
    detailedBio: string;
    experienceYears: string;
    experienceSubtitle: string;
    locationText: string;
    badges: string[];
    principles: SitePrinciple[];
    gearSectionBadge?: string;
    gearSectionTitle?: string;
    gearSectionSubtitle?: string;
    gear: GearSection[];
    publications: string[];
  };
  contact: {
    title: string;
    subtitle: string;
    email: string;
    phone: string;
    whatsapp: string;
    locationTitle: string;
    locationDetails: string;
    coverageDetails: string;
    instagramHandle: string;
    pricingTitle: string;
    pricingNotice: string;
    pricingPackages: PricingPackage[];
  };
  instagramPosts?: InstagramPost[];
  adminNotifications?: AdminNotificationsState;
  platformPricing?: PlatformPricingConfig;
}

export interface DownloadLog {
  id: string;
  photographerId?: string;
  galleryId: string;
  galleryTitle: string;
  photoId?: string;
  photoTitle?: string;
  photoUrl?: string;
  photoThumbnailUrl?: string;
  type: 'single' | 'zip';
  userName: string;
  userEmail: string;
  userPhone?: string;
  timestamp: string;
}

export interface FavoriteLog {
  id: string;
  photographerId?: string;
  galleryId: string;
  galleryTitle: string;
  photoId: string;
  photoTitle: string;
  photoUrl: string;
  photoThumbnailUrl?: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  timestamp: string;
}

export interface StudioActivityStats {
  profileVisits: number;
  inquiriesCount: number;
  downloadsCount: number;
  favoritesCount: number;
  visitsByHour?: Record<string, number>;
  lastVisitAt?: string;
  updatedAt?: string;
}

