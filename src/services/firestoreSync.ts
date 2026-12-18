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
  getCountFromServer,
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

  const collRef = query(collection(db, 'photographers'), limit(100));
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

export async function fetchPhotographerBySlugFromCloud(
  slug: string
): Promise<PhotographerTenant | null> {
  if (!db) return null;
  const clean = (slug || '').trim().toLowerCase();
  if (!clean) return null;

  const directSnap = await getDoc(doc(db, 'photographers', clean));
  if (directSnap.exists()) {
    const data = directSnap.data() as PhotographerTenant;
    if (data?.id && data?.slug) {
      return data;
    }
  }

  const bySlugSnap = await getDocs(
    query(collection(db, 'photographers'), where('slug', '==', clean), limit(1))
  );
  if (!bySlugSnap.empty) {
    const data = bySlugSnap.docs[0].data() as PhotographerTenant;
    if (data?.id && data?.slug) {
      return data;
    }
  }

  return null;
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
      ? query(collRef, limit(100))
      : query(collRef, where('photographerId', '==', tenantId), limit(100));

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
  const now = new Date();
  const nowIso = now.toISOString();
  let cdmxHour = String(now.getHours()).padStart(2, '0');
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Mexico_City',
      hour: '2-digit',
      hour12: false,
    }).format(now);
    const parsedHour = Number(formatted);
    if (Number.isFinite(parsedHour)) {
      cdmxHour = String(parsedHour === 24 ? 0 : parsedHour).padStart(2, '0');
    }
  } catch {}
  try {
    await setDoc(
      doc(db, 'studioActivity', cleanTenant),
      {
        photographerId: cleanTenant,
        profileVisits: increment(1),
        visitsByHour: {
          [cdmxHour]: increment(1),
        },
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
  slidePhotos: {
    url: string;
    galleryTitle: string;
    category: string;
    highlightTag?: 'Más descargada' | 'Favorita';
  }[];
  galleriesCount: number;
  totalPhotosCount: number;
  galleryViewsTotal: number;
  activity: StudioActivityStats;
  logoUrl?: string;
  portraitUrl?: string;
  brandTagline?: string;
}

const SHOWCASE_CACHE_KEY = 'studiophoto_directory_showcase_v2';
const SHOWCASE_CACHE_TTL_MS = 20 * 60 * 1000;

export function invalidatePlatformDirectoryShowcaseCache(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SHOWCASE_CACHE_KEY);
    localStorage.removeItem('studiophoto_directory_showcase_v1');
  } catch {}
}

export async function reconcileStudioActivityCounts(
  tenantId: string,
  totals: {
    favoritesCount?: number;
    downloadsCount?: number;
    inquiriesCount?: number;
  },
  currentCloud?: Partial<Pick<StudioActivityStats, 'favoritesCount' | 'downloadsCount' | 'inquiriesCount'>>
): Promise<boolean> {
  if (!db || !auth?.currentUser) return false;
  const cleanTenant = (tenantId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
  if (!/^[a-zA-Z0-9_@.\-]+$/.test(cleanTenant)) return false;

  const updates: Record<string, any> = {};
  if (
    typeof totals.favoritesCount === 'number' &&
    totals.favoritesCount > Math.max(0, Number(currentCloud?.favoritesCount) || 0)
  ) {
    updates.favoritesCount = Math.floor(totals.favoritesCount);
  }
  if (
    typeof totals.downloadsCount === 'number' &&
    totals.downloadsCount > Math.max(0, Number(currentCloud?.downloadsCount) || 0)
  ) {
    updates.downloadsCount = Math.floor(totals.downloadsCount);
  }
  if (
    typeof totals.inquiriesCount === 'number' &&
    totals.inquiriesCount > Math.max(0, Number(currentCloud?.inquiriesCount) || 0)
  ) {
    updates.inquiriesCount = Math.floor(totals.inquiriesCount);
  }

  if (Object.keys(updates).length === 0) return false;

  const nowIso = new Date().toISOString();
  try {
    await setDoc(
      doc(db, 'studioActivity', cleanTenant),
      {
        photographerId: cleanTenant,
        ...updates,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    invalidatePlatformDirectoryShowcaseCache();
    return true;
  } catch (err) {
    console.warn('Could not reconcile studioActivity counts:', err);
    return false;
  }
}

export async function fetchPlatformDirectoryShowcase(
  options?: { forceRefresh?: boolean }
): Promise<Record<string, StudioShowcaseBundle>> {
  let cachedPayload: { timestamp: number; data: Record<string, StudioShowcaseBundle> } | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(SHOWCASE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.timestamp === 'number' && parsed.data && typeof parsed.data === 'object') {
          cachedPayload = parsed;
          if (!options?.forceRefresh && Date.now() - parsed.timestamp < SHOWCASE_CACHE_TTL_MS) {
            return parsed.data;
          }
        }
      }
    } catch {}
  }

  const result: Record<string, StudioShowcaseBundle> = {};
  if (!db) return cachedPayload?.data || result;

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
      getDocs(query(collection(db, 'galleries'), limit(60))).catch(() => null),
      getDocs(query(collection(db, 'studioActivity'), limit(60))).catch(() => null),
      getDocs(query(collection(db, 'siteConfig'), limit(60))).catch(() => null),
    ]);

    if (!galleriesSnap && !activitySnap && !siteConfigSnap && cachedPayload?.data) {
      return cachedPayload.data;
    }

    const publicGalleriesById = new Map<string, Gallery>();
    const perStudioPublicPool = new Map<
      string,
      { url: string; galleryTitle: string; category: string }[]
    >();
    const perStudioSeenPoolUrls = new Map<string, Set<string>>();

    const pushPublicPoolPhoto = (
      studioId: string,
      url: string | undefined,
      galleryTitle: string,
      category: string
    ) => {
      const clean = (url || '').trim();
      if (!clean) return;
      let seen = perStudioSeenPoolUrls.get(studioId);
      if (!seen) {
        seen = new Set<string>();
        perStudioSeenPoolUrls.set(studioId, seen);
      }
      if (seen.has(clean)) return;
      seen.add(clean);
      let arr = perStudioPublicPool.get(studioId);
      if (!arr) {
        arr = [];
        perStudioPublicPool.set(studioId, arr);
      }
      arr.push({ url: clean, galleryTitle, category });
    };

    if (galleriesSnap) {
      galleriesSnap.forEach((docSnap) => {
        const g = docSnap.data() as Gallery;
        if (!g?.id) return;
        const tenantId = (g.photographerId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
        const entry = ensureEntry(tenantId);

        // Keep views metric consistent without ever exposing private photos or metadata
        const visibility = g.isPrivate ? g.privateVisibility || 'slide' : 'slide';
        if (visibility !== 'hidden') {
          entry.galleryViewsTotal += Math.max(0, Number(g.viewsCount) || 0);
        }

        // Strictly omit private galleries from public showcase slides and titles
        if (g.isPrivate) {
          return;
        }

        publicGalleriesById.set(g.id, g);
        entry.galleriesCount += 1;
        entry.totalPhotosCount += Array.isArray(g.photos) ? g.photos.length : 0;

        const galleryLabel = g.title || 'Colección';
        const categoryLabel = g.category || 'Portafolio';

        if (Array.isArray(g.photos)) {
          let takenFromGallery = 0;
          for (const photo of g.photos) {
            if (isVideoMedia(photo)) continue;
            const candidates = getMediaThumbnailCandidates(photo, 900);
            const bestUrl = candidates[0] || photo.thumbnailUrl || photo.url;
            if (bestUrl) {
              pushPublicPoolPhoto(tenantId, bestUrl, galleryLabel, categoryLabel);
              takenFromGallery += 1;
            }
            if (takenFromGallery >= 6) break;
          }
        }

        if (g.coverPhotoUrl) {
          pushPublicPoolPhoto(tenantId, g.coverPhotoUrl, galleryLabel, categoryLabel);
        }
      });
    }

    const perStudioPriorityMap = new Map<
      string,
      Map<
        string,
        {
          url: string;
          galleryTitle: string;
          category: string;
          score: number;
          highlightTag: 'Más descargada' | 'Favorita';
          timestampMs: number;
        }
      >
    >();

    const registerPriorityHighlight = (
      studioId: string,
      rawItem: Partial<PulseHighlightEntry> | undefined,
      kind: 'download' | 'favorite'
    ) => {
      if (!rawItem?.galleryId || !rawItem?.photoId) return;
      if (rawItem.photoId.startsWith('zip-')) return;

      // CRITICAL: Only allow highlights belonging to non-private (public) galleries
      const publicGallery = publicGalleriesById.get(rawItem.galleryId);
      if (!publicGallery) return;
      if ((publicGallery.photographerId || DEFAULT_TENANT_ID).trim() !== studioId) return;

      const matchedPhoto = Array.isArray(publicGallery.photos)
        ? publicGallery.photos.find((p) => p.id === rawItem.photoId)
        : undefined;
      if (matchedPhoto && isVideoMedia(matchedPhoto)) return;

      const resolvedUrl = matchedPhoto
        ? getMediaThumbnailCandidates(matchedPhoto, 900)[0] ||
          matchedPhoto.thumbnailUrl ||
          matchedPhoto.url
        : sanitizePulseHttpUrl(rawItem.thumbnailUrl);

      const cleanUrl = (resolvedUrl || '').trim();
      if (!cleanUrl) return;

      let studioScores = perStudioPriorityMap.get(studioId);
      if (!studioScores) {
        studioScores = new Map();
        perStudioPriorityMap.set(studioId, studioScores);
      }

      const existing = studioScores.get(cleanUrl);
      const pts = kind === 'download' ? 3 : 2;
      const tsMs = Date.parse(rawItem.timestamp || '') || 0;

      if (existing) {
        existing.score += pts;
        if (kind === 'download') {
          existing.highlightTag = 'Más descargada';
        }
        if (tsMs > existing.timestampMs) {
          existing.timestampMs = tsMs;
        }
      } else {
        studioScores.set(cleanUrl, {
          url: cleanUrl,
          galleryTitle: publicGallery.title || rawItem.galleryTitle || 'Colección',
          category: publicGallery.category || 'Portafolio',
          score: pts,
          highlightTag: kind === 'download' ? 'Más descargada' : 'Favorita',
          timestampMs: tsMs,
        });
      }
    };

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

        if (Array.isArray(data.recentDownloads)) {
          for (const dlItem of data.recentDownloads) {
            registerPriorityHighlight(tenantId, dlItem, 'download');
          }
        }
        if (Array.isArray(data.recentFavorites)) {
          for (const favItem of data.recentFavorites) {
            registerPriorityHighlight(tenantId, favItem, 'favorite');
          }
        }
      });
    }

    // Build final slides per studio: Priority (most downloaded & favorited public photos) -> Random public fallback (max 10)
    const allStudioIds = new Set<string>([
      ...perStudioPublicPool.keys(),
      ...perStudioPriorityMap.keys(),
    ]);

    allStudioIds.forEach((studioId) => {
      const entry = ensureEntry(studioId);
      const picked: StudioShowcaseBundle['slidePhotos'] = [];
      const pickedUrls = new Set<string>();

      const priorityEntries = Array.from(perStudioPriorityMap.get(studioId)?.values() || []).sort(
        (a, b) => (b.score !== a.score ? b.score - a.score : b.timestampMs - a.timestampMs)
      );

      for (const item of priorityEntries) {
        if (picked.length >= 10) break;
        if (pickedUrls.has(item.url)) continue;
        pickedUrls.add(item.url);
        picked.push({
          url: item.url,
          galleryTitle: item.galleryTitle,
          category: item.category,
          highlightTag: item.highlightTag,
        });
      }

      if (picked.length < 10) {
        const remainingPool = (perStudioPublicPool.get(studioId) || []).filter(
          (item) => !pickedUrls.has(item.url)
        );
        for (let i = remainingPool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [remainingPool[i], remainingPool[j]] = [remainingPool[j], remainingPool[i]];
        }
        for (const item of remainingPool) {
          if (picked.length >= 10) break;
          if (pickedUrls.has(item.url)) continue;
          pickedUrls.add(item.url);
          picked.push({
            url: item.url,
            galleryTitle: item.galleryTitle,
            category: item.category,
          });
        }
      }

      entry.slidePhotos = picked;
    });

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
    if (typeof window !== 'undefined' && Object.keys(result).length > 0) {
      try {
        localStorage.setItem(
          SHOWCASE_CACHE_KEY,
          JSON.stringify({ timestamp: Date.now(), data: result })
        );
      } catch {}
    }
  } catch (err) {
    console.warn('Error loading platform directory showcase:', err);
    if (cachedPayload?.data) {
      return cachedPayload.data;
    }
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
      ? query(collection(db, 'downloadLogs'), limit(300))
      : query(collection(db, 'downloadLogs'), where('photographerId', '==', tenantId), limit(300));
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
      ? query(collection(db, 'favoriteLogs'), limit(500))
      : query(collection(db, 'favoriteLogs'), where('photographerId', '==', tenantId), limit(500));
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
      ? query(collection(db, 'inquiries'), limit(150))
      : query(collection(db, 'inquiries'), where('photographerId', '==', tenantId), limit(150));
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
      ? query(collRef, limit(150))
      : query(collRef, where('photographerId', '==', tenantId), limit(150));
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

export const FIRESTORE_FREE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GiB
export const FIRESTORE_DOC_MAX_BYTES = 1024 * 1024; // 1 MiB
export const FIRESTORE_DAILY_READ_LIMIT = 50000;
export const FIRESTORE_DAILY_WRITE_LIMIT = 40000;
const DB_STATS_QUERY_LIMIT = 200;
const DB_REPORT_CACHE_KEY = 'studiophoto_db_report_cache_v2';

export const DB_STATS_COLLECTIONS = [
  'photographers',
  'galleries',
  'users',
  'siteConfig',
  'inquiries',
  'downloadLogs',
  'favoriteLogs',
  'studioActivity',
] as const;

export interface DatabaseCollectionStat {
  collection: string;
  count: number;
  bytes: number;
  capped?: boolean;
}

export interface HourlyActivityPoint {
  hour: string; // '00'..'23'
  label: string; // '00h'..'23h'
  visits: number;
  downloads: number;
  favorites: number;
  inquiries: number;
}

export interface DailyGrowthPoint {
  date: string; // 'YYYY-MM-DD'
  shortLabel: string; // 'DD/MM'
  downloads: number;
  favorites: number;
  inquiries: number;
  cumDownloads: number;
  cumFavorites: number;
  cumInquiries: number;
}

export interface StudioGalleryMetric {
  id: string;
  title: string;
  category: string;
  viewsCount: number;
  favoritesCount: number;
  downloadsCount: number;
  photosCount: number;
  isPrivate: boolean;
}

export interface StudioAnalyticsSummary {
  galleriesCount: number;
  publicGalleriesCount: number;
  privateGalleriesCount: number;
  totalPhotosCount: number;
  galleryViewsTotal: number;
  profileVisits: number;
  downloadsCount: number;
  favoritesCount: number;
  inquiriesCount: number;
  downloadsZipCount: number;
  downloadsSingleCount: number;
  usersCount: number;
  lastVisitAt?: string;
  lastDownloadAt?: string;
  lastFavoriteAt?: string;
  visitsByHour: Record<string, number>;
  hourlyActivity: HourlyActivityPoint[];
  dailyGrowth: DailyGrowthPoint[];
  topGalleries: StudioGalleryMetric[];
}

export interface HeaviestDocumentInfo {
  collection: string;
  docId: string;
  studioId: string;
  label: string;
  bytes: number;
}

export interface StudioDatabaseStat {
  studioId: string;
  isPlatform?: boolean;
  totalDocs: number;
  totalBytes: number;
  collections: DatabaseCollectionStat[];
  analytics: StudioAnalyticsSummary;
}

export interface DatabaseStatsReport {
  collections: DatabaseCollectionStat[];
  totalDocs: number;
  totalBytes: number;
  freeBytes: number;
  limitBytes: number;
  docsReadCount: number;
  generatedAt: string;
  syncedStudiosCount?: number;
  heaviestDoc: HeaviestDocumentInfo | null;
  hourlyActivity: HourlyActivityPoint[];
  dailyGrowth: DailyGrowthPoint[];
  byStudio: StudioDatabaseStat[];
}

function getCdmxHourAndDate(rawTs?: string | null): { hour: string; date: string } | null {
  if (!rawTs || typeof rawTs !== 'string') return null;
  const parsed = new Date(rawTs);
  if (Number.isNaN(parsed.getTime())) return null;
  try {
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Mexico_City',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(parsed);
    const y = dateParts.find((p) => p.type === 'year')?.value;
    const m = dateParts.find((p) => p.type === 'month')?.value;
    const d = dateParts.find((p) => p.type === 'day')?.value;
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Mexico_City',
      hour: '2-digit',
      hour12: false,
    }).format(parsed);
    const hNum = Number(hourStr);
    const hour = String(Number.isFinite(hNum) ? (hNum === 24 ? 0 : hNum) : 0).padStart(2, '0');
    if (!y || !m || !d) return null;
    return { hour, date: `${y}-${m}-${d}` };
  } catch {
    return null;
  }
}

function createEmptyHourlyArray(): HourlyActivityPoint[] {
  return Array.from({ length: 24 }, (_, idx) => {
    const hour = String(idx).padStart(2, '0');
    return {
      hour,
      label: `${hour}h`,
      visits: 0,
      downloads: 0,
      favorites: 0,
      inquiries: 0,
    };
  });
}

function buildDailyGrowthSeries(
  dayMap: Map<string, { downloads: number; favorites: number; inquiries: number }>
): DailyGrowthPoint[] {
  const sortedDates = Array.from(dayMap.keys()).sort();
  let cumDownloads = 0;
  let cumFavorites = 0;
  let cumInquiries = 0;
  return sortedDates.map((date) => {
    const entry = dayMap.get(date)!;
    cumDownloads += entry.downloads;
    cumFavorites += entry.favorites;
    cumInquiries += entry.inquiries;
    const [, m, d] = date.split('-');
    return {
      date,
      shortLabel: m && d ? `${d}/${m}` : date,
      downloads: entry.downloads,
      favorites: entry.favorites,
      inquiries: entry.inquiries,
      cumDownloads,
      cumFavorites,
      cumInquiries,
    };
  });
}

export function getCachedDatabaseStats(): DatabaseStatsReport | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(DB_REPORT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DatabaseStatsReport;
    if (parsed && Array.isArray(parsed.byStudio) && Array.isArray(parsed.hourlyActivity)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveDocTenantForStats(
  collectionName: string,
  docId: string,
  data: Record<string, any> | undefined
): string {
  const rawPid =
    typeof data?.photographerId === 'string' ? data.photographerId.trim() : '';

  if (collectionName === 'photographers') {
    return (typeof data?.id === 'string' && data.id.trim()) || docId || DEFAULT_TENANT_ID;
  }
  if (collectionName === 'siteConfig') {
    if (docId === PLATFORM_PRICING_DOC_ID || rawPid === '__platform__') {
      return '__platform__';
    }
    if (docId === 'main') {
      return DEFAULT_TENANT_ID;
    }
    return rawPid || docId || DEFAULT_TENANT_ID;
  }
  if (collectionName === 'studioActivity') {
    if (docId === '__platform__' || rawPid === '__platform__') {
      return '__platform__';
    }
    return rawPid || docId || DEFAULT_TENANT_ID;
  }
  if (rawPid === '__platform__') {
    return '__platform__';
  }
  return rawPid || DEFAULT_TENANT_ID;
}

export async function getDatabaseStatsFromCloud(): Promise<DatabaseStatsReport> {
  const emptyHourly = createEmptyHourlyArray();
  if (!db) {
    return {
      collections: [],
      totalDocs: 0,
      totalBytes: 0,
      freeBytes: FIRESTORE_FREE_LIMIT_BYTES,
      limitBytes: FIRESTORE_FREE_LIMIT_BYTES,
      docsReadCount: 0,
      generatedAt: new Date().toISOString(),
      heaviestDoc: null,
      hourlyActivity: emptyHourly,
      dailyGrowth: [],
      byStudio: [],
    };
  }

  const encoder = new TextEncoder();
  const collections: DatabaseCollectionStat[] = [];
  let totalDocs = 0;
  let totalBytes = 0;
  let docsReadCount = 0;
  let heaviestDoc: HeaviestDocumentInfo | null = null;

  const globalHourly = createEmptyHourlyArray();
  const globalDayMap = new Map<
    string,
    { downloads: number; favorites: number; inquiries: number }
  >();

  const bumpDay = (
    map: Map<string, { downloads: number; favorites: number; inquiries: number }>,
    date: string,
    field: 'downloads' | 'favorites' | 'inquiries'
  ) => {
    const prev = map.get(date) || { downloads: 0, favorites: 0, inquiries: 0 };
    prev[field] += 1;
    map.set(date, prev);
  };

  interface MutableStudioBucket {
    totalDocs: number;
    totalBytes: number;
    byCollection: Map<string, { count: number; bytes: number }>;
    galleriesCount: number;
    publicGalleriesCount: number;
    privateGalleriesCount: number;
    totalPhotosCount: number;
    galleryViewsTotal: number;
    profileVisits: number;
    downloadsCount: number;
    favoritesCount: number;
    inquiriesCount: number;
    downloadsZipCount: number;
    downloadsSingleCount: number;
    downloadsLogCount: number;
    favoritesLogCount: number;
    inquiriesLogCount: number;
    cloudFavoritesCount: number;
    cloudDownloadsCount: number;
    cloudInquiriesCount: number;
    galleryFavsMap: Map<string, number>;
    galleryDownloadsMap: Map<string, number>;
    usersCount: number;
    lastVisitAt?: string;
    lastDownloadAt?: string;
    lastFavoriteAt?: string;
    visitsByHour: Record<string, number>;
    hourly: HourlyActivityPoint[];
    dayMap: Map<string, { downloads: number; favorites: number; inquiries: number }>;
    galleriesList: StudioGalleryMetric[];
  }

  const studioBuckets = new Map<string, MutableStudioBucket>();

  const ensureStudioBucket = (studioId: string): MutableStudioBucket => {
    let bucket = studioBuckets.get(studioId);
    if (!bucket) {
      bucket = {
        totalDocs: 0,
        totalBytes: 0,
        byCollection: new Map(),
        galleriesCount: 0,
        publicGalleriesCount: 0,
        privateGalleriesCount: 0,
        totalPhotosCount: 0,
        galleryViewsTotal: 0,
        profileVisits: 0,
        downloadsCount: 0,
        favoritesCount: 0,
        inquiriesCount: 0,
        downloadsZipCount: 0,
        downloadsSingleCount: 0,
        downloadsLogCount: 0,
        favoritesLogCount: 0,
        inquiriesLogCount: 0,
        cloudFavoritesCount: 0,
        cloudDownloadsCount: 0,
        cloudInquiriesCount: 0,
        galleryFavsMap: new Map(),
        galleryDownloadsMap: new Map(),
        usersCount: 0,
        visitsByHour: {},
        hourly: createEmptyHourlyArray(),
        dayMap: new Map(),
        galleriesList: [],
      };
      studioBuckets.set(studioId, bucket);
    }
    return bucket;
  };

  for (const name of DB_STATS_COLLECTIONS) {
    try {
      const snap = await getDocs(query(collection(db, name), limit(DB_STATS_QUERY_LIMIT)));
      docsReadCount += Math.max(1, snap.size);
      let colBytes = 0;

      snap.forEach((d) => {
        const data = d.data() as Record<string, any>;
        const docBytes = encoder.encode(JSON.stringify(data)).length;
        colBytes += docBytes;

        const tenantId = resolveDocTenantForStats(name, d.id, data);
        const bucket = ensureStudioBucket(tenantId);
        bucket.totalDocs += 1;
        bucket.totalBytes += docBytes;
        const prevCol = bucket.byCollection.get(name) || { count: 0, bytes: 0 };
        bucket.byCollection.set(name, {
          count: prevCol.count + 1,
          bytes: prevCol.bytes + docBytes,
        });

        if (!heaviestDoc || docBytes > heaviestDoc.bytes) {
          heaviestDoc = {
            collection: name,
            docId: d.id,
            studioId: tenantId,
            label:
              (typeof data?.title === 'string' && data.title) ||
              (typeof data?.brandName === 'string' && data.brandName) ||
              (typeof data?.name === 'string' && data.name) ||
              d.id,
            bytes: docBytes,
          };
        }

        // Extract zero-extra-read analytics from the same document payload
        if (name === 'galleries') {
          const photosCount = Array.isArray(data?.photos) ? data.photos.length : 0;
          const viewsCount = Math.max(0, Number(data?.viewsCount) || 0);
          const isPrivate = Boolean(data?.isPrivate);
          bucket.galleriesCount += 1;
          if (isPrivate) bucket.privateGalleriesCount += 1;
          else bucket.publicGalleriesCount += 1;
          bucket.totalPhotosCount += photosCount;
          bucket.galleryViewsTotal += viewsCount;
          bucket.galleriesList.push({
            id: d.id,
            title: typeof data?.title === 'string' && data.title ? data.title : d.id,
            category: typeof data?.category === 'string' && data.category ? data.category : 'Portafolio',
            viewsCount,
            favoritesCount: 0,
            downloadsCount: 0,
            photosCount,
            isPrivate,
          });
        } else if (name === 'users') {
          bucket.usersCount += 1;
        } else if (name === 'studioActivity') {
          const cloudFavs = Math.max(0, Number(data?.favoritesCount) || 0);
          const cloudDls = Math.max(0, Number(data?.downloadsCount) || 0);
          const cloudInqs = Math.max(0, Number(data?.inquiriesCount) || 0);
          bucket.cloudFavoritesCount = Math.max(bucket.cloudFavoritesCount, cloudFavs);
          bucket.cloudDownloadsCount = Math.max(bucket.cloudDownloadsCount, cloudDls);
          bucket.cloudInquiriesCount = Math.max(bucket.cloudInquiriesCount, cloudInqs);
          bucket.profileVisits = Math.max(bucket.profileVisits, Number(data?.profileVisits) || 0);
          bucket.downloadsCount = Math.max(bucket.downloadsCount, cloudDls);
          bucket.favoritesCount = Math.max(bucket.favoritesCount, cloudFavs);
          bucket.inquiriesCount = Math.max(bucket.inquiriesCount, cloudInqs);
          if (typeof data?.lastVisitAt === 'string') {
            bucket.lastVisitAt = data.lastVisitAt;
          }
          if (typeof data?.lastDownloadAt === 'string') {
            bucket.lastDownloadAt = data.lastDownloadAt;
          }
          if (typeof data?.lastFavoriteAt === 'string') {
            bucket.lastFavoriteAt = data.lastFavoriteAt;
          }
          if (data?.visitsByHour && typeof data.visitsByHour === 'object') {
            for (let h = 0; h < 24; h++) {
              const key = String(h).padStart(2, '0');
              const count = Math.max(0, Number(data.visitsByHour[key]) || 0);
              if (count > 0) {
                bucket.visitsByHour[key] = (bucket.visitsByHour[key] || 0) + count;
                bucket.hourly[h].visits += count;
                globalHourly[h].visits += count;
              }
            }
          }
        } else if (name === 'downloadLogs') {
          bucket.downloadsLogCount += 1;
          if (data?.type === 'zip') bucket.downloadsZipCount += 1;
          else bucket.downloadsSingleCount += 1;
          if (typeof data?.galleryId === 'string' && data.galleryId) {
            bucket.galleryDownloadsMap.set(
              data.galleryId,
              (bucket.galleryDownloadsMap.get(data.galleryId) || 0) + 1
            );
          }
          const ts = getCdmxHourAndDate(data?.timestamp);
          if (ts) {
            const hIdx = Number(ts.hour);
            if (hIdx >= 0 && hIdx < 24) {
              bucket.hourly[hIdx].downloads += 1;
              globalHourly[hIdx].downloads += 1;
            }
            bumpDay(bucket.dayMap, ts.date, 'downloads');
            bumpDay(globalDayMap, ts.date, 'downloads');
          }
        } else if (name === 'favoriteLogs') {
          bucket.favoritesLogCount += 1;
          if (typeof data?.galleryId === 'string' && data.galleryId) {
            bucket.galleryFavsMap.set(
              data.galleryId,
              (bucket.galleryFavsMap.get(data.galleryId) || 0) + 1
            );
          }
          const ts = getCdmxHourAndDate(data?.timestamp);
          if (ts) {
            const hIdx = Number(ts.hour);
            if (hIdx >= 0 && hIdx < 24) {
              bucket.hourly[hIdx].favorites += 1;
              globalHourly[hIdx].favorites += 1;
            }
            bumpDay(bucket.dayMap, ts.date, 'favorites');
            bumpDay(globalDayMap, ts.date, 'favorites');
          }
        } else if (name === 'inquiries') {
          bucket.inquiriesLogCount += 1;
          const ts = getCdmxHourAndDate(data?.createdAt);
          if (ts) {
            const hIdx = Number(ts.hour);
            if (hIdx >= 0 && hIdx < 24) {
              bucket.hourly[hIdx].inquiries += 1;
              globalHourly[hIdx].inquiries += 1;
            }
            bumpDay(bucket.dayMap, ts.date, 'inquiries');
            bumpDay(globalDayMap, ts.date, 'inquiries');
          }
        }
      });

      let exactCount = snap.size;
      const isCapped = snap.size >= DB_STATS_QUERY_LIMIT;
      if (
        isCapped &&
        (name === 'favoriteLogs' || name === 'downloadLogs' || name === 'inquiries')
      ) {
        try {
          const totalCountSnap = await getCountFromServer(collection(db, name));
          docsReadCount += 1;
          const serverTotal = totalCountSnap.data().count;
          if (serverTotal > exactCount) {
            exactCount = serverTotal;
          }

          // Reconcile per-studio exact counts cheaply via index counts (1 read per studio)
          const knownStudioIds = Array.from(studioBuckets.keys()).filter(
            (id) => id !== '__platform__' && id !== DEFAULT_TENANT_ID
          );
          let otherStudiosTotal = 0;
          for (const sid of knownStudioIds) {
            try {
              const sCountSnap = await getCountFromServer(
                query(collection(db, name), where('photographerId', '==', sid))
              );
              docsReadCount += 1;
              const sCount = sCountSnap.data().count;
              otherStudiosTotal += sCount;
              const b = ensureStudioBucket(sid);
              if (name === 'favoriteLogs') b.favoritesLogCount = Math.max(b.favoritesLogCount, sCount);
              if (name === 'downloadLogs') b.downloadsLogCount = Math.max(b.downloadsLogCount, sCount);
              if (name === 'inquiries') b.inquiriesLogCount = Math.max(b.inquiriesLogCount, sCount);
            } catch {}
          }
          // Include platform inquiries if applicable
          if (name === 'inquiries' && studioBuckets.has('__platform__')) {
            try {
              const pCountSnap = await getCountFromServer(
                query(collection(db, name), where('photographerId', '==', '__platform__'))
              );
              docsReadCount += 1;
              const pCount = pCountSnap.data().count;
              otherStudiosTotal += pCount;
              ensureStudioBucket('__platform__').inquiriesLogCount = Math.max(
                ensureStudioBucket('__platform__').inquiriesLogCount,
                pCount
              );
            } catch {}
          }
          // Remaining docs belong to default tenant (including legacy docs without photographerId)
          const defaultRemainder = Math.max(0, exactCount - otherStudiosTotal);
          const defBucket = ensureStudioBucket(DEFAULT_TENANT_ID);
          if (name === 'favoriteLogs') {
            defBucket.favoritesLogCount = Math.max(defBucket.favoritesLogCount, defaultRemainder);
          } else if (name === 'downloadLogs') {
            defBucket.downloadsLogCount = Math.max(defBucket.downloadsLogCount, defaultRemainder);
          } else if (name === 'inquiries') {
            defBucket.inquiriesLogCount = Math.max(defBucket.inquiriesLogCount, defaultRemainder);
          }
        } catch (err) {
          console.warn(`Could not get exact count for ${name}:`, err);
        }
      }

      collections.push({
        collection: name,
        count: exactCount,
        bytes: colBytes,
        capped: isCapped,
      });
      totalDocs += exactCount;
      totalBytes += colBytes;
    } catch (err) {
      console.warn(`Error reading stats for ${name}:`, err);
      collections.push({ collection: name, count: 0, bytes: 0 });
    }
  }

  let syncedStudiosCount = 0;
  const reconcilePromises: Promise<boolean>[] = [];

  const byStudio: StudioDatabaseStat[] = Array.from(studioBuckets.entries()).map(
    ([studioId, bucket]) => {
      const topGalleries = bucket.galleriesList
        .map((g) => ({
          ...g,
          favoritesCount: bucket.galleryFavsMap.get(g.id) || 0,
          downloadsCount: bucket.galleryDownloadsMap.get(g.id) || 0,
        }))
        .sort(
          (a, b) =>
            b.viewsCount - a.viewsCount ||
            b.favoritesCount - a.favoritesCount ||
            b.downloadsCount - a.downloadsCount ||
            b.photosCount - a.photosCount
        )
        .slice(0, 12);

      const trueDownloads = Math.max(bucket.downloadsCount, bucket.downloadsLogCount);
      const trueFavorites = Math.max(bucket.favoritesCount, bucket.favoritesLogCount);
      const trueInquiries = Math.max(bucket.inquiriesCount, bucket.inquiriesLogCount);

      // Automatically backfill historical counts into zero-PII studioActivity so homepage `/` matches reports
      if (
        auth?.currentUser &&
        (trueFavorites > bucket.cloudFavoritesCount ||
          trueDownloads > bucket.cloudDownloadsCount ||
          trueInquiries > bucket.cloudInquiriesCount)
      ) {
        reconcilePromises.push(
          reconcileStudioActivityCounts(
            studioId,
            {
              favoritesCount: trueFavorites,
              downloadsCount: trueDownloads,
              inquiriesCount: trueInquiries,
            },
            {
              favoritesCount: bucket.cloudFavoritesCount,
              downloadsCount: bucket.cloudDownloadsCount,
              inquiriesCount: bucket.cloudInquiriesCount,
            }
          )
        );
      }

      return {
        studioId,
        isPlatform: studioId === '__platform__',
        totalDocs: bucket.totalDocs,
        totalBytes: bucket.totalBytes,
        collections: DB_STATS_COLLECTIONS.map((colName) => {
          const entry = bucket.byCollection.get(colName);
          return {
            collection: colName,
            count: entry?.count || 0,
            bytes: entry?.bytes || 0,
          };
        }),
        analytics: {
          galleriesCount: bucket.galleriesCount,
          publicGalleriesCount: bucket.publicGalleriesCount,
          privateGalleriesCount: bucket.privateGalleriesCount,
          totalPhotosCount: bucket.totalPhotosCount,
          galleryViewsTotal: bucket.galleryViewsTotal,
          profileVisits: bucket.profileVisits,
          downloadsCount: trueDownloads,
          favoritesCount: trueFavorites,
          inquiriesCount: trueInquiries,
          downloadsZipCount: bucket.downloadsZipCount,
          downloadsSingleCount: bucket.downloadsSingleCount,
          usersCount: bucket.usersCount,
          lastVisitAt: bucket.lastVisitAt,
          lastDownloadAt: bucket.lastDownloadAt,
          lastFavoriteAt: bucket.lastFavoriteAt,
          visitsByHour: bucket.visitsByHour,
          hourlyActivity: bucket.hourly,
          dailyGrowth: buildDailyGrowthSeries(bucket.dayMap),
          topGalleries,
        },
      };
    }
  );

  if (reconcilePromises.length > 0) {
    const results = await Promise.all(reconcilePromises);
    syncedStudiosCount = results.filter(Boolean).length;
  }

  byStudio.sort((a, b) => {
    if (Boolean(a.isPlatform) !== Boolean(b.isPlatform)) {
      return a.isPlatform ? 1 : -1;
    }
    return b.totalBytes - a.totalBytes;
  });

  const freeBytes = Math.max(0, FIRESTORE_FREE_LIMIT_BYTES - totalBytes);

  const report: DatabaseStatsReport = {
    collections,
    totalDocs,
    totalBytes,
    freeBytes,
    limitBytes: FIRESTORE_FREE_LIMIT_BYTES,
    docsReadCount,
    generatedAt: new Date().toISOString(),
    syncedStudiosCount,
    heaviestDoc,
    hourlyActivity: globalHourly,
    dailyGrowth: buildDailyGrowthSeries(globalDayMap),
    byStudio,
  };

  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(DB_REPORT_CACHE_KEY, JSON.stringify(report));
    } catch {}
  }

  return report;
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
