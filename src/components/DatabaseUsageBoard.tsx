import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  HardDrive,
  Layers,
  Server,
  Download,
  FileSpreadsheet,
  Clock,
  TrendingUp,
  BarChart3,
  PieChart as PieChartIcon,
  ShieldCheck,
  ExternalLink,
  AlertTriangle,
  Eye,
  Heart,
  Users,
  Images,
  Inbox,
} from 'lucide-react';
import { PhotographerTenant } from '../types';
import {
  DB_STATS_COLLECTIONS,
  DatabaseStatsReport,
  FIRESTORE_DAILY_READ_LIMIT,
  FIRESTORE_DAILY_WRITE_LIMIT,
  FIRESTORE_DOC_MAX_BYTES,
  FIRESTORE_FREE_LIMIT_BYTES,
  StudioDatabaseStat,
} from '../services/firestoreSync';
import { DEFAULT_TENANT_ID, getPhotographerValidityStatus } from '../services/tenantService';
import {
  exportAnalyticsCsv,
  exportStudioAnalyticsPdf,
} from '../utils/studioReportPdf';

interface DatabaseUsageBoardProps {
  stats: DatabaseStatsReport | null;
  photographers: PhotographerTenant[];
  isLoading?: boolean;
  onManageStudio?: (studio: PhotographerTenant) => void;
}

const STUDIO_ACCENT_PALETTE = [
  { hex: '#f59e0b', bar: 'bg-amber-400', text: 'text-amber-300', dot: 'bg-amber-400', border: 'border-amber-500/30' },
  { hex: '#38bdf8', bar: 'bg-sky-400', text: 'text-sky-300', dot: 'bg-sky-400', border: 'border-sky-500/30' },
  { hex: '#10b981', bar: 'bg-emerald-400', text: 'text-emerald-300', dot: 'bg-emerald-400', border: 'border-emerald-500/30' },
  { hex: '#a78bfa', bar: 'bg-violet-400', text: 'text-violet-300', dot: 'bg-violet-400', border: 'border-violet-500/30' },
  { hex: '#f43f5e', bar: 'bg-rose-400', text: 'text-rose-300', dot: 'bg-rose-400', border: 'border-rose-500/30' },
  { hex: '#22d3ee', bar: 'bg-cyan-400', text: 'text-cyan-300', dot: 'bg-cyan-400', border: 'border-cyan-500/30' },
];

const COLLECTION_COLOR_MAP: Record<string, string> = {
  galleries: '#f59e0b',
  siteConfig: '#38bdf8',
  users: '#a78bfa',
  downloadLogs: '#10b981',
  favoriteLogs: '#f43f5e',
  inquiries: '#22d3ee',
  photographers: '#fb923c',
  studioActivity: '#94a3b8',
};

const PLATFORM_ACCENT = {
  hex: '#94a3b8',
  bar: 'bg-zinc-400',
  text: 'text-zinc-300',
  dot: 'bg-zinc-400',
  border: 'border-white/15',
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.00 KB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(3)} GiB`;
  }
  if (bytes >= 1024 * 1024 * 10) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function formatMbOrKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function formatPct(value: number, decimals = 4): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  if (value >= 1 && decimals > 2) return `${value.toFixed(2)}%`;
  return `${value.toFixed(decimals)}%`;
}

const DarkTooltip: React.FC<{
  active?: boolean;
  payload?: any[];
  label?: string;
  valueFormatter?: (value: number, name: string) => string;
}> = ({ active, payload, label, valueFormatter }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl bg-[#0c0d0f]/95 border border-white/15 px-3 py-2.5 text-xs shadow-2xl backdrop-blur-md">
      {label ? <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1.5">{label}</p> : null}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry?.value || 0);
          const name = String(entry?.name || '');
          return (
            <div key={`${name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-zinc-300">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry?.color || entry?.payload?.color || '#f59e0b' }}
                />
                <span>{name}</span>
              </span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {valueFormatter ? valueFormatter(val, name) : val.toLocaleString('es-MX')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const DatabaseUsageBoard: React.FC<DatabaseUsageBoardProps> = ({
  stats,
  photographers,
  isLoading = false,
  onManageStudio,
}) => {
  const [selectedScope, setSelectedScope] = useState<'global' | string>('global');

  const limitBytes = stats?.limitBytes || FIRESTORE_FREE_LIMIT_BYTES;
  const totalBytes = stats?.totalBytes || 0;
  const freeBytes = stats ? Math.max(0, stats.freeBytes) : limitBytes;
  const usedPlanPct = (totalBytes / limitBytes) * 100;
  const freePlanPct = Math.max(0, 100 - usedPlanPct);
  const cappedCollections = (stats?.collections || []).filter((c) => c.capped);

  const enrichedStudios = useMemo(() => {
    if (!stats) return [];

    const byId = new Map<string, StudioDatabaseStat>();
    for (const item of stats.byStudio || []) {
      byId.set(item.studioId, item);
    }

    const rows: {
      studioId: string;
      tenant?: PhotographerTenant;
      displayName: string;
      subtitle: string;
      isPlatform: boolean;
      stat: StudioDatabaseStat;
      accent: typeof PLATFORM_ACCENT;
    }[] = [];

    const seenIds = new Set<string>();
    const emptyAnalytics = () => ({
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
      usersCount: 0,
      visitsByHour: {},
      hourlyActivity: Array.from({ length: 24 }, (_, idx) => {
        const hour = String(idx).padStart(2, '0');
        return { hour, label: `${hour}h`, visits: 0, downloads: 0, favorites: 0, inquiries: 0 };
      }),
      dailyGrowth: [],
      topGalleries: [],
    });

    for (const p of photographers) {
      seenIds.add(p.id);
      const found = byId.get(p.id);
      const stat: StudioDatabaseStat = found || {
        studioId: p.id,
        isPlatform: false,
        totalDocs: 0,
        totalBytes: 0,
        collections: DB_STATS_COLLECTIONS.map((col) => ({
          collection: col,
          count: 0,
          bytes: 0,
        })),
        analytics: emptyAnalytics(),
      };
      rows.push({
        studioId: p.id,
        tenant: p,
        displayName: p.brandName || p.name || p.id,
        subtitle: `/${p.slug}${p.name ? ` · ${p.name}` : ''}`,
        isPlatform: false,
        stat,
        accent: STUDIO_ACCENT_PALETTE[0],
      });
    }

    for (const item of stats.byStudio || []) {
      if (seenIds.has(item.studioId)) continue;
      if (item.isPlatform) {
        rows.push({
          studioId: '__platform__',
          displayName: 'Plataforma / Sistema',
          subtitle: 'Precios globales, visitas raíz y solicitudes de espacio',
          isPlatform: true,
          stat: item,
          accent: PLATFORM_ACCENT,
        });
      } else {
        rows.push({
          studioId: item.studioId,
          displayName: item.studioId,
          subtitle: 'Registro sin perfil activo en el directorio',
          isPlatform: false,
          stat: item,
          accent: STUDIO_ACCENT_PALETTE[0],
        });
      }
    }

    rows.sort((a, b) => {
      if (a.isPlatform !== b.isPlatform) return a.isPlatform ? 1 : -1;
      if (b.stat.totalBytes !== a.stat.totalBytes) return b.stat.totalBytes - a.stat.totalBytes;
      return a.displayName.localeCompare(b.displayName, 'es');
    });

    let colorIdx = 0;
    return rows.map((row) => {
      if (row.isPlatform) return row;
      const accent = STUDIO_ACCENT_PALETTE[colorIdx % STUDIO_ACCENT_PALETTE.length];
      colorIdx += 1;
      return { ...row, accent };
    });
  }, [stats, photographers]);

  const activeRow =
    selectedScope === 'global'
      ? null
      : enrichedStudios.find((r) => r.studioId === selectedScope) || null;

  const scopeMetrics = useMemo(() => {
    if (!stats) return null;
    if (activeRow) {
      const a = activeRow.stat.analytics;
      return {
        isGlobal: false,
        title: activeRow.displayName,
        subtitle: activeRow.subtitle,
        totalDocs: activeRow.stat.totalDocs,
        storageBytes: activeRow.stat.totalBytes,
        shareOfPlanPct: (activeRow.stat.totalBytes / limitBytes) * 100,
        freeOfPlanPct: Math.max(0, 100 - (activeRow.stat.totalBytes / limitBytes) * 100),
        freeMbRemaining: Math.max(0, limitBytes - activeRow.stat.totalBytes) / (1024 * 1024),
        profileVisits: a.profileVisits,
        galleryViews: a.galleryViewsTotal,
        favoritesCount: a.favoritesCount,
        downloadsCount: a.downloadsCount,
        downloadsZipCount: a.downloadsZipCount,
        downloadsSingleCount: a.downloadsSingleCount,
        galleriesCount: a.galleriesCount,
        totalPhotosCount: a.totalPhotosCount,
        inquiriesCount: a.inquiriesCount,
        collections: activeRow.stat.collections,
        hourlyActivity: a.hourlyActivity,
        dailyGrowth: a.dailyGrowth,
        topGalleries: a.topGalleries,
      };
    }

    const studioRows = enrichedStudios.filter((r) => !r.isPlatform);
    const sum = (getter: (r: (typeof enrichedStudios)[number]) => number) =>
      enrichedStudios.reduce((acc, r) => acc + getter(r), 0);

    return {
      isGlobal: true,
      title: 'StudioPhoto · Panorama Global',
      subtitle: `${studioRows.length} estudios registrados en línea`,
      totalDocs: stats.totalDocs,
      storageBytes: totalBytes,
      shareOfPlanPct: usedPlanPct,
      freeOfPlanPct: freePlanPct,
      freeMbRemaining: freeBytes / (1024 * 1024),
      profileVisits: sum((r) => r.stat.analytics.profileVisits),
      galleryViews: sum((r) => r.stat.analytics.galleryViewsTotal),
      favoritesCount: sum((r) => r.stat.analytics.favoritesCount),
      downloadsCount: sum((r) => r.stat.analytics.downloadsCount),
      downloadsZipCount: sum((r) => r.stat.analytics.downloadsZipCount),
      downloadsSingleCount: sum((r) => r.stat.analytics.downloadsSingleCount),
      galleriesCount: sum((r) => r.stat.analytics.galleriesCount),
      totalPhotosCount: sum((r) => r.stat.analytics.totalPhotosCount),
      inquiriesCount: sum((r) => r.stat.analytics.inquiriesCount),
      collections: stats.collections,
      hourlyActivity: stats.hourlyActivity,
      dailyGrowth: stats.dailyGrowth,
      topGalleries: [],
    };
  }, [stats, activeRow, enrichedStudios, limitBytes, totalBytes, usedPlanPct, freePlanPct, freeBytes]);

  const storagePieData = useMemo(() => {
    if (!scopeMetrics) return [];
    if (scopeMetrics.isGlobal) {
      return enrichedStudios
        .map((r) => ({
          name: r.displayName,
          value: Math.max(0, r.stat.totalBytes),
          color: r.accent.hex,
        }))
        .filter((item) => item.value > 0);
    }
    return scopeMetrics.collections
      .map((c) => ({
        name: c.collection,
        value: Math.max(0, c.bytes),
        color: COLLECTION_COLOR_MAP[c.collection] || '#94a3b8',
      }))
      .filter((item) => item.value > 0);
  }, [scopeMetrics, enrichedStudios]);

  const engagementPieData = useMemo(() => {
    if (!scopeMetrics) return [];
    return [
      { name: 'Visitas perfil', value: scopeMetrics.profileVisits, color: '#38bdf8' },
      { name: 'Vistas galería', value: scopeMetrics.galleryViews, color: '#f59e0b' },
      { name: 'Favoritos', value: scopeMetrics.favoritesCount, color: '#f43f5e' },
      { name: 'Descargas', value: scopeMetrics.downloadsCount, color: '#10b981' },
      { name: 'Consultas', value: scopeMetrics.inquiriesCount, color: '#a78bfa' },
    ].filter((item) => item.value > 0);
  }, [scopeMetrics]);

  const comparativeBarData = useMemo(
    () =>
      enrichedStudios
        .filter((r) => !r.isPlatform)
        .map((r) => ({
          name: r.displayName.length > 16 ? `${r.displayName.slice(0, 15)}…` : r.displayName,
          fullName: r.displayName,
          Visitas: r.stat.analytics.profileVisits,
          Vistas: r.stat.analytics.galleryViewsTotal,
          Favoritos: r.stat.analytics.favoritesCount,
          Descargas: r.stat.analytics.downloadsCount,
          kb: Number((r.stat.totalBytes / 1024).toFixed(2)),
        })),
    [enrichedStudios]
  );

  const peakHourInfo = useMemo(() => {
    if (!scopeMetrics) return null;
    let bestVisits = { label: '—', count: 0 };
    let bestActions = { label: '—', count: 0 };
    for (const p of scopeMetrics.hourlyActivity) {
      if (p.visits > bestVisits.count) {
        bestVisits = { label: p.label, count: p.visits };
      }
      const actions = p.downloads + p.favorites + p.inquiries;
      if (actions > bestActions.count) {
        bestActions = { label: p.label, count: actions };
      }
    }
    return { bestVisits, bestActions };
  }, [scopeMetrics]);

  const totalVisitsTrackedHourly = scopeMetrics
    ? scopeMetrics.hourlyActivity.reduce((s, p) => s + p.visits, 0)
    : 0;

  const handleDownloadPdf = (rowOverride?: (typeof enrichedStudios)[number] | null) => {
    if (!stats || !scopeMetrics) return;
    const targetRow = rowOverride === undefined ? activeRow : rowOverride;
    const isGlobal = !targetRow;
    const a = targetRow?.stat.analytics;
    const targetBytes = targetRow ? targetRow.stat.totalBytes : totalBytes;
    const targetSharePct = (targetBytes / limitBytes) * 100;

    exportStudioAnalyticsPdf({
      title: isGlobal ? 'Informe Global StudioPhoto' : targetRow.displayName,
      subtitle: isGlobal
        ? `${enrichedStudios.filter((r) => !r.isPlatform).length} estudios registrados`
        : targetRow.subtitle,
      isGlobal,
      generatedAt: stats.generatedAt,
      kpis: {
        profileVisits: isGlobal ? scopeMetrics.profileVisits : a?.profileVisits || 0,
        galleryViews: isGlobal ? scopeMetrics.galleryViews : a?.galleryViewsTotal || 0,
        favoritesCount: isGlobal ? scopeMetrics.favoritesCount : a?.favoritesCount || 0,
        downloadsCount: isGlobal ? scopeMetrics.downloadsCount : a?.downloadsCount || 0,
        galleriesCount: isGlobal ? scopeMetrics.galleriesCount : a?.galleriesCount || 0,
        totalPhotosCount: isGlobal ? scopeMetrics.totalPhotosCount : a?.totalPhotosCount || 0,
        inquiriesCount: isGlobal ? scopeMetrics.inquiriesCount : a?.inquiriesCount || 0,
        storageBytes: targetBytes,
        shareOfPlanPct: targetSharePct,
        freeOfPlanPct: Math.max(0, 100 - targetSharePct),
        totalDocs: isGlobal ? stats.totalDocs : targetRow.stat.totalDocs,
        freeMbRemaining: Math.max(0, limitBytes - targetBytes) / (1024 * 1024),
      },
      collections: isGlobal ? stats.collections : targetRow.stat.collections,
      hourlyActivity: isGlobal ? stats.hourlyActivity : a?.hourlyActivity || [],
      dailyGrowth: isGlobal ? stats.dailyGrowth : a?.dailyGrowth || [],
      comparativeStudios: isGlobal
        ? enrichedStudios.map((r) => ({
            name: r.displayName,
            visits: r.stat.analytics.profileVisits,
            views: r.stat.analytics.galleryViewsTotal,
            favorites: r.stat.analytics.favoritesCount,
            downloads: r.stat.analytics.downloadsCount,
            bytes: r.stat.totalBytes,
          }))
        : undefined,
      topGalleries: !isGlobal ? a?.topGalleries : undefined,
      docsReadCount: stats.docsReadCount,
    });
  };

  const handleDownloadCsv = () => {
    if (!stats) return;
    if (activeRow) {
      exportAnalyticsCsv({
        filename: `reporte-${activeRow.studioId}.csv`,
        headers: ['Colección', 'Documentos', 'Bytes', 'KB', '% del estudio'],
        rows: activeRow.stat.collections.map((c) => [
          c.collection,
          c.count,
          c.bytes,
          (c.bytes / 1024).toFixed(2),
          activeRow.stat.totalBytes > 0
            ? `${((c.bytes / activeRow.stat.totalBytes) * 100).toFixed(2)}%`
            : '0%',
        ]),
      });
      return;
    }
    exportAnalyticsCsv({
      filename: 'reporte-global-studiophoto.csv',
      headers: [
        'Estudio',
        'ID',
        'Docs',
        'KB Usados',
        '% del Usado',
        '% Plan 1 GiB',
        'Visitas Perfil',
        'Vistas Galería',
        'Favoritos',
        'Descargas',
        'Consultas',
        'Galerías',
        'Fotos',
      ],
      rows: enrichedStudios.map((r) => [
        r.displayName,
        r.studioId,
        r.stat.totalDocs,
        (r.stat.totalBytes / 1024).toFixed(2),
        totalBytes > 0 ? `${((r.stat.totalBytes / totalBytes) * 100).toFixed(2)}%` : '0%',
        `${((r.stat.totalBytes / limitBytes) * 100).toFixed(4)}%`,
        r.stat.analytics.profileVisits,
        r.stat.analytics.galleryViewsTotal,
        r.stat.analytics.favoritesCount,
        r.stat.analytics.downloadsCount,
        r.stat.analytics.inquiriesCount,
        r.stat.analytics.galleriesCount,
        r.stat.analytics.totalPhotosCount,
      ]),
    });
  };

  const generatedLabel = stats?.generatedAt
    ? new Date(stats.generatedAt).toLocaleString('es-MX', {
        timeZone: 'America/Mexico_City',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const heaviestPct = stats?.heaviestDoc
    ? (stats.heaviestDoc.bytes / FIRESTORE_DOC_MAX_BYTES) * 100
    : 0;

  return (
    <div className="space-y-6">
      {/* Scope Filter & Report Export Bar */}
      <div className="p-4 rounded-2xl bg-[#181a1f] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 mr-1">
            Vista de Reporte:
          </span>
          <button
            type="button"
            onClick={() => setSelectedScope('global')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider transition-all ${
              selectedScope === 'global'
                ? 'bg-amber-500 text-black font-semibold'
                : 'bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
          >
            Global ({enrichedStudios.filter((r) => !r.isPlatform).length})
          </button>
          {enrichedStudios
            .filter((r) => !r.isPlatform)
            .map((r) => (
              <button
                key={r.studioId}
                type="button"
                onClick={() => setSelectedScope(r.studioId)}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all inline-flex items-center gap-1.5 ${
                  selectedScope === r.studioId
                    ? 'bg-white text-black font-semibold'
                    : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${r.accent.dot}`} />
                <span>{r.displayName}</span>
              </button>
            ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {generatedLabel && (
            <span className="text-[10px] font-mono text-zinc-400 mr-1">
              Caché: {generatedLabel} · {stats?.docsReadCount || 0} lecturas
              {stats?.syncedStudiosCount && stats.syncedStudiosCount > 0 ? (
                <span className="text-emerald-400 ml-1.5">
                  · Totales sincronizados en portada ({stats.syncedStudiosCount})
                </span>
              ) : null}
            </span>
          )}
          <button
            type="button"
            disabled={!stats}
            onClick={() => handleDownloadPdf()}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{activeRow ? `PDF ${activeRow.displayName}` : 'PDF Global'}</span>
          </button>
          <button
            type="button"
            disabled={!stats}
            onClick={handleDownloadCsv}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-200 text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-black/40 border border-white/5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
            Documentos ({scopeMetrics?.isGlobal ? 'Global' : 'Estudio'})
          </span>
          <span className="font-editorial text-3xl text-white tabular-nums mt-1 block">
            {scopeMetrics ? scopeMetrics.totalDocs : '—'}
          </span>
          <span className="text-[10px] font-mono text-zinc-400 mt-1 block">
            {scopeMetrics ? `${scopeMetrics.galleriesCount} galerías · ${scopeMetrics.totalPhotosCount} fotos` : '—'}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-black/40 border border-white/5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
            Espacio Ocupado
          </span>
          <span className="font-editorial text-3xl text-amber-300 tabular-nums mt-1 block">
            {scopeMetrics ? formatBytes(scopeMetrics.storageBytes) : '—'}
          </span>
          <span className="text-[10px] font-mono text-zinc-400 mt-1 block">
            {scopeMetrics ? `${formatPct(scopeMetrics.shareOfPlanPct, 4)} del plan de 1 GiB` : '—'}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-black/40 border border-emerald-500/20">
          <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400/90 block">
            Espacio Libre (1 GiB)
          </span>
          <span className="font-editorial text-3xl text-emerald-300 tabular-nums mt-1 block">
            {scopeMetrics ? `${scopeMetrics.freeMbRemaining.toFixed(2)} MB` : '—'}
          </span>
          <span className="text-[10px] font-mono text-emerald-400/80 mt-1 block">
            {scopeMetrics ? `${scopeMetrics.freeOfPlanPct.toFixed(4)}% disponible` : '—'}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-black/40 border border-white/5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
            Interacción Total
          </span>
          <span className="font-editorial text-3xl text-sky-300 tabular-nums mt-1 block">
            {scopeMetrics
              ? (
                  scopeMetrics.profileVisits +
                  scopeMetrics.galleryViews +
                  scopeMetrics.favoritesCount +
                  scopeMetrics.downloadsCount
                ).toLocaleString('es-MX')
              : '—'}
          </span>
          <span className="text-[10px] font-mono text-zinc-400 mt-1 block">
            {scopeMetrics
              ? `${scopeMetrics.profileVisits} visitas · ${scopeMetrics.downloadsCount} desc.`
              : '—'}
          </span>
        </div>
      </div>

      {/* Compact Engagement Mini Metrics */}
      {scopeMetrics && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5 flex items-center gap-2.5">
            <Users className="w-4 h-4 text-sky-400 shrink-0" />
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Visitas Perfil</p>
              <p className="text-sm font-semibold text-white tabular-nums">{scopeMetrics.profileVisits}</p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5 flex items-center gap-2.5">
            <Eye className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Vistas Galería</p>
              <p className="text-sm font-semibold text-white tabular-nums">{scopeMetrics.galleryViews}</p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5 flex items-center gap-2.5">
            <Heart className="w-4 h-4 text-rose-400 shrink-0" />
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Favoritos</p>
              <p className="text-sm font-semibold text-white tabular-nums">{scopeMetrics.favoritesCount}</p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5 flex items-center gap-2.5">
            <Download className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Descargas</p>
              <p className="text-sm font-semibold text-white tabular-nums">
                {scopeMetrics.downloadsCount}{' '}
                <span className="text-[10px] font-normal text-zinc-400">
                  ({scopeMetrics.downloadsZipCount} ZIP)
                </span>
              </p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5 flex items-center gap-2.5 col-span-2 sm:col-span-1">
            <Inbox className="w-4 h-4 text-violet-400 shrink-0" />
            <div>
              <p className="text-[10px] font-mono uppercase text-zinc-500">Consultas</p>
              <p className="text-sm font-semibold text-white tabular-nums">{scopeMetrics.inquiriesCount}</p>
            </div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      {stats && scopeMetrics && (
        <div className="space-y-4">
          {/* Row 1: Two Pie/Donut Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                    <PieChartIcon className="w-3.5 h-3.5" />
                    Gráfica de Pastel · Base de Datos
                  </span>
                  <h4 className="font-editorial text-lg text-white">
                    {scopeMetrics.isGlobal ? 'Espacio por Estudio' : 'Espacio por Colección'}
                  </h4>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">
                  {formatBytes(scopeMetrics.storageBytes)}
                </span>
              </div>

              {storagePieData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-zinc-500">
                  Sin datos de almacenamiento registrados aún.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={storagePieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {storagePieData.map((entry, idx) => (
                            <Cell key={`st-${idx}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={
                            <DarkTooltip valueFormatter={(v) => formatBytes(v)} />
                          }
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {storagePieData.map((item) => {
                      const pct =
                        scopeMetrics.storageBytes > 0
                          ? (item.value / scopeMetrics.storageBytes) * 100
                          : 0;
                      return (
                        <div key={item.name} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-zinc-300 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="font-mono text-[11px] text-zinc-200 tabular-nums shrink-0">
                            {pct.toFixed(1)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-sky-400 flex items-center gap-1.5">
                    <PieChartIcon className="w-3.5 h-3.5" />
                    Gráfica de Pastel · Interacción
                  </span>
                  <h4 className="font-editorial text-lg text-white">
                    Mezcla de Actividad del Público
                  </h4>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">
                  {engagementPieData.reduce((s, i) => s + i.value, 0)} eventos
                </span>
              </div>

              {engagementPieData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-zinc-500">
                  Aún sin actividad registrada para este filtro.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={engagementPieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {engagementPieData.map((entry, idx) => (
                            <Cell key={`en-${idx}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<DarkTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2 text-xs">
                    {engagementPieData.map((item) => {
                      const totalEng = engagementPieData.reduce((s, i) => s + i.value, 0);
                      const pct = totalEng > 0 ? (item.value / totalEng) * 100 : 0;
                      return (
                        <div key={item.name} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-zinc-300 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="font-mono text-[11px] text-zinc-200 tabular-nums shrink-0">
                            {item.value} ({pct.toFixed(1)}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Peak Hours Chart (CDMX) */}
          <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Horarios de Mayor Tráfico (Hora CDMX · 00h – 23h)
                </span>
                <h4 className="font-editorial text-xl text-white">
                  ¿A qué hora se visitan y usan más los espacios?
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                <span className="text-sky-300">
                  Hora pico visitas: {peakHourInfo?.bestVisits.count ? `${peakHourInfo.bestVisits.label} (${peakHourInfo.bestVisits.count})` : 'Recopilando'}
                </span>
                <span className="text-amber-300">
                  Hora pico desc./fav.: {peakHourInfo?.bestActions.count ? `${peakHourInfo.bestActions.label} (${peakHourInfo.bestActions.count})` : 'Sin datos'}
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scopeMetrics.hourlyActivity} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#a1a1aa', fontSize: 10 }} axisLine={false} tickLine={false} interval={1} />
                  <YAxis allowDecimals={false} tick={{ fill: '#a1a1aa', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#d4d4d8' }} />
                  <Bar dataKey="visits" name="Visitas" stackId="a" fill="#38bdf8" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="favorites" name="Favoritos" stackId="a" fill="#f43f5e" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="downloads" name="Descargas" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {totalVisitsTrackedHourly === 0 && (
              <p className="text-[11px] text-zinc-400 font-light">
                Descargas y favoritos ya muestran su historial horario real. El registro por hora de nuevas <strong className="text-zinc-200">visitas</strong> acaba de activarse (sin crear documentos ni lecturas extra) y se irá llenando automáticamente con cada sesión nueva.
              </p>
            )}
          </div>

          {/* Row 3: Cumulative Linear Growth of Downloads & Favorites */}
          <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Crecimiento Lineal Acumulado
                </span>
                <h4 className="font-editorial text-xl text-white">
                  Evolución de Descargas, Favoritos y Consultas
                </h4>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                {scopeMetrics.dailyGrowth.length} días con actividad
              </span>
            </div>

            {scopeMetrics.dailyGrowth.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-zinc-500">
                Sin fechas históricas de descargas o favoritos aún para trazar la curva.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={scopeMetrics.dailyGrowth} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradDownloads" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradFavorites" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="shortLabel" tick={{ fill: '#a1a1aa', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#a1a1aa', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<DarkTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '11px', color: '#d4d4d8' }} />
                    <Area
                      type="monotone"
                      dataKey="cumDownloads"
                      name="Descargas acumuladas"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      fill="url(#gradDownloads)"
                    />
                    <Area
                      type="monotone"
                      dataKey="cumFavorites"
                      name="Favoritos acumulados"
                      stroke="#f43f5e"
                      strokeWidth={2.5}
                      fill="url(#gradFavorites)"
                    />
                    <Area
                      type="monotone"
                      dataKey="cumInquiries"
                      name="Consultas acumuladas"
                      stroke="#a78bfa"
                      strokeWidth={2}
                      fill="none"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Row 4: Comparative Chart Across All Studios (Global View) */}
          {scopeMetrics.isGlobal && comparativeBarData.length > 0 && (
            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 space-y-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5" />
                  Comparativa General entre Espacios
                </span>
                <h4 className="font-editorial text-xl text-white">
                  Rendimiento Comparado por Estudio
                </h4>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparativeBarData} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#d4d4d8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#a1a1aa', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                    <Legend wrapperStyle={{ fontSize: '11px', color: '#d4d4d8' }} />
                    <Bar dataKey="Visitas" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Vistas" name="Vistas galería" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Favoritos" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Descargas" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Top Galleries Table when viewing an individual studio */}
          {!scopeMetrics.isGlobal && scopeMetrics.topGalleries.length > 0 && (
            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                    <Images className="w-3.5 h-3.5" />
                    Colecciones Destacadas de {scopeMetrics.title}
                  </span>
                  <h4 className="font-editorial text-lg text-white">
                    Galerías con mayor interacción
                  </h4>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[10px] font-mono uppercase text-zinc-400 border-b border-white/10">
                    <tr>
                      <th className="py-2 pr-3">Galería</th>
                      <th className="py-2 px-3">Categoría</th>
                      <th className="py-2 px-3 text-right">Fotos</th>
                      <th className="py-2 px-3 text-right">Vistas</th>
                      <th className="py-2 px-3 text-right">Favoritos</th>
                      <th className="py-2 px-3 text-right">Descargas</th>
                      <th className="py-2 pl-3 text-right">Acceso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {scopeMetrics.topGalleries.map((g) => (
                      <tr key={g.id} className="text-zinc-200">
                        <td className="py-2.5 pr-3 font-medium text-white">{g.title}</td>
                        <td className="py-2.5 px-3 text-zinc-400">{g.category}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{g.photosCount}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-amber-300 tabular-nums">{g.viewsCount}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-rose-300 tabular-nums">{g.favoritesCount}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-300 tabular-nums">{g.downloadsCount}</td>
                        <td className="py-2.5 pl-3 text-right font-mono text-[10px] uppercase">
                          {g.isPrivate ? (
                            <span className="text-rose-300">Privada</span>
                          ) : (
                            <span className="text-emerald-300">Pública</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Global Collections Breakdown */}
          <div className="p-4 rounded-2xl bg-[#181a1f] border border-white/5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-mono uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-amber-400" />
                Distribución del espacio ocupado ({formatBytes(totalBytes)})
              </span>
              <span className="font-mono text-emerald-400">
                Libre en plan gratuito: {formatMbOrKb(freeBytes)} ({freePlanPct.toFixed(4)}%)
              </span>
            </div>

            <div className="h-3 w-full rounded-full bg-black/60 border border-white/10 overflow-hidden flex">
              {totalBytes > 0 ? (
                enrichedStudios.map((row) => {
                  const sharePct = (row.stat.totalBytes / totalBytes) * 100;
                  if (sharePct <= 0) return null;
                  return (
                    <div
                      key={row.studioId}
                      title={`${row.displayName}: ${formatBytes(row.stat.totalBytes)} (${sharePct.toFixed(2)}%)`}
                      className={`${row.accent.bar} h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full`}
                      style={{ width: `${Math.max(sharePct, 0.8)}%` }}
                    />
                  );
                })
              ) : (
                <div className="h-full w-full bg-white/5" />
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 pt-1">
              {scopeMetrics.collections.map((c) => {
                const colSharePct =
                  scopeMetrics.storageBytes > 0
                    ? (c.bytes / scopeMetrics.storageBytes) * 100
                    : 0;
                return (
                  <div
                    key={c.collection}
                    className="p-2.5 rounded-xl bg-black/35 border border-white/5 space-y-0.5"
                  >
                    <span className="text-[9px] font-mono uppercase text-zinc-400 block truncate">
                      {c.collection}
                    </span>
                    <p className="text-xs font-semibold text-white tabular-nums">
                      {c.count}
                      {c.capped ? '+' : ''} docs
                    </p>
                    <p className="text-[10px] font-mono text-zinc-400 tabular-nums">
                      {formatBytes(c.bytes)}
                    </p>
                    <p className="text-[9px] font-mono text-amber-300/80 tabular-nums">
                      {colSharePct.toFixed(1)}%
                    </p>
                  </div>
                );
              })}
            </div>

            {cappedCollections.length > 0 && (
              <p className="text-[11px] text-zinc-400 font-light">
                Para proteger la cuota diaria gratuita de lecturas en Firestore, cada colección lee un máximo de 200 documentos. En el tope actual:{' '}
                <span className="font-mono text-amber-300">
                  {cappedCollections.map((c) => c.collection).join(', ')}
                </span>
                .
              </p>
            )}
          </div>

          {/* Free Tier Quota Monitor: Firestore + Vercel Hobby */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-black/35 border border-emerald-500/20 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Firestore · Plan Gratuito (Spark / Enterprise)
                </span>
                <a
                  href="https://console.firebase.google.com/project/gen-lang-client-0708350282/firestore/databases/ai-studio-lenteabiertomxpo-af97de98-2490-4ff9-a4f5-856c77a23e4e/usage"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-mono text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
                >
                  <span>Consola Firebase</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-zinc-300">Almacenamiento BD</span>
                    <span className="text-emerald-300">
                      {formatMbOrKb(totalBytes)} / 1,024 MB ({usedPlanPct.toFixed(4)}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(usedPlanPct > 0 ? 1 : 0, usedPlanPct))}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-zinc-300">Costo de este reporte (lecturas)</span>
                    <span className="text-sky-300">
                      {stats.docsReadCount} / {FIRESTORE_DAILY_READ_LIMIT.toLocaleString('es-MX')} día (
                      {((stats.docsReadCount / FIRESTORE_DAILY_READ_LIMIT) * 100).toFixed(2)}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(1, (stats.docsReadCount / FIRESTORE_DAILY_READ_LIMIT) * 100))}%` }}
                    />
                  </div>
                </div>

                {stats.heaviestDoc && (
                  <div className="pt-1 flex items-start justify-between gap-3 text-[11px] font-mono border-t border-white/5">
                    <span className="text-zinc-400 flex items-center gap-1.5">
                      {heaviestPct >= 75 && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      <span>Doc. más pesado (límite 1 MB):</span>
                    </span>
                    <span className={heaviestPct >= 75 ? 'text-amber-300 text-right' : 'text-zinc-200 text-right'}>
                      {formatBytes(stats.heaviestDoc.bytes)} ({heaviestPct.toFixed(1)}%)
                      <span className="block text-[10px] text-zinc-500">
                        {stats.heaviestDoc.collection} · {stats.heaviestDoc.label.slice(0, 26)}
                      </span>
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-zinc-400 font-light pt-1">
                  Referencia diaria: <strong className="text-zinc-200">{FIRESTORE_DAILY_READ_LIMIT.toLocaleString('es-MX')} lecturas</strong> y <strong className="text-zinc-200">{FIRESTORE_DAILY_WRITE_LIMIT.toLocaleString('es-MX')} escrituras</strong> gratuitas (reinicio medianoche PT / ~02:00 AM CDMX). Este tablero guarda caché de sesión para no repetir lecturas al cambiar de pestaña.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-black/35 border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-300 flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-amber-400" />
                  Vercel · Plan Gratuito (Hobby) — Referencia
                </span>
                <a
                  href="https://vercel.com/dashboard"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-mono text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
                >
                  <span>Panel Vercel</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5">
                  <span className="text-[10px] font-mono uppercase text-zinc-500 block">Ancho de Banda</span>
                  <span className="text-sm font-semibold text-white">100 GB / mes</span>
                  <span className="text-[10px] text-zinc-400 block mt-0.5">Fotos se sirven directo desde Google Drive</span>
                </div>
                <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5">
                  <span className="text-[10px] font-mono uppercase text-zinc-500 block">Funciones Serverless</span>
                  <span className="text-sm font-semibold text-white">1M invoc. / mes</span>
                  <span className="text-[10px] text-zinc-400 block mt-0.5">2 rutas: /api/download y /api/newsletter-digest</span>
                </div>
                <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5">
                  <span className="text-[10px] font-mono uppercase text-zinc-500 block">Cron Boletín Diario</span>
                  <span className="text-sm font-semibold text-emerald-300">~90 ejec. / mes</span>
                  <span className="text-[10px] text-zinc-400 block mt-0.5">3 disparos/día (09, 14 y 20h CDMX)</span>
                </div>
                <div className="p-3 rounded-xl bg-[#181a1f] border border-white/5">
                  <span className="text-[10px] font-mono uppercase text-zinc-500 block">Ahorro de Cuota</span>
                  <span className="text-sm font-semibold text-amber-300">Activo</span>
                  <span className="text-[10px] text-zinc-400 block mt-0.5">Sin polling, limit(200) y caché 20 min</span>
                </div>
              </div>

              <p className="text-[11px] text-zinc-400 font-light">
                Nota: los valores de Vercel muestran los límites oficiales de referencia de tu plan Hobby (no consultan su API de facturación privada). Usa el enlace <strong className="text-zinc-200">Panel Vercel</strong> para ver el consumo exacto en tiempo real.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Per-Studio Detailed Cards */}
      <div className="pt-6 border-t border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Desglose Individual por Estudio
            </span>
            <h3 className="font-editorial text-xl sm:text-2xl text-white mt-0.5">
              Consumo de Base de Datos por Fotógrafo
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Documentos, peso por colección, participación sobre el espacio ocupado, porcentaje del plan gratuito (1 GiB), espacio libre y descarga de PDF individual.
            </p>
          </div>
          {isLoading && (
            <span className="text-[11px] font-mono text-amber-300">Actualizando métricas...</span>
          )}
        </div>

        {!stats ? (
          <div className="p-8 rounded-2xl bg-black/30 border border-white/5 text-center text-xs text-zinc-400">
            {isLoading
              ? 'Calculando el consumo y las gráficas por estudio en Firestore...'
              : 'Presiona "Refrescar" para cargar el desglose y las gráficas.'}
          </div>
        ) : (
          <div className="space-y-4">
            {enrichedStudios.map((row) => {
              const studioBytes = row.stat.totalBytes;
              const shareOfUsedPct = totalBytes > 0 ? (studioBytes / totalBytes) * 100 : 0;
              const shareOfPlanPct = (studioBytes / limitBytes) * 100;
              const studioFreeVsPlanBytes = Math.max(0, limitBytes - studioBytes);
              const studioFreeVsPlanPct = Math.max(0, 100 - shareOfPlanPct);
              const validity = row.tenant ? getPhotographerValidityStatus(row.tenant) : null;

              return (
                <div
                  key={row.studioId}
                  className={`p-5 rounded-2xl bg-[#181a1f] border ${row.accent.border} space-y-4`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${row.accent.dot}`} />
                        {row.isPlatform ? (
                          <Server className="w-4 h-4 text-zinc-400 shrink-0" />
                        ) : null}
                        <h4 className="font-editorial text-xl text-white truncate">
                          {row.displayName}
                        </h4>
                        {row.studioId === DEFAULT_TENANT_ID && (
                          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300/90">
                            · Fundador
                          </span>
                        )}
                        {validity && (
                          <span
                            className={`text-[10px] font-mono uppercase tracking-wider ${
                              validity.isActive ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            · {validity.isActive ? 'Activo' : validity.reason === 'paused' ? 'Pausado' : 'Vencido'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-zinc-400 truncate">{row.subtitle}</p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 shrink-0">
                      <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/5">
                        <span className="text-[9px] font-mono uppercase text-zinc-500 block">Docs</span>
                        <span className="text-sm font-semibold text-white tabular-nums">
                          {row.stat.totalDocs}
                        </span>
                      </div>

                      <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/5">
                        <span className="text-[9px] font-mono uppercase text-zinc-500 block">Ocupado</span>
                        <span className={`text-sm font-semibold tabular-nums ${row.accent.text}`}>
                          {formatBytes(studioBytes)}
                        </span>
                      </div>

                      <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/5">
                        <span className="text-[9px] font-mono uppercase text-zinc-500 block">% del usado</span>
                        <span className="text-sm font-semibold text-white tabular-nums">
                          {shareOfUsedPct.toFixed(1)}%
                        </span>
                      </div>

                      <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/5">
                        <span className="text-[9px] font-mono uppercase text-zinc-500 block">% del 1 GiB</span>
                        <span className="text-sm font-semibold text-amber-300 tabular-nums">
                          {formatPct(shareOfPlanPct, 4)}
                        </span>
                      </div>

                      <div className="px-3 py-2 rounded-xl bg-black/40 border border-emerald-500/20 col-span-2 sm:col-span-1">
                        <span className="text-[9px] font-mono uppercase text-emerald-400/90 block">Libre (1 GiB)</span>
                        <span className="text-sm font-semibold text-emerald-300 tabular-nums">
                          {studioFreeVsPlanPct.toFixed(4)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-black/60 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.accent.bar} transition-all duration-500`}
                        style={{
                          width: `${Math.min(100, Math.max(studioBytes > 0 ? 1 : 0, shareOfUsedPct))}%`,
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-400">
                      <span>
                        Visitas: <strong className="text-sky-300">{row.stat.analytics.profileVisits}</strong> · Vistas: <strong className="text-amber-300">{row.stat.analytics.galleryViewsTotal}</strong> · Favoritos: <strong className="text-rose-300">{row.stat.analytics.favoritesCount}</strong> · Descargas: <strong className="text-emerald-300">{row.stat.analytics.downloadsCount}</strong>
                      </span>
                      <span>
                        Disponible vs 1 GiB: <strong className="text-emerald-300">{formatMbOrKb(studioFreeVsPlanBytes)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                    {row.stat.collections.map((c) => {
                      const colPctOfStudio = studioBytes > 0 ? (c.bytes / studioBytes) * 100 : 0;
                      const isEmpty = c.count === 0;
                      return (
                        <div
                          key={c.collection}
                          className={`p-2.5 rounded-xl border space-y-0.5 ${
                            isEmpty
                              ? 'bg-black/20 border-white/[0.04] opacity-60'
                              : 'bg-black/45 border-white/10'
                          }`}
                        >
                          <span className="text-[9px] font-mono uppercase text-zinc-400 block truncate">
                            {c.collection}
                          </span>
                          <p className="text-xs font-semibold text-white tabular-nums">
                            {c.count} {c.count === 1 ? 'doc' : 'docs'}
                          </p>
                          <p className="text-[10px] font-mono text-zinc-400 tabular-nums">
                            {formatBytes(c.bytes)}
                          </p>
                          <p className={`text-[9px] font-mono tabular-nums ${isEmpty ? 'text-zinc-600' : row.accent.text}`}>
                            {colPctOfStudio.toFixed(1)}%
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-1 flex flex-wrap items-center justify-end gap-4">
                    {!row.isPlatform && (
                      <button
                        type="button"
                        onClick={() => setSelectedScope(row.studioId)}
                        className="text-[11px] font-mono uppercase tracking-wider text-sky-400 hover:text-sky-300 transition-colors"
                      >
                        Ver gráficas de {row.displayName}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(row)}
                      className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      <span>Descargar PDF</span>
                    </button>
                    {onManageStudio && row.tenant && (
                      <button
                        type="button"
                        onClick={() => onManageStudio(row.tenant!)}
                        className="text-[11px] font-mono uppercase tracking-wider text-amber-400 hover:text-amber-300 transition-colors"
                      >
                        Abrir editor →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
