// Vercel Serverless Function: Twice-Daily Anti-Spam Activity Digest (09:00 & 21:00 CDMX)
// Queries Firestore downloadLogs & favoriteLogs for the 12-hour window and sends ONE concise summary email
// ONLY when there is new activity. Zero emails are sent during quiet periods.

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

const CDMX_TIMEZONE = 'America/Mexico_City';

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

function getFirebaseConfig(): { projectId: string; databaseId: string } {
  const envProject = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const envDb = (process.env.FIREBASE_DATABASE_ID || '').trim();
  if (envProject && envDb) {
    return { projectId: envProject, databaseId: envDb };
  }

  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return {
      projectId: envProject || parsed.projectId,
      databaseId: envDb || parsed.firestoreDatabaseId || '(default)',
    };
  } catch {
    throw new Error('No se encontró configuración válida de Firebase para el reporte.');
  }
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
  // Mexico City is permanently UTC-6 (no DST since 2023). Verify against Intl in case rules ever change.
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

function resolveDigestWindow(
  slotParam: string | undefined,
  now: Date
): {
  slot: 'morning' | 'evening';
  slotLabel: string;
  windowLabel: string;
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
} {
  const { year, month, day, hour } = getCdmxDateParts(now);
  const normalizedSlot = (slotParam || '').trim().toLowerCase();

  let slot: 'morning' | 'evening';
  if (normalizedSlot === 'morning' || normalizedSlot === 'matutino') {
    slot = 'morning';
  } else if (normalizedSlot === 'evening' || normalizedSlot === 'nocturno') {
    slot = 'evening';
  } else {
    slot = hour >= 18 || hour < 6 ? 'evening' : 'morning';
  }

  const baseDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  let endMs: number;

  if (slot === 'morning') {
    // 09:00 AM CDMX report covers yesterday 21:00 -> today 09:00
    if (hour >= 20) {
      baseDate.setUTCDate(baseDate.getUTCDate() + 1);
    }
    endMs = cdmxWallTimeToUtcMs(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth() + 1,
      baseDate.getUTCDate(),
      9
    );
  } else {
    // 21:00 (9:00 PM) CDMX report covers today 09:00 -> today 21:00
    if (hour < 9) {
      baseDate.setUTCDate(baseDate.getUTCDate() - 1);
    }
    endMs = cdmxWallTimeToUtcMs(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth() + 1,
      baseDate.getUTCDate(),
      21
    );
  }

  const startMs = endMs - 12 * 60 * 60 * 1000;
  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();

  const formatDateTime = (ms: number) =>
    new Intl.DateTimeFormat('es-MX', {
      timeZone: CDMX_TIMEZONE,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms));

  return {
    slot,
    slotLabel: slot === 'morning' ? 'Matutino (9:00 AM)' : 'Nocturno (9:00 PM)',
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

async function queryLogsInWindow(
  projectId: string,
  databaseId: string,
  collectionId: 'downloadLogs' | 'favoriteLogs',
  startMs: number,
  endMs: number,
  startIso: string
): Promise<ActivityRecord[]> {
  // Subtract 1 day margin in Firestore string comparison to guard against slight clock/format differences,
  // then enforce exact millisecond boundaries [startMs, endMs) in JS. Zero composite index required.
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
  databaseId: string
): Promise<{ brandName: string; contactEmail: string }> {
  const fallback = {
    brandName: 'Lente Abierto MX',
    contactEmail: 'casm830903@gmail.com',
  };

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/siteConfig/main`;
    const res = await fetch(endpoint);
    if (!res.ok) return fallback;
    const doc = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    const generalFields = doc.fields?.general?.mapValue?.fields;
    const contactFields = doc.fields?.contact?.mapValue?.fields;
    return {
      brandName: strField(generalFields, 'brandName') || fallback.brandName,
      contactEmail: strField(contactFields, 'email') || fallback.contactEmail,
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
          Abrir Panel de Administración
        </a>
      </div>
    </div>

    <div style="padding:16px 28px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:11px;color:#71717a;text-align:center;">
      Resumen automático programado (9:00 AM y 9:00 PM CDMX). Solo se envía cuando existe actividad nueva.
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

  lines.push(`Panel: ${appUrl}`);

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

  const authHeader = String(req.headers?.authorization || '');
  const expectedHeader = `Bearer ${cronSecret}`;
  if (!constantTimeEquals(authHeader, expectedHeader)) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'No autorizado' }));
    return;
  }

  try {
    const { projectId, databaseId } = getFirebaseConfig();
    const slotParam = typeof req.query?.slot === 'string' ? req.query.slot : undefined;
    const windowInfo = resolveDigestWindow(slotParam, new Date());

    const [downloads, favorites] = await Promise.all([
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

    // Anti-spam guard: never send an email when there is zero activity in this 12-hour window
    if (downloads.length === 0 && favorites.length === 0) {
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

    const siteMeta = await fetchSiteMetadata(projectId, databaseId);
    const recipientEmail = (process.env.REPORT_TO_EMAIL || siteMeta.contactEmail).trim();
    const fromEmail = (
      process.env.REPORT_FROM_EMAIL || `${siteMeta.brandName} <onboarding@resend.dev>`
    ).trim();
    const appUrl = (process.env.APP_URL || 'https://lenteabiertomx.vercel.app').trim();

    const { html, text } = buildDigestHtml({
      brandName: siteMeta.brandName,
      slotLabel: windowInfo.slotLabel,
      windowLabel: windowInfo.windowLabel,
      downloads,
      favorites,
      appUrl,
    });

    const subject = `[${siteMeta.brandName}] Reporte ${windowInfo.slotLabel}: ${downloads.length} descarga(s) y ${favorites.length} favorito(s)`;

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
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          ok: false,
          sent: false,
          error: 'Error al enviar correo mediante Resend.',
          details: emailPayload,
        })
      );
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        sent: true,
        emailId: (emailPayload as { id?: string }).id || null,
        counts: { downloads: downloads.length, favorites: favorites.length },
        window: {
          slot: windowInfo.slot,
          label: windowInfo.windowLabel,
          startIso: windowInfo.startIso,
          endIso: windowInfo.endIso,
        },
      })
    );
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err?.message || 'Error interno al generar reporte' }));
  }
}
