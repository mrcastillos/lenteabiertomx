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

interface GalleryRecord {
  id: string;
  photographerId?: string;
  title?: string;
  createdAt?: string;
  updatedAt?: string;
  viewsCount?: number;
  photosCount: number;
}

interface SiteConfigRecord {
  id: string;
  photographerId?: string;
  updatedAt?: string;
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

function formatMxDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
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
  // Deterministic non-overlapping windows per daily slot in CST (UTC-6):
  // - morning (09:00): covers updates since yesterday 20:00 (includes rest-hour activity)
  // - afternoon (14:00): covers updates since today 09:00
  // - evening (20:00): covers updates since today 14:00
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
    return { title: 'Resumen de la mañana', badge: 'EDICIÓN MATUTINA · 09:00' };
  }
  if (slot === 'afternoon') {
    return { title: 'Resumen de la tarde', badge: 'EDICIÓN VESPERTINA · 14:00' };
  }
  return { title: 'Resumen nocturno', badge: 'EDICIÓN NOCTURNA · 20:00' };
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

function buildNewsletterHtml(params: {
  brandName: string;
  studioSlug: string;
  slotTitle: string;
  slotBadge: string;
  readableDate: string;
  hasNewInquiries: boolean;
  hasNewDownloads: boolean;
  hasNewFavorites: boolean;
  hasPlatformLeads: boolean;
  totalInquiries: number;
  totalDownloads: number;
  totalFavorites: number;
  newGalleries: GalleryRecord[];
  updatedGalleries: GalleryRecord[];
  siteUpdated: boolean;
}): string {
  const studioUrl = `${PLATFORM_BASE_URL}/${encodeURIComponent(params.studioSlug)}`;
  const itemsHtml: string[] = [];

  if (params.hasNewInquiries) {
    itemsHtml.push(`
      <tr>
        <td style="padding:14px 16px;background:#14161a;border:1px solid #262930;border-radius:12px;">
          <div style="font-size:13px;font-weight:700;color:#fbbf24;margin-bottom:4px;">Nuevas cotizaciones o mensajes de clientes</div>
          <div style="font-size:13px;color:#d4d4d8;line-height:1.5;">
            Tu espacio recibió nuevas solicitudes de contacto desde tu portafolio (total acumulado: <strong>${params.totalInquiries}</strong>). Revisa los datos del cliente en tu panel seguro.
          </div>
        </td>
      </tr>
      <tr><td style="height:10px;"></td></tr>
    `);
  }

  if (params.hasPlatformLeads) {
    itemsHtml.push(`
      <tr>
        <td style="padding:14px 16px;background:#14161a;border:1px solid #262930;border-radius:12px;">
          <div style="font-size:13px;font-weight:700;color:#fbbf24;margin-bottom:4px;">Nuevas solicitudes de fotógrafos para StudioPhoto</div>
          <div style="font-size:13px;color:#d4d4d8;line-height:1.5;">
            Llegaron nuevas solicitudes de contratación desde la página principal de StudioPhoto.
          </div>
        </td>
      </tr>
      <tr><td style="height:10px;"></td></tr>
    `);
  }

  if (params.hasNewDownloads) {
    itemsHtml.push(`
      <tr>
        <td style="padding:14px 16px;background:#14161a;border:1px solid #262930;border-radius:12px;">
          <div style="font-size:13px;font-weight:700;color:#38bdf8;margin-bottom:4px;">Actividad de descargas en tus galerías</div>
          <div style="font-size:13px;color:#d4d4d8;line-height:1.5;">
            Se registraron nuevas descargas de fotografías o ZIPs por parte de tus clientes (total acumulado: <strong>${params.totalDownloads}</strong>).
          </div>
        </td>
      </tr>
      <tr><td style="height:10px;"></td></tr>
    `);
  }

  if (params.hasNewFavorites) {
    itemsHtml.push(`
      <tr>
        <td style="padding:14px 16px;background:#14161a;border:1px solid #262930;border-radius:12px;">
          <div style="font-size:13px;font-weight:700;color:#fb7185;margin-bottom:4px;">Nuevas fotos marcadas como favoritas</div>
          <div style="font-size:13px;color:#d4d4d8;line-height:1.5;">
            Tus clientes agregaron nuevas fotografías a su selección de favoritos (total acumulado: <strong>${params.totalFavorites}</strong>).
          </div>
        </td>
      </tr>
      <tr><td style="height:10px;"></td></tr>
    `);
  }

  if (params.newGalleries.length > 0 || params.updatedGalleries.length > 0) {
    const galleryLines: string[] = [];
    for (const g of params.newGalleries.slice(0, 6)) {
      galleryLines.push(
        `<li style="margin:4px 0;"><strong>Nueva galería:</strong> ${escapeHtml(g.title || 'Sin título')} (${g.photosCount} fotos)</li>`
      );
    }
    for (const g of params.updatedGalleries.slice(0, 6)) {
      galleryLines.push(
        `<li style="margin:4px 0;"><strong>Actualizada:</strong> ${escapeHtml(g.title || 'Sin título')} (${g.photosCount} fotos · ${Number(g.viewsCount || 0)} vistas)</li>`
      );
    }

    itemsHtml.push(`
      <tr>
        <td style="padding:14px 16px;background:#14161a;border:1px solid #262930;border-radius:12px;">
          <div style="font-size:13px;font-weight:700;color:#34d399;margin-bottom:6px;">Movimiento en colecciones y entregas</div>
          <ul style="margin:0;padding-left:18px;font-size:13px;color:#d4d4d8;line-height:1.5;">
            ${galleryLines.join('')}
          </ul>
        </td>
      </tr>
      <tr><td style="height:10px;"></td></tr>
    `);
  }

  if (params.siteUpdated) {
    itemsHtml.push(`
      <tr>
        <td style="padding:14px 16px;background:#14161a;border:1px solid #262930;border-radius:12px;">
          <div style="font-size:13px;font-weight:700;color:#e4e4e7;margin-bottom:4px;">Cambios en la configuración del estudio</div>
          <div style="font-size:13px;color:#a1a1aa;line-height:1.5;">
            Se guardaron actualizaciones recientes en la presentación, diseño o textos de tu espacio fotográfico.
          </div>
        </td>
      </tr>
      <tr><td style="height:10px;"></td></tr>
    `);
  }

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background-color:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090b;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0f1013;border:1px solid #27272a;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:26px 26px 18px;border-bottom:1px solid #1f2025;background:linear-gradient(135deg,#131419 0%,#0f1013 100%);">
              <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#f59e0b;font-weight:700;margin-bottom:8px;">
                ${escapeHtml(params.slotBadge)}
              </div>
              <h1 style="margin:0 0 6px;font-size:22px;line-height:1.25;font-weight:700;color:#ffffff;">
                ${escapeHtml(params.slotTitle)} · ${escapeHtml(params.brandName)}
              </h1>
              <p style="margin:0;font-size:13px;color:#a1a1aa;text-transform:capitalize;">
                ${escapeHtml(params.readableDate)} · Boletín automático de tu espacio fotográfico
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${itemsHtml.join('')}
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px;">
                <tr>
                  <td align="left">
                    <a href="${escapeHtml(studioUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;background-color:#f59e0b;color:#09090b;font-size:13px;font-weight:700;text-decoration:none;border-radius:10px;">
                      Abrir mi espacio y panel seguro
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background-color:#0b0c0f;border-top:1px solid #1f2025;font-size:11px;color:#71717a;line-height:1.5;">
              Este boletín se envía automáticamente hasta 3 veces al día (mañana, tarde y noche, respetando horario de descanso de 22:00 a 09:00 h) únicamente cuando tu estudio registra actividad nueva.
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

  // Direct SMTP test triggered manually by verified Super Admin from Root Console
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
      const testRecipient = SUPER_ADMIN_EMAIL;
      const info = await transporter.sendMail({
        from: smtpFrom,
        to: testRecipient,
        subject: `Prueba SMTP Exitosa · StudioPhoto (${mxDate})`,
        html: `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:24px;background:#09090b;color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;"><div style="max-width:520px;margin:0 auto;background:#0f1013;border:1px solid #27272a;border-radius:16px;padding:24px;"><div style="font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#f59e0b;font-weight:700;margin-bottom:8px;">Diagnóstico SMTP · StudioPhoto</div><h2 style="margin:0 0 10px;color:#fff;font-size:20px;">Conexión de correo verificada</h2><p style="margin:0 0 12px;font-size:13px;color:#d4d4d8;line-height:1.5;">El servidor SMTP (<strong>${escapeHtml(smtpHost)}:${smtpPort}</strong>) con la cuenta <strong>${escapeHtml(smtpUser)}</strong> está funcionando correctamente en Vercel.</p><p style="margin:0;font-size:12px;color:#a1a1aa;">Hora México: ${mxDate} ${String(mxHour).padStart(2, '0')}:${String(mxMinute).padStart(2, '0')} h · CRON_SECRET configurado: ${cronSecret ? 'Sí' : 'No'}</p></div></body></html>`,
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
      const list = galleriesByTenant.get(tenantId) || [];
      list.push({
        id: String(g.id || item.docId),
        photographerId: tenantId,
        title: typeof g.title === 'string' ? g.title : 'Galería',
        createdAt: typeof g.createdAt === 'string' ? g.createdAt : undefined,
        updatedAt: typeof g.updatedAt === 'string' ? g.updatedAt : undefined,
        viewsCount: typeof g.viewsCount === 'number' ? g.viewsCount : 0,
        photosCount: Array.isArray(g.photos) ? g.photos.length : 0,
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
      siteConfigByTenant.set(tenantId, {
        id: docId,
        photographerId: tenantId,
        updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : undefined,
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
      });
    }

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

      const html = buildNewsletterHtml({
        brandName: studio.brandName,
        studioSlug: studio.slug,
        slotTitle,
        slotBadge,
        readableDate,
        hasNewInquiries,
        hasNewDownloads,
        hasNewFavorites,
        hasPlatformLeads,
        totalInquiries: activity?.inquiriesCount || 0,
        totalDownloads: activity?.downloadsCount || 0,
        totalFavorites: activity?.favoritesCount || 0,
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
