// Vercel Serverless Function: Multi-Photographer Daytime Anti-Spam Activity Digest
// Queries Firestore photographers, downloadLogs & favoriteLogs for each active daytime CDMX slot
// (9 AM covers 21:00-09:00; 11, 13, 15, 17, 19, 21 cover 2-hour windows) and sends ONE summary email
// per active photographer ONLY when that photographer has new activity.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface ActivityRecord {
  id: string;
  photographerId: string;
  galleryId: string;
  galleryTitle: string;
  photoTitle: string;
  type?: 'single' | 'zip';
  userName: string;
  userEmail: string;
  userPhone: string;
  timestamp: string;
  timestampMs: number;
}

interface PhotographerRecord {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  email: string;
  reportEmail: string;
  active: boolean;
  isDefault: boolean;
  validFrom: string;
  validUntil: string;
}

const DEFAULT_TENANT_ID = 'lenteabiertomx';
const PLATFORM_BASE_URL = 'https://studiophotomx.vercel.app';
const CDMX_TIMEZONE = 'America/Mexico_City';

const DEFAULT_PHOTOGRAPHER: PhotographerRecord = {
  id: DEFAULT_TENANT_ID,
  slug: DEFAULT_TENANT_ID,
  name: 'Martín Castillo',
  brandName: 'Lente Abierto MX',
  email: 'casm830903@gmail.com',
  reportEmail: 'casm830903@gmail.com',
  active: true,
  isDefault: true,
  validFrom: '2025-01-01',
  validUntil: '',
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0708350282';
const DEFAULT_FIREBASE_DATABASE_ID =
  'ai-studio-lenteabiertomxpo-af97de98-2490-4ff9-a4f5-856c77a23e4e';

function getFirebaseConfig(): { projectId: string; databaseId: string } {
  const envProject = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const envDb = (process.env.FIREBASE_DATABASE_ID || '').trim();
  if (envProject && envDb) {
    return { projectId: envProject, databaseId: envDb };
  }

  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return {
        projectId: envProject || parsed.projectId || DEFAULT_FIREBASE_PROJECT_ID,
        databaseId: envDb || parsed.firestoreDatabaseId || DEFAULT_FIREBASE_DATABASE_ID,
      };
    }
  } catch {
    // Fall back to embedded public Firebase config below
  }

  return {
    projectId: envProject || DEFAULT_FIREBASE_PROJECT_ID,
    databaseId: envDb || DEFAULT_FIREBASE_DATABASE_ID,
  };
}

function getCdmxDateParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CDMX_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
  };
}

function cdmxWallTimeToUtcMs(year: number, month: number, day: number, hour: number): number {
  let candidate = Date.UTC(year, month - 1, day, hour + 6, 0, 0, 0);
  const check = getCdmxDateParts(new Date(candidate));
  const desiredUtcWall = Date.UTC(year, month - 1, day, hour, 0, 0, 0);
  const actualUtcWall = Date.UTC(check.year, check.month - 1, check.day, check.hour, 0, 0, 0);
  const diffMs = desiredUtcWall - actualUtcWall;
  if (diffMs !== 0) {
    candidate += diffMs;
  }
  return candidate;
}

const SCHEDULE_SLOTS: Record<number, { spanHours: number; label: string }> = {
  9: { spanHours: 12, label: '9:00 AM (Nocturno 21:00–09:00)' },
  11: { spanHours: 2, label: '11:00 AM (09:00–11:00)' },
  13: { spanHours: 2, label: '1:00 PM (11:00–13:00)' },
  15: { spanHours: 2, label: '3:00 PM (13:00–15:00)' },
  17: { spanHours: 2, label: '5:00 PM (15:00–17:00)' },
  19: { spanHours: 2, label: '7:00 PM (17:00–19:00)' },
  21: { spanHours: 2, label: '9:00 PM (19:00–21:00)' },
};

function parseSlotHour(slotParam: string | undefined, currentCdmxHour: number): number {
  const normalized = (slotParam || '').trim().toLowerCase();
  if (normalized === 'morning' || normalized === 'matutino') return 9;
  if (normalized === 'evening' || normalized === 'nocturno') return 21;

  const numeric = Number(normalized);
  if (Number.isInteger(numeric) && numeric in SCHEDULE_SLOTS) {
    return numeric;
  }

  const validHours = [9, 11, 13, 15, 17, 19, 21];
  let best = 21;
  for (const h of validHours) {
    if (h <= currentCdmxHour) best = h;
  }
  return best;
}

function resolveDigestWindow(
  slotParam: string | undefined,
  hoursParam: string | undefined,
  now: Date
): {
  slot: string;
  slotLabel: string;
  windowLabel: string;
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
} {
  const formatDateTime = (ms: number) =>
    new Intl.DateTimeFormat('es-MX', {
      timeZone: CDMX_TIMEZONE,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms));

  const parsedHours = hoursParam ? Number(hoursParam) : NaN;
  if (Number.isFinite(parsedHours) && parsedHours >= 1 && parsedHours <= 168) {
    const endMs = now.getTime();
    const startMs = endMs - parsedHours * 60 * 60 * 1000;
    return {
      slot: 'custom',
      slotLabel: `Prueba (últimas ${parsedHours}h)`,
      windowLabel: `${formatDateTime(startMs)} – ${formatDateTime(endMs)} (CDMX)`,
      startMs,
      endMs,
      startIso: new Date(startMs).toISOString(),
      endIso: new Date(endMs).toISOString(),
    };
  }

  const { year, month, day, hour } = getCdmxDateParts(now);
  const endHour = parseSlotHour(slotParam, hour);
  const slotConfig = SCHEDULE_SLOTS[endHour];

  const baseDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (hour < endHour) {
    baseDate.setUTCDate(baseDate.getUTCDate() - 1);
  }

  const endMs = cdmxWallTimeToUtcMs(
    baseDate.getUTCFullYear(),
    baseDate.getUTCMonth() + 1,
    baseDate.getUTCDate(),
    endHour
  );
  const startMs = endMs - slotConfig.spanHours * 60 * 60 * 1000;
  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();

  return {
    slot: String(endHour).padStart(2, '0'),
    slotLabel: slotConfig.label,
    windowLabel: `${formatDateTime(startMs)} – ${formatDateTime(endMs)} (CDMX)`,
    startMs,
    endMs,
    startIso,
    endIso,
  };
}

function strField(fields: Record<string, FirestoreValue> | undefined, key: string): string {
  return (fields?.[key]?.stringValue || '').trim();
}

function boolField(
  fields: Record<string, FirestoreValue> | undefined,
  key: string,
  fallback: boolean
): boolean {
  const val = fields?.[key]?.booleanValue;
  return typeof val === 'boolean' ? val : fallback;
}

function isPhotographerActiveToday(p: PhotographerRecord, now: Date): boolean {
  if (!p.active) return false;
  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: CDMX_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  if (p.validFrom && todayIso < p.validFrom) return false;
  if (p.validUntil && todayIso > p.validUntil) return false;
  return true;
}

async function fetchPhotographers(
  projectId: string,
  databaseId: string
): Promise<PhotographerRecord[]> {
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'photographers' }],
          limit: 200,
        },
      }),
    });

    if (!response.ok) return [DEFAULT_PHOTOGRAPHER];

    const rows = (await response.json()) as Array<{
      document?: { name: string; fields?: Record<string, FirestoreValue> };
    }>;

    const list: PhotographerRecord[] = [];
    for (const row of rows) {
      const f = row.document?.fields;
      if (!f) continue;
      const id = strField(f, 'id') || row.document!.name.split('/').pop() || '';
      const slug = strField(f, 'slug') || id;
      if (!id || !slug) continue;
      list.push({
        id,
        slug,
        name: strField(f, 'name') || slug,
        brandName: strField(f, 'brandName') || strField(f, 'name') || slug,
        email: strField(f, 'email'),
        reportEmail: strField(f, 'reportEmail') || strField(f, 'email'),
        active: boolField(f, 'active', true),
        isDefault: boolField(f, 'isDefault', id === DEFAULT_TENANT_ID),
        validFrom: strField(f, 'validFrom'),
        validUntil: strField(f, 'validUntil'),
      });
    }

    if (!list.some((p) => p.id === DEFAULT_TENANT_ID)) {
      list.unshift(DEFAULT_PHOTOGRAPHER);
    }
    return list;
  } catch {
    return [DEFAULT_PHOTOGRAPHER];
  }
}

async function queryLogsInWindow(
  projectId: string,
  databaseId: string,
  collectionId: 'downloadLogs' | 'favoriteLogs',
  startMs: number,
  endMs: number,
  startIso: string
): Promise<ActivityRecord[]> {
  const queryStartIso = new Date(startMs - 60 * 60 * 1000).toISOString();
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'timestamp' },
            op: 'GREATER_THAN_OR_EQUAL',
            value: { stringValue: queryStartIso || startIso },
          },
        },
        orderBy: [{ field: { fieldPath: 'timestamp' }, direction: 'DESCENDING' }],
        limit: 500,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Error al consultar ${collectionId}: ${response.status} ${errText.slice(0, 200)}`);
  }

  const rows = (await response.json()) as Array<{
    document?: { name: string; fields?: Record<string, FirestoreValue> };
  }>;

  const records: ActivityRecord[] = [];
  for (const row of rows) {
    const doc = row.document;
    if (!doc?.fields) continue;

    const timestamp = strField(doc.fields, 'timestamp');
    const timestampMs = Date.parse(timestamp);
    if (!Number.isFinite(timestampMs) || timestampMs < startMs || timestampMs >= endMs) {
      continue;
    }

    const docId = doc.name.split('/').pop() || '';
    records.push({
      id: strField(doc.fields, 'id') || docId,
      photographerId: strField(doc.fields, 'photographerId') || DEFAULT_TENANT_ID,
      galleryId: strField(doc.fields, 'galleryId'),
      galleryTitle: strField(doc.fields, 'galleryTitle') || 'Galería',
      photoTitle: strField(doc.fields, 'photoTitle') || 'Fotografía',
      type: strField(doc.fields, 'type') === 'zip' ? 'zip' : 'single',
      userName: strField(doc.fields, 'userName') || 'Cliente',
      userEmail: strField(doc.fields, 'userEmail'),
      userPhone: strField(doc.fields, 'userPhone'),
      timestamp,
      timestampMs,
    });
  }

  return records;
}

async function fetchSiteMetadata(
  projectId: string,
  databaseId: string,
  photographer: PhotographerRecord
): Promise<{ brandName: string; contactEmail: string }> {
  const fallback = {
    brandName: photographer.brandName || 'Lente Abierto MX',
    contactEmail: photographer.reportEmail || photographer.email || 'casm830903@gmail.com',
  };

  try {
    const configDocId = photographer.id === DEFAULT_TENANT_ID ? 'main' : photographer.id;
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/siteConfig/${encodeURIComponent(configDocId)}`;
    const res = await fetch(endpoint);
    if (!res.ok) return fallback;
    const doc = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    const generalFields = doc.fields?.general?.mapValue?.fields;
    const contactFields = doc.fields?.contact?.mapValue?.fields;
    return {
      brandName: strField(generalFields, 'brandName') || fallback.brandName,
      contactEmail:
        photographer.reportEmail || strField(contactFields, 'email') || fallback.contactEmail,
    };
  } catch {
    return fallback;
  }
}

function formatCdmxTimeOnly(ms: number): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: CDMX_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

function buildDigestHtml(params: {
  brandName: string;
  slotLabel: string;
  windowLabel: string;
  downloads: ActivityRecord[];
  favorites: ActivityRecord[];
  appUrl: string;
}): { html: string; text: string } {
  const { brandName, slotLabel, windowLabel, downloads, favorites, appUrl } = params;
  const safeBrand = escapeHtml(brandName);
  const safeSlot = escapeHtml(slotLabel);
  const safeWindow = escapeHtml(windowLabel);
  const safeAppUrl = escapeHtml(appUrl);

  const zipCount = downloads.filter((d) => d.type === 'zip').length;
  const singleCount = downloads.length - zipCount;
  const uniqueClients = new Set(
    [...downloads, ...favorites]
      .map((r) => (r.userEmail || r.userName || '').trim().toLowerCase())
      .filter(Boolean)
  ).size;

  const renderRows = (items: ActivityRecord[], isDownload: boolean) =>
    items
      .slice(0, 60)
      .map((item) => {
        const badge = isDownload
          ? item.type === 'zip'
            ? '<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11px;font-weight:600;">ZIP</span>'
            : '<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#dbeafe;color:#1e40af;font-size:11px;font-weight:600;">JPG</span>'
          : '<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#ffe4e6;color:#9f1239;font-size:11px;font-weight:600;">Favorito</span>';

        const contactLine = [item.userEmail, item.userPhone].filter(Boolean).map(escapeHtml).join(' · ');

        return `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e4e4e7;font-size:12px;color:#52525b;white-space:nowrap;">${escapeHtml(
              formatCdmxTimeOnly(item.timestampMs)
            )}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e4e4e7;">${badge}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e4e4e7;font-size:13px;color:#18181b;">
              <strong>${escapeHtml(item.userName)}</strong>
              ${contactLine ? `<div style="font-size:11px;color:#71717a;margin-top:2px;">${contactLine}</div>` : ''}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #e4e4e7;font-size:13px;color:#18181b;">
              <div>${escapeHtml(item.photoTitle)}</div>
              <div style="font-size:11px;color:#71717a;margin-top:2px;">${escapeHtml(item.galleryTitle)}</div>
            </td>
          </tr>`;
      })
      .join('');

  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
  <div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4e4e7;">
    <div style="background:#111215;padding:24px 28px;color:#ffffff;">
      <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#f59e0b;">${safeBrand} · Reporte de Actividad</p>
      <h1 style="margin:0;font-size:22px;font-weight:600;">${safeSlot}</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#a1a1aa;">Periodo: ${safeWindow}</p>
    </div>

    <div style="padding:24px 28px;">
      <table role="presentation" style="width:100%;border-collapse:separate;border-spacing:10px 0;margin:0 -10px 24px;">
        <tr>
          <td style="background:#fafafa;border:1px solid #e4e4e7;border-radius:12px;padding:14px;text-align:center;">
            <div style="font-size:24px;font-weight:700;color:#18181b;">${downloads.length}</div>
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#71717a;margin-top:4px;">Descargas (${singleCount} JPG · ${zipCount} ZIP)</div>
          </td>
          <td style="background:#fafafa;border:1px solid #e4e4e7;border-radius:12px;padding:14px;text-align:center;">
            <div style="font-size:24px;font-weight:700;color:#e11d48;">${favorites.length}</div>
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#71717a;margin-top:4px;">Favoritos</div>
          </td>
          <td style="background:#fafafa;border:1px solid #e4e4e7;border-radius:12px;padding:14px;text-align:center;">
            <div style="font-size:24px;font-weight:700;color:#d97706;">${uniqueClients}</div>
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#71717a;margin-top:4px;">Clientes Activos</div>
          </td>
        </tr>
      </table>

      ${
        downloads.length > 0
          ? `<h2 style="margin:0 0 10px;font-size:15px;color:#18181b;">Descargas Registradas (${downloads.length})</h2>
             <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
               <thead>
                 <tr style="background:#f4f4f5;text-align:left;font-size:11px;text-transform:uppercase;color:#71717a;">
                   <th style="padding:8px 12px;">Hora</th>
                   <th style="padding:8px 12px;">Tipo</th>
                   <th style="padding:8px 12px;">Cliente</th>
                   <th style="padding:8px 12px;">Fotografía / Galería</th>
                 </tr>
               </thead>
               <tbody>${renderRows(downloads, true)}</tbody>
             </table>`
          : ''
      }

      ${
        favorites.length > 0
          ? `<h2 style="margin:0 0 10px;font-size:15px;color:#18181b;">Favoritos Seleccionados (${favorites.length})</h2>
             <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
               <thead>
                 <tr style="background:#f4f4f5;text-align:left;font-size:11px;text-transform:uppercase;color:#71717a;">
                   <th style="padding:8px 12px;">Hora</th>
                   <th style="padding:8px 12px;">Evento</th>
                   <th style="padding:8px 12px;">Cliente</th>
                   <th style="padding:8px 12px;">Fotografía / Galería</th>
                 </tr>
               </thead>
               <tbody>${renderRows(favorites, false)}</tbody>
             </table>`
          : ''
      }

      <div style="text-align:center;margin-top:24px;">
        <a href="${safeAppUrl}" style="display:inline-block;padding:12px 24px;background:#111215;color:#f59e0b;text-decoration:none;border-radius:10px;font-size:13px;font-weight:600;letter-spacing:0.5px;">
          Abrir Portafolio (${safeBrand})
        </a>
      </div>
    </div>

    <div style="padding:16px 28px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:11px;color:#71717a;text-align:center;">
      Resumen automático diurno (9 AM, 11 AM, 1 PM, 3 PM, 5 PM, 7 PM y 9 PM CDMX). Cero envíos nocturnos después de las 9 PM y solo se envía si hay actividad nueva.
    </div>
  </div>
</body>
</html>`;

  const lines: string[] = [
    `${brandName} - ${slotLabel}`,
    `Periodo: ${windowLabel}`,
    `Descargas: ${downloads.length} (${singleCount} JPG, ${zipCount} ZIP) | Favoritos: ${favorites.length} | Clientes activos: ${uniqueClients}`,
    '',
  ];

  if (downloads.length > 0) {
    lines.push('--- DESCARGAS ---');
    for (const d of downloads.slice(0, 60)) {
      lines.push(
        `[${formatCdmxTimeOnly(d.timestampMs)}] (${d.type === 'zip' ? 'ZIP' : 'JPG'}) ${d.userName} (${d.userEmail}${
          d.userPhone ? ` / ${d.userPhone}` : ''
        }) -> ${d.photoTitle} [${d.galleryTitle}]`
      );
    }
    lines.push('');
  }

  if (favorites.length > 0) {
    lines.push('--- FAVORITOS ---');
    for (const f of favorites.slice(0, 60)) {
      lines.push(
        `[${formatCdmxTimeOnly(f.timestampMs)}] ${f.userName} (${f.userEmail}${
          f.userPhone ? ` / ${f.userPhone}` : ''
        }) -> ${f.photoTitle} [${f.galleryTitle}]`
      );
    }
    lines.push('');
  }

  lines.push(`Sitio: ${appUrl}`);

  return { html, text: lines.join('\n') };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Método no permitido' }));
    return;
  }

  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (!cronSecret) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'CRON_SECRET no está configurado en las variables de entorno del servidor.',
      })
    );
    return;
  }

  const authHeader = String(req.headers?.authorization || '').trim();
  const expectedHeader = `Bearer ${cronSecret}`;
  if (!constantTimeEquals(authHeader, expectedHeader)) {
    console.warn('[activity-digest] 401 unauthorized request');
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'No autorizado' }));
    return;
  }

  try {
    const now = new Date();
    const { projectId, databaseId } = getFirebaseConfig();
    let urlSearchParams: URLSearchParams | null = null;
    try {
      urlSearchParams = new URL(req.url || '/', 'https://localhost').searchParams;
    } catch {
      urlSearchParams = null;
    }
    const slotParam =
      (typeof req.query?.slot === 'string' ? req.query.slot : undefined) ??
      (urlSearchParams?.get('slot') || undefined);
    const hoursParam =
      (typeof req.query?.hours === 'string' ? req.query.hours : undefined) ??
      (urlSearchParams?.get('hours') || undefined);

    const windowInfo = resolveDigestWindow(slotParam, hoursParam, now);

    const [photographers, downloads, favorites] = await Promise.all([
      fetchPhotographers(projectId, databaseId),
      queryLogsInWindow(
        projectId,
        databaseId,
        'downloadLogs',
        windowInfo.startMs,
        windowInfo.endMs,
        windowInfo.startIso
      ),
      queryLogsInWindow(
        projectId,
        databaseId,
        'favoriteLogs',
        windowInfo.startMs,
        windowInfo.endMs,
        windowInfo.startIso
      ),
    ]);

    if (downloads.length === 0 && favorites.length === 0) {
      console.log('[activity-digest] Skipped (0 activity)', windowInfo.slot, windowInfo.windowLabel);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          ok: true,
          sent: false,
          skipped: true,
          reason: 'Sin actividad nueva en esta ventana; correo omitido para evitar spam.',
          window: {
            slot: windowInfo.slot,
            label: windowInfo.windowLabel,
            startIso: windowInfo.startIso,
            endIso: windowInfo.endIso,
          },
        })
      );
      return;
    }

    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey) {
      console.error('[activity-digest] Missing RESEND_API_KEY');
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          ok: false,
          sent: false,
          activityFound: { downloads: downloads.length, favorites: favorites.length },
          error: 'RESEND_API_KEY no está configurada en Vercel para enviar el correo.',
        })
      );
      return;
    }

    const baseAppUrl = (process.env.APP_URL || PLATFORM_BASE_URL).trim().replace(/\/+$/, '');
    const results: Array<{
      photographerId: string;
      brandName: string;
      recipientEmail: string;
      downloads: number;
      favorites: number;
      sent: boolean;
      emailId?: string | null;
      error?: unknown;
    }> = [];

    for (const photographer of photographers) {
      if (!isPhotographerActiveToday(photographer, now)) continue;

      const tenantDownloads = downloads.filter((d) => d.photographerId === photographer.id);
      const tenantFavorites = favorites.filter((f) => f.photographerId === photographer.id);

      if (tenantDownloads.length === 0 && tenantFavorites.length === 0) {
        continue;
      }

      const siteMeta = await fetchSiteMetadata(projectId, databaseId, photographer);
      const recipientEmail = (
        photographer.id === DEFAULT_TENANT_ID && process.env.REPORT_TO_EMAIL
          ? process.env.REPORT_TO_EMAIL
          : photographer.reportEmail || photographer.email || siteMeta.contactEmail
      ).trim();

      if (!recipientEmail) continue;

      const fromEmail = (
        process.env.REPORT_FROM_EMAIL || `${siteMeta.brandName} <onboarding@resend.dev>`
      ).trim();
      const tenantAppUrl = `${baseAppUrl}/${encodeURIComponent(photographer.slug)}`;

      const { html, text } = buildDigestHtml({
        brandName: siteMeta.brandName,
        slotLabel: windowInfo.slotLabel,
        windowLabel: windowInfo.windowLabel,
        downloads: tenantDownloads,
        favorites: tenantFavorites,
        appUrl: tenantAppUrl,
      });

      const subject = `[${siteMeta.brandName}] Reporte ${windowInfo.slotLabel}: ${tenantDownloads.length} descarga(s) y ${tenantFavorites.length} favorito(s)`;

      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipientEmail],
          subject,
          html,
          text,
        }),
      });

      const emailPayload = await emailRes.json().catch(() => ({}));
      if (!emailRes.ok) {
        console.error('[activity-digest] Resend error for', photographer.id, emailRes.status, emailPayload);
        results.push({
          photographerId: photographer.id,
          brandName: siteMeta.brandName,
          recipientEmail,
          downloads: tenantDownloads.length,
          favorites: tenantFavorites.length,
          sent: false,
          error: emailPayload,
        });
      } else {
        results.push({
          photographerId: photographer.id,
          brandName: siteMeta.brandName,
          recipientEmail,
          downloads: tenantDownloads.length,
          favorites: tenantFavorites.length,
          sent: true,
          emailId: (emailPayload as { id?: string }).id || null,
        });
      }
    }

    const sentCount = results.filter((r) => r.sent).length;
    res.statusCode = results.length > 0 && sentCount === 0 ? 502 : 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: sentCount > 0 || results.length === 0,
        sent: sentCount > 0,
        sentCount,
        results,
        window: {
          slot: windowInfo.slot,
          label: windowInfo.windowLabel,
          startIso: windowInfo.startIso,
          endIso: windowInfo.endIso,
        },
      })
    );
  } catch (err: any) {
    console.error('[activity-digest] Unexpected error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err?.message || 'Error interno al generar reporte' }));
  }
}
