import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Lock, MessageCircle } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { GalleryGrid } from './components/GalleryGrid';
import { GalleryView } from './components/GalleryView';
import { BiographyPage } from './components/BiographyPage';
import { ContactPage } from './components/ContactPage';
import { ClientPortalPage } from './components/ClientPortalPage';
import { UserProfilePage } from './components/UserProfilePage';
import { AuthModal } from './components/AuthModal';
import { AdminAuthModal } from './components/AdminAuthModal';
import { InstagramFeed } from './components/InstagramFeed';
import { PlatformRootPage } from './components/PlatformRootPage';
import { CloudSyncToast } from './components/CloudSyncToast';

const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const RootAdminConsole = lazy(() =>
  import('./components/RootAdminConsole').then((m) => ({ default: m.RootAdminConsole }))
);
const PhotographerManualPage = lazy(() =>
  import('./components/PhotographerManualPage').then((m) => ({ default: m.PhotographerManualPage }))
);

const LazyViewFallback = (
  <div className="min-h-[60vh] flex items-center justify-center bg-[#0c0d0e] text-zinc-400 text-xs font-mono uppercase tracking-widest">
    Cargando panel...
  </div>
);
import {
  Gallery,
  UserProfile,
  SiteContentConfig,
  FavoriteLog,
  PhotographerTenant,
  PlatformPricingConfig,
  StudioActivityStats,
} from './types';
import {
  getStoredGalleries,
  saveGalleries,
  getFavorites,
  toggleFavorite,
  getStoredSiteContent,
  saveSiteContent,
  getStoredFavoriteLogs,
  isGalleryAccessVerifiedInSession,
  setGalleryAccessVerifiedInSession,
  setGalleryPinVerifiedInSession,
  getGalleryShareUrl,
  flushPendingCloudLogs,
} from './services/storage';
import { GALLERY_PIN_MAX_LENGTH, normalizePinForCompare } from './utils/pinGenerator';
import {
  emitCloudStatus,
  formatFirestoreErrorReason,
  isFirestorePermissionAuthMissing,
  isQuotaExceededError,
} from './services/cloudFeedback';
import {
  getCurrentUser,
  logoutUser,
  isAdminLoggedIn,
  setAdminLoggedIn,
  isSuperAdminLoggedIn,
  setSuperAdminLoggedIn,
  saveStoredUsers,
} from './services/userService';
import {
  subscribeToGalleries,
  saveGalleryToCloud,
  deleteGalleryFromCloud,
  incrementGalleryViewsInCloud,
  subscribeToSiteContent,
  saveSiteContentToCloud,
  savePhotographerToCloud,
  subscribeToUsers,
  subscribeToFavoriteLogs,
  subscribeToPhotographers,
  fetchPhotographerBySlugFromCloud,
  subscribeToPlatformPricing,
  savePlatformPricingToCloud,
  getStoredStudioActivity,
  subscribeToStudioActivity,
  recordStudioProfileVisit,
  reconcileStudioActivityCounts,
} from './services/firestoreSync';
import { getStoredPlatformPricing } from './services/platformPricingService';
import {
  DEFAULT_PRIMARY_PHOTOGRAPHER,
  DEFAULT_TENANT_ID,
  getPhotographerValidityStatus,
  getStoredPhotographers,
  saveStoredPhotographers,
  getTenantPublicUrl,
  getTenantSectionPath,
  getTenantSectionUrl,
  resolveTenantFromList,
  setActiveTenantId,
} from './services/tenantService';
import { auth, firebaseSignOut, subscribeToFirebaseAuth } from './services/firebase';
import { DEFAULT_APPEARANCE, getReadableContrastColor, isLightColor } from './utils/themePresets';
import { ThemePresetContext } from './components/ThemedCameraIcon';
import { attachGlobalShutterClickListener } from './utils/shutterSound';

type AppTab = 'galleries' | 'biography' | 'contact' | 'portal' | 'admin' | 'profile';

interface AppHistoryState {
  lenteApp: true;
  tab: AppTab;
  galleryId: string | null;
  lightbox: boolean;
  photoId: string | null;
  depth: number;
}

function getInitialTenantBootState() {
  const list = getStoredPhotographers();
  const resolution = resolveTenantFromList(list);
  setActiveTenantId(resolution.tenant?.id || DEFAULT_TENANT_ID);
  return { list, resolution };
}

const INITIAL_BOOT = getInitialTenantBootState();

export default function App() {
  const [currentTab, setCurrentTab] = useState<AppTab>(INITIAL_BOOT.resolution.initialTab || 'biography');
  const didUserSwitchTabRef = useRef(false);
  const returnTabOnGalleryCloseRef = useRef<AppTab>('galleries');

  const [photographers, setPhotographers] = useState<PhotographerTenant[]>(INITIAL_BOOT.list);
  const [photographersSyncedFromCloud, setPhotographersSyncedFromCloud] = useState<boolean>(false);
  const [photographersSyncError, setPhotographersSyncError] = useState<'quota' | 'offline' | 'generic' | null>(null);
  const [tenantResolution, setTenantResolution] = useState(INITIAL_BOOT.resolution);
  const activeTenant: PhotographerTenant =
    tenantResolution.tenant || DEFAULT_PRIMARY_PHOTOGRAPHER;
  const activeTenantId = activeTenant.id;
  setActiveTenantId(activeTenantId);

  const [galleries, setGalleries] = useState<Gallery[]>(() => getStoredGalleries());
  const galleriesRef = useRef<Gallery[]>(galleries);
  const [selectedGallery, setSelectedGallery] = useState<Gallery | null>(null);
  const [previewPhotoId, setPreviewPhotoId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => getFavorites());
  const [favoriteLogs, setFavoriteLogs] = useState<FavoriteLog[]>(() => getStoredFavoriteLogs());
  const [currentUser, setUser] = useState<UserProfile | null>(() => getCurrentUser());
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminLoggedIn(activeTenantId));
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean>(() => isSuperAdminLoggedIn());
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [siteContent, setSiteContent] = useState<SiteContentConfig>(() => getStoredSiteContent());
  const [platformPricing, setPlatformPricing] = useState<PlatformPricingConfig>(() =>
    getStoredPlatformPricing()
  );
  const [studioActivity, setStudioActivity] = useState<StudioActivityStats>(() =>
    getStoredStudioActivity(activeTenantId)
  );
  const lastReconciledFavRef = useRef<Record<string, number>>({});
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAdminAuthModalOpen, setIsAdminAuthModalOpen] = useState(false);
  const [previewRootLanding, setPreviewRootLanding] = useState(false);
  const [pendingSharedSlug, setPendingSharedSlug] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('galeria');
    } catch {
      return null;
    }
  });
  const [pendingSharedPhotoId, setPendingSharedPhotoId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('foto');
    } catch {
      return null;
    }
  });
  const [privateLinkGallery, setPrivateLinkGallery] = useState<Gallery | null>(null);
  const [privateLinkPinInput, setPrivateLinkPinInput] = useState('');
  const [privateLinkPinError, setPrivateLinkPinError] = useState(false);

  useEffect(() => {
    galleriesRef.current = galleries;
  }, [galleries]);

  // Subscribe to global photographers directory and initialize history + shutter listener
  useEffect(() => {
    try {
      if (!window.history.state?.lenteApp) {
        const initialState: AppHistoryState = {
          lenteApp: true,
          tab: INITIAL_BOOT.resolution.initialTab || 'biography',
          galleryId: null,
          lightbox: false,
          photoId: null,
          depth: 0,
        };
        window.history.replaceState(initialState, '', window.location.href);
      }
    } catch {}

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as AppHistoryState | null;
      if (!state || !state.lenteApp) return;

      const safeTab: AppTab =
        state.tab === 'admin' && !isAdminLoggedIn(activeTenantId) && !isSuperAdminLoggedIn() ? 'biography' : state.tab;
      const targetGallery = state.galleryId
        ? galleriesRef.current.find((g) => g.id === state.galleryId) || null
        : null;

      setCurrentTab(safeTab);
      setSelectedGallery(targetGallery);
      setPreviewPhotoId(targetGallery && state.lightbox ? state.photoId || null : null);
    };

    window.addEventListener('popstate', handlePopState);
    const detachShutterListener = attachGlobalShutterClickListener();

    const handleLocalPhotographersEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<PhotographerTenant[]>).detail;
      if (Array.isArray(detail) && detail.length > 0) {
        setPhotographers(detail);
        setPhotographersSyncedFromCloud(true);
      }
    };
    window.addEventListener('studiophoto:photographers-updated', handleLocalPhotographersEvent);

    const safetyTimeoutId = window.setTimeout(() => {
      setPhotographersSyncedFromCloud(true);
    }, 7000);

    // Fast 1-read single-doc fallback when opening a direct studio URL not yet in localStorage
    if (INITIAL_BOOT.resolution.notFound && INITIAL_BOOT.resolution.requestedSlug) {
      fetchPhotographerBySlugFromCloud(INITIAL_BOOT.resolution.requestedSlug)
        .then((foundStudio) => {
          if (!foundStudio) return;
          setPhotographers((prev) => {
            if (prev.some((p) => p.id === foundStudio.id || p.slug.toLowerCase() === foundStudio.slug.toLowerCase())) {
              return prev;
            }
            const next = [...prev, foundStudio];
            saveStoredPhotographers(next);
            return next;
          });
          setPhotographersSyncError(null);
          setPhotographersSyncedFromCloud(true);
        })
        .catch((err) => {
          if (isQuotaExceededError(err)) {
            setPhotographersSyncError('quota');
          }
          setPhotographersSyncedFromCloud(true);
        });
    }

    const unsubPhotographers = subscribeToPhotographers(
      (cloudList) => {
        setPhotographers(cloudList);
        setPhotographersSyncError(null);
        setPhotographersSyncedFromCloud(true);
      },
      (err) => {
        const isQuota = isQuotaExceededError(err);
        const msg = String(err?.message || '').toLowerCase();
        const isOffline = msg.includes('offline') || msg.includes('unavailable');
        setPhotographersSyncError(isQuota ? 'quota' : isOffline ? 'offline' : 'generic');
        setPhotographersSyncedFromCloud(true);
        if (isQuota) {
          emitCloudStatus({
            type: 'error',
            title: 'Límite diario de Firestore alcanzado',
            message: formatFirestoreErrorReason(err),
            durationMs: 12000,
          });
        }
      }
    );

    const unsubFirebaseAuth = subscribeToFirebaseAuth((fbUser) => {
      setFirebaseUid(fbUser?.uid || null);
    });

    return () => {
      window.clearTimeout(safetyTimeoutId);
      window.removeEventListener('studiophoto:photographers-updated', handleLocalPhotographersEvent);
      detachShutterListener();
      window.removeEventListener('popstate', handlePopState);
      unsubPhotographers();
      unsubFirebaseAuth();
    };
  }, []);

  // Re-resolve active tenant whenever photographers list updates from Firestore
  useEffect(() => {
    const nextRes = resolveTenantFromList(
      photographers,
      typeof window !== 'undefined' ? window.location.pathname : '/',
      typeof window !== 'undefined' ? window.location.hostname : ''
    );
    setActiveTenantId(nextRes.tenant?.id || DEFAULT_TENANT_ID);
    setTenantResolution(nextRes);
    if (nextRes.mode === 'tenant' && !didUserSwitchTabRef.current) {
      setCurrentTab(nextRes.initialTab);
    }
  }, [photographers]);

  // Subscribe to tenant-scoped Firestore collections for the active photographer
  useEffect(() => {
    if (
      tenantResolution.isPlatformRoot ||
      tenantResolution.isManualPage ||
      tenantResolution.notFound
    ) {
      return;
    }

    setActiveTenantId(activeTenantId);
    const loadedGalleries = getStoredGalleries();
    galleriesRef.current = loadedGalleries;
    setGalleries(loadedGalleries);
    setSiteContent(getStoredSiteContent());
    setFavorites(getFavorites());
    setFavoriteLogs(getStoredFavoriteLogs());
    setUser(getCurrentUser());
    setIsAdmin(isAdminLoggedIn(activeTenantId));
    setIsSuperAdmin(isSuperAdminLoggedIn());

    const unsubGalleries = subscribeToGalleries(
      (cloudGalleries) => {
        galleriesRef.current = cloudGalleries;
        setGalleries(cloudGalleries);
        setSelectedGallery((prev) =>
          prev ? cloudGalleries.find((g) => g.id === prev.id) || prev : null
        );
      },
      undefined,
      activeTenantId
    );

    const unsubContent = subscribeToSiteContent(
      (cloudContent) => {
        setSiteContent(cloudContent);
      },
      activeTenantId,
      activeTenant
    );

    const unsubStudioActivity = subscribeToStudioActivity((stats) => {
      setStudioActivity(stats);
    }, activeTenantId);

    if (currentTab !== 'admin') {
      recordStudioProfileVisit(activeTenantId).catch(() => {});
    }

    flushPendingCloudLogs(true).catch(() => {});

    return () => {
      unsubGalleries();
      unsubContent();
      unsubStudioActivity();
    };
  }, [
    activeTenantId,
    tenantResolution.isPlatformRoot,
    tenantResolution.isManualPage,
    tenantResolution.notFound,
  ]);

  // Subscribe to auth-gated tenant logs/users separately so auth resolution never restarts gallery reads
  useEffect(() => {
    if (
      !firebaseUid ||
      tenantResolution.isPlatformRoot ||
      tenantResolution.isManualPage ||
      tenantResolution.notFound
    ) {
      return;
    }

    const unsubUsers = subscribeToUsers((cloudUsers) => {
      if (cloudUsers) {
        saveStoredUsers(cloudUsers, activeTenantId);
        const fresh = getCurrentUser();
        if (fresh) setUser(fresh);
      }
    }, activeTenantId);

    const unsubFavoriteLogs = subscribeToFavoriteLogs((cloudFavLogs) => {
      setFavoriteLogs(cloudFavLogs);
    }, activeTenantId);

    return () => {
      unsubUsers();
      unsubFavoriteLogs();
    };
  }, [
    activeTenantId,
    firebaseUid,
    tenantResolution.isPlatformRoot,
    tenantResolution.isManualPage,
    tenantResolution.notFound,
  ]);

  // Keep public zero-PII studioActivity.favoritesCount synced with full favoriteLogs history
  // when a studio owner or Super Admin views their space (no-op if already accurate).
  useEffect(() => {
    if (
      !firebaseUid ||
      !(isAdmin || isSuperAdmin) ||
      tenantResolution.isPlatformRoot ||
      tenantResolution.isManualPage ||
      tenantResolution.notFound
    ) {
      return;
    }
    const realCount = favoriteLogs.length;
    if (realCount <= studioActivity.favoritesCount) return;
    if ((lastReconciledFavRef.current[activeTenantId] || 0) >= realCount) return;
    lastReconciledFavRef.current[activeTenantId] = realCount;
    reconcileStudioActivityCounts(
      activeTenantId,
      { favoritesCount: realCount },
      { favoritesCount: studioActivity.favoritesCount }
    ).catch(() => {});
  }, [
    activeTenantId,
    firebaseUid,
    isAdmin,
    isSuperAdmin,
    favoriteLogs.length,
    studioActivity.favoritesCount,
    tenantResolution.isPlatformRoot,
    tenantResolution.isManualPage,
    tenantResolution.notFound,
  ]);

  // Subscribe to global platform pricing & discount configuration on root `/`
  useEffect(() => {
    if (!tenantResolution.isPlatformRoot) return;
    const unsubPricing = subscribeToPlatformPricing((cloudPricing) => {
      setPlatformPricing(cloudPricing);
    });
    return () => {
      unsubPricing();
    };
  }, [tenantResolution.isPlatformRoot]);

  // Dynamically update document title, meta description, and favicon from CMS, Platform Root, or Manual
  useEffect(() => {
    let link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");
    const existingRobots = document.querySelector('meta[name="robots"]');

    if (tenantResolution.isManualPage) {
      document.title = 'Manual de Importación y Uso · StudioPhoto';
      if (!existingRobots) {
        const robotsMeta = document.createElement('meta');
        robotsMeta.name = 'robots';
        robotsMeta.content = 'noindex, nofollow';
        document.getElementsByTagName('head')[0].appendChild(robotsMeta);
      } else {
        existingRobots.setAttribute('content', 'noindex, nofollow');
      }
      if (link) link.removeAttribute('href');
      return;
    }

    if (existingRobots) {
      existingRobots.remove();
    }

    if (tenantResolution.isPlatformRoot) {
      document.title = 'StudioPhoto · Tu Studio en la nube para Photografía profesional';
      const meta = document.querySelector('meta[name="description"]');
      if (meta) {
        meta.setAttribute(
          'content',
          'StudioPhoto: tu Studio en la nube para Photografía profesional. Portafolios independientes con galerías privadas, entregas desde Google Drive y portal de clientes.'
        );
      }
      if (link) {
        link.removeAttribute('href');
      }
      return;
    }

    if (siteContent?.general?.pageTitle) {
      document.title = siteContent.general.pageTitle;
    }
    if (siteContent?.general?.pageDescription) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) {
        meta.setAttribute('content', siteContent.general.pageDescription);
      }
    }
    if (siteContent?.general?.faviconUrl) {
      if (!link) {
        link = document.createElement('link');
        link.type = 'image/x-icon';
        link.rel = 'shortcut icon';
        document.getElementsByTagName('head')[0].appendChild(link);
      }
      link.href = siteContent.general.faviconUrl;
    } else if (link) {
      link.removeAttribute('href');
    }

    // Apply appearance CSS custom properties globally so all visitors see the active theme
    const appTheme = siteContent?.appearance || DEFAULT_APPEARANCE;
    const light = isLightColor(appTheme.backgroundColor);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--theme-bg', appTheme.backgroundColor || DEFAULT_APPEARANCE.backgroundColor);
    rootStyle.setProperty('--theme-surface', appTheme.surfaceColor || DEFAULT_APPEARANCE.surfaceColor);
    rootStyle.setProperty('--theme-surface-alt', light ? '#f1f0ec' : '#181a1f');
    rootStyle.setProperty('--theme-text', appTheme.textColor || DEFAULT_APPEARANCE.textColor);
    rootStyle.setProperty('--theme-heading', appTheme.headingColor || DEFAULT_APPEARANCE.headingColor);
    rootStyle.setProperty('--theme-muted', appTheme.mutedTextColor || DEFAULT_APPEARANCE.mutedTextColor);
    rootStyle.setProperty('--theme-accent', appTheme.accentColor || DEFAULT_APPEARANCE.accentColor);
    rootStyle.setProperty('--theme-accent-contrast', getReadableContrastColor(appTheme.accentColor || DEFAULT_APPEARANCE.accentColor));
    rootStyle.setProperty('--theme-border', light ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.08)');
  }, [siteContent, tenantResolution.isPlatformRoot, tenantResolution.isManualPage]);

  const handleSaveGalleries = async (newGalleries: Gallery[]) => {
    const prevById = new Map(galleries.map((item) => [item.id, item]));
    const changedGalleries = newGalleries.filter((g) => {
      const prev = prevById.get(g.id);
      return !prev || JSON.stringify(prev) !== JSON.stringify(g);
    });

    setGalleries(newGalleries);
    saveGalleries(newGalleries);
    if (selectedGallery) {
      const updated = newGalleries.find((g) => g.id === selectedGallery.id);
      if (updated) setSelectedGallery(updated);
    }

    if (changedGalleries.length === 0) return;

    // Only write modified/new galleries to Firestore scoped to active photographer tenant
    let savedCount = 0;
    for (const g of changedGalleries) {
      try {
        await saveGalleryToCloud({ ...g, photographerId: g.photographerId || activeTenantId }, activeTenantId);
        savedCount++;
      } catch (e) {
        console.error('Error saving gallery to cloud:', e);
        emitCloudStatus({
          type: 'error',
          title: 'No se guardaron los cambios de la galería en Firestore',
          message: `Galería "${g.title}": ${formatFirestoreErrorReason(e)}`,
          durationMs: 12000,
          requireGoogleAuth: !auth?.currentUser || isFirestorePermissionAuthMissing(e),
        });
        throw e;
      }
    }

    if (savedCount > 0) {
      emitCloudStatus({
        type: 'success',
        title: 'Cambios guardados en Firestore',
        message:
          savedCount === 1
            ? `La galería "${changedGalleries[0].title}" se sincronizó correctamente en la nube.`
            : `Se sincronizaron ${savedCount} galerías correctamente en la nube.`,
      });
    }
  };

  const handleDeleteGallery = async (galleryId: string) => {
    const target = galleries.find((g) => g.id === galleryId);
    try {
      await deleteGalleryFromCloud(galleryId, activeTenantId);
      const updated = galleries.filter((g) => g.id !== galleryId);
      setGalleries(updated);
      saveGalleries(updated);
      if (selectedGallery?.id === galleryId) {
        setSelectedGallery(null);
        setPreviewPhotoId(null);
        replaceAppHistoryState({
          lenteApp: true,
          tab: currentTab,
          galleryId: null,
          lightbox: false,
          photoId: null,
          depth: getCurrentHistoryDepth(),
        }, getCleanUrlWithoutGallery());
      }
      emitCloudStatus({
        type: 'success',
        title: 'Galería eliminada en Firestore',
        message: target
          ? `"${target.title}" se eliminó correctamente de la base de datos.`
          : 'La galería se eliminó correctamente.',
      });
    } catch (e) {
      console.error('Error deleting gallery from cloud:', e);
      emitCloudStatus({
        type: 'error',
        title: 'No se pudo eliminar la galería en Firestore',
        message: formatFirestoreErrorReason(e),
        durationMs: 12000,
        requireGoogleAuth: !auth?.currentUser || isFirestorePermissionAuthMissing(e),
      });
      throw e;
    }
  };

  const handleSaveSiteContent = async (updated: SiteContentConfig) => {
    setSiteContent(updated);
    saveSiteContent(updated, true);
    try {
      await saveSiteContentToCloud(updated, activeTenantId);

      // Keep photographer registry in sync with CMS brand/contact updates
      const currentTenant = photographers.find((p) => p.id === activeTenantId) || activeTenant;
      const normalizeWa = (raw?: string) => {
        const d = (raw || '').replace(/\D/g, '');
        if (!d) return '';
        return d.length === 10 ? `52${d}` : d;
      };
      await savePhotographerToCloud({
        ...currentTenant,
        brandName: updated.general?.brandName || currentTenant.brandName,
        name: updated.biography?.photographerName || currentTenant.name,
        email: updated.contact?.email ?? currentTenant.email ?? '',
        phone: updated.contact?.phone ?? currentTenant.phone ?? '',
        whatsapp: normalizeWa(updated.contact?.whatsapp || updated.contact?.phone),
        instagramHandle: updated.contact?.instagramHandle ?? currentTenant.instagramHandle ?? '',
        location: updated.contact?.locationTitle ?? currentTenant.location ?? '',
        updatedAt: new Date().toISOString(),
      }).catch((syncErr) => {
        console.warn('No se pudo reflejar el contacto en el directorio global:', syncErr);
      });

      emitCloudStatus({
        type: 'success',
        title: 'Cambios guardados en Firestore',
        message: 'La biografía, identidad, diseño y textos del sitio se guardaron correctamente.',
      });
    } catch (e) {
      console.error('Error saving site content to cloud:', e);
      emitCloudStatus({
        type: 'error',
        title: 'No se guardaron los cambios del sitio en Firestore',
        message: formatFirestoreErrorReason(e),
        durationMs: 12000,
        requireGoogleAuth: !auth?.currentUser || isFirestorePermissionAuthMissing(e),
      });
      throw e;
    }
  };

  const handleToggleFavorite = (photoId: string) => {
    const updated = toggleFavorite(photoId);
    setFavorites(updated);
  };

  const getCurrentHistoryDepth = (): number => {
    try {
      const state = window.history.state as AppHistoryState | null;
      return state?.lenteApp && typeof state.depth === 'number' ? state.depth : 0;
    } catch {
      return 0;
    }
  };

  const getCleanUrlWithoutGallery = (tabOverride?: AppTab): string => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('galeria');
      url.searchParams.delete('foto');
      if (tenantResolution.mode === 'tenant' && tenantResolution.tenant) {
        url.pathname = getTenantSectionPath(
          tenantResolution.tenant,
          tabOverride ?? currentTab,
          window.location.hostname
        );
      }
      return url.pathname + url.search + url.hash;
    } catch {
      return window.location.pathname || '/';
    }
  };

  const pushAppHistoryState = (nextState: AppHistoryState, targetUrl?: string) => {
    try {
      window.history.pushState(nextState, '', targetUrl || window.location.href);
    } catch {}
  };

  const replaceAppHistoryState = (nextState: AppHistoryState, targetUrl?: string) => {
    try {
      window.history.replaceState(nextState, '', targetUrl || window.location.href);
    } catch {}
  };

  const handleSelectGallery = (
    gallery: Gallery,
    initialPhotoId?: string,
    options?: { replaceHistory?: boolean; bypassPinCheck?: boolean }
  ) => {
    if (!options?.bypassPinCheck && gallery.isPrivate && !isGalleryAccessVerifiedInSession(gallery.id)) {
      setPendingSharedPhotoId(initialPhotoId || null);
      setPrivateLinkGallery(gallery);
      setPrivateLinkPinInput('');
      setPrivateLinkPinError(false);
      return;
    }

    if (!selectedGallery) {
      returnTabOnGalleryCloseRef.current = currentTab === 'admin' ? 'admin' : 'galleries';
    }

    const viewKey = `lente_abierto_viewed_${gallery.id}`;
    let alreadyViewed = false;
    try {
      alreadyViewed = sessionStorage.getItem(viewKey) === 'true';
      if (!alreadyViewed) {
        sessionStorage.setItem(viewKey, 'true');
      }
    } catch {}

    const shareUrl = getGalleryShareUrl(gallery);
    const photoShareUrl = initialPhotoId ? getGalleryShareUrl(gallery, initialPhotoId) : shareUrl;
    const currentDepth = getCurrentHistoryDepth();

    if (options?.replaceHistory) {
      replaceAppHistoryState(
        {
          lenteApp: true,
          tab: 'galleries',
          galleryId: gallery.id,
          lightbox: Boolean(initialPhotoId),
          photoId: initialPhotoId || null,
          depth: currentDepth,
        },
        photoShareUrl
      );
    } else {
      pushAppHistoryState(
        {
          lenteApp: true,
          tab: currentTab,
          galleryId: gallery.id,
          lightbox: false,
          photoId: null,
          depth: currentDepth + 1,
        },
        shareUrl
      );
      if (initialPhotoId) {
        pushAppHistoryState(
          {
            lenteApp: true,
            tab: currentTab,
            galleryId: gallery.id,
            lightbox: true,
            photoId: initialPhotoId,
            depth: currentDepth + 2,
          },
          photoShareUrl
        );
      }
    }

    setPreviewPhotoId(initialPhotoId || null);

    if (!alreadyViewed) {
      const nextViews = (gallery.viewsCount || 0) + 1;
      const updatedGallery = { ...gallery, viewsCount: nextViews };
      setSelectedGallery(updatedGallery);
      setGalleries((prev) =>
        prev.map((item) => (item.id === gallery.id ? { ...item, viewsCount: nextViews } : item))
      );
      incrementGalleryViewsInCloud(gallery.id).catch(() => {});
    } else {
      setSelectedGallery(gallery);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Resolve deep-linked gallery (?galeria=slug-or-id&foto=photo-id) once galleries load
  useEffect(() => {
    if (
      !pendingSharedSlug ||
      tenantResolution.notFound ||
      tenantResolution.isPlatformRoot ||
      tenantResolution.isManualPage ||
      galleries.length === 0
    ) {
      return;
    }
    const cleanTarget = pendingSharedSlug.trim().toLowerCase();
    const matched = galleries.find(
      (g) =>
        (g.slug && g.slug.toLowerCase() === cleanTarget) ||
        g.id.toLowerCase() === cleanTarget
    );
    if (!matched) return;

    setPendingSharedSlug(null);
    if (matched.isPrivate && !isGalleryAccessVerifiedInSession(matched.id)) {
      setPrivateLinkGallery(matched);
      setPrivateLinkPinInput('');
      setPrivateLinkPinError(false);
    } else {
      const targetPhotoId = pendingSharedPhotoId || undefined;
      setPendingSharedPhotoId(null);
      handleSelectGallery(matched, targetPhotoId, { replaceHistory: true });
    }
  }, [pendingSharedSlug, pendingSharedPhotoId, galleries]);

  const handleOpenLightbox = (photoId: string) => {
    const currentDepth = getCurrentHistoryDepth();
    const targetUrl = selectedGallery ? getGalleryShareUrl(selectedGallery, photoId) : undefined;
    pushAppHistoryState(
      {
        lenteApp: true,
        tab: currentTab,
        galleryId: selectedGallery?.id || null,
        lightbox: true,
        photoId,
        depth: currentDepth + 1,
      },
      targetUrl
    );
    setPreviewPhotoId(photoId);
  };

  // Navigating Prev/Next inside Lightbox must NOT push extra history entries
  const handleNavigateLightbox = (photoId: string) => {
    if (selectedGallery) {
      replaceAppHistoryState(
        {
          lenteApp: true,
          tab: currentTab,
          galleryId: selectedGallery.id,
          lightbox: true,
          photoId,
          depth: getCurrentHistoryDepth(),
        },
        getGalleryShareUrl(selectedGallery, photoId)
      );
    }
    setPreviewPhotoId(photoId);
  };

  const handleCloseLightbox = () => {
    const state = window.history.state as AppHistoryState | null;
    if (state?.lenteApp && state.lightbox && (state.depth ?? 0) > 0) {
      window.history.back();
    } else {
      if (selectedGallery) {
        replaceAppHistoryState(
          {
            lenteApp: true,
            tab: currentTab,
            galleryId: selectedGallery.id,
            lightbox: false,
            photoId: null,
            depth: getCurrentHistoryDepth(),
          },
          getGalleryShareUrl(selectedGallery)
        );
      }
      setPreviewPhotoId(null);
    }
  };

  const handleCloseGallery = () => {
    const state = window.history.state as AppHistoryState | null;
    if (state?.lenteApp && state.galleryId && !state.lightbox && (state.depth ?? 0) > 0) {
      window.history.back();
      return;
    }

    const fallbackTab: AppTab =
      returnTabOnGalleryCloseRef.current === 'admin' && isAdmin ? 'admin' : 'galleries';
    returnTabOnGalleryCloseRef.current = 'galleries';
    didUserSwitchTabRef.current = true;

    const nextDepth = getCurrentHistoryDepth() + 1;
    pushAppHistoryState(
      {
        lenteApp: true,
        tab: fallbackTab,
        galleryId: null,
        lightbox: false,
        photoId: null,
        depth: nextDepth,
      },
      getCleanUrlWithoutGallery(fallbackTab)
    );
    setSelectedGallery(null);
    setPreviewPhotoId(null);
    setCurrentTab(fallbackTab);
  };

  const handleSelectTab = (tab: AppTab) => {
    if (tab === 'admin' && !isAdmin) {
      setIsAdminAuthModalOpen(true);
      return;
    }
    didUserSwitchTabRef.current = true;
    if (currentTab === tab && !selectedGallery && !previewPhotoId) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const nextDepth = getCurrentHistoryDepth() + 1;
    pushAppHistoryState(
      {
        lenteApp: true,
        tab,
        galleryId: null,
        lightbox: false,
        photoId: null,
        depth: nextDepth,
      },
      getCleanUrlWithoutGallery(tab)
    );
    setSelectedGallery(null);
    setPreviewPhotoId(null);
    setCurrentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLockAdmin = () => {
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setPreviewRootLanding(false);
    setAdminLoggedIn(false, activeTenantId);
    setSuperAdminLoggedIn(false);
    firebaseSignOut().catch(() => {});
    if (currentTab === 'admin' && !tenantResolution.isPlatformRoot) {
      didUserSwitchTabRef.current = true;
      replaceAppHistoryState(
        {
          lenteApp: true,
          tab: 'biography',
          galleryId: null,
          lightbox: false,
          photoId: null,
          depth: getCurrentHistoryDepth(),
        },
        getCleanUrlWithoutGallery('biography')
      );
      setCurrentTab('biography');
    }
  };

  const handleAdminAuthSuccess = (superAdmin = false) => {
    setIsAdmin(true);
    setIsSuperAdmin(superAdmin);
    setPreviewRootLanding(false);
    setAdminLoggedIn(true, activeTenantId);
    setSuperAdminLoggedIn(superAdmin);
    setSelectedGallery(null);
    setPreviewPhotoId(null);

    if (tenantResolution.isPlatformRoot) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    didUserSwitchTabRef.current = true;
    const nextDepth = getCurrentHistoryDepth() + 1;
    pushAppHistoryState(
      {
        lenteApp: true,
        tab: 'admin',
        galleryId: null,
        lightbox: false,
        photoId: null,
        depth: nextDepth,
      },
      getCleanUrlWithoutGallery('admin')
    );
    setCurrentTab('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    logoutUser();
    setUser(null);
    handleLockAdmin();
    didUserSwitchTabRef.current = true;
    replaceAppHistoryState(
      {
        lenteApp: true,
        tab: 'biography',
        galleryId: null,
        lightbox: false,
        photoId: null,
        depth: getCurrentHistoryDepth(),
      },
      getCleanUrlWithoutGallery('biography')
    );
    setSelectedGallery(null);
    setPreviewPhotoId(null);
    setCurrentTab('biography');
  };

  const activePreset = (siteContent?.appearance || DEFAULT_APPEARANCE).preset || 'default';
  const isLightTheme = isLightColor((siteContent?.appearance || DEFAULT_APPEARANCE).backgroundColor);
  const tenantValidity = getPhotographerValidityStatus(activeTenant);

  if (tenantResolution.isManualPage) {
    return (
      <>
        <Suspense fallback={LazyViewFallback}>
          <PhotographerManualPage />
        </Suspense>
        <CloudSyncToast />
      </>
    );
  }

  if (tenantResolution.isPlatformRoot) {
    if (isSuperAdmin && !previewRootLanding) {
      return (
        <>
          <Suspense fallback={LazyViewFallback}>
            <RootAdminConsole
              photographers={photographers}
              platformPricing={platformPricing}
              onSavePlatformPricing={async (nextPricing) => {
                const saved = await savePlatformPricingToCloud(nextPricing);
                setPlatformPricing(saved);
                emitCloudStatus({
                  type: 'success',
                  title: 'Planes y descuentos actualizados',
                  message: 'Los nuevos precios ya están visibles en studiophotomx.vercel.app.',
                });
              }}
              onLockAdmin={handleLockAdmin}
              onPreviewLanding={() => setPreviewRootLanding(true)}
            />
          </Suspense>
          <CloudSyncToast />
        </>
      );
    }

    return (
      <>
        <PlatformRootPage
          photographers={photographers}
          platformPricing={platformPricing}
          isSuperAdmin={isSuperAdmin}
          onOpenSuperAdminLogin={() => setIsAdminAuthModalOpen(true)}
          onEnterMasterConsole={() => setPreviewRootLanding(false)}
        />
        <AdminAuthModal
          isOpen={isAdminAuthModalOpen}
          onClose={() => setIsAdminAuthModalOpen(false)}
          onSuccess={(superAdmin) => {
            handleAdminAuthSuccess(Boolean(superAdmin));
            setPreviewRootLanding(false);
          }}
          brandName="StudioPhoto"
          tenantId={DEFAULT_TENANT_ID}
          isPlatformRoot={true}
        />
        <CloudSyncToast />
      </>
    );
  }

  const founderStudio =
    photographers.find((p) => p.id === DEFAULT_TENANT_ID || p.isDefault) ||
    DEFAULT_PRIMARY_PHOTOGRAPHER;
  const founderPortfolioPath = getTenantPublicUrl(founderStudio);

  if (!photographersSyncedFromCloud && tenantResolution.notFound) {
    return (
      <div className="min-h-screen bg-[#0c0d0e] text-zinc-300 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-amber-500/30 border-t-amber-400 animate-spin mx-auto" />
          <p className="text-xs font-mono uppercase tracking-[0.22em] text-zinc-400">
            Cargando estudio...
          </p>
        </div>
      </div>
    );
  }

  if (photographersSyncedFromCloud && tenantResolution.notFound && !isSuperAdmin) {
    const isQuotaBlock = photographersSyncError === 'quota';
    return (
      <div className="min-h-screen bg-[#0c0d0e] text-zinc-200 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#121316] border border-white/10 rounded-3xl p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto text-xl">
            {isQuotaBlock ? '⏳' : '📷'}
          </div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400">
            {isQuotaBlock ? 'StudioPhoto · Límite temporal de consultas' : 'StudioPhoto · Ruta no registrada'}
          </p>
          <h1 className="font-editorial text-3xl text-white">
            {isQuotaBlock ? 'Estudio temporalmente ocupado' : 'Portafolio no encontrado'}
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {isQuotaBlock ? (
              <>
                No pudimos verificar la ruta <code className="text-amber-300 font-mono">/{tenantResolution.requestedSlug}</code> porque la base de datos alcanzó su cuota diaria gratuita de lecturas en Firestore (se restablece automáticamente a la medianoche hora del Pacífico).
              </>
            ) : (
              <>
                La dirección <code className="text-amber-300 font-mono">/{tenantResolution.requestedSlug}</code> no corresponde a ningún estudio activo en esta plataforma.
              </>
            )}
          </p>
          <div className="flex flex-col gap-2.5 pt-2">
            {isQuotaBlock && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider transition-all"
              >
                Reintentar Carga
              </button>
            )}
            <a
              href="/"
              className={`w-full py-3 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all ${
                isQuotaBlock
                  ? 'bg-white/5 hover:bg-white/10 text-zinc-200 border border-white/10'
                  : 'bg-amber-500 hover:bg-amber-400 text-black'
              }`}
            >
              Ir al Inicio de StudioPhoto
            </a>
            <a
              href={founderPortfolioPath}
              className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 text-xs uppercase tracking-wider transition-all border border-white/10"
            >
              Ver Portafolio {founderStudio.brandName}
            </a>
            <button
              type="button"
              onClick={() => setIsAdminAuthModalOpen(true)}
              className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 text-[11px] font-mono uppercase tracking-wider"
            >
              Acceso Super Administrador
            </button>
          </div>
        </div>
        <AdminAuthModal
          isOpen={isAdminAuthModalOpen}
          onClose={() => setIsAdminAuthModalOpen(false)}
          onSuccess={(superAdmin) => handleAdminAuthSuccess(Boolean(superAdmin))}
          brandName="StudioPhoto"
          tenantId={DEFAULT_TENANT_ID}
        />
        <CloudSyncToast />
      </div>
    );
  }

  if (!tenantValidity.isActive && !isSuperAdmin && !(isAdmin && currentTab === 'admin')) {
    return (
      <div className="min-h-screen bg-[#0c0d0e] text-zinc-200 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[#121316] border border-amber-500/25 rounded-3xl p-8 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto overflow-hidden">
            {siteContent.general?.logoIconUrl ? (
              <img src={siteContent.general.logoIconUrl} alt={activeTenant.brandName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl">⏳</span>
            )}
          </div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400">
            {tenantValidity.reason === 'paused'
              ? 'Portafolio Pausado'
              : tenantValidity.reason === 'not-started'
              ? 'Próximo Lanzamiento'
              : 'Vigencia Vencida'}
          </p>
          <h1 className="font-editorial text-3xl text-white">
            {activeTenant.brandName}
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {tenantValidity.reason === 'not-started'
              ? `Este portafolio fotográfico estará habilitado a partir del ${activeTenant.validFrom}.`
              : tenantValidity.reason === 'expired'
              ? `La vigencia de publicación de este portafolio concluyó el ${activeTenant.validUntil}. Contacta al administrador de la plataforma para reactivarlo.`
              : 'Este portafolio se encuentra temporalmente deshabilitado por su administrador.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <a
              href="/"
              className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 text-xs font-mono uppercase tracking-wider"
            >
              Ir al Sitio Principal
            </a>
            <button
              type="button"
              onClick={() => setIsAdminAuthModalOpen(true)}
              className="px-5 py-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-mono uppercase tracking-wider"
            >
              Acceso Administrativo
            </button>
          </div>
        </div>
        <AdminAuthModal
          isOpen={isAdminAuthModalOpen}
          onClose={() => setIsAdminAuthModalOpen(false)}
          onSuccess={(superAdmin) => handleAdminAuthSuccess(Boolean(superAdmin))}
          logoUrl={siteContent.general?.logoIconUrl}
          brandName={siteContent.general?.brandName || activeTenant.brandName}
          tenantId={activeTenantId}
          authorizedEmail={activeTenant.email}
          isPlatformRoot={false}
        />
        <CloudSyncToast />
      </div>
    );
  }

  return (
    <ThemePresetContext.Provider value={activePreset}>
    <div
      className={`min-h-screen flex flex-col font-sans ${currentTab === 'admin' && isAdmin ? 'bg-[#0c0d0e] text-[#e6e8eb]' : 'site-theme-scope'}`}
      data-theme-light={isLightTheme ? 'true' : 'false'}
    >
      {/* Editorial Luxury Header */}
      <div className="site-theme-scope" data-theme-light={isLightTheme ? 'true' : 'false'}>
        <Navbar
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          currentUser={currentUser}
          isAdmin={isAdmin}
          onOpenAdminAuth={() => setIsAdminAuthModalOpen(true)}
          onLockAdmin={handleLockAdmin}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onLogout={handleLogout}
          announcement={siteContent.announcement}
          generalConfig={siteContent.general}
        />
      </div>

      {/* Main View Router */}
      <div className="flex-1">
        {selectedGallery ? (
          <GalleryView
            gallery={selectedGallery}
            onBack={handleCloseGallery}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            brandName={siteContent.general?.brandName || activeTenant.brandName}
            brandLogoUrl={siteContent.general?.logoIconUrl}
            initialPhotoId={previewPhotoId || undefined}
            whatsappNumber={
              siteContent.contact?.whatsapp ||
              siteContent.contact?.phone ||
              activeTenant.whatsapp ||
              activeTenant.phone ||
              ''
            }
            lightboxPhotoId={previewPhotoId}
            onOpenLightbox={handleOpenLightbox}
            onNavigateLightbox={handleNavigateLightbox}
            onCloseLightbox={handleCloseLightbox}
          />
        ) : (
          <>
            {currentTab === 'galleries' && (
              <GalleryGrid
                galleries={galleries}
                heroConfig={siteContent.hero}
                favorites={favorites}
                favoriteLogs={favoriteLogs}
                galleriesShareUrl={getTenantSectionUrl(activeTenant, 'galleries')}
                brandName={siteContent.general?.brandName || activeTenant.brandName}
                onSelectGallery={handleSelectGallery}
                onOpenPortal={() => handleSelectTab('portal')}
              />
            )}

            {currentTab === 'biography' && (
              <BiographyPage
                biography={siteContent.biography}
                brandName={siteContent.general?.brandName || activeTenant.brandName}
                onContactClick={() => handleSelectTab('contact')}
              />
            )}

            {currentTab === 'contact' && (
              <ContactPage
                contact={siteContent.contact}
                brandName={siteContent.general?.brandName || activeTenant.brandName}
                photographerName={siteContent.biography?.photographerName || activeTenant.name}
              />
            )}

            {currentTab === 'portal' && (
              <ClientPortalPage
                galleries={galleries}
                onSelectGallery={handleSelectGallery}
                favorites={favorites}
                logoUrl={siteContent.general?.logoIconUrl}
                brandName={siteContent.general?.brandName || activeTenant.brandName}
                whatsappNumber={
                  siteContent.contact?.whatsapp ||
                  siteContent.contact?.phone ||
                  activeTenant.whatsapp ||
                  activeTenant.phone ||
                  ''
                }
                photographerName={siteContent.biography?.photographerName || activeTenant.name}
              />
            )}

            {currentTab === 'profile' && currentUser && (
              <UserProfilePage
                user={currentUser}
                galleries={galleries}
                onSelectGallery={handleSelectGallery}
                onUpdateUser={(updated) => setUser(updated)}
                onLogout={handleLogout}
                brandName={siteContent.general?.brandName || activeTenant.brandName}
              />
            )}

            {currentTab === 'profile' && !currentUser && (
              <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
                <h2 className="font-editorial text-3xl text-white">Inicia Sesión</h2>
                <p className="text-xs text-zinc-400">
                  Para ver y personalizar tu perfil profesional o de cliente, por favor inicia sesión o crea una cuenta.
                </p>
                <button
                  onClick={() => setIsAuthModalOpen(true)}
                  className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs tracking-wider uppercase"
                >
                  Iniciar Sesión
                </button>
              </div>
            )}

            {currentTab === 'admin' && (
              isAdmin ? (
                <Suspense fallback={LazyViewFallback}>
                  <AdminPanel
                    galleries={galleries}
                    onSaveGalleries={handleSaveGalleries}
                    onDeleteGallery={handleDeleteGallery}
                    onPreviewGallery={handleSelectGallery}
                    onLockAdmin={handleLockAdmin}
                    onSaveSiteContent={handleSaveSiteContent}
                    siteContent={siteContent}
                    isSuperAdmin={isSuperAdmin}
                    activeTenant={activeTenant}
                    photographers={photographers}
                  />
                </Suspense>
              ) : (
                <div className="max-w-md mx-auto px-4 py-24 text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto overflow-hidden">
                    {siteContent.general?.logoIconUrl ? (
                      <img src={siteContent.general.logoIconUrl} alt={siteContent.general?.brandName || 'Logo'} className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-mono text-xl font-bold">🔒</span>
                    )}
                  </div>
                  <h2 className="font-editorial text-3xl text-white">Acceso Restringido</h2>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    El backend es exclusivo para el equipo de gestión de {siteContent.general?.brandName || activeTenant.brandName || 'StudioPhoto'}. Ingresa tus credenciales autorizadas para desbloquear este panel.
                  </p>
                  <button
                    onClick={() => setIsAdminAuthModalOpen(true)}
                    className="px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs tracking-wider uppercase transition-all shadow-lg shadow-amber-500/20"
                  >
                    Ingresar al Panel
                  </button>
                </div>
              )
            )}
          </>
        )}
      </div>

      {/* Instagram Feed Showcase */}
      <div className="site-theme-scope" data-theme-light={isLightTheme ? 'true' : 'false'}>
        <InstagramFeed
          galleries={galleries}
          portraitUrl={siteContent.biography.portraitUrl}
          customPosts={siteContent.instagramPosts}
          brandName={siteContent.general?.brandName || activeTenant.brandName}
          instagramHandle={siteContent.contact?.instagramHandle || activeTenant.instagramHandle || ''}
          locationTitle={siteContent.contact?.locationTitle || activeTenant.location || ''}
          isDefaultTenant={activeTenantId === DEFAULT_TENANT_ID}
        />
      </div>

      {/* Editorial Luxury Footer */}
      <div className="site-theme-scope" data-theme-light={isLightTheme ? 'true' : 'false'}>
        <Footer
          onSelectTab={handleSelectTab}
          onOpenAdminAuth={() => setIsAdminAuthModalOpen(true)}
          isAdmin={isAdmin}
          contactConfig={siteContent.contact}
          generalConfig={siteContent.general}
          studioStats={{
            profileVisits: Math.max(studioActivity.profileVisits, currentTab === 'admin' ? 0 : 1),
            galleryViews: galleries.reduce((sum, g) => sum + (g.viewsCount || 0), 0),
            favoritesCount: Math.max(studioActivity.favoritesCount, favoriteLogs.length),
            downloadsCount: studioActivity.downloadsCount,
          }}
        />
      </div>

      {/* User Auth Modal (Login / Register) */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={(loggedUser) => {
          setUser(loggedUser);
          setIsAuthModalOpen(false);
        }}
        logoUrl={siteContent.general?.logoIconUrl}
        brandName={siteContent.general?.brandName || activeTenant.brandName}
      />

      {/* Backend Auth Modal */}
      <AdminAuthModal
        isOpen={isAdminAuthModalOpen}
        onClose={() => setIsAdminAuthModalOpen(false)}
        onSuccess={(superAdmin) => handleAdminAuthSuccess(Boolean(superAdmin))}
        logoUrl={siteContent.general?.logoIconUrl}
        brandName={siteContent.general?.brandName || activeTenant.brandName}
        tenantId={activeTenantId}
        authorizedEmail={activeTenant.email}
        isPlatformRoot={false}
      />

      {/* Private Gallery PIN Unlock Modal (Colecciones click or direct shared URL) */}
      {privateLinkGallery && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-md bg-[#121316] border border-amber-500/30 rounded-3xl shadow-2xl p-6 sm:p-8 text-zinc-200">
            <div className="text-center mb-5 space-y-2">
              <div className="w-14 h-14 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto overflow-hidden">
                {siteContent.general?.logoIconUrl ? (
                  <img
                    src={siteContent.general.logoIconUrl}
                    alt={siteContent.general?.brandName || 'Logo'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Lock className="w-6 h-6" />
                )}
              </div>
              <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-amber-400">
                Colección Privada
              </p>
              <h3 className="font-editorial text-2xl text-white font-medium">
                {privateLinkGallery.title}
              </h3>
              <p className="text-xs text-zinc-400 font-light">
                Ingresa el PIN de apertura para ver esta galería privada.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const attempt = normalizePinForCompare(privateLinkPinInput);
                const validOpenPin = normalizePinForCompare(privateLinkGallery.accessPin);
                const validDlPin = normalizePinForCompare(privateLinkGallery.downloadPin);
                const matchedOpenPin = Boolean(validOpenPin && attempt && attempt === validOpenPin);
                const matchedLegacyDlPin = Boolean(
                  !validOpenPin && validDlPin && attempt && attempt === validDlPin
                );

                if (matchedOpenPin || matchedLegacyDlPin) {
                  const target = privateLinkGallery;
                  const targetPhotoId = pendingSharedPhotoId || undefined;
                  setGalleryAccessVerifiedInSession(target.id);
                  if (matchedLegacyDlPin) {
                    setGalleryPinVerifiedInSession(target.id);
                  }
                  setPrivateLinkGallery(null);
                  setPrivateLinkPinInput('');
                  setPrivateLinkPinError(false);
                  setPendingSharedPhotoId(null);
                  handleSelectGallery(target, targetPhotoId, {
                    replaceHistory: true,
                    bypassPinCheck: true,
                  });
                } else {
                  setPrivateLinkPinError(true);
                }
              }}
              className="space-y-4"
            >
              <input
                type="text"
                autoFocus
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={Math.max(
                  GALLERY_PIN_MAX_LENGTH,
                  (privateLinkGallery.accessPin || '').trim().length,
                  !privateLinkGallery.accessPin?.trim()
                    ? (privateLinkGallery.downloadPin || '').trim().length
                    : 0
                )}
                value={privateLinkPinInput}
                onChange={(e) => {
                  setPrivateLinkPinInput(e.target.value);
                  if (privateLinkPinError) setPrivateLinkPinError(false);
                }}
                placeholder="Ej. K7M4P9"
                className={`w-full bg-[#181a1f] border text-center font-mono uppercase text-base tracking-[0.25em] text-white py-3 px-4 rounded-xl focus:outline-none ${
                  privateLinkPinError
                    ? 'border-red-500/80 bg-red-950/20'
                    : 'border-zinc-700 focus:border-amber-500/80'
                }`}
              />
              {privateLinkPinError && (
                <p className="text-xs text-red-400 text-center">
                  {privateLinkGallery.accessPin?.trim()
                    ? 'PIN de apertura incorrecto. Verifica la clave enviada por el estudio (es distinta al PIN de descarga).'
                    : privateLinkGallery.downloadPin?.trim()
                    ? 'PIN incorrecto. Verifica la clave enviada por el estudio.'
                    : 'Esta colección privada aún no tiene PIN configurado. Solicita la clave por WhatsApp.'}
                </p>
              )}
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPrivateLinkGallery(null);
                    setPendingSharedPhotoId(null);
                    replaceAppHistoryState(
                      {
                        lenteApp: true,
                        tab: currentTab,
                        galleryId: null,
                        lightbox: false,
                        photoId: null,
                        depth: getCurrentHistoryDepth(),
                      },
                      getCleanUrlWithoutGallery()
                    );
                  }}
                  className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs uppercase tracking-wider"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider"
                >
                  Desbloquear
                </button>
              </div>
            </form>

            {(() => {
              const rawWa = (
                siteContent.contact?.whatsapp ||
                activeTenant?.whatsapp ||
                ''
              ).replace(/[^0-9]/g, '');
              const cleanWa = rawWa.length === 10 ? `52${rawWa}` : rawWa;
              const studioDisplayName =
                siteContent.general?.brandName || activeTenant?.brandName || 'este estudio';
              const photographerDisplayName =
                siteContent.biography?.photographerName || activeTenant?.name || studioDisplayName;
              if (!cleanWa) return null;
              return (
                <div className="mt-5 pt-4 border-t border-white/5 text-center text-[11px] text-zinc-400 space-y-1.5">
                  <p>¿Extraviaste tu clave o aún no la recibes?</p>
                  <a
                    href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                      `Hola ${photographerDisplayName}, solicito la clave de mi galería privada "${privateLinkGallery.title}" en ${studioDisplayName}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-400 hover:text-amber-300 font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Solicitar clave a {photographerDisplayName} por WhatsApp</span>
                  </a>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Global Cloud Save Status Toast / Error Popup */}
      <CloudSyncToast />
    </div>
    </ThemePresetContext.Provider>
  );
}

