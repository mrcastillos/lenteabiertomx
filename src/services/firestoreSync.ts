import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  increment,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { db, auth, SUPER_ADMIN_EMAIL } from './firebase';
import { getMediaThumbnailCandidates, isVideoMedia } from './googleDrive';
import {
  Gallery,
  SiteContentConfig,
  DownloadLog,
  FavoriteLog,
  BookingInquiry,
  UserProfile,
  AdminNotificationsState,
  PhotographerTenant,
  PlatformPricingConfig,
  StudioActivityStats,
} from '../types';
import {
  INITIAL_GALLERIES,
  DEFAULT_SITE_CONTENT,
  createDefaultSiteContent,
} from './storage';
import { DEFAULT_PHOTOGRAPHER_PROFILE } from './userService';
import {
  DEFAULT_TENANT_ID,
  DEFAULT_PRIMARY_PHOTOGRAPHER,
  belongsToTenant,
  getActiveTenantId,
  getScopedStorageKey,
  getSiteConfigDocId,
  saveStoredPhotographers,
} from './tenantService';
import {
  DEFAULT_PLATFORM_PRICING_CONFIG,
  PLATFORM_PRICING_DOC_ID,
  normalizePlatformPricingConfig,
  saveStoredPlatformPricing,
} from './platformPricingService';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((p: any) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Strips all undefined fields from objects before sending to Firestore.
 * Firestore strictly throws errors when fields are undefined.
 */
export function sanitizePayload<T>(obj: T): any {
  if (!obj) return obj;
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (value === undefined ? null : value))
  );
}

// ----------------------------------------------------------------------
// MULTI-PHOTOGRAPHER TENANTS CLOUD SYNC
// ----------------------------------------------------------------------

export function subscribeToPhotographers(
  onUpdate: (photographers: PhotographerTenant[]) => void,
  onError?: (err: any) => void
) {
  if (!db) {
    console.warn('Firestore not initialized, skipping photographers subscription');
    return () => {};
  }

  const collRef = collection(db, 'photographers');
  return onSnapshot(
    collRef,
    async (snapshot) => {
      try {
        const isAuthSuperAdmin =
          (auth?.currentUser?.email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;

        if (snapshot.empty) {
          if (snapshot.metadata.fromCache) return;

          if (isAuthSuperAdmin) {
            const seed = sanitizePayload(DEFAULT_PRIMARY_PHOTOGRAPHER);
            await setDoc(doc(db, 'photographers', DEFAULT_PRIMARY_PHOTOGRAPHER.id), seed, {
              merge: true,
            }).catch(() => {});
          }
          saveStoredPhotographers([DEFAULT_PRIMARY_PHOTOGRAPHER]);
          onUpdate([DEFAULT_PRIMARY_PHOTOGRAPHER]);
          return;
        }

        const list: PhotographerTenant[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as PhotographerTenant;
          if (data?.id && data?.slug) {
            list.push(data);
          }
        });

        // Guarantee primary default tenant is always present so root `/` never breaks
        const hasDefault = list.some(
          (p) => p.id === DEFAULT_TENANT_ID || p.isDefault
        );
        if (!hasDefault) {
          list.unshift(DEFAULT_PRIMARY_PHOTOGRAPHER);
          if (isAuthSuperAdmin) {
            setDoc(
              doc(db, 'photographers', DEFAULT_PRIMARY_PHOTOGRAPHER.id),
              sanitizePayload(DEFAULT_PRIMARY_PHOTOGRAPHER),
              { merge: true }
            ).catch(() => {});
          }
        }

        list.sort((a, b) => {
          if (Boolean(a.isDefault) !== Boolean(b.isDefault)) {
            return a.isDefault ? -1 : 1;
          }
          return (a.name || '').localeCompare(b.name || '', 'es');
        });

        saveStoredPhotographers(list);
        onUpdate(list);
      } catch (err) {
        console.warn('Error processing photographers snapshot:', err);
        if (onError) onError(err);
      }
    },
    (error) => {
      console.warn('Photographers cloud sync error:', error);
      if (onError) onError(error);
    }
  );
}

export async function savePhotographerToCloud(
  photographer: PhotographerTenant
): Promise<void> {
  if (!db) return;
  const path = `photographers/${photographer.id}`;
  try {
    const payload = sanitizePayload({
      ...photographer,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'photographers', photographer.id), payload, {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePhotographerFromCloud(
  photographerId: string
): Promise<void> {
  if (!db) return;
  if (photographerId === DEFAULT_TENANT_ID) {
    throw new Error(
      'No se puede eliminar el portafolio principal (Lente Abierto MX).'
    );
  }
  const path = `photographers/${photographerId}`;
  try {
    await deleteDoc(doc(db, 'photographers', photographerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function getSiteConfigFromCloud(
  tenantId: string = getActiveTenantId()
): Promise<SiteContentConfig | null> {
  if (!db) return null;
  try {
    const docId = getSiteConfigDocId(tenantId);
    const snap = await getDoc(doc(db, 'siteConfig', docId));
    if (!snap.exists()) return null;
    return snap.data() as SiteContentConfig;
  } catch (err) {
    console.warn('Error reading siteConfig from cloud:', err);
    return null;
  }
}

export async function savePhotographerWithResources(
  photographer: PhotographerTenant,
  options?: {
    faviconUrl?: string;
    logoIconUrl?: string;
    portraitUrl?: string;
  }
): Promise<void> {
  await savePhotographerToCloud(photographer);
  if (!db) return;

  const configDocId = getSiteConfigDocId(photographer.id);
  const configRef = doc(db, 'siteConfig', configDocId);
  const existingSnap = await getDoc(configRef).catch(() => null);

  const baseDefaults =
    photographer.id === DEFAULT_TENANT_ID
      ? DEFAULT_SITE_CONTENT
      : createDefaultSiteContent({
          brandName: photographer.brandName,
          photographerName: photographer.name,
          email: photographer.email,
          phone: photographer.phone,
          whatsapp: photographer.whatsapp,
          instagramHandle: photographer.instagramHandle,
          locationTitle: photographer.location,
          faviconUrl: options?.faviconUrl,
          logoIconUrl: options?.logoIconUrl,
          portraitUrl: options?.portraitUrl,
        });

  const existingData = existingSnap?.exists()
    ? (existingSnap.data() as Partial<SiteContentConfig>)
    : null;

  const mergedGeneral = {
    ...baseDefaults.general!,
    ...(existingData?.general || {}),
    brandName: photographer.brandName,
    ...(options?.faviconUrl !== undefined ? { faviconUrl: options.faviconUrl } : {}),
    ...(options?.logoIconUrl !== undefined ? { logoIconUrl: options.logoIconUrl } : {}),
  };

  const mergedBiography = {
    ...baseDefaults.biography,
    ...(existingData?.biography || {}),
    photographerName: photographer.name,
    ...(options?.portraitUrl !== undefined ? { portraitUrl: options.portraitUrl } : {}),
  };

  const mergedContact = {
    ...baseDefaults.contact,
    ...(existingData?.contact || {}),
    email: photographer.email,
    phone: photographer.phone || existingData?.contact?.phone || '',
    whatsapp: photographer.whatsapp || '',
    instagramHandle:
      photographer.instagramHandle !== undefined
        ? photographer.instagramHandle
        : existingData?.contact?.instagramHandle || '',
    locationTitle:
      photographer.location !== undefined && photographer.location !== ''
        ? photographer.location
        : existingData?.contact?.locationTitle || baseDefaults.contact.locationTitle,
  };

  const nextConfig = sanitizePayload({
    ...(existingData || baseDefaults),
    id: configDocId,
    photographerId: photographer.id,
    galleriesInitialized: true,
    general: mergedGeneral,
    biography: mergedBiography,
    contact: mergedContact,
    updatedAt: new Date().toISOString(),
  });

  await setDoc(configRef, nextConfig, { merge: true });
}

// ----------------------------------------------------------------------
// GALLERIES CLOUD SYNC (TENANT SCOPED)
// ----------------------------------------------------------------------

export function subscribeToGalleries(
  onUpdate: (galleries: Gallery[]) => void,
  onError?: (err: any) => void,
  tenantId: string = getActiveTenantId()
) {
  if (!db) {
    console.warn('Firestore not initialized, skipping live galleries subscription');
    return () => {};
  }

  const collRef = collection(db, 'galleries');
  const galleriesQuery =
    tenantId === DEFAULT_TENANT_ID
      ? collRef
      : query(collRef, where('photographerId', '==', tenantId));

  const unsubscribe = onSnapshot(
    galleriesQuery,
    async (snapshot) => {
      try {
        if (snapshot.empty) {
          if (snapshot.metadata.fromCache) {
            return;
          }

          if (tenantId !== DEFAULT_TENANT_ID) {
            try {
              localStorage.setItem(
                getScopedStorageKey('lente_abierto_galleries_v2', tenantId),
                JSON.stringify([])
              );
            } catch {}
            onUpdate([]);
            return;
          }

          const siteSnap = await getDoc(doc(db, 'siteConfig', 'main')).catch(() => null);
          const alreadyInitialized = Boolean(
            siteSnap?.exists() &&
              (siteSnap.data()?.galleriesInitialized || siteSnap.data()?.id === 'main')
          );

          if (alreadyInitialized) {
            try {
              localStorage.setItem(
                getScopedStorageKey('lente_abierto_galleries_v2', tenantId),
                JSON.stringify([])
              );
            } catch {}
            onUpdate([]);
            return;
          }

          const seeded = INITIAL_GALLERIES.map((g) => ({
            ...g,
            photographerId: DEFAULT_TENANT_ID,
          }));
          if (auth?.currentUser) {
            for (const g of seeded) {
              await setDoc(doc(db, 'galleries', g.id), sanitizePayload(g)).catch(() => {});
            }
            await setDoc(
              doc(db, 'siteConfig', 'main'),
              { galleriesInitialized: true },
              { merge: true }
            ).catch(() => {});
          }
          onUpdate(seeded);
          return;
        }

        const galleries: Gallery[] = [];
        snapshot.forEach((docSnap) => {
          const g = docSnap.data() as Gallery;
          if (belongsToTenant(g?.photographerId, tenantId)) {
            galleries.push(g);
          }
        });

        galleries.sort((a, b) => {
          const orderA =
            typeof a.displayOrder === 'number' ? a.displayOrder : Number.MAX_SAFE_INTEGER;
          const orderB =
            typeof b.displayOrder === 'number' ? b.displayOrder : Number.MAX_SAFE_INTEGER;
          if (orderA !== orderB) return orderA - orderB;
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });

        try {
          localStorage.setItem(
            getScopedStorageKey('lente_abierto_galleries_v2', tenantId),
            JSON.stringify(galleries)
          );
        } catch {}

        onUpdate(galleries);
      } catch (err) {
        console.error('Error processing galleries snapshot:', err);
        if (onError) onError(err);
      }
    },
    (error) => {
      console.warn('Firestore subscription error (falling back to local):', error);
      handleFirestoreError(error, OperationType.LIST, 'galleries');
    }
  );

  return unsubscribe;
}

export async function saveGalleryToCloud(
  gallery: Gallery,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const path = `galleries/${gallery.id}`;
  try {
    const payload = sanitizePayload({
      ...gallery,
      photographerId: gallery.photographerId || tenantId,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'galleries', gallery.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteGalleryFromCloud(
  galleryId: string,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const path = `galleries/${galleryId}`;
  try {
    await deleteDoc(doc(db, 'galleries', galleryId));
    const configId = getSiteConfigDocId(tenantId);
    await setDoc(
      doc(db, 'siteConfig', configId),
      { id: configId, photographerId: tenantId, galleriesInitialized: true },
      { merge: true }
    ).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function incrementGalleryViewsInCloud(galleryId: string): Promise<void> {
  if (!db || !galleryId) return;
  try {
    await updateDoc(doc(db, 'galleries', galleryId), {
      viewsCount: increment(1),
    });
  } catch (err) {
    console.warn('Error incrementing gallery views in cloud:', err);
  }
}

// ----------------------------------------------------------------------
// SITE CONFIG (CMS) CLOUD SYNC (TENANT SCOPED)
// ----------------------------------------------------------------------

export function subscribeToSiteContent(
  onUpdate: (content: SiteContentConfig) => void,
  tenantId: string = getActiveTenantId(),
  fallbackPhotographer?: PhotographerTenant | null
) {
  if (!db) return () => {};

  const docId = getSiteConfigDocId(tenantId);
  const docRef = doc(db, 'siteConfig', docId);
  const baseDefaults =
    tenantId === DEFAULT_TENANT_ID
      ? DEFAULT_SITE_CONTENT
      : createDefaultSiteContent({
          brandName: fallbackPhotographer?.brandName,
          photographerName: fallbackPhotographer?.name,
          email: fallbackPhotographer?.email,
          phone: fallbackPhotographer?.phone,
          whatsapp: fallbackPhotographer?.whatsapp,
        });

  return onSnapshot(
    docRef,
    async (docSnap) => {
      if (!docSnap.exists()) {
        if (docSnap.metadata.fromCache) {
          return;
        }
        if (auth?.currentUser) {
          try {
            const initial = sanitizePayload({
              ...baseDefaults,
              id: docId,
              photographerId: tenantId,
              galleriesInitialized: true,
            });
            await setDoc(docRef, initial, { merge: true });
          } catch (e) {
            console.warn('Error auto-seeding siteConfig:', e);
          }
        }
        onUpdate(baseDefaults);
        return;
      }

      const rawData = docSnap.data() as SiteContentConfig;
      const data: SiteContentConfig = {
        ...baseDefaults,
        ...rawData,
        appearance: { ...baseDefaults.appearance!, ...(rawData.appearance || {}) },
        general: { ...baseDefaults.general!, ...(rawData.general || {}) },
        hero: { ...baseDefaults.hero, ...(rawData.hero || {}) },
        announcement: { ...baseDefaults.announcement, ...(rawData.announcement || {}) },
        biography: {
          ...baseDefaults.biography,
          ...(rawData.biography || {}),
          principles: Array.isArray(rawData.biography?.principles)
            ? rawData.biography.principles
            : baseDefaults.biography.principles,
          gear: Array.isArray(rawData.biography?.gear)
            ? rawData.biography.gear
            : baseDefaults.biography.gear,
        },
        contact: {
          ...baseDefaults.contact,
          ...(rawData.contact || {}),
          pricingPackages: Array.isArray(rawData.contact?.pricingPackages)
            ? rawData.contact.pricingPackages
            : baseDefaults.contact.pricingPackages,
        },
        adminNotifications: rawData.adminNotifications
          ? {
              clearedBeforeMs: Number(rawData.adminNotifications.clearedBeforeMs) || 0,
              readIds: Array.isArray(rawData.adminNotifications.readIds)
                ? rawData.adminNotifications.readIds.filter(
                    (id): id is string => typeof id === 'string'
                  )
                : [],
            }
          : undefined,
      };
      try {
        localStorage.setItem(
          getScopedStorageKey('lente_abierto_site_content_v2', tenantId),
          JSON.stringify(data)
        );
      } catch {}
      onUpdate(data);
    },
    (err) => {
      console.warn('Site config sync error:', err);
    }
  );
}

export async function saveSiteContentToCloud(
  content: SiteContentConfig,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const docId = getSiteConfigDocId(tenantId);
  const path = `siteConfig/${docId}`;
  try {
    const payload = sanitizePayload({
      ...content,
      id: docId,
      photographerId: tenantId,
      galleriesInitialized: true,
      updatedAt: new Date().toISOString(),
    });
    if (!content.adminNotifications) {
      delete payload.adminNotifications;
    }
    await setDoc(doc(db, 'siteConfig', docId), payload, { merge: true });
    try {
      localStorage.setItem(
        getScopedStorageKey('lente_abierto_site_content_v2', tenantId),
        JSON.stringify(content)
      );
    } catch {}
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveAdminNotificationsStateToCloud(
  state: AdminNotificationsState,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const docId = getSiteConfigDocId(tenantId);
  const path = `siteConfig/${docId}`;
  try {
    const payload = sanitizePayload({
      id: docId,
      photographerId: tenantId,
      adminNotifications: {
        clearedBeforeMs: Number(state.clearedBeforeMs) || 0,
        readIds: Array.isArray(state.readIds) ? state.readIds.slice(-300) : [],
      },
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'siteConfig', docId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ----------------------------------------------------------------------
// GLOBAL PLATFORM PRICING & LAUNCH DISCOUNTS (ROOT LANDING)
// ----------------------------------------------------------------------

export function subscribeToPlatformPricing(
  onUpdate: (pricing: PlatformPricingConfig) => void
) {
  if (!db) return () => {};

  const docRef = doc(db, 'siteConfig', PLATFORM_PRICING_DOC_ID);
  return onSnapshot(
    docRef,
    async (docSnap) => {
      if (!docSnap.exists()) {
        if (docSnap.metadata.fromCache) return;
        const seeded = normalizePlatformPricingConfig(DEFAULT_PLATFORM_PRICING_CONFIG);
        const isAuthSuperAdmin =
          (auth?.currentUser?.email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
        if (isAuthSuperAdmin) {
          try {
            await setDoc(
              docRef,
              sanitizePayload({
                id: PLATFORM_PRICING_DOC_ID,
                photographerId: '__platform__',
                platformPricing: {
                  ...seeded,
                  updatedAt: new Date().toISOString(),
                },
                updatedAt: new Date().toISOString(),
              }),
              { merge: true }
            );
          } catch (err) {
            console.warn('Error auto-seeding platform pricing:', err);
          }
        }
        saveStoredPlatformPricing(seeded);
        onUpdate(seeded);
        return;
      }

      const raw = docSnap.data() as { platformPricing?: Partial<PlatformPricingConfig> };
      const normalized = normalizePlatformPricingConfig(raw?.platformPricing);
      saveStoredPlatformPricing(normalized);
      onUpdate(normalized);
    },
    (err) => {
      console.warn('Platform pricing cloud sync error:', err);
    }
  );
}

export async function savePlatformPricingToCloud(
  pricing: PlatformPricingConfig
): Promise<PlatformPricingConfig> {
  const normalized = normalizePlatformPricingConfig({
    ...pricing,
    updatedAt: new Date().toISOString(),
  });
  saveStoredPlatformPricing(normalized);

  if (!db) return normalized;
  const path = `siteConfig/${PLATFORM_PRICING_DOC_ID}`;
  try {
    const now = new Date().toISOString();
    const payload = sanitizePayload({
      id: PLATFORM_PRICING_DOC_ID,
      photographerId: '__platform__',
      platformPricing: {
        ...normalized,
        updatedAt: now,
      },
      updatedAt: now,
    });
    await setDoc(doc(db, 'siteConfig', PLATFORM_PRICING_DOC_ID), payload, {
      merge: true,
    });
    return { ...normalized, updatedAt: now };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return normalized;
  }
}

// ----------------------------------------------------------------------
// DOWNLOAD LOGS & FAVORITES AUDIT CLOUD LOGS (TENANT SCOPED)
// ----------------------------------------------------------------------

interface PulseHighlightEntry {
  photoId: string;
  photoTitle: string;
  galleryId: string;
  galleryTitle: string;
  thumbnailUrl: string;
  timestamp: string;
}

const pulseHighlightsCache = new Map<
  string,
  { favorites?: PulseHighlightEntry[]; downloads?: PulseHighlightEntry[] }
>();

function sanitizePulseHttpUrl(raw?: string | null): string {
  const clean = (raw || '').trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return '';
  return clean.slice(0, 950);
}

async function recordStudioActivityPulse(
  tenantId: string,
  kind: 'inquiry' | 'download' | 'favorite',
  highlight?: {
    photoId?: string;
    photoTitle?: string;
    galleryId?: string;
    galleryTitle?: string;
    thumbnailUrl?: string;
    timestamp?: string;
  }
): Promise<void> {
  if (!db) return;
  const cleanTenant = (tenantId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
  if (!/^[a-zA-Z0-9_@.\-]+$/.test(cleanTenant)) return;

  const nowIso = new Date().toISOString();
  const payload: Record<string, any> = {
    photographerId: cleanTenant,
    updatedAt: nowIso,
  };

  if (kind === 'inquiry') {
    payload.inquiriesCount = increment(1);
    payload.lastInquiryAt = nowIso;
  } else {
    const cleanEntry: PulseHighlightEntry | null = highlight
      ? {
          photoId: String(highlight.photoId || highlight.galleryId || '').slice(0, 180),
          photoTitle: String(highlight.photoTitle || highlight.galleryTitle || 'Fotografía').slice(0, 180),
          galleryId: String(highlight.galleryId || '').slice(0, 120),
          galleryTitle: String(highlight.galleryTitle || 'Colección').slice(0, 180),
          thumbnailUrl: sanitizePulseHttpUrl(highlight.thumbnailUrl),
          timestamp: String(highlight.timestamp || nowIso).slice(0, 60),
        }
      : null;

    let cached = pulseHighlightsCache.get(cleanTenant);
    if (!cached) {
      try {
        const snap = await getDoc(doc(db, 'studioActivity', cleanTenant));
        const existing = snap.exists() ? snap.data() : {};
        cached = {
          favorites: Array.isArray(existing?.recentFavorites)
            ? (existing.recentFavorites as PulseHighlightEntry[])
            : [],
          downloads: Array.isArray(existing?.recentDownloads)
            ? (existing.recentDownloads as PulseHighlightEntry[])
            : [],
        };
      } catch {
        cached = { favorites: [], downloads: [] };
      }
      pulseHighlightsCache.set(cleanTenant, cached);
    }

    if (kind === 'download') {
      payload.downloadsCount = increment(1);
      payload.lastDownloadAt = nowIso;
      if (cleanEntry && (cleanEntry.photoId || cleanEntry.galleryId)) {
        const prev = cached.downloads || [];
        const dedupKey = `${cleanEntry.galleryId}:${cleanEntry.photoId}`;
        const nextList = [
          cleanEntry,
          ...prev.filter((item) => `${item.galleryId}:${item.photoId}` !== dedupKey),
        ].slice(0, 6);
        cached.downloads = nextList;
        payload.recentDownloads = nextList;
      }
    } else {
      payload.favoritesCount = increment(1);
      payload.lastFavoriteAt = nowIso;
      if (cleanEntry && (cleanEntry.photoId || cleanEntry.galleryId)) {
        const prev = cached.favorites || [];
        const dedupKey = `${cleanEntry.galleryId}:${cleanEntry.photoId}`;
        const nextList = [
          cleanEntry,
          ...prev.filter((item) => `${item.galleryId}:${item.photoId}` !== dedupKey),
        ].slice(0, 8);
        cached.favorites = nextList;
        payload.recentFavorites = nextList;
      }
    }
  }

  await setDoc(doc(db, 'studioActivity', cleanTenant), payload, { merge: true }).catch(() => {});
}

const STUDIO_ACTIVITY_CACHE_PREFIX = 'studiophoto_activity_stats_v1_';
const STUDIO_VISIT_SESSION_PREFIX = 'studiophoto_profile_visit_v1_';

export function getStoredStudioActivity(
  tenantId: string = getActiveTenantId()
): StudioActivityStats {
  const cleanTenant = (tenantId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
  const defaults: StudioActivityStats = {
    profileVisits: 0,
    inquiriesCount: 0,
    downloadsCount: 0,
    favoritesCount: 0,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(`${STUDIO_ACTIVITY_CACHE_PREFIX}${cleanTenant}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      profileVisits: Math.max(0, Number(parsed?.profileVisits) || 0),
      inquiriesCount: Math.max(0, Number(parsed?.inquiriesCount) || 0),
      downloadsCount: Math.max(0, Number(parsed?.downloadsCount) || 0),
      favoritesCount: Math.max(0, Number(parsed?.favoritesCount) || 0),
      lastVisitAt: typeof parsed?.lastVisitAt === 'string' ? parsed.lastVisitAt : undefined,
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return defaults;
  }
}

function saveStoredStudioActivity(tenantId: string, stats: StudioActivityStats): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${STUDIO_ACTIVITY_CACHE_PREFIX}${tenantId}`, JSON.stringify(stats));
  } catch {}
}

export function subscribeToStudioActivity(
  onUpdate: (stats: StudioActivityStats) => void,
  tenantId: string = getActiveTenantId()
) {
  const cleanTenant = (tenantId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
  onUpdate(getStoredStudioActivity(cleanTenant));

  if (!db || !/^[a-zA-Z0-9_@.\-]+$/.test(cleanTenant)) {
    return () => {};
  }

  return onSnapshot(
    doc(db, 'studioActivity', cleanTenant),
    (snap) => {
      if (!snap.exists()) {
        if (snap.metadata.fromCache) return;
        const emptyStats: StudioActivityStats = {
          profileVisits: 0,
          inquiriesCount: 0,
          downloadsCount: 0,
          favoritesCount: 0,
        };
        saveStoredStudioActivity(cleanTenant, emptyStats);
        onUpdate(emptyStats);
        return;
      }
      const data = snap.data() || {};
      const stats: StudioActivityStats = {
        profileVisits: Math.max(0, Number(data.profileVisits) || 0),
        inquiriesCount: Math.max(0, Number(data.inquiriesCount) || 0),
        downloadsCount: Math.max(0, Number(data.downloadsCount) || 0),
        favoritesCount: Math.max(0, Number(data.favoritesCount) || 0),
        lastVisitAt: typeof data.lastVisitAt === 'string' ? data.lastVisitAt : undefined,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
      };
      saveStoredStudioActivity(cleanTenant, stats);
      onUpdate(stats);
    },
    (err) => {
      console.warn('Studio activity subscription error:', err);
    }
  );
}

export async function recordStudioProfileVisit(
  tenantId: string = getActiveTenantId()
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const cleanTenant = (tenantId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
  if (!/^[a-zA-Z0-9_@.\-]+$/.test(cleanTenant)) return false;

  const sessionKey = `${STUDIO_VISIT_SESSION_PREFIX}${cleanTenant}`;
  try {
    if (sessionStorage.getItem(sessionKey) === '1') {
      return false;
    }
    sessionStorage.setItem(sessionKey, '1');
  } catch {
    return false;
  }

  const current = getStoredStudioActivity(cleanTenant);
  const optimistic: StudioActivityStats = {
    ...current,
    profileVisits: current.profileVisits + 1,
    lastVisitAt: new Date().toISOString(),
  };
  saveStoredStudioActivity(cleanTenant, optimistic);

  if (!db) return true;
  const nowIso = new Date().toISOString();
  try {
    await setDoc(
      doc(db, 'studioActivity', cleanTenant),
      {
        photographerId: cleanTenant,
        profileVisits: increment(1),
        lastVisitAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn('Error recording studio profile visit:', err);
    return false;
  }
}

export interface StudioShowcaseBundle {
  studioId: string;
  slidePhotos: { url: string; galleryTitle: string; category: string }[];
  galleriesCount: number;
  totalPhotosCount: number;
  galleryViewsTotal: number;
  activity: StudioActivityStats;
  logoUrl?: string;
  portraitUrl?: string;
  brandTagline?: string;
}

export async function fetchPlatformDirectoryShowcase(): Promise<Record<string, StudioShowcaseBundle>> {
  const result: Record<string, StudioShowcaseBundle> = {};
  if (!db) return result;

  const ensureEntry = (studioId: string): StudioShowcaseBundle => {
    const clean = (studioId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
    if (!result[clean]) {
      result[clean] = {
        studioId: clean,
        slidePhotos: [],
        galleriesCount: 0,
        totalPhotosCount: 0,
        galleryViewsTotal: 0,
        activity: {
          profileVisits: 0,
          inquiriesCount: 0,
          downloadsCount: 0,
          favoritesCount: 0,
        },
      };
    }
    return result[clean];
  };

  try {
    const [galleriesSnap, activitySnap, siteConfigSnap] = await Promise.all([
      getDocs(query(collection(db, 'galleries'), limit(180))).catch(() => null),
      getDocs(query(collection(db, 'studioActivity'), limit(120))).catch(() => null),
      getDocs(query(collection(db, 'siteConfig'), limit(120))).catch(() => null),
    ]);

    const perStudioPhotoPool = new Map<
      string,
      { url: string; galleryTitle: string; category: string }[]
    >();
    const perStudioSeenUrls = new Map<string, Set<string>>();

    const pushPhotoForStudio = (
      studioId: string,
      url: string | undefined,
      galleryTitle: string,
      category: string
    ) => {
      const clean = (url || '').trim();
      if (!clean) return;
      let seen = perStudioSeenUrls.get(studioId);
      if (!seen) {
        seen = new Set<string>();
        perStudioSeenUrls.set(studioId, seen);
      }
      if (seen.has(clean)) return;
      seen.add(clean);
      let arr = perStudioPhotoPool.get(studioId);
      if (!arr) {
        arr = [];
        perStudioPhotoPool.set(studioId, arr);
      }
      arr.push({ url: clean, galleryTitle, category });
    };

    if (galleriesSnap) {
      galleriesSnap.forEach((docSnap) => {
        const g = docSnap.data() as Gallery;
        if (!g?.id) return;
        const tenantId = (g.photographerId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
        const entry = ensureEntry(tenantId);

        const visibility = g.isPrivate ? g.privateVisibility || 'slide' : 'slide';
        if (visibility === 'hidden') return;

        entry.galleriesCount += 1;
        entry.galleryViewsTotal += Math.max(0, Number(g.viewsCount) || 0);
        entry.totalPhotosCount += Array.isArray(g.photos) ? g.photos.length : 0;

        if (g.isPrivate && visibility === 'blurred') {
          return;
        }

        const galleryLabel = g.title || 'Colección';
        const categoryLabel = g.category || 'Portafolio';

        if (g.coverPhotoUrl) {
          pushPhotoForStudio(tenantId, g.coverPhotoUrl, galleryLabel, categoryLabel);
        }

        if (Array.isArray(g.photos)) {
          let takenFromGallery = 0;
          for (const photo of g.photos) {
            if (isVideoMedia(photo)) continue;
            const candidates = getMediaThumbnailCandidates(photo, 900);
            const bestUrl = candidates[0] || photo.thumbnailUrl || photo.url;
            if (bestUrl) {
              pushPhotoForStudio(tenantId, bestUrl, galleryLabel, categoryLabel);
              takenFromGallery += 1;
            }
            if (takenFromGallery >= 4) break;
          }
        }
      });
    }

    perStudioPhotoPool.forEach((pool, tenantId) => {
      const entry = ensureEntry(tenantId);
      if (pool.length <= 10) {
        entry.slidePhotos = pool;
      } else {
        const shuffled = [...pool];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        entry.slidePhotos = shuffled.slice(0, 10);
      }
    });

    if (activitySnap) {
      activitySnap.forEach((docSnap) => {
        const data = docSnap.data() || {};
        const tenantId = (data.photographerId || docSnap.id || '').trim();
        if (!tenantId || tenantId === '__platform__') return;
        const entry = ensureEntry(tenantId);
        entry.activity = {
          profileVisits: Math.max(0, Number(data.profileVisits) || 0),
          inquiriesCount: Math.max(0, Number(data.inquiriesCount) || 0),
          downloadsCount: Math.max(0, Number(data.downloadsCount) || 0),
          favoritesCount: Math.max(0, Number(data.favoritesCount) || 0),
          lastVisitAt: typeof data.lastVisitAt === 'string' ? data.lastVisitAt : undefined,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        };
      });
    }

    if (siteConfigSnap) {
      siteConfigSnap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<SiteContentConfig> | undefined;
        if (!data || docSnap.id === 'platform_pricing') return;
        const tenantId =
          docSnap.id === 'main'
            ? DEFAULT_TENANT_ID
            : (data.photographerId || docSnap.id || '').trim();
        if (!tenantId || tenantId === '__platform__') return;
        const entry = ensureEntry(tenantId);
        if (data.general?.logoIconUrl) entry.logoUrl = data.general.logoIconUrl;
        if (data.biography?.portraitUrl) entry.portraitUrl = data.biography.portraitUrl;
        if (data.general?.brandTagline) entry.brandTagline = data.general.brandTagline;
      });
    }
  } catch (err) {
    console.warn('Error loading platform directory showcase:', err);
  }

  return result;
}

export async function saveDownloadLogToCloud(
  log: DownloadLog,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const resolvedTenant = log.photographerId || tenantId;
  const path = `downloadLogs/${log.id}`;
  try {
    await setDoc(
      doc(db, 'downloadLogs', log.id),
      sanitizePayload({
        ...log,
        photographerId: resolvedTenant,
      })
    );
    recordStudioActivityPulse(resolvedTenant, 'download', {
      photoId: log.photoId || (log.type === 'zip' ? `zip-${log.galleryId}` : ''),
      photoTitle:
        log.photoTitle ||
        (log.type === 'zip' ? `Descarga ZIP · ${log.galleryTitle || 'Galería'}` : 'Fotografía'),
      galleryId: log.galleryId,
      galleryTitle: log.galleryTitle,
      thumbnailUrl: log.photoThumbnailUrl || log.photoUrl,
      timestamp: log.timestamp,
    }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeToDownloadLogs(
  onUpdate: (logs: DownloadLog[]) => void,
  tenantId: string = getActiveTenantId()
) {
  if (!db) return () => {};
  const dlQuery =
    tenantId === DEFAULT_TENANT_ID
      ? collection(db, 'downloadLogs')
      : query(collection(db, 'downloadLogs'), where('photographerId', '==', tenantId));
  return onSnapshot(
    dlQuery,
    (snapshot) => {
      const byId = new Map<string, DownloadLog>();
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as DownloadLog;
        if (data?.id && belongsToTenant(data.photographerId, tenantId)) {
          byId.set(data.id, data);
        }
      });

      try {
        const pendingKey = getScopedStorageKey('lente_abierto_pending_dl_logs_v1', tenantId);
        const pendingRaw = localStorage.getItem(pendingKey);
        const pending = pendingRaw ? (JSON.parse(pendingRaw) as DownloadLog[]) : [];
        if (Array.isArray(pending)) {
          for (const item of pending) {
            if (item?.id && !byId.has(item.id) && belongsToTenant(item.photographerId, tenantId)) {
              byId.set(item.id, item);
            }
          }
        }
      } catch {}

      const logs = Array.from(byId.values()).sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      try {
        localStorage.setItem(
          getScopedStorageKey('lente_abierto_download_logs_v1', tenantId),
          JSON.stringify(logs.slice(0, 500))
        );
      } catch {}
      onUpdate(logs);
    },
    (err) => {
      console.warn('Download logs cloud sync error:', err);
    }
  );
}

export async function saveFavoriteLogToCloud(
  log: FavoriteLog,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const resolvedTenant = log.photographerId || tenantId;
  const path = `favoriteLogs/${log.id}`;
  try {
    await setDoc(
      doc(db, 'favoriteLogs', log.id),
      sanitizePayload({
        ...log,
        photographerId: resolvedTenant,
      })
    );
    recordStudioActivityPulse(resolvedTenant, 'favorite', {
      photoId: log.photoId,
      photoTitle: log.photoTitle || 'Foto favorita',
      galleryId: log.galleryId,
      galleryTitle: log.galleryTitle,
      thumbnailUrl: log.photoThumbnailUrl || log.photoUrl,
      timestamp: log.timestamp,
    }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteFavoriteLogFromCloud(logId: string): Promise<void> {
  if (!db || !logId) return;
  try {
    await deleteDoc(doc(db, 'favoriteLogs', logId));
  } catch (err) {
    console.warn('Error deleting favorite log from cloud:', err);
  }
}

export function subscribeToFavoriteLogs(
  onUpdate: (logs: FavoriteLog[]) => void,
  tenantId: string = getActiveTenantId()
) {
  if (!db) return () => {};
  const favQuery =
    tenantId === DEFAULT_TENANT_ID
      ? collection(db, 'favoriteLogs')
      : query(collection(db, 'favoriteLogs'), where('photographerId', '==', tenantId));
  return onSnapshot(
    favQuery,
    (snapshot) => {
      const logs: FavoriteLog[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as FavoriteLog;
        if (belongsToTenant(data?.photographerId, tenantId)) {
          logs.push(data);
        }
      });
      logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      try {
        localStorage.setItem(
          getScopedStorageKey('lente_abierto_favorite_logs_v1', tenantId),
          JSON.stringify(logs.slice(0, 1000))
        );
      } catch {}
      onUpdate(logs);
    },
    (err) => {
      console.warn('Favorite logs cloud sync error:', err);
    }
  );
}

export async function saveInquiryToCloud(
  inquiry: BookingInquiry,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const resolvedTenant = inquiry.photographerId || tenantId;
  const path = `inquiries/${inquiry.id}`;
  try {
    await setDoc(
      doc(db, 'inquiries', inquiry.id),
      sanitizePayload({
        ...inquiry,
        photographerId: resolvedTenant,
      })
    );
    recordStudioActivityPulse(resolvedTenant, 'inquiry');
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteInquiryFromCloud(inquiryId: string): Promise<void> {
  if (!db || !inquiryId) return;
  const path = `inquiries/${inquiryId}`;
  try {
    await deleteDoc(doc(db, 'inquiries', inquiryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeToInquiries(
  onUpdate: (inquiries: BookingInquiry[]) => void,
  tenantId: string = getActiveTenantId()
) {
  if (!db) return () => {};
  const inqQuery =
    tenantId === DEFAULT_TENANT_ID
      ? collection(db, 'inquiries')
      : query(collection(db, 'inquiries'), where('photographerId', '==', tenantId));
  return onSnapshot(
    inqQuery,
    (snapshot) => {
      const list: BookingInquiry[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as BookingInquiry;
        if (belongsToTenant(data?.photographerId, tenantId)) {
          list.push(data);
        }
      });
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      try {
        localStorage.setItem(
          getScopedStorageKey('lente_abierto_inquiries_v2', tenantId),
          JSON.stringify(list)
        );
      } catch {}
      onUpdate(list);
    },
    (err) => {
      console.warn('Inquiries cloud sync error:', err);
    }
  );
}

// ----------------------------------------------------------------------
// USER PROFILES CLOUD SYNC (TENANT SCOPED)
// ----------------------------------------------------------------------

export async function saveUserToCloud(
  user: UserProfile,
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db) return;
  const path = `users/${user.id}`;
  try {
    const payload = sanitizePayload({
      ...user,
      photographerId: user.photographerId || tenantId,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'users', user.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUserFromCloud(userId: string): Promise<void> {
  if (!db) return;
  const path = `users/${userId}`;
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncAllUsersToCloud(
  users: UserProfile[],
  tenantId: string = getActiveTenantId()
): Promise<void> {
  if (!db || !users || users.length === 0) return;
  for (const u of users) {
    try {
      await saveUserToCloud(u, u.photographerId || tenantId);
    } catch (e) {
      console.warn(`Could not sync user ${u.id} to cloud:`, e);
    }
  }
}

function isLegacyVisibleAdminUser(u: Partial<UserProfile>): boolean {
  const uname = (u.name || '').trim().toLowerCase();
  const uemail = (u.email || '').trim().toLowerCase();
  const uid = (u.id || '').trim().toLowerCase();
  return (
    uname === 'admin' ||
    uname === 'admi' ||
    uemail === 'admin' ||
    uemail === 'admi' ||
    uemail.startsWith('admin@') ||
    uid === 'usr-admin' ||
    uid === 'admin' ||
    uid === 'admi'
  );
}

export function subscribeToUsers(
  onUpdate: (users: UserProfile[]) => void,
  tenantId: string = getActiveTenantId()
) {
  if (!db) return () => {};

  const collRef = collection(db, 'users');
  const usersQuery =
    tenantId === DEFAULT_TENANT_ID
      ? collRef
      : query(collRef, where('photographerId', '==', tenantId));
  return onSnapshot(
    usersQuery,
    async (snapshot) => {
      try {
        if (snapshot.empty) {
          if (snapshot.metadata.fromCache) {
            return;
          }
          if (tenantId === DEFAULT_TENANT_ID) {
            const initialUser = sanitizePayload({
              ...DEFAULT_PHOTOGRAPHER_PROFILE,
              photographerId: DEFAULT_TENANT_ID,
            });
            if (auth?.currentUser) {
              await setDoc(doc(db, 'users', initialUser.id), initialUser).catch(() => {});
            }
            onUpdate([initialUser]);
          } else {
            onUpdate([]);
          }
          return;
        }

        const users: UserProfile[] = [];
        snapshot.forEach((docSnap) => {
          const userData = docSnap.data() as UserProfile;
          if (isLegacyVisibleAdminUser(userData)) {
            if (auth?.currentUser) {
              deleteDoc(doc(db, 'users', docSnap.id)).catch(() => {});
            }
            return;
          }
          if (belongsToTenant(userData.photographerId, tenantId)) {
            users.push(userData);
          }
        });

        try {
          localStorage.setItem(
            getScopedStorageKey('lente_abierto_users_v2', tenantId),
            JSON.stringify(users)
          );
        } catch {}

        onUpdate(users);
      } catch (err) {
        console.warn('Error in users snapshot processing:', err);
      }
    },
    (err) => {
      console.warn('Users cloud subscription error:', err);
    }
  );
}

// ----------------------------------------------------------------------
// SUPER ADMIN DATABASE STATS, WIPE & FACTORY RESET
// ----------------------------------------------------------------------

export interface DatabaseCollectionStat {
  collection: string;
  count: number;
  bytes: number;
}

export async function getDatabaseStatsFromCloud(): Promise<{
  collections: DatabaseCollectionStat[];
  totalDocs: number;
  totalBytes: number;
}> {
  if (!db) {
    return { collections: [], totalDocs: 0, totalBytes: 0 };
  }
  const names = [
    'photographers',
    'galleries',
    'users',
    'siteConfig',
    'inquiries',
    'downloadLogs',
    'favoriteLogs',
  ];
  const collections: DatabaseCollectionStat[] = [];
  let totalDocs = 0;
  let totalBytes = 0;

  for (const name of names) {
    try {
      const snap = await getDocs(collection(db, name));
      let colBytes = 0;
      snap.forEach((d) => {
        const json = JSON.stringify(d.data());
        colBytes += new TextEncoder().encode(json).length;
      });
      collections.push({
        collection: name,
        count: snap.size,
        bytes: colBytes,
      });
      totalDocs += snap.size;
      totalBytes += colBytes;
    } catch (err) {
      console.warn(`Error reading stats for ${name}:`, err);
      collections.push({ collection: name, count: 0, bytes: 0 });
    }
  }

  return { collections, totalDocs, totalBytes };
}

async function clearCollectionDocs(collectionName: string): Promise<number> {
  if (!db) return 0;
  const snap = await getDocs(collection(db, collectionName));
  let deleted = 0;
  for (const d of snap.docs) {
    try {
      await deleteDoc(doc(db, collectionName, d.id));
      deleted++;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${d.id}`);
    }
  }
  return deleted;
}

export async function wipeAllDatabaseCollectionsFromCloud(): Promise<void> {
  if (!db) return;
  const targetCollections = ['galleries', 'inquiries', 'downloadLogs', 'favoriteLogs', 'users'];
  for (const col of targetCollections) {
    await clearCollectionDocs(col);
  }
  await setDoc(
    doc(db, 'siteConfig', 'main'),
    sanitizePayload({
      ...DEFAULT_SITE_CONTENT,
      id: 'main',
      photographerId: DEFAULT_TENANT_ID,
      galleriesInitialized: true,
      updatedAt: new Date().toISOString(),
    })
  );
  await setDoc(
    doc(db, 'users', DEFAULT_PHOTOGRAPHER_PROFILE.id),
    sanitizePayload({
      ...DEFAULT_PHOTOGRAPHER_PROFILE,
      photographerId: DEFAULT_TENANT_ID,
    })
  );
}

export async function factoryResetSiteInCloud(
  reseedDemoGalleries = false
): Promise<void> {
  if (!db) return;
  const targetCollections = ['galleries', 'inquiries', 'downloadLogs', 'favoriteLogs', 'users'];
  for (const col of targetCollections) {
    await clearCollectionDocs(col);
  }

  const resetConfig = sanitizePayload({
    ...DEFAULT_SITE_CONTENT,
    id: 'main',
    photographerId: DEFAULT_TENANT_ID,
    galleriesInitialized: true,
    updatedAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'siteConfig', 'main'), resetConfig);

  await setDoc(
    doc(db, 'users', DEFAULT_PHOTOGRAPHER_PROFILE.id),
    sanitizePayload({
      ...DEFAULT_PHOTOGRAPHER_PROFILE,
      photographerId: DEFAULT_TENANT_ID,
    })
  );

  if (reseedDemoGalleries) {
    for (const g of INITIAL_GALLERIES) {
      await setDoc(
        doc(db, 'galleries', g.id),
        sanitizePayload({ ...g, photographerId: DEFAULT_TENANT_ID })
      );
    }
  }
}
