import { PhotographerTenant } from '../types';

export const DEFAULT_TENANT_ID = 'lenteabiertomx';
export const PLATFORM_INQUIRIES_TENANT_ID = '__platform__';
export const PLATFORM_BASE_URL = 'https://studiophotomx.vercel.app';
const STORAGE_KEY_PHOTOGRAPHERS = 'studiophoto_photographers_v1';

export const DEFAULT_PRIMARY_PHOTOGRAPHER: PhotographerTenant = {
  id: DEFAULT_TENANT_ID,
  slug: DEFAULT_TENANT_ID,
  name: 'Martín Castillo',
  brandName: 'Lente Abierto MX',
  email: 'casm830903@gmail.com',
  phone: '+52 777 374 3420',
  whatsapp: '527773743420',
  instagramHandle: '@lente.abierto.mx',
  location: 'Cuernavaca, Morelos / CDMX / Oaxaca',
  active: true,
  isDefault: true,
  validFrom: '2025-01-01',
  validUntil: '',
  customDomain: '',
  driveScriptUrl: '',
  driveApiKey: '',
  notes: 'Estudio fundador / portafolio principal',
  createdAt: '2025-01-01T00:00:00Z',
};

let activeTenantId: string = DEFAULT_TENANT_ID;

export function getActiveTenantId(): string {
  return activeTenantId || DEFAULT_TENANT_ID;
}

export function setActiveTenantId(tenantId: string): void {
  activeTenantId = (tenantId || '').trim() || DEFAULT_TENANT_ID;
}

export function isDefaultTenant(tenantId: string = getActiveTenantId()): boolean {
  return tenantId === DEFAULT_TENANT_ID;
}

export function getSiteConfigDocId(tenantId: string = getActiveTenantId()): string {
  return tenantId === DEFAULT_TENANT_ID ? 'main' : tenantId;
}

export function getScopedStorageKey(baseKey: string, tenantId: string = getActiveTenantId()): string {
  return tenantId === DEFAULT_TENANT_ID ? baseKey : `${baseKey}__${tenantId}`;
}

export function belongsToTenant(
  recordTenantId: string | undefined | null,
  tenantId: string = getActiveTenantId()
): boolean {
  const cleanRecordTenant = (recordTenantId || '').trim();
  if (tenantId === DEFAULT_TENANT_ID) {
    return !cleanRecordTenant || cleanRecordTenant === DEFAULT_TENANT_ID;
  }
  return cleanRecordTenant === tenantId;
}

export function sanitizePhotographerSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const RESERVED_PATH_SEGMENTS = new Set(['api', 'assets', 'favicon.ico', 'index.html', 'manual']);

export type TenantTabRoute = 'galleries' | 'biography' | 'contact' | 'portal' | 'admin' | 'profile';

const TAB_SEGMENT_MAP: Record<TenantTabRoute, string> = {
  galleries: 'galeria',
  biography: 'biografia',
  contact: 'contacto',
  portal: 'portal',
  profile: 'perfil',
  admin: 'backend',
};

export function parseTabFromSegment(segment?: string | null): TenantTabRoute | null {
  const clean = (segment || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!clean) return null;
  if (['galeria', 'galerias', 'colecciones', 'portafolio', 'galleries'].includes(clean)) {
    return 'galleries';
  }
  if (['biografia', 'bio', 'acerca', 'estudio', 'biography'].includes(clean)) {
    return 'biography';
  }
  if (['contacto', 'cotizar', 'cotizacion', 'contact'].includes(clean)) {
    return 'contact';
  }
  if (['portal', 'clientes', 'cliente', 'pin'].includes(clean)) {
    return 'portal';
  }
  if (['perfil', 'mi-perfil', 'profile'].includes(clean)) {
    return 'profile';
  }
  if (['backend', 'admin', 'panel'].includes(clean)) {
    return 'admin';
  }
  return null;
}

export function getPathSegmentForTab(tab: TenantTabRoute): string {
  return TAB_SEGMENT_MAP[tab] || 'biografia';
}

function getCleanPathParts(pathname: string = ''): string[] {
  const cleanPath = (pathname || (typeof window !== 'undefined' ? window.location.pathname : '/'))
    .split('?')[0]
    .split('#')[0];
  return cleanPath
    .split('/')
    .map((s) => {
      try {
        return decodeURIComponent(s).trim();
      } catch {
        return s.trim();
      }
    })
    .filter(Boolean);
}

export function extractSlugFromPathname(pathname: string = ''): string | null {
  try {
    const parts = getCleanPathParts(pathname);
    if (parts.length === 0) return null;
    const candidate = parts[0].toLowerCase();
    if (!candidate || RESERVED_PATH_SEGMENTS.has(candidate) || candidate.includes('.')) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

export function isManualPathname(pathname: string = ''): boolean {
  try {
    const parts = getCleanPathParts(pathname).map((s) => s.toLowerCase());
    return parts.length === 1 && parts[0] === 'manual';
  } catch {
    return false;
  }
}

export function isCustomDomainHost(
  photographer: Pick<PhotographerTenant, 'customDomain'>,
  hostname?: string
): boolean {
  const host = (
    hostname ||
    (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .trim()
    .toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.vercel.app') || host.endsWith('.run.app')) {
    return false;
  }
  const custom = (photographer.customDomain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  return Boolean(custom && custom === host);
}

export function getTenantPublicUrl(photographer: Pick<PhotographerTenant, 'slug' | 'customDomain'>): string {
  if (photographer.customDomain && photographer.customDomain.trim()) {
    const domain = photographer.customDomain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return `https://${domain}`;
  }
  const base =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : PLATFORM_BASE_URL;
  return `${base}/${encodeURIComponent(photographer.slug)}`;
}

export function getTenantSectionUrl(
  photographer: Pick<PhotographerTenant, 'slug' | 'customDomain'>,
  tab: TenantTabRoute
): string {
  const baseUrl = getTenantPublicUrl(photographer).replace(/\/+$/, '');
  return `${baseUrl}/${getPathSegmentForTab(tab)}`;
}

export function getTenantSectionPath(
  photographer: Pick<PhotographerTenant, 'slug' | 'customDomain'>,
  tab: TenantTabRoute,
  hostname?: string
): string {
  const segment = getPathSegmentForTab(tab);
  if (isCustomDomainHost(photographer, hostname)) {
    return `/${segment}`;
  }
  return `/${encodeURIComponent(photographer.slug)}/${segment}`;
}

export function getPhotographerValidityStatus(photographer: PhotographerTenant): {
  isActive: boolean;
  reason: 'active' | 'paused' | 'not-started' | 'expired';
  daysRemaining: number | null;
} {
  if (photographer.active === false) {
    return { isActive: false, reason: 'paused', daysRemaining: null };
  }

  const now = new Date();
  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const validFrom = (photographer.validFrom || '').trim();
  if (validFrom && todayIso < validFrom) {
    return { isActive: false, reason: 'not-started', daysRemaining: null };
  }

  const validUntil = (photographer.validUntil || '').trim();
  if (validUntil) {
    if (todayIso > validUntil) {
      return { isActive: false, reason: 'expired', daysRemaining: 0 };
    }
    const startMs = Date.parse(`${todayIso}T00:00:00Z`);
    const endMs = Date.parse(`${validUntil}T00:00:00Z`);
    const days = Math.max(0, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
    return { isActive: true, reason: 'active', daysRemaining: days };
  }

  return { isActive: true, reason: 'active', daysRemaining: null };
}

export function resolveTenantFromList(
  photographers: PhotographerTenant[],
  pathname?: string,
  hostname?: string
): {
  mode: 'platform-root' | 'manual' | 'tenant' | 'not-found';
  isPlatformRoot: boolean;
  isManualPage: boolean;
  tenant: PhotographerTenant | null;
  requestedSlug: string | null;
  notFound: boolean;
  initialTab: TenantTabRoute;
} {
  const list = photographers.length > 0 ? photographers : [DEFAULT_PRIMARY_PHOTOGRAPHER];
  const host = (
    hostname ||
    (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .trim()
    .toLowerCase();
  const parts = getCleanPathParts(pathname);

  if (isManualPathname(pathname)) {
    return {
      mode: 'manual',
      isPlatformRoot: false,
      isManualPage: true,
      tenant: null,
      requestedSlug: 'manual',
      notFound: false,
      initialTab: 'biography',
    };
  }

  // 1. Check custom domain first (supports tudominio.com and tudominio.com/galeria)
  if (host && host !== 'localhost' && !host.endsWith('.vercel.app') && !host.endsWith('.run.app')) {
    const byDomain = list.find(
      (p) =>
        p.customDomain &&
        p.customDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '') === host
    );
    if (byDomain) {
      const domainTab = parts.length === 1 ? parseTabFromSegment(parts[0]) : parts.length >= 2 ? parseTabFromSegment(parts[1]) : null;
      return {
        mode: 'tenant',
        isPlatformRoot: false,
        isManualPage: false,
        tenant: byDomain,
        requestedSlug: byDomain.slug,
        notFound: false,
        initialTab: domainTab || 'biography',
      };
    }
  }

  // 2. Explicit URL path segment (studiophotomx.vercel.app/<slug> or /<slug>/<section>)
  const pathSlug = extractSlugFromPathname(pathname);
  if (pathSlug) {
    const matched = list.find(
      (p) =>
        p.slug.toLowerCase() === pathSlug ||
        p.id.toLowerCase() === pathSlug
    );
    if (matched) {
      const sectionTab = parseTabFromSegment(parts[1]) || 'biography';
      return {
        mode: 'tenant',
        isPlatformRoot: false,
        isManualPage: false,
        tenant: matched,
        requestedSlug: pathSlug,
        notFound: false,
        initialTab: sectionTab,
      };
    }
    return {
      mode: 'not-found',
      isPlatformRoot: false,
      isManualPage: false,
      tenant: null,
      requestedSlug: pathSlug,
      notFound: true,
      initialTab: 'biography',
    };
  }

  // 3. Root "/" -> StudioPhoto Platform Hub & Master Super Admin Console
  return {
    mode: 'platform-root',
    isPlatformRoot: true,
    isManualPage: false,
    tenant: null,
    requestedSlug: null,
    notFound: false,
    initialTab: 'biography',
  };
}

export function getStoredPhotographers(): PhotographerTenant[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PHOTOGRAPHERS);
    if (!raw) return [DEFAULT_PRIMARY_PHOTOGRAPHER];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : [DEFAULT_PRIMARY_PHOTOGRAPHER];
  } catch {
    return [DEFAULT_PRIMARY_PHOTOGRAPHER];
  }
}

export function saveStoredPhotographers(list: PhotographerTenant[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_PHOTOGRAPHERS, JSON.stringify(list));
  } catch {}
}
