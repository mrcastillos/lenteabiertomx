import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import nodemailer from 'nodemailer';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const candidates: Array<string | URL> = [
    new URL('../firebase-applet-config.json', import.meta.url),
    resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const target of candidates) {
    try {
      const raw = readFileSync(target, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as FirebaseAppletConfig;
      }
    } catch {
      // Try next path candidate
    }
  }
  return {};
}

type DigestSlot = 'morning' | 'afternoon' | 'evening';

interface PhotographerRecord {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  email: string;
  reportEmail?: string;
  active?: boolean;
  isDefault?: boolean;
  validFrom?: string;
  validUntil?: string;
}

interface GalleryPreviewPhoto {
  id: string;
  title: string;
  thumbnailUrl: string;
}

interface GalleryRecord {
  id: string;
  slug: string;
  photographerId?: string;
  title?: string;
  category?: string;
  coverPhotoUrl?: string;
  isPrivate?: boolean;
  createdAt?: string;
  updatedAt?: string;
  viewsCount?: number;
  photosCount: number;
  previewPhotos: GalleryPreviewPhoto[];
}

interface SiteConfigRecord {
  id: string;
  photographerId?: string;
  updatedAt?: string;
  brandName?: string;
  tagline?: string;
  logoUrl?: string;
  heroImageUrl?: string;
}

interface PulseHighlightItem {
  photoId: string;
  photoTitle: string;
  galleryId: string;
  galleryTitle: string;
  thumbnailUrl: string;
  timestamp: string;
}

interface StudioActivityRecord {
  photographerId: string;
  inquiriesCount?: number;
  downloadsCount?: number;
  favoritesCount?: number;
  lastInquiryAt?: string;
  lastDownloadAt?: string;
  lastFavoriteAt?: string;
  updatedAt?: string;
  recentFavorites: PulseHighlightItem[];
  recentDownloads: PulseHighlightItem[];
}

const DEFAULT_TENANT_ID = 'lenteabiertomx';
const PLATFORM_TENANT_ID = '__platform__';
const PLATFORM_BASE_URL = 'https://studiophotomx.vercel.app';
const SUPER_ADMIN_EMAIL = 'casm830903@gmail.com';
const TIMEZONE = 'America/Mexico_City';

// Warm-instance deduplication guard so retries within the same slot cannot double-send.
const sentSlotCache = new Set<string>();

const FALLBACK_PRIMARY_STUDIO: PhotographerRecord = {
  id: DEFAULT_TENANT_ID,
  slug: DEFAULT_TENANT_ID,
  name: 'Martín Castillo',
  brandName: 'Lente Abierto MX',
  email: 'casm830903@gmail.com',
  active: true,
  isDefault: true,
};

function safeSecretEqual(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toEmailImageUrl(raw?: unknown, size: number = 600): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return '';
  if (trimmed.length > 1200) return '';

  // Optimize Google Photos / Drive CDN URLs so thumbnails render crisply & fast inside Gmail/Apple Mail
  if (trimmed.includes('lh3.googleusercontent.com/d/')) {
    if (/=s\d+$/i.test(trimmed)) {
      return trimmed.replace(/=s\d+$/i, `=s${size}`);
    }
    if (!trimmed.includes('=')) {
      return `${trimmed}=s${size}`;
    }
  }
  if (trimmed.includes('drive.google.com/thumbnail') && trimmed.includes('sz=')) {
    return trimmed.replace(/sz=w\d+/i, `sz=w${size}`);
  }
  return trimmed;
}

function normalizePulseList(raw: unknown): PulseHighlightItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PulseHighlightItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const photoId = typeof obj.photoId === 'string' ? obj.photoId.trim() : '';
    const galleryId = typeof obj.galleryId === 'string' ? obj.galleryId.trim() : '';
    if (!photoId && !galleryId) continue;
    items.push({
      photoId,
      photoTitle:
        typeof obj.photoTitle === 'string' && obj.photoTitle.trim()
          ? obj.photoTitle.trim()
          : 'Fotografía',
      galleryId,
      galleryTitle:
        typeof obj.galleryTitle === 'string' && obj.galleryTitle.trim()
          ? obj.galleryTitle.trim()
          : 'Colección',
      thumbnailUrl: toEmailImageUrl(obj.thumbnailUrl, 600),
      timestamp: typeof obj.timestamp === 'string' ? obj.timestamp.trim() : '',
    });
  }
  return items;
}

async function readJsonBody(req: any): Promise<Record<string, any>> {
  if (req?.body && typeof req.body === 'object') {
    return req.body as Record<string, any>;
  }
  if (typeof req?.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function verifySuperAdminFirebaseToken(idToken: string): Promise<boolean> {
  if (!idToken) return false;
  const firebaseConfig = loadFirebaseConfig();
  const apiKey = (process.env.FIREBASE_API_KEY || firebaseConfig.apiKey || '').trim();
  if (!apiKey) return false;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user?.email || user.emailVerified !== true) return false;
    return user.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
  } catch {
    return false;
  }
}

function formatSmtpDiagnostic(err: any): string {
  const raw = err?.message ? String(err.message) : 'Error desconocido de SMTP';
  const code = String(err?.code || err?.responseCode || '');
  if (raw.includes('535') || raw.toLowerCase().includes('username and password not accepted') || code === 'EAUTH') {
    return `Autenticación SMTP rechazada (${raw.slice(0, 140)}). Si usas Gmail, verifica que SMTP_PASS sea una "Contraseña de aplicación" de 16 letras (no tu contraseña normal de Google).`;
  }
  return raw.slice(0, 220);
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(doc: any): { docId: string; data: Record<string, any> } {
  const name = String(doc?.name || '');
  const parts = name.split('/');
  const docId = parts[parts.length - 1] || '';
  const fields = doc?.fields || {};
  const data: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = decodeFirestoreValue(v);
  }
  return { docId, data };
}

async function fetchFirestoreCollection(
  collectionName: string
): Promise<Array<{ docId: string; data: Record<string, any> }>> {
  const firebaseConfig = loadFirebaseConfig();
  const projectId = (process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId || '').trim();
  const databaseId = (
    process.env.FIREBASE_DATABASE_ID ||
    firebaseConfig.firestoreDatabaseId ||
    '(default)'
  ).trim();
  const apiKey = (process.env.FIREBASE_API_KEY || firebaseConfig.apiKey || '').trim();

  if (!projectId) {
    throw new Error('Firebase projectId no disponible.');
  }

  const results: Array<{ docId: string; data: Record<string, any> }> = [];
  const keyParam = apiKey ? `?key=${encodeURIComponent(apiKey)}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery${keyParam}`;

  let lastDocName = '';
  const pageSize = 300;

  for (let page = 0; page < 20; page++) {
    const structuredQuery: Record<string, any> = {
      from: [{ collectionId: collectionName }],
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: pageSize,
    };

    if (lastDocName) {
      structuredQuery.startAt = {
        values: [{ referenceValue: lastDocName }],
        before: false,
      };
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ structuredQuery }),
    });

    if (!res.ok) {
      if (res.status === 404) break;
      const body = await res.text().catch(() => '');
      throw new Error(`Firestore REST error (${collectionName}): ${res.status} ${body}`);
    }

    const rows = (await res.json()) as Array<{ document?: any }>;
    const pageDocs = Array.isArray(rows) ? rows.filter((entry) => Boolean(entry?.document)) : [];

    for (const entry of pageDocs) {
      results.push(decodeFirestoreDoc(entry.document));
    }

    if (pageDocs.length < pageSize) break;
    lastDocName = String(pageDocs[pageDocs.length - 1]?.document?.name || '');
    if (!lastDocName) break;
  }

  return results;
}

interface StudioDatasetSnapshot {
  studiosMap: Map<string, PhotographerRecord>;
  galleriesByTenant: Map<string, GalleryRecord[]>;
  siteConfigByTenant: Map<string, SiteConfigRecord>;
  activityByTenant: Map<string, StudioActivityRecord>;
}

async function fetchStudioDatasetSnapshot(): Promise<StudioDatasetSnapshot> {
  const [photographerDocs, galleryDocs, siteConfigDocs, activityDocs] = await Promise.all([
    fetchFirestoreCollection('photographers'),
    fetchFirestoreCollection('galleries'),
    fetchFirestoreCollection('siteConfig'),
    fetchFirestoreCollection('studioActivity'),
  ]);

  const studiosMap = new Map<string, PhotographerRecord>();
  for (const item of photographerDocs) {
    const p = item.data;
    const id = String(p.id || item.docId || '').trim();
    if (!id || !p.slug) continue;
    studiosMap.set(id, {
      id,
      slug: String(p.slug),
      name: String(p.name || 'Fotógrafo'),
      brandName: String(p.brandName || p.name || id),
      email: String(p.email || ''),
      reportEmail: typeof p.reportEmail === 'string' ? p.reportEmail : undefined,
      active: p.active !== false,
      isDefault: Boolean(p.isDefault),
      validFrom: typeof p.validFrom === 'string' ? p.validFrom : '',
      validUntil: typeof p.validUntil === 'string' ? p.validUntil : '',
    });
  }
  if (!studiosMap.has(DEFAULT_TENANT_ID)) {
    studiosMap.set(DEFAULT_TENANT_ID, FALLBACK_PRIMARY_STUDIO);
  }

  const galleriesByTenant = new Map<string, GalleryRecord[]>();
  for (const item of galleryDocs) {
    const g = item.data;
    const tenantId = String(g.photographerId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
    const rawPhotos = Array.isArray(g.photos) ? g.photos : [];
    const previewPhotos: GalleryPreviewPhoto[] = [];
    for (const p of rawPhotos) {
      if (previewPhotos.length >= 6) break;
      if (!p || typeof p !== 'object') continue;
      const thumb = toEmailImageUrl(p.thumbnailUrl || p.url, 520);
      if (!thumb) continue;
      previewPhotos.push({
        id: String(p.id || `photo-${previewPhotos.length + 1}`),
        title: typeof p.title === 'string' && p.title.trim() ? p.title.trim() : 'Fotografía',
        thumbnailUrl: thumb,
      });
    }

    const coverCandidate =
      toEmailImageUrl(g.coverPhotoUrl, 800) || previewPhotos[0]?.thumbnailUrl || '';

    const list = galleriesByTenant.get(tenantId) || [];
    list.push({
      id: String(g.id || item.docId),
      slug: typeof g.slug === 'string' && g.slug.trim() ? g.slug.trim() : String(g.id || item.docId),
      photographerId: tenantId,
      title: typeof g.title === 'string' ? g.title : 'Galería',
      category: typeof g.category === 'string' ? g.category : 'Portafolio',
      coverPhotoUrl: coverCandidate,
      isPrivate: Boolean(g.isPrivate),
      createdAt: typeof g.createdAt === 'string' ? g.createdAt : undefined,
      updatedAt: typeof g.updatedAt === 'string' ? g.updatedAt : undefined,
      viewsCount: typeof g.viewsCount === 'number' ? g.viewsCount : 0,
      photosCount: rawPhotos.length,
      previewPhotos,
    });
    galleriesByTenant.set(tenantId, list);
  }

  const siteConfigByTenant = new Map<string, SiteConfigRecord>();
  for (const item of siteConfigDocs) {
    const c = item.data;
    const docId = String(c.id || item.docId);
    if (docId === 'platform_pricing') continue;
    const tenantId =
      docId === 'main'
        ? DEFAULT_TENANT_ID
        : String(c.photographerId || docId).trim() || DEFAULT_TENANT_ID;
    const generalObj = c.general && typeof c.general === 'object' ? c.general : {};
    const heroObj = c.hero && typeof c.hero === 'object' ? c.hero : {};
    const bioObj = c.biography && typeof c.biography === 'object' ? c.biography : {};

    siteConfigByTenant.set(tenantId, {
      id: docId,
      photographerId: tenantId,
      updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : undefined,
      brandName: typeof generalObj.brandName === 'string' ? generalObj.brandName : undefined,
      tagline: typeof generalObj.brandTagline === 'string' ? generalObj.brandTagline : undefined,
      logoUrl: toEmailImageUrl(generalObj.logoIconUrl, 240),
      heroImageUrl:
        toEmailImageUrl(heroObj.backgroundImage, 1100) ||
        toEmailImageUrl(bioObj.portraitUrl, 900),
    });
  }

  const activityByTenant = new Map<string, StudioActivityRecord>();
  for (const item of activityDocs) {
    const a = item.data;
    const tenantId = String(a.photographerId || item.docId).trim();
    if (!tenantId) continue;
    activityByTenant.set(tenantId, {
      photographerId: tenantId,
      inquiriesCount: Number(a.inquiriesCount || 0),
      downloadsCount: Number(a.downloadsCount || 0),
      favoritesCount: Number(a.favoritesCount || 0),
      lastInquiryAt: typeof a.lastInquiryAt === 'string' ? a.lastInquiryAt : undefined,
      lastDownloadAt: typeof a.lastDownloadAt === 'string' ? a.lastDownloadAt : undefined,
      lastFavoriteAt: typeof a.lastFavoriteAt === 'string' ? a.lastFavoriteAt : undefined,
      updatedAt: typeof a.updatedAt === 'string' ? a.updatedAt : undefined,
      recentFavorites: normalizePulseList(a.recentFavorites),
      recentDownloads: normalizePulseList(a.recentDownloads),
    });
  }

  return {
    studiosMap,
    galleriesByTenant,
    siteConfigByTenant,
    activityByTenant,
  };
}

function formatMxDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatMxShortTimestamp(iso?: string): string {
  const ms = parseMs(iso);
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: TIMEZONE,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function getMexicoTimeParts(date: Date = new Date()): {
  mxDate: string;
  yesterdayMxDate: string;
  mxHour: number;
  mxMinute: number;
  readableDate: string;
} {
  const mxDate = formatMxDate(date);
  const yesterdayMxDate = formatMxDate(new Date(date.getTime() - 24 * 60 * 60 * 1000));

  const timeParts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date);

  const rawHour = Number(timeParts.find((p) => p.type === 'hour')?.value ?? '0');
  const mxHour = rawHour === 24 ? 0 : rawHour;
  const mxMinute = Number(timeParts.find((p) => p.type === 'minute')?.value ?? '0');

  const readableDate = new Intl.DateTimeFormat('es-MX', {
    timeZone: TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);

  return { mxDate, yesterdayMxDate, mxHour, mxMinute, readableDate };
}

function resolveSlotFromTime(
  hour: number,
  minute: number,
  requestedSlot?: string
): DigestSlot | null {
  // Rest hours strictly honored: 22:00 - 08:54 America/Mexico_City (allows 5-min cron jitter at 08:55+)
  if (hour >= 22 || hour < 8 || (hour === 8 && minute < 55)) return null;
  if (hour === 8 && minute >= 55) return 'morning';
  if (hour === 13 && minute >= 55 && requestedSlot === 'afternoon') return 'afternoon';
  if (hour === 19 && minute >= 55 && requestedSlot === 'evening') return 'evening';
  if (hour < 14) return 'morning';
  if (hour < 19) return 'afternoon';
  return 'evening';
}

function resolveWindowStartMs(
  slot: DigestSlot,
  mxDate: string,
  yesterdayMxDate: string,
  nowMs: number
): number {
  let parsed = 0;
  if (slot === 'morning') {
    parsed = Date.parse(`${yesterdayMxDate}T20:00:00-06:00`);
  } else if (slot === 'afternoon') {
    parsed = Date.parse(`${mxDate}T09:00:00-06:00`);
  } else {
    parsed = Date.parse(`${mxDate}T14:00:00-06:00`);
  }
  return Number.isFinite(parsed) && parsed > 0 ? parsed : nowMs - 12 * 60 * 60 * 1000;
}

function getSlotLabel(slot: DigestSlot): { title: string; badge: string } {
  if (slot === 'morning') {
    return { title: 'Pulso de la Mañana', badge: 'EDICIÓN MATUTINA · 09:00 H' };
  }
  if (slot === 'afternoon') {
    return { title: 'Pulso de la Tarde', badge: 'EDICIÓN VESPERTINA · 14:00 H' };
  }
  return { title: 'Pulso Nocturno', badge: 'EDICIÓN NOCTURNA · 20:00 H' };
}

function isStudioCurrentlyValid(studio: PhotographerRecord, mxDate: string): boolean {
  if (studio.active === false) return false;
  const validFrom = (studio.validFrom || '').trim();
  if (validFrom && mxDate < validFrom) return false;
  const validUntil = (studio.validUntil || '').trim();
  if (validUntil && mxDate > validUntil) return false;
  return true;
}

function parseMs(iso?: string | null): number {
  if (!iso || typeof iso !== 'string') return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function renderThumbnailBox(params: {
  imageUrl?: string;
  alt: string;
  heightPx: number;
  accentHex?: string;
  fallbackLabel?: string;
}): string {
  const safeImg = toEmailImageUrl(params.imageUrl, 600);
  if (safeImg) {
    return `<img src="${escapeHtml(safeImg)}" alt="${escapeHtml(
      params.alt
    )}" width="260" style="display:block;width:100%;height:${
      params.heightPx
    }px;object-fit:cover;border:0;outline:none;text-decoration:none;background-color:#181a20;" />`;
  }
  const accent = params.accentHex || '#f59e0b';
  const label = params.fallbackLabel || 'PORTAFOLIO';
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="height:${params.heightPx}px;background:linear-gradient(135deg,#181b22 0%,#101216 100%);">
    <tr>
      <td align="center" valign="middle" style="padding:12px;font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:${accent};font-weight:700;">
        ${escapeHtml(label)}
      </td>
    </tr>
  </table>`;
}

function renderFavoriteECard(params: {
  item: PulseHighlightItem;
  galleryUrl: string;
  badgeText: string;
}): string {
  const timeTag = formatMxShortTimestamp(params.item.timestamp);
  return `<td width="50%" valign="top" style="padding:0 5px 12px 5px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid #262932;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:0;line-height:0;">
          <a href="${escapeHtml(params.galleryUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;">
            ${renderThumbnailBox({
              imageUrl: params.item.thumbnailUrl,
              alt: params.item.photoTitle,
              heightPx: 148,
              accentHex: '#fb7185',
              fallbackLabel: '♥ FAVORITA',
            })}
          </a>
        </td>
      </tr>
      <tr>
        <td style="padding:11px 12px 12px 12px;">
          <div style="font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:#fb7185;font-weight:700;margin-bottom:4px;">
            ${escapeHtml(params.badgeText)}
          </div>
          <a href="${escapeHtml(params.galleryUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;font-size:13px;line-height:1.3;font-weight:700;color:#ffffff;text-decoration:none;margin-bottom:3px;">
            ${escapeHtml(params.item.photoTitle.slice(0, 42))}
          </a>
          <div style="font-size:11px;color:#a1a1aa;line-height:1.35;">
            ${escapeHtml(params.item.galleryTitle.slice(0, 36))}${timeTag ? ` · <span style="color:#71717a;">${escapeHtml(timeTag)}</span>` : ''}
          </div>
        </td>
      </tr>
    </table>
  </td>`;
}

function renderGalleryShowcaseECard(params: {
  gallery: GalleryRecord;
  studioUrl: string;
  tagLabel: string;
  tagColor: string;
}): string {
  const g = params.gallery;
  const galleryLink = `${params.studioUrl}?galeria=${encodeURIComponent(g.slug || g.id)}`;
  const stripPhotos = g.previewPhotos.slice(0, 3);
  const coverUrl = toEmailImageUrl(g.coverPhotoUrl || stripPhotos[0]?.thumbnailUrl, 720);

  const filmstripHtml =
    stripPhotos.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;">
          <tr>
            ${stripPhotos
              .map(
                (p, idx) => `<td width="33.33%" style="padding:${
                  idx === 0 ? '0 4px 0 0' : idx === 1 ? '0 2px' : '0 0 0 4px'
                };">
                  <a href="${escapeHtml(galleryLink)}" target="_blank" rel="noopener noreferrer" style="display:block;border-radius:8px;overflow:hidden;border:1px solid #2a2d37;text-decoration:none;">
                    <img src="${escapeHtml(p.thumbnailUrl)}" alt="${escapeHtml(
                      p.title
                    )}" width="160" style="display:block;width:100%;height:68px;object-fit:cover;border:0;" />
                  </a>
                </td>`
              )
              .join('')}
          </tr>
        </table>`
      : '';

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid #262932;border-radius:14px;overflow:hidden;margin-bottom:12px;">
    ${
      coverUrl
        ? `<tr>
            <td style="padding:0;line-height:0;">
              <a href="${escapeHtml(galleryLink)}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;">
                <img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(
                  g.title || 'Galería'
                )}" width="540" style="display:block;width:100%;height:150px;object-fit:cover;border:0;" />
              </a>
            </td>
          </tr>`
        : ''
    }
    <tr>
      <td style="padding:14px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td valign="middle">
              <span style="display:inline-block;padding:3px 8px;border-radius:4px;background-color:#1e2028;border:1px solid #2e323d;font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:${
                params.tagColor
              };font-weight:700;">
                ${escapeHtml(params.tagLabel)}
              </span>
              <span style="display:inline-block;margin-left:6px;font-size:11px;color:#71717a;">
                ${g.isPrivate ? '🔒 Privada con PIN' : '🌐 Portafolio Público'}
              </span>
            </td>
            <td align="right" valign="middle" style="font-size:11px;color:#a1a1aa;">
              ${g.photosCount} fotos · ${Number(g.viewsCount || 0)} vistas
            </td>
          </tr>
        </table>
        <a href="${escapeHtml(galleryLink)}" target="_blank" rel="noopener noreferrer" style="display:block;margin:8px 0 4px;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.25;font-weight:700;color:#ffffff;text-decoration:none;">
          ${escapeHtml(g.title || 'Colección sin título')}
        </a>
        <div style="font-size:12px;color:#9ca3af;">
          Categoría: <strong style="color:#e4e4e7;">${escapeHtml(g.category || 'Portafolio')}</strong>
        </div>
        ${filmstripHtml}
      </td>
    </tr>
  </table>`;
}

function buildNewsletterHtml(params: {
  brandName: string;
  studioSlug: string;
  studioLogoUrl?: string;
  heroBannerUrl?: string;
  tagline?: string;
  slotTitle: string;
  slotBadge: string;
  readableDate: string;
  windowStartMs: number;
  hasNewInquiries: boolean;
  hasNewDownloads: boolean;
  hasNewFavorites: boolean;
  hasPlatformLeads: boolean;
  totalInquiries: number;
  totalDownloads: number;
  totalFavorites: number;
  totalViews: number;
  recentFavorites: PulseHighlightItem[];
  recentDownloads: PulseHighlightItem[];
  allGalleries: GalleryRecord[];
  newGalleries: GalleryRecord[];
  updatedGalleries: GalleryRecord[];
  siteUpdated: boolean;
  isPreview?: boolean;
  diagnosticFooter?: string;
}): string {
  const studioUrl = `${PLATFORM_BASE_URL}/${encodeURIComponent(params.studioSlug)}`;
  const safeLogoUrl = toEmailImageUrl(params.studioLogoUrl, 240);

  const galleryById = new Map<string, GalleryRecord>();
  const gallerySlugById = new Map<string, string>();
  for (const g of params.allGalleries) {
    galleryById.set(g.id, g);
    gallerySlugById.set(g.id, g.slug || g.id);
  }

  // Exact activity in this digest window (strictly no unrelated collections)
  const windowFavorites = params.recentFavorites.filter(
    (item) => parseMs(item.timestamp) > params.windowStartMs
  );
  const windowDownloads = params.recentDownloads.filter(
    (item) => parseMs(item.timestamp) > params.windowStartMs
  );

  const activeFavoriteCards: PulseHighlightItem[] = (
    params.isPreview
      ? windowFavorites.length > 0
        ? windowFavorites
        : params.recentFavorites
      : windowFavorites
  ).slice(0, 6);

  const downloadCards: PulseHighlightItem[] = (
    params.isPreview
      ? windowDownloads.length > 0
        ? windowDownloads
        : params.recentDownloads
      : windowDownloads
  ).slice(0, 4);

  // Pick banner ONLY from studio hero branding or a gallery with actual activity in this window
  const firstActiveGallery =
    params.newGalleries[0] ||
    params.updatedGalleries[0] ||
    (activeFavoriteCards[0]?.galleryId ? galleryById.get(activeFavoriteCards[0].galleryId) : undefined) ||
    (downloadCards[0]?.galleryId ? galleryById.get(downloadCards[0].galleryId) : undefined);

  const bannerImageUrl =
    toEmailImageUrl(params.heroBannerUrl, 1000) ||
    toEmailImageUrl(firstActiveGallery?.coverPhotoUrl, 1000);

  // Render 2-column Favorites E-Card rows strictly for favorited photos
  let favoritesSectionHtml = '';
  if (activeFavoriteCards.length > 0) {
    const rows: string[] = [];
    for (let i = 0; i < activeFavoriteCards.length; i += 2) {
      const first = activeFavoriteCards[i];
      const second = activeFavoriteCards[i + 1];
      const firstSlug = gallerySlugById.get(first.galleryId) || first.galleryId;
      const firstHref = firstSlug
        ? `${studioUrl}?galeria=${encodeURIComponent(firstSlug)}`
        : studioUrl;
      const firstCardHtml = renderFavoriteECard({
        item: first,
        galleryUrl: firstHref,
        badgeText: '♥ FAVORITA DEL CLIENTE',
      });

      let secondCardHtml = '<td width="50%" valign="top" style="padding:0 5px 12px 5px;"></td>';
      if (second) {
        const secondSlug = gallerySlugById.get(second.galleryId) || second.galleryId;
        const secondHref = secondSlug
          ? `${studioUrl}?galeria=${encodeURIComponent(secondSlug)}`
          : studioUrl;
        secondCardHtml = renderFavoriteECard({
          item: second,
          galleryUrl: secondHref,
          badgeText: '♥ FAVORITA DEL CLIENTE',
        });
      }
      rows.push(`<tr>${firstCardHtml}${secondCardHtml}</tr>`);
    }

    favoritesSectionHtml = `
      <tr>
        <td style="padding:0 0 18px 0;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:10px;">
            <tr>
              <td>
                <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#fb7185;font-weight:700;">
                  ♥ Favoritas Recientes de tus Clientes
                </div>
                <div style="font-size:12px;color:#a1a1aa;margin-top:2px;">
                  Únicamente las fotografías y colecciones con actividad nueva en este bloque:
                </div>
              </td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 -5px;">
            ${rows.join('')}
          </table>
        </td>
      </tr>`;
  } else if (params.hasNewFavorites || params.isPreview) {
    favoritesSectionHtml = `
      <tr>
        <td style="padding:0 0 18px 0;">
          <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#fb7185;font-weight:700;margin-bottom:8px;">
            ♥ Favoritas Recientes de tus Clientes
          </div>
          <div style="padding:14px 16px;background-color:#15171c;border:1px solid #262932;border-radius:12px;font-size:13px;color:#d4d4d8;line-height:1.5;">
            ${
              params.hasNewFavorites
                ? `Tus clientes agregaron nuevas fotografías a sus favoritos (acumulado: <strong style="color:#ffffff;">${params.totalFavorites}</strong>). Las próximas selecciones mostrarán aquí su miniatura exacta.`
                : `Vista previa limpia: cuando un cliente marque ♥ Favorita en alguna fotografía, aquí aparecerá únicamente su miniatura E-Card (nunca se incluirán colecciones sin actividad).`
            }
          </div>
        </td>
      </tr>`;
  }

  let downloadsSectionHtml = '';
  if (downloadCards.length > 0 || params.hasNewDownloads) {
    const cardsMarkup =
      downloadCards.length > 0
        ? downloadCards
            .map((d) => {
              const gSlug = gallerySlugById.get(d.galleryId) || d.galleryId;
              const dHref = gSlug ? `${studioUrl}?galeria=${encodeURIComponent(gSlug)}` : studioUrl;
              const thumb = toEmailImageUrl(d.thumbnailUrl, 320);
              const dTime = formatMxShortTimestamp(d.timestamp);
              return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid #262932;border-radius:12px;margin-bottom:8px;">
                <tr>
                  <td width="72" valign="middle" style="padding:8px;">
                    <a href="${escapeHtml(dHref)}" target="_blank" rel="noopener noreferrer" style="display:block;border-radius:8px;overflow:hidden;border:1px solid #2a2d37;text-decoration:none;">
                      ${
                        thumb
                          ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(
                              d.photoTitle
                            )}" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:cover;border:0;" />`
                          : `<table role="presentation" width="64" height="64" cellspacing="0" cellpadding="0" style="background:#1c212b;"><tr><td align="center" valign="middle" style="font-size:18px;color:#38bdf8;">⬇</td></tr></table>`
                      }
                    </a>
                  </td>
                  <td valign="middle" style="padding:8px 14px 8px 4px;">
                    <div style="font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:#38bdf8;font-weight:700;margin-bottom:2px;">
                      ⬇ DESCARGA ENTREGADA
                    </div>
                    <a href="${escapeHtml(dHref)}" target="_blank" rel="noopener noreferrer" style="display:block;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;">
                      ${escapeHtml(d.photoTitle)}
                    </a>
                    <div style="font-size:11px;color:#a1a1aa;margin-top:2px;">
                      ${escapeHtml(d.galleryTitle)}${dTime ? ` · ${escapeHtml(dTime)}` : ''}
                    </div>
                  </td>
                </tr>
              </table>`;
            })
            .join('')
        : `<div style="padding:14px 16px;background-color:#15171c;border:1px solid #262932;border-radius:12px;font-size:13px;color:#d4d4d8;line-height:1.5;">
            Se registraron descargas recientes de tus clientes (total acumulado: <strong style="color:#ffffff;">${params.totalDownloads}</strong>). Tus entregas siguen generando valor.
          </div>`;

    downloadsSectionHtml = `
      <tr>
        <td style="padding:0 0 18px 0;">
          <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#38bdf8;font-weight:700;margin-bottom:8px;">
            ⬇ Entregas y Descargas Recientes
          </div>
          ${cardsMarkup}
        </td>
      </tr>`;
  }

  // Galleries Showcase E-Cards: strictly collections created or updated in this digest window
  const showcaseGalleries: Array<{ gallery: GalleryRecord; label: string; color: string }> = [];
  for (const g of params.newGalleries.slice(0, 4)) {
    showcaseGalleries.push({ gallery: g, label: '✨ NUEVA COLECCIÓN', color: '#34d399' });
  }
  for (const g of params.updatedGalleries.slice(0, 4)) {
    showcaseGalleries.push({ gallery: g, label: '✦ GALERÍA ACTUALIZADA', color: '#fbbf24' });
  }

  const galleriesSectionHtml =
    showcaseGalleries.length > 0
      ? `<tr>
          <td style="padding:0 0 18px 0;">
            <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#34d399;font-weight:700;margin-bottom:8px;">
              ✦ Colecciones con Actividad Reciente
            </div>
            ${showcaseGalleries
              .map((entry) =>
                renderGalleryShowcaseECard({
                  gallery: entry.gallery,
                  studioUrl,
                  tagLabel: entry.label,
                  tagColor: entry.color,
                })
              )
              .join('')}
          </td>
        </tr>`
      : '';

  // Inquiries & Platform Leads
  const alertsMarkup: string[] = [];
  if (params.hasNewInquiries) {
    alertsMarkup.push(`
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(135deg,#201a10 0%,#15171c 100%);border:1px solid #523b16;border-radius:12px;margin-bottom:10px;">
        <tr>
          <td style="padding:14px 16px;">
            <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#fbbf24;font-weight:700;margin-bottom:4px;">
              ✉ Nueva Solicitud de Cliente
            </div>
            <div style="font-size:13px;color:#f4f4f5;line-height:1.5;">
              Llegó una nueva cotización o mensaje de contacto desde tu portafolio (acumulado: <strong>${params.totalInquiries}</strong>). Responde rápido desde tu Panel Admin para cerrar la fecha.
            </div>
          </td>
        </tr>
      </table>`);
  }
  if (params.hasPlatformLeads) {
    alertsMarkup.push(`
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(135deg,#201a10 0%,#15171c 100%);border:1px solid #523b16;border-radius:12px;margin-bottom:10px;">
        <tr>
          <td style="padding:14px 16px;">
            <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#fbbf24;font-weight:700;margin-bottom:4px;">
              ★ Nuevo Prospecto para StudioPhoto
            </div>
            <div style="font-size:13px;color:#f4f4f5;line-height:1.5;">
              Un fotógrafo solicitó cotización o activación desde la portada principal de StudioPhoto.
            </div>
          </td>
        </tr>
      </table>`);
  }
  if (params.siteUpdated) {
    alertsMarkup.push(`
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid #262932;border-radius:12px;margin-bottom:10px;">
        <tr>
          <td style="padding:13px 16px;">
            <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#e4e4e7;font-weight:700;margin-bottom:3px;">
              ⚙ Portafolio y Estética Actualizados
            </div>
            <div style="font-size:12px;color:#a1a1aa;line-height:1.45;">
              Se publicaron cambios recientes en el diseño, textos o portada de <strong style="color:#e4e4e7;">${escapeHtml(
                params.brandName
              )}</strong>.
            </div>
          </td>
        </tr>
      </table>`);
  }

  const alertsSectionHtml =
    alertsMarkup.length > 0
      ? `<tr><td style="padding:0 0 10px 0;">${alertsMarkup.join('')}</td></tr>`
      : '';

  const favBlockDisplay = params.isPreview
    ? String(params.totalFavorites)
    : windowFavorites.length > 0
    ? `+${windowFavorites.length}`
    : params.hasNewFavorites
    ? 'Nuevo'
    : '0';
  const dlBlockDisplay = params.isPreview
    ? String(params.totalDownloads)
    : windowDownloads.length > 0
    ? `+${windowDownloads.length}${windowDownloads.length >= 6 ? '+' : ''}`
    : params.hasNewDownloads
    ? 'Nuevo'
    : '0';
  const inqBlockDisplay = params.isPreview
    ? String(params.totalInquiries)
    : params.hasNewInquiries
    ? 'Nuevo'
    : '0';

  const favIsActive = params.isPreview
    ? params.totalFavorites > 0
    : windowFavorites.length > 0 || params.hasNewFavorites;
  const dlIsActive = params.isPreview
    ? params.totalDownloads > 0
    : windowDownloads.length > 0 || params.hasNewDownloads;
  const inqIsActive = params.isPreview
    ? params.totalInquiries > 0
    : params.hasNewInquiries;

  const preheaderText = params.isPreview
    ? `${params.brandName} · Vista previa: ${params.totalFavorites} favoritas históricas, ${params.totalDownloads} descargas y ${params.totalViews} vistas.`
    : `${params.brandName} · En este bloque: ${windowDownloads.length} descargas y ${windowFavorites.length} favoritas (acumulado: ${params.totalDownloads} descargas, ${params.totalFavorites} favoritas).`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(params.slotTitle)} · ${escapeHtml(params.brandName)}</title>
</head>
<body style="margin:0;padding:0;background-color:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;color:#09090b;">
    ${escapeHtml(preheaderText)}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090b;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#0f1013;border:1px solid #27272a;border-radius:18px;overflow:hidden;">
          <!-- Gold Editorial Hairline -->
          <tr>
            <td style="height:3px;background:linear-gradient(90deg,#d97706 0%,#fbbf24 50%,#f59e0b 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Magazine Header -->
          <tr>
            <td style="padding:24px 24px 18px 24px;background:linear-gradient(180deg,#14161c 0%,#0f1013 100%);border-bottom:1px solid #1f2128;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="middle">
                    ${
                      safeLogoUrl
                        ? `<img src="${escapeHtml(safeLogoUrl)}" alt="${escapeHtml(
                            params.brandName
                          )}" width="36" height="36" style="display:inline-block;vertical-align:middle;width:36px;height:36px;border-radius:8px;object-fit:cover;border:1px solid #2d313d;margin-right:10px;" />`
                        : ''
                    }
                    <span style="display:inline-block;vertical-align:middle;font-size:13px;font-weight:700;letter-spacing:0.06em;color:#ffffff;text-transform:uppercase;">
                      ${escapeHtml(params.brandName)}
                    </span>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:4px 9px;border-radius:5px;background-color:#1e1910;border:1px solid #4a3714;font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:#fbbf24;font-weight:700;">
                      ${escapeHtml(params.slotBadge)}
                    </span>
                  </td>
                </tr>
              </table>

              <h1 style="margin:16px 0 6px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.2;font-weight:700;color:#ffffff;">
                ${escapeHtml(params.slotTitle)}
              </h1>
              <p style="margin:0;font-size:13px;color:#a1a1aa;line-height:1.45;text-transform:capitalize;">
                ${escapeHtml(params.readableDate)} · <span style="text-transform:none;color:#d4d4d8;">${escapeHtml(
                  params.tagline || 'Tu portafolio sigue cautivando miradas y generando momentos inolvidables.'
                )}</span>
              </p>
            </td>
          </tr>

          ${
            bannerImageUrl
              ? `<tr>
                  <td style="padding:18px 24px 0 24px;">
                    <a href="${escapeHtml(studioUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;border-radius:14px;overflow:hidden;border:1px solid #272932;text-decoration:none;">
                      <img src="${escapeHtml(bannerImageUrl)}" alt="${escapeHtml(
                        params.brandName
                      )}" width="552" style="display:block;width:100%;height:185px;object-fit:cover;border:0;" />
                    </a>
                  </td>
                </tr>`
              : ''
          }

          <!-- 4 KPI E-Tiles -->
          <tr>
            <td style="padding:18px 24px 14px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="25%" valign="top" style="padding-right:5px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid ${
                      favIsActive ? '#6e2334' : '#262932'
                    };border-radius:10px;">
                      <tr>
                        <td style="padding:10px 6px;text-align:center;">
                          <div style="font-size:18px;font-weight:800;color:${
                            favIsActive ? '#fb7185' : '#71717a'
                          };line-height:1.1;">${favBlockDisplay}</div>
                          <div style="font-size:9px;letter-spacing:0.08em;text-transform:uppercase;color:#a1a1aa;margin-top:4px;">${
                            params.isPreview ? 'Favoritas' : 'Favs bloque'
                          }</div>
                          <div style="font-size:9px;color:#71717a;margin-top:2px;">Total: ${params.totalFavorites}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td width="25%" valign="top" style="padding:0 3px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid ${
                      dlIsActive ? '#1b4d69' : '#262932'
                    };border-radius:10px;">
                      <tr>
                        <td style="padding:10px 6px;text-align:center;">
                          <div style="font-size:18px;font-weight:800;color:${
                            dlIsActive ? '#38bdf8' : '#71717a'
                          };line-height:1.1;">${dlBlockDisplay}</div>
                          <div style="font-size:9px;letter-spacing:0.08em;text-transform:uppercase;color:#a1a1aa;margin-top:4px;">${
                            params.isPreview ? 'Descargas' : 'Desc. bloque'
                          }</div>
                          <div style="font-size:9px;color:#71717a;margin-top:2px;">Total: ${params.totalDownloads}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td width="25%" valign="top" style="padding:0 3px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid #262932;border-radius:10px;">
                      <tr>
                        <td style="padding:10px 6px;text-align:center;">
                          <div style="font-size:18px;font-weight:800;color:#34d399;line-height:1.1;">${params.totalViews}</div>
                          <div style="font-size:9px;letter-spacing:0.08em;text-transform:uppercase;color:#a1a1aa;margin-top:4px;">Vistas</div>
                          <div style="font-size:9px;color:#71717a;margin-top:2px;">Acumulado</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td width="25%" valign="top" style="padding-left:5px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#15171c;border:1px solid ${
                      inqIsActive ? '#5e4315' : '#262932'
                    };border-radius:10px;">
                      <tr>
                        <td style="padding:10px 6px;text-align:center;">
                          <div style="font-size:18px;font-weight:800;color:${
                            inqIsActive ? '#fbbf24' : '#71717a'
                          };line-height:1.1;">${inqBlockDisplay}</div>
                          <div style="font-size:9px;letter-spacing:0.08em;text-transform:uppercase;color:#a1a1aa;margin-top:4px;">${
                            params.isPreview ? 'Contactos' : 'Cont. bloque'
                          }</div>
                          <div style="font-size:9px;color:#71717a;margin-top:2px;">Total: ${params.totalInquiries}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Editorial E-Cards -->
          <tr>
            <td style="padding:4px 24px 22px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${alertsSectionHtml}
                ${favoritesSectionHtml}
                ${downloadsSectionHtml}
                ${galleriesSectionHtml}
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:8px;">
                <tr>
                  <td align="center" style="padding-top:6px;">
                    <a href="${escapeHtml(studioUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;background:linear-gradient(135deg,#f59e0b 0%,#fbbf24 100%);color:#09090b;font-size:13px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;text-decoration:none;border-radius:10px;">
                      Abrir Portafolio y Panel del Estudio
                    </a>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top:10px;">
                    <a href="${escapeHtml(PLATFORM_BASE_URL + '/manual')}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:#a1a1aa;text-decoration:underline;">
                      Ver Guía Rápida y Manual de Galerías
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Editorial Footer -->
          <tr>
            <td style="padding:16px 24px;background-color:#0b0c0f;border-top:1px solid #1f2128;font-size:11px;color:#71717a;line-height:1.55;text-align:center;">
              Boletín visual automático de <strong style="color:#a1a1aa;">StudioPhoto</strong> · Se envía únicamente cuando tu estudio registra actividad nueva (09:00, 14:00 y 20:00 h CDMX, respetando descanso nocturno).
              ${
                params.diagnosticFooter
                  ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #1a1c22;color:#52525b;">${escapeHtml(
                      params.diagnosticFooter
                    )}</div>`
                  : ''
              }
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Método no permitido' }));
    return;
  }

  const cronSecret = (process.env.CRON_SECRET || '').trim();
  const authHeader = String(req.headers?.authorization || '');
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const firebaseIdToken = String(req.headers?.['x-firebase-id-token'] || '').trim();

  const isCronAuthorized = Boolean(cronSecret && bearerToken && safeSecretEqual(cronSecret, bearerToken));
  const isSuperAdminAuthorized =
    !isCronAuthorized && firebaseIdToken ? await verifySuperAdminFirebaseToken(firebaseIdToken) : false;

  if (!isCronAuthorized && !isSuperAdminAuthorized) {
    if (!cronSecret && !firebaseIdToken) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'CRON_SECRET no está configurado en el servidor.' }));
      return;
    }
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'No autorizado' }));
    return;
  }

  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  const adminAction =
    isSuperAdminAuthorized && typeof body?.action === 'string' ? body.action.trim() : '';

  const smtpUser = (process.env.SMTP_USER || '').trim();
  const rawSmtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPass = smtpHost.toLowerCase().includes('gmail')
    ? rawSmtpPass.replace(/\s+/g, '')
    : rawSmtpPass;
  const smtpPort = Number(process.env.SMTP_PORT || '465') || 465;
  const smtpSecure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE.trim().toLowerCase() === 'true'
      : smtpPort === 465;
  const smtpFrom = (process.env.SMTP_FROM || `StudioPhoto <${smtpUser}>`).trim();

  if (!smtpUser || !smtpPass) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'SMTP_USER y SMTP_PASS no están configurados en las variables de entorno de Vercel.',
      })
    );
    return;
  }

  const now = new Date();
  const { mxDate, yesterdayMxDate, mxHour, mxMinute, readableDate } = getMexicoTimeParts(now);

  // Direct SMTP test triggered manually by verified Super Admin from Root Console -> sends live Visual E-Cards Preview
  if (isSuperAdminAuthorized && adminAction === 'test_smtp') {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    try {
      await transporter.verify();
      let snapshot: StudioDatasetSnapshot | null = null;
      try {
        snapshot = await fetchStudioDatasetSnapshot();
      } catch {
        snapshot = null;
      }

      const studio = snapshot?.studiosMap.get(DEFAULT_TENANT_ID) || FALLBACK_PRIMARY_STUDIO;
      const studioGalleries = snapshot?.galleriesByTenant.get(studio.id) || [];
      const studioSite = snapshot?.siteConfigByTenant.get(studio.id);
      const activity = snapshot?.activityByTenant.get(studio.id);
      const totalViews = studioGalleries.reduce((acc, g) => acc + Number(g.viewsCount || 0), 0);

      const previewHtml = buildNewsletterHtml({
        brandName: studioSite?.brandName || studio.brandName,
        studioSlug: studio.slug,
        studioLogoUrl: studioSite?.logoUrl,
        heroBannerUrl: studioSite?.heroImageUrl,
        tagline: studioSite?.tagline,
        slotTitle: 'Boletín Visual de Portafolio',
        slotBadge: 'VISTA PREVIA · E-CARDS',
        readableDate,
        windowStartMs: 0,
        hasNewInquiries: (activity?.inquiriesCount || 0) > 0,
        hasNewDownloads: (activity?.downloadsCount || 0) > 0,
        hasNewFavorites: (activity?.favoritesCount || 0) > 0,
        hasPlatformLeads: false,
        totalInquiries: activity?.inquiriesCount || 0,
        totalDownloads: activity?.downloadsCount || 0,
        totalFavorites: activity?.favoritesCount || 0,
        totalViews,
        recentFavorites: activity?.recentFavorites || [],
        recentDownloads: activity?.recentDownloads || [],
        allGalleries: studioGalleries,
        newGalleries: [],
        updatedGalleries: [],
        siteUpdated: false,
        isPreview: true,
        diagnosticFooter: `SMTP verificado: ${smtpHost}:${smtpPort} (${smtpUser}) · Hora México: ${mxDate} ${String(
          mxHour
        ).padStart(2, '0')}:${String(mxMinute).padStart(2, '0')} h · CRON_SECRET: ${
          cronSecret ? 'Configurado' : 'Pendiente'
        }`,
      });

      const testRecipient = SUPER_ADMIN_EMAIL;
      const info = await transporter.sendMail({
        from: smtpFrom,
        to: testRecipient,
        subject: `Vista Previa Boletín E-Cards · ${studio.brandName} · StudioPhoto`,
        html: previewHtml,
      });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          ok: true,
          mode: 'test_smtp',
          recipient: testRecipient,
          smtpHost,
          smtpPort,
          cronSecretConfigured: Boolean(cronSecret),
          messageId: info?.messageId,
          mxDate,
          mxHour,
          mxMinute,
        })
      );
      return;
    } catch (smtpErr: any) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: formatSmtpDiagnostic(smtpErr),
          smtpHost,
          smtpPort,
        })
      );
      return;
    }
  }

  const requestedSlot = typeof req.query?.slot === 'string' ? req.query.slot.trim() : undefined;
  const forceRunDigest = isSuperAdminAuthorized && adminAction === 'run_digest';
  let slot = resolveSlotFromTime(mxHour, mxMinute, requestedSlot);

  if (!slot && forceRunDigest) {
    slot = mxHour < 14 ? 'morning' : mxHour < 19 ? 'afternoon' : 'evening';
  }

  if (!slot) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        skipped: true,
        reason: 'rest_hours',
        mxDate,
        mxHour,
        mxMinute,
      })
    );
    return;
  }

  const windowStartMs = resolveWindowStartMs(slot, mxDate, yesterdayMxDate, now.getTime());

  try {
    const { studiosMap, galleriesByTenant, siteConfigByTenant, activityByTenant } =
      await fetchStudioDatasetSnapshot();

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const { title: slotTitle, badge: slotBadge } = getSlotLabel(slot);
    const results: Array<{
      studioId: string;
      status: string;
      reason?: string;
      messageId?: string;
    }> = [];

    for (const studio of studiosMap.values()) {
      if (!isStudioCurrentlyValid(studio, mxDate)) {
        results.push({ studioId: studio.id, status: 'skipped', reason: 'inactive_or_expired' });
        continue;
      }

      const recipientEmail = (studio.reportEmail || studio.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipientEmail)) {
        results.push({ studioId: studio.id, status: 'skipped', reason: 'invalid_email' });
        continue;
      }

      const slotCacheKey = `${studio.id}:${mxDate}:${slot}`;
      if (sentSlotCache.has(slotCacheKey)) {
        results.push({ studioId: studio.id, status: 'skipped', reason: 'slot_already_sent' });
        continue;
      }

      const activity = activityByTenant.get(studio.id);
      const platformActivity =
        studio.id === DEFAULT_TENANT_ID ? activityByTenant.get(PLATFORM_TENANT_ID) : undefined;
      const studioGalleries = galleriesByTenant.get(studio.id) || [];
      const studioSite = siteConfigByTenant.get(studio.id);

      const hasNewInquiries = parseMs(activity?.lastInquiryAt) > windowStartMs;
      const hasNewDownloads = parseMs(activity?.lastDownloadAt) > windowStartMs;
      const hasNewFavorites = parseMs(activity?.lastFavoriteAt) > windowStartMs;
      const hasPlatformLeads = parseMs(platformActivity?.lastInquiryAt) > windowStartMs;

      const newGalleries = studioGalleries.filter((g) => parseMs(g.createdAt) > windowStartMs);
      const newGalleryIds = new Set(newGalleries.map((g) => g.id));
      const updatedGalleries = studioGalleries.filter(
        (g) => !newGalleryIds.has(g.id) && parseMs(g.updatedAt) > windowStartMs
      );
      const siteUpdated = parseMs(studioSite?.updatedAt) > windowStartMs;

      const hasUpdates =
        hasNewInquiries ||
        hasNewDownloads ||
        hasNewFavorites ||
        hasPlatformLeads ||
        newGalleries.length > 0 ||
        updatedGalleries.length > 0 ||
        siteUpdated;

      if (!hasUpdates) {
        results.push({ studioId: studio.id, status: 'skipped', reason: 'no_updates' });
        continue;
      }

      const totalViews = studioGalleries.reduce((acc, g) => acc + Number(g.viewsCount || 0), 0);

      const html = buildNewsletterHtml({
        brandName: studioSite?.brandName || studio.brandName,
        studioSlug: studio.slug,
        studioLogoUrl: studioSite?.logoUrl,
        heroBannerUrl: studioSite?.heroImageUrl,
        tagline: studioSite?.tagline,
        slotTitle,
        slotBadge,
        readableDate,
        windowStartMs,
        hasNewInquiries,
        hasNewDownloads,
        hasNewFavorites,
        hasPlatformLeads,
        totalInquiries: activity?.inquiriesCount || 0,
        totalDownloads: activity?.downloadsCount || 0,
        totalFavorites: activity?.favoritesCount || 0,
        totalViews,
        recentFavorites: activity?.recentFavorites || [],
        recentDownloads: activity?.recentDownloads || [],
        allGalleries: studioGalleries,
        newGalleries,
        updatedGalleries,
        siteUpdated,
      });

      try {
        const info = await transporter.sendMail({
          from: smtpFrom,
          to: recipientEmail,
          subject: `${slotTitle} · ${studio.brandName} · StudioPhoto`,
          html,
        });
        sentSlotCache.add(slotCacheKey);
        results.push({
          studioId: studio.id,
          status: 'sent',
          messageId: info?.messageId,
        });
      } catch (mailErr: any) {
        results.push({
          studioId: studio.id,
          status: 'error',
          reason: formatSmtpDiagnostic(mailErr),
        });
      }
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        mxDate,
        mxHour,
        slot,
        processed: results.length,
        results,
      })
    );
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err?.message || 'Error interno en newsletter-digest' }));
  }
}
