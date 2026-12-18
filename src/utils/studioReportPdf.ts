import { jsPDF } from 'jspdf';
import {
  DailyGrowthPoint,
  DatabaseCollectionStat,
  HourlyActivityPoint,
  StudioGalleryMetric,
} from '../services/firestoreSync';

export interface StudioReportPdfPayload {
  title: string;
  subtitle: string;
  isGlobal: boolean;
  generatedAt: string;
  kpis: {
    profileVisits: number;
    galleryViews: number;
    favoritesCount: number;
    downloadsCount: number;
    galleriesCount: number;
    totalPhotosCount: number;
    inquiriesCount: number;
    storageBytes: number;
    shareOfPlanPct: number;
    freeOfPlanPct: number;
    totalDocs: number;
    freeMbRemaining: number;
  };
  collections: DatabaseCollectionStat[];
  hourlyActivity: HourlyActivityPoint[];
  dailyGrowth: DailyGrowthPoint[];
  comparativeStudios?: {
    name: string;
    visits: number;
    views: number;
    favorites: number;
    downloads: number;
    bytes: number;
  }[];
  topGalleries?: StudioGalleryMetric[];
  docsReadCount: number;
}

const CHART_COLORS = ['#f59e0b', '#38bdf8', '#10b981', '#a78bfa', '#f43f5e', '#22d3ee', '#fb923c', '#94a3b8'];

function fmtKb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function renderDonutCanvas(
  items: { label: string; value: number; color: string }[],
  centerLabel: string
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 520;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const nonZero = items.filter((i) => i.value > 0);
  const total = nonZero.reduce((sum, i) => sum + i.value, 0);
  const cx = 120;
  const cy = 120;
  const radius = 86;
  const inner = 50;

  if (total <= 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#e4e4e7';
    ctx.fill();
  } else {
    let angle = -Math.PI / 2;
    nonZero.forEach((item) => {
      const slice = (item.value / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, angle, angle + slice);
      ctx.closePath();
      ctx.fillStyle = item.color;
      ctx.fill();
      angle += slice;
    });
  }

  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.fillStyle = '#18181b';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(centerLabel, cx, cy + 5);

  // Legend
  ctx.textAlign = 'left';
  nonZero.slice(0, 7).forEach((item, idx) => {
    const ly = 36 + idx * 27;
    ctx.fillStyle = item.color;
    ctx.fillRect(240, ly - 9, 12, 12);
    ctx.fillStyle = '#27272a';
    ctx.font = '12px sans-serif';
    const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0.0';
    ctx.fillText(`${item.label.slice(0, 22)} (${pct}%)`, 260, ly + 1);
  });

  return canvas.toDataURL('image/png');
}

function renderHourlyBarsCanvas(points: HourlyActivityPoint[]): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const padL = 42;
  const padR = 20;
  const padT = 28;
  const padB = 34;
  const w = canvas.width - padL - padR;
  const h = canvas.height - padT - padB;

  const totals = points.map((p) => p.visits + p.downloads + p.favorites);
  const maxVal = Math.max(1, ...totals);

  ctx.strokeStyle = '#e4e4e7';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT + h);
  ctx.lineTo(padL + w, padT + h);
  ctx.stroke();

  const barSlot = w / 24;
  points.forEach((p, idx) => {
    const x = padL + idx * barSlot + 4;
    const bw = Math.max(8, barSlot - 8);
    const total = totals[idx];
    const visitH = (p.visits / maxVal) * h;
    const dlH = (p.downloads / maxVal) * h;
    const favH = (p.favorites / maxVal) * h;

    let yCursor = padT + h;
    if (visitH > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x, yCursor - visitH, bw, visitH);
      yCursor -= visitH;
    }
    if (favH > 0) {
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(x, yCursor - favH, bw, favH);
      yCursor -= favH;
    }
    if (dlH > 0) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x, yCursor - dlH, bw, dlH);
    }
    if (total === 0) {
      ctx.fillStyle = '#f4f4f5';
      ctx.fillRect(x, padT + h - 3, bw, 3);
    }

    if (idx % 2 === 0) {
      ctx.fillStyle = '#71717a';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.label, x + bw / 2, padT + h + 18);
    }
  });

  // Mini Legend
  const legendItems = [
    { label: 'Visitas', color: '#38bdf8' },
    { label: 'Favoritos', color: '#f43f5e' },
    { label: 'Descargas', color: '#f59e0b' },
  ];
  let lx = padL;
  legendItems.forEach((it) => {
    ctx.fillStyle = it.color;
    ctx.fillRect(lx, 8, 10, 10);
    ctx.fillStyle = '#3f3f46';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(it.label, lx + 14, 17);
    lx += 92;
  });

  return canvas.toDataURL('image/png');
}

function renderGrowthLineCanvas(points: DailyGrowthPoint[]): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 230;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (points.length === 0) {
    ctx.fillStyle = '#71717a';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Aún sin eventos históricos suficientes para graficar crecimiento.', 450, 118);
    return canvas.toDataURL('image/png');
  }

  const padL = 46;
  const padR = 24;
  const padT = 30;
  const padB = 34;
  const w = canvas.width - padL - padR;
  const h = canvas.height - padT - padB;
  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.cumDownloads, p.cumFavorites))
  );

  ctx.strokeStyle = '#e4e4e7';
  ctx.beginPath();
  ctx.moveTo(padL, padT + h);
  ctx.lineTo(padL + w, padT + h);
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + h);
  ctx.stroke();

  const xFor = (i: number) =>
    points.length === 1 ? padL + w / 2 : padL + (i / (points.length - 1)) * w;
  const yFor = (v: number) => padT + h - (v / maxVal) * h;

  const drawSeries = (getter: (p: DailyGrowthPoint) => number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    points.forEach((p, idx) => {
      const x = xFor(idx);
      const y = yFor(getter(p));
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = color;
    points.forEach((p, idx) => {
      ctx.beginPath();
      ctx.arc(xFor(idx), yFor(getter(p)), 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  };

  drawSeries((p) => p.cumDownloads, '#f59e0b');
  drawSeries((p) => p.cumFavorites, '#f43f5e');

  const step = Math.max(1, Math.floor(points.length / 8));
  ctx.fillStyle = '#71717a';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  points.forEach((p, idx) => {
    if (idx % step === 0 || idx === points.length - 1) {
      ctx.fillText(p.shortLabel, xFor(idx), padT + h + 18);
    }
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(padL, 8, 12, 4);
  ctx.fillStyle = '#3f3f46';
  ctx.fillText('Descargas acumuladas', padL + 18, 14);
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(padL + 170, 8, 12, 4);
  ctx.fillStyle = '#3f3f46';
  ctx.fillText('Favoritos acumulados', padL + 188, 14);

  return canvas.toDataURL('image/png');
}

export function exportStudioAnalyticsPdf(payload: StudioReportPdfPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Header Banner
  doc.setFillColor(18, 19, 22);
  doc.rect(0, 0, pageW, 34, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 34, pageW, 1.5, 'F');

  doc.setTextColor(245, 158, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('STUDIOPHOTO · INFORME EJECUTIVO DE RENDIMIENTO', margin, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(payload.title, margin, 22);

  doc.setTextColor(180, 180, 190);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const dateStr = new Date(payload.generatedAt).toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
  });
  doc.text(`${payload.subtitle} · Generado: ${dateStr} (CDMX)`, margin, 29);

  // KPI Grid
  let y = 44;
  const kpiCards = [
    { label: 'Visitas al Perfil', value: String(payload.kpis.profileVisits) },
    { label: 'Vistas de Galería', value: String(payload.kpis.galleryViews) },
    { label: 'Favoritos', value: String(payload.kpis.favoritesCount) },
    { label: 'Descargas', value: String(payload.kpis.downloadsCount) },
    { label: 'Galerías / Fotos', value: `${payload.kpis.galleriesCount} / ${payload.kpis.totalPhotosCount}` },
    { label: 'Espacio BD Usado', value: fmtKb(payload.kpis.storageBytes) },
    { label: '% del Plan (1 GiB)', value: `${payload.kpis.shareOfPlanPct.toFixed(4)}%` },
    { label: 'Libre (1 GiB)', value: `${payload.kpis.freeMbRemaining.toFixed(2)} MB` },
  ];

  const cardW = (contentW - 9) / 4;
  const cardH = 16;
  kpiCards.forEach((kpi, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = margin + col * (cardW + 3);
    const cy = y + row * (cardH + 3);
    doc.setFillColor(248, 248, 250);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(x, cy, cardW, cardH, 2, 2, 'FD');
    doc.setTextColor(113, 113, 122);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text(kpi.label.toUpperCase(), x + 3, cy + 5.5);
    doc.setTextColor(24, 24, 27);
    doc.setFontSize(12);
    doc.text(kpi.value, x + 3, cy + 12.5);
  });

  y += 42;

  // Pie Chart: Storage Distribution
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Distribución de Almacenamiento en Base de Datos', margin, y);
  y += 3;

  const pieItems =
    payload.isGlobal && payload.comparativeStudios && payload.comparativeStudios.length > 0
      ? payload.comparativeStudios.map((s, idx) => ({
          label: s.name,
          value: s.bytes,
          color: CHART_COLORS[idx % CHART_COLORS.length],
        }))
      : payload.collections.map((c, idx) => ({
          label: c.collection,
          value: c.bytes,
          color: CHART_COLORS[idx % CHART_COLORS.length],
        }));
  const pieImg = renderDonutCanvas(pieItems, fmtKb(payload.kpis.storageBytes));
  if (pieImg) {
    doc.addImage(pieImg, 'PNG', margin, y, contentW * 0.72, 46);
  }

  // Activity Mix summary next to pie
  const rightX = margin + contentW * 0.74;
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.setFont('helvetica', 'normal');
  doc.text(`Documentos totales: ${payload.kpis.totalDocs}`, rightX, y + 12);
  doc.text(`Consultas (leads): ${payload.kpis.inquiriesCount}`, rightX, y + 19);
  doc.text(`% libre plan 1 GiB:`, rightX, y + 26);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 150, 105);
  doc.text(`${payload.kpis.freeOfPlanPct.toFixed(4)}%`, rightX, y + 32);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(113, 113, 122);
  doc.text(`Docs leídos reporte: ${payload.docsReadCount}`, rightX, y + 40);

  y += 54;

  // Hourly Activity Chart
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Horas Pico de Visitas, Favoritos y Descargas (CDMX)', margin, y);
  y += 3;
  const hourlyImg = renderHourlyBarsCanvas(payload.hourlyActivity);
  if (hourlyImg) {
    doc.addImage(hourlyImg, 'PNG', margin, y, contentW, 48);
  }
  y += 54;

  // Growth Line Chart
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Crecimiento Lineal Acumulado (Descargas y Favoritos)', margin, y);
  y += 3;
  const growthImg = renderGrowthLineCanvas(payload.dailyGrowth);
  if (growthImg) {
    doc.addImage(growthImg, 'PNG', margin, y, contentW, 46);
  }
  y += 52;

  // Bottom Table: Comparative Studios (Global) or Top Galleries (Individual)
  if (payload.isGlobal && payload.comparativeStudios && payload.comparativeStudios.length > 0) {
    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 24, 27);
    doc.text('Comparativa General por Estudio', margin, y);
    y += 5;
    doc.setFontSize(8);
    doc.setFillColor(24, 24, 27);
    doc.setTextColor(255, 255, 255);
    doc.rect(margin, y - 3.5, contentW, 6, 'F');
    doc.text('Estudio', margin + 2, y + 0.5);
    doc.text('Visitas', margin + 72, y + 0.5);
    doc.text('Vistas Gal.', margin + 94, y + 0.5);
    doc.text('Favoritos', margin + 120, y + 0.5);
    doc.text('Descargas', margin + 142, y + 0.5);
    doc.text('BD Usada', margin + 166, y + 0.5);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(39, 39, 42);
    payload.comparativeStudios.slice(0, 8).forEach((s) => {
      doc.text(s.name.slice(0, 30), margin + 2, y);
      doc.text(String(s.visits), margin + 72, y);
      doc.text(String(s.views), margin + 94, y);
      doc.text(String(s.favorites), margin + 120, y);
      doc.text(String(s.downloads), margin + 142, y);
      doc.text(fmtKb(s.bytes), margin + 166, y);
      y += 5;
    });
  } else if (payload.topGalleries && payload.topGalleries.length > 0) {
    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 24, 27);
    doc.text('Colecciones con Mayor Actividad del Estudio', margin, y);
    y += 5;
    doc.setFontSize(8);
    doc.setFillColor(24, 24, 27);
    doc.setTextColor(255, 255, 255);
    doc.rect(margin, y - 3.5, contentW, 6, 'F');
    doc.text('Galería', margin + 2, y + 0.5);
    doc.text('Categoría', margin + 72, y + 0.5);
    doc.text('Fotos', margin + 106, y + 0.5);
    doc.text('Vistas', margin + 121, y + 0.5);
    doc.text('Favs', margin + 137, y + 0.5);
    doc.text('Desc.', margin + 151, y + 0.5);
    doc.text('Tipo', margin + 166, y + 0.5);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(39, 39, 42);
    payload.topGalleries.slice(0, 7).forEach((g) => {
      doc.text(g.title.slice(0, 32), margin + 2, y);
      doc.text(g.category.slice(0, 15), margin + 72, y);
      doc.text(String(g.photosCount), margin + 106, y);
      doc.text(String(g.viewsCount), margin + 121, y);
      doc.text(String(g.favoritesCount || 0), margin + 137, y);
      doc.text(String(g.downloadsCount || 0), margin + 151, y);
      doc.text(g.isPrivate ? 'Privada' : 'Pública', margin + 166, y);
      y += 5;
    });
  }

  doc.setFontSize(7.5);
  doc.setTextColor(140, 140, 150);
  doc.text(
    'StudioPhoto Analytics · Reporte generado con lectura única optimizada para preservar cuota gratuita de Firestore y Vercel.',
    margin,
    290
  );

  const safeSlug = payload.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  doc.save(`reporte-studiophoto-${safeSlug || 'global'}.pdf`);
}

export function exportAnalyticsCsv(payload: {
  filename: string;
  headers: string[];
  rows: (string | number)[][];
}): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    payload.headers.map(escape).join(','),
    ...payload.rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = payload.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
