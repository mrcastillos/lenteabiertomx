import React, { useState, useEffect, useMemo } from 'react';
import {
  Globe,
  Sliders,
  Inbox,
  Database,
  LogOut,
  Eye,
  ExternalLink,
  RefreshCw,
  Trash2,
  UserPlus,
  Mail,
  Phone,
  MapPin,
  Clock,
  BookOpen,
  Copy,
  Check,
  Tag,
  Send,
  AlertCircle,
} from 'lucide-react';
import { auth } from '../services/firebase';
import {
  BookingInquiry,
  Gallery,
  PhotographerTenant,
  PlatformPricingConfig,
  SiteContentConfig,
} from '../types';
import {
  DEFAULT_TENANT_ID,
  PLATFORM_BASE_URL,
  PLATFORM_INQUIRIES_TENANT_ID,
  getTenantPublicUrl,
  getTenantSectionUrl,
  sanitizePhotographerSlug,
  setActiveTenantId,
} from '../services/tenantService';
import {
  subscribeToGalleries,
  subscribeToSiteContent,
  subscribeToInquiries,
  saveGalleryToCloud,
  deleteGalleryFromCloud,
  saveSiteContentToCloud,
  savePhotographerToCloud,
  deleteInquiryFromCloud,
  getDatabaseStatsFromCloud,
  DatabaseCollectionStat,
} from '../services/firestoreSync';
import { createDefaultSiteContent, DEFAULT_SITE_CONTENT, saveGalleries, saveSiteContent } from '../services/storage';
import { emitCloudStatus, formatFirestoreErrorReason } from '../services/cloudFeedback';
import { PhotographerManager, PhotographerPrefillRequest } from './PhotographerManager';
import { PlatformPricingManager } from './PlatformPricingManager';
import { FirebaseAuthBanner } from './FirebaseAuthBanner';
import { AdminPanel } from './AdminPanel';
import { ThemedCameraIcon } from './ThemedCameraIcon';
import { DangerConfirmModal } from './DangerConfirmModal';

interface RootAdminConsoleProps {
  photographers: PhotographerTenant[];
  platformPricing: PlatformPricingConfig;
  onSavePlatformPricing: (nextPricing: PlatformPricingConfig) => Promise<void>;
  onLockAdmin: () => void;
  onPreviewLanding: () => void;
}

type RootTab = 'spaces' | 'pricing' | 'studioEditor' | 'leads' | 'database';

export const RootAdminConsole: React.FC<RootAdminConsoleProps> = ({
  photographers,
  platformPricing,
  onSavePlatformPricing,
  onLockAdmin,
  onPreviewLanding,
}) => {
  const [activeTab, setActiveTab] = useState<RootTab>('spaces');
  const [copiedManualLink, setCopiedManualLink] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string>(DEFAULT_TENANT_ID);
  const [prefillFromLead, setPrefillFromLead] = useState<PhotographerPrefillRequest | null>(null);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);

  // Live tenant-scoped data for Studio Editor tab
  const selectedTenant = useMemo(
    () =>
      photographers.find((p) => p.id === selectedTenantId) ||
      photographers[0] || {
        id: DEFAULT_TENANT_ID,
        slug: DEFAULT_TENANT_ID,
        name: 'Martín Castillo',
        brandName: 'Lente Abierto MX',
        email: 'casm830903@gmail.com',
        active: true,
        isDefault: true,
        createdAt: '2025-01-01T00:00:00Z',
      },
    [photographers, selectedTenantId]
  );

  const [tenantGalleries, setTenantGalleries] = useState<Gallery[]>([]);
  const [tenantSiteContent, setTenantSiteContent] = useState<SiteContentConfig>(() =>
    selectedTenant.id === DEFAULT_TENANT_ID
      ? DEFAULT_SITE_CONTENT
      : createDefaultSiteContent({
          brandName: selectedTenant.brandName,
          photographerName: selectedTenant.name,
          email: selectedTenant.email,
          phone: selectedTenant.phone,
          whatsapp: selectedTenant.whatsapp,
          instagramHandle: selectedTenant.instagramHandle,
          locationTitle: selectedTenant.location,
        })
  );
  // Platform Space Requests ("Adquiere tu espacio")
  const [platformLeads, setPlatformLeads] = useState<BookingInquiry[]>([]);
  const [deleteLeadTarget, setDeleteLeadTarget] = useState<BookingInquiry | null>(null);
  const [isDeletingLead, setIsDeletingLead] = useState(false);

  // Global Firestore stats
  const [dbStats, setDbStats] = useState<{
    collections: DatabaseCollectionStat[];
    totalDocs: number;
    totalBytes: number;
  } | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [smtpActionLoading, setSmtpActionLoading] = useState<'test_smtp' | 'run_digest' | null>(null);
  const [smtpDiagnostic, setSmtpDiagnostic] = useState<{
    ok: boolean;
    message: string;
    details?: string;
  } | null>(null);

  // Subscribe to selected photographer resources when editing a studio
  useEffect(() => {
    setActiveTenantId(selectedTenant.id);

    const unsubGal = subscribeToGalleries(
      (list) => setTenantGalleries(list),
      undefined,
      selectedTenant.id
    );
    const unsubContent = subscribeToSiteContent(
      (cfg) => setTenantSiteContent(cfg),
      selectedTenant.id,
      selectedTenant
    );

    return () => {
      unsubGal();
      unsubContent();
    };
  }, [selectedTenant.id]);

  // Subscribe to root platform space requests
  useEffect(() => {
    const unsubLeads = subscribeToInquiries(
      (list) => setPlatformLeads(list),
      PLATFORM_INQUIRIES_TENANT_ID
    );
    return () => unsubLeads();
  }, [firebaseUid]);

  // Load DB stats on entering database tab
  useEffect(() => {
    if (activeTab === 'database' && !dbStats && !isLoadingStats) {
      setIsLoadingStats(true);
      getDatabaseStatsFromCloud()
        .then(setDbStats)
        .finally(() => setIsLoadingStats(false));
    }
  }, [activeTab]);

  const handleSaveTenantGalleries = async (nextGalleries: Gallery[]) => {
    const prevById = new Map(tenantGalleries.map((item) => [item.id, item]));
    const changed = nextGalleries.filter((g) => {
      const prev = prevById.get(g.id);
      return !prev || JSON.stringify(prev) !== JSON.stringify(g);
    });

    setTenantGalleries(nextGalleries);
    setActiveTenantId(selectedTenant.id);
    saveGalleries(nextGalleries);

    for (const g of changed) {
      await saveGalleryToCloud(
        { ...g, photographerId: g.photographerId || selectedTenant.id },
        selectedTenant.id
      );
    }
    if (changed.length > 0) {
      emitCloudStatus({
        type: 'success',
        title: `Galerías actualizadas (${selectedTenant.brandName})`,
        message: 'Los cambios se sincronizaron en Firestore.',
      });
    }
  };

  const handleDeleteTenantGallery = async (galleryId: string) => {
    await deleteGalleryFromCloud(galleryId, selectedTenant.id);
    const updated = tenantGalleries.filter((g) => g.id !== galleryId);
    setTenantGalleries(updated);
    setActiveTenantId(selectedTenant.id);
    saveGalleries(updated);
    emitCloudStatus({
      type: 'success',
      title: 'Galería eliminada',
      message: `Se eliminó la galería de ${selectedTenant.brandName}.`,
    });
  };

  const handleSaveTenantSiteContent = async (updated: SiteContentConfig) => {
    setTenantSiteContent(updated);
    setActiveTenantId(selectedTenant.id);
    saveSiteContent(updated, true);

    await saveSiteContentToCloud(updated, selectedTenant.id);

    // Mirror contact & identity updates back to photographer tenant record so root table & studio stay synchronized
    const rawWa = (updated.contact?.whatsapp || updated.contact?.phone || selectedTenant.whatsapp || '').replace(/\D+/g, '');
    const normalizedWa = rawWa.length === 10 ? `52${rawWa}` : rawWa;
    await savePhotographerToCloud({
      ...selectedTenant,
      name: updated.biography?.photographerName || selectedTenant.name,
      brandName: updated.general?.brandName || selectedTenant.brandName,
      email: updated.contact?.email || selectedTenant.email,
      phone: updated.contact?.phone || selectedTenant.phone,
      whatsapp: normalizedWa,
      instagramHandle: updated.contact?.instagramHandle ?? selectedTenant.instagramHandle,
      location: updated.contact?.locationTitle ?? selectedTenant.location,
    }).catch(() => {});

    emitCloudStatus({
      type: 'success',
      title: `Estudio actualizado (${updated.general?.brandName || selectedTenant.brandName})`,
      message: 'Identidad, contacto, biografía y diseño guardados correctamente.',
    });
  };

  const handleCreateSpaceFromLead = (lead: BookingInquiry) => {
    const brandGuess =
      lead.serviceType?.replace(/^Nuevo Espacio:\s*/i, '').replace(/\s*\(\/.*\)$/, '').trim() ||
      lead.clientName;
    const slugGuess =
      lead.budgetRange?.replace(/^\//, '').trim() ||
      sanitizePhotographerSlug(brandGuess || lead.clientName);

    setPrefillFromLead({
      name: lead.clientName,
      brandName: brandGuess,
      slug: slugGuess,
      email: lead.email,
      phone: lead.phone,
      location: lead.location || '',
      notes: lead.message ? `Solicitud web: ${lead.message}` : '',
    });
    setActiveTab('spaces');
  };

  const handleConfirmDeleteLead = async () => {
    if (!deleteLeadTarget) return;
    setIsDeletingLead(true);
    try {
      await deleteInquiryFromCloud(deleteLeadTarget.id);
      setPlatformLeads((prev) => prev.filter((item) => item.id !== deleteLeadTarget.id));
      emitCloudStatus({
        type: 'success',
        title: 'Solicitud eliminada',
        message: 'Registro borrado correctamente.',
      });
      setDeleteLeadTarget(null);
    } catch (err) {
      emitCloudStatus({
        type: 'error',
        title: 'No se pudo eliminar',
        message: formatFirestoreErrorReason(err),
      });
    } finally {
      setIsDeletingLead(false);
    }
  };

  const handleSmtpAction = async (action: 'test_smtp' | 'run_digest') => {
    setSmtpDiagnostic(null);
    const fbUser = auth?.currentUser;
    if (!fbUser) {
      setSmtpDiagnostic({
        ok: false,
        message: 'Primero conecta tu cuenta de Google en el banner superior para autorizar la prueba.',
      });
      return;
    }
    setSmtpActionLoading(action);
    try {
      const idToken = await fbUser.getIdToken();
      const response = await fetch('/api/newsletter-digest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Id-Token': idToken,
        },
        body: JSON.stringify({ action }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setSmtpDiagnostic({
          ok: false,
          message:
            'La prueba SMTP solo puede ejecutarse desde tu dominio publicado en Vercel (studiophotomx.vercel.app), no desde la vista previa local.',
        });
        return;
      }
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) {
        setSmtpDiagnostic({
          ok: false,
          message: payload?.error || `Error HTTP ${response.status} al ejecutar ${action}.`,
        });
        return;
      }
      if (action === 'test_smtp') {
        setSmtpDiagnostic({
          ok: true,
          message: `Correo de prueba enviado a ${payload.recipient || 'casm830903@gmail.com'}. Revisa tu bandeja (y Spam por si acaso).`,
          details: `SMTP ${payload.smtpHost || 'smtp.gmail.com'}:${payload.smtpPort || 465} · CRON_SECRET: ${
            payload.cronSecretConfigured ? 'OK' : 'Faltante'
          }`,
        });
      } else {
        const list = Array.isArray(payload.results) ? payload.results : [];
        const summary = list
          .map((r: any) => `${r.studioId}: ${r.status}${r.reason ? ` (${r.reason})` : ''}`)
          .join(' · ');
        setSmtpDiagnostic({
          ok: true,
          message: `Revisión ejecutada (horario "${payload.slot}", hora CDMX ${String(payload.mxHour ?? '').padStart(2, '0')}h).`,
          details: summary || 'Sin estudios procesados.',
        });
      }
    } catch (err: any) {
      setSmtpDiagnostic({
        ok: false,
        message: err?.message || 'No se pudo contactar al endpoint /api/newsletter-digest.',
      });
    } finally {
      setSmtpActionLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0d0e] text-[#e6e8eb] font-sans flex flex-col">
      {/* Master Top Bar */}
      <header className="sticky top-0 z-40 bg-[#0c0d0e]/95 backdrop-blur-xl border-b border-amber-500/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-18 sm:h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full border border-amber-400/40 bg-amber-500/15 flex items-center justify-center shrink-0">
              <ThemedCameraIcon variant="camera" size={18} className="text-amber-400" />
            </div>
            <div>
              <span className="font-editorial text-xl sm:text-2xl tracking-[0.15em] text-white uppercase block leading-none">
                StudioPhoto · Consola Maestra
              </span>
              <span className="text-[10px] font-mono tracking-widest text-amber-400 uppercase mt-1 block">
                Super Administrador (admin) · studiophotomx.vercel.app
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(`${PLATFORM_BASE_URL}/manual`);
                setCopiedManualLink(true);
                setTimeout(() => setCopiedManualLink(false), 2200);
              }}
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 transition-colors"
              title="Copiar enlace privado del Manual de Importación y API Key para enviar a fotógrafos contratados"
            >
              {copiedManualLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Link Manual Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Copiar Link Manual</span>
                </>
              )}
            </button>

            <a
              href="/manual"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 transition-colors"
              title="Abrir Manual de Uso e Importación"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              <span>Manual</span>
            </a>

            <a
              href={`/${DEFAULT_TENANT_ID}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
              <span>/lenteabiertomx</span>
            </a>

            <button
              type="button"
              onClick={onPreviewLanding}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 transition-colors"
            >
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Ver Portada /</span>
              <span className="sm:hidden">Portada</span>
            </button>

            <button
              type="button"
              onClick={onLockAdmin}
              className="px-3.5 py-2 rounded-xl bg-red-950/35 hover:bg-red-900/45 border border-red-500/30 text-red-200 text-xs flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cerrar Sesión</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex items-center gap-2 overflow-x-auto pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('spaces')}
            className={`px-4 py-2 rounded-xl text-xs uppercase font-mono tracking-wider flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'spaces'
                ? 'bg-amber-500 text-black font-semibold'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Espacios y Fotógrafos ({photographers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className={`px-4 py-2 rounded-xl text-xs uppercase font-mono tracking-wider flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'pricing'
                ? 'bg-amber-500 text-black font-semibold'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Planes y Descuentos</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('studioEditor')}
            className={`px-4 py-2 rounded-xl text-xs uppercase font-mono tracking-wider flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'studioEditor'
                ? 'bg-amber-500 text-black font-semibold'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Editor Completo de Estudio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('leads')}
            className={`px-4 py-2 rounded-xl text-xs uppercase font-mono tracking-wider flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'leads'
                ? 'bg-amber-500 text-black font-semibold'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Solicitudes de Espacio ({platformLeads.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('database')}
            className={`px-4 py-2 rounded-xl text-xs uppercase font-mono tracking-wider flex items-center gap-2 transition-all shrink-0 ${
              activeTab === 'database'
                ? 'bg-amber-500 text-black font-semibold'
                : 'bg-white/5 text-zinc-400 hover:text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Base de Datos Global</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8">
        <FirebaseAuthBanner
          isSuperAdminMode={true}
          onAuthChanged={(u) => setFirebaseUid(u?.uid || null)}
        />

        {/* TAB 1: PHOTOGRAPHERS & INDEPENDENT SPACES */}
        {activeTab === 'spaces' && (
          <PhotographerManager
            photographers={photographers}
            activeTenantId={selectedTenant.id}
            onManageTenantSite={(p) => {
              setSelectedTenantId(p.id);
              setActiveTab('studioEditor');
            }}
            prefillRequest={prefillFromLead}
            onClearPrefill={() => setPrefillFromLead(null)}
          />
        )}

        {/* TAB: GLOBAL PRICING & PROMOTIONAL DISCOUNTS */}
        {activeTab === 'pricing' && (
          <PlatformPricingManager
            pricing={platformPricing}
            onSavePricing={onSavePlatformPricing}
          />
        )}

        {/* TAB 2: COMPLETE PER-STUDIO BACKEND EDITOR */}
        {activeTab === 'studioEditor' && (
          <div className="space-y-6">
            {/* Studio Switcher Bar */}
            <div className="p-5 rounded-2xl bg-[#121316] border border-amber-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 block">
                  Editando Estudio Seleccionado
                </span>
                <h2 className="font-editorial text-2xl text-white">
                  {selectedTenant.brandName}{' '}
                  <span className="text-sm text-zinc-400 font-sans">
                    (/{selectedTenant.slug})
                  </span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={selectedTenant.id}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
                >
                  {photographers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.brandName} · /{p.slug} ({p.name})
                    </option>
                  ))}
                </select>

                <a
                  href={getTenantPublicUrl(selectedTenant)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-mono uppercase tracking-wider flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir Portafolio</span>
                </a>
              </div>
            </div>

            <AdminPanel
              key={selectedTenant.id}
              galleries={tenantGalleries}
              onSaveGalleries={handleSaveTenantGalleries}
              onDeleteGallery={handleDeleteTenantGallery}
              onPreviewGallery={(gal, photoId) => {
                const base = getTenantSectionUrl(selectedTenant, 'galleries');
                const query = `galeria=${encodeURIComponent(gal.slug || gal.id)}${
                  photoId ? `&foto=${encodeURIComponent(photoId)}` : ''
                }`;
                window.open(`${base}?${query}`, '_blank', 'noopener,noreferrer');
              }}
              siteContent={tenantSiteContent}
              onSaveSiteContent={handleSaveTenantSiteContent}
              isSuperAdmin={true}
              activeTenant={selectedTenant}
              photographers={photographers}
            />
          </div>
        )}

        {/* TAB 3: PLATFORM LEADS ("ADQUIERE TU ESPACIO") */}
        {activeTab === 'leads' && (
          <div className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-5">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                  Prospectos de Plataforma
                </span>
                <h2 className="font-editorial text-2xl sm:text-3xl text-white">
                  Solicitudes de "Adquiere tu espacio"
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Fotógrafos interesados desde la portada principal. Puedes convertir cualquier solicitud en un espacio activo con 1 clic.
                </p>
              </div>
            </div>

            {platformLeads.length === 0 ? (
              <div className="p-12 rounded-2xl bg-black/30 border border-white/5 text-center space-y-2">
                <Inbox className="w-8 h-8 text-zinc-600 mx-auto" />
                <p className="text-sm text-zinc-300">No hay solicitudes pendientes aún.</p>
                <p className="text-xs text-zinc-500">
                  Las solicitudes enviadas desde el formulario de la portada aparecerán aquí automáticamente.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {platformLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="font-editorial text-xl text-white">{lead.clientName}</h3>
                        <span className="text-xs font-mono text-amber-300">
                          {lead.serviceType}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-zinc-400">
                        <span className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-zinc-500" />
                          {lead.email}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-emerald-400" />
                          {lead.phone}
                        </span>
                        {lead.location && (
                          <span className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                            {lead.location}
                          </span>
                        )}
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-zinc-500" />
                          {new Date(lead.createdAt).toLocaleString('es-MX')}
                        </span>
                      </div>

                      {lead.message && (
                        <p className="text-xs text-zinc-300 font-light bg-black/30 p-3 rounded-xl border border-white/5">
                          {lead.message}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCreateSpaceFromLead(lead)}
                        className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Crear Espacio</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteLeadTarget(lead)}
                        className="p-2.5 rounded-xl bg-red-950/30 hover:bg-red-900/40 border border-red-500/30 text-red-300"
                        title="Eliminar solicitud"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: GLOBAL DATABASE MONITOR */}
        {activeTab === 'database' && (
          <div className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-5">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                  Firestore Global
                </span>
                <h2 className="font-editorial text-2xl sm:text-3xl text-white">
                  Uso de Base de Datos de StudioPhoto
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Resumen completo de todas las colecciones compartidas entre todos los fotógrafos.
                </p>
              </div>

              <button
                type="button"
                disabled={isLoadingStats}
                onClick={async () => {
                  setIsLoadingStats(true);
                  try {
                    const stats = await getDatabaseStatsFromCloud();
                    setDbStats(stats);
                  } finally {
                    setIsLoadingStats(false);
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono uppercase tracking-wider text-zinc-200 flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStats ? 'animate-spin text-amber-400' : ''}`} />
                <span>{isLoadingStats ? 'Calculando...' : 'Refrescar'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-black/40 border border-white/5">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  Documentos Totales
                </span>
                <span className="font-editorial text-3xl text-white tabular-nums">
                  {dbStats ? dbStats.totalDocs : '—'}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-black/40 border border-white/5">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  Espacio Ocupado
                </span>
                <span className="font-editorial text-3xl text-amber-300 tabular-nums">
                  {dbStats ? `${(dbStats.totalBytes / 1024).toFixed(2)} KB` : '—'}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-black/40 border border-white/5">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  Plan Gratuito (1 GiB)
                </span>
                <span className="font-editorial text-3xl text-emerald-400 tabular-nums">
                  {dbStats
                    ? `${((dbStats.totalBytes / (1024 * 1024 * 1024)) * 100).toFixed(4)}%`
                    : '—'}
                </span>
              </div>
            </div>

            {dbStats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {dbStats.collections.map((c) => (
                  <div
                    key={c.collection}
                    className="p-3.5 rounded-xl bg-[#181a1f] border border-white/5 space-y-1"
                  >
                    <span className="text-[10px] font-mono uppercase text-zinc-400 block truncate">
                      {c.collection}
                    </span>
                    <p className="text-sm font-semibold text-white">{c.count} docs</p>
                    <p className="text-[10px] font-mono text-zinc-500">
                      {(c.bytes / 1024).toFixed(2)} KB
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* SMTP & Automated Digest Diagnostics */}
            <div className="pt-6 border-t border-white/10 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                    Boletín Automático · Vercel Cron + SMTP
                  </span>
                  <h3 className="font-editorial text-xl text-white mt-0.5">
                    Diagnóstico y Prueba de Correo
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
                    Los boletines se envían a las 09:00, 14:00 y 20:00 h (CDMX) solo cuando un estudio registra novedades en ese bloque horario. Usa estos botones para verificar tus variables <code className="text-zinc-200">SMTP_USER</code> y <code className="text-zinc-200">SMTP_PASS</code> en Vercel al instante.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={smtpActionLoading !== null}
                    onClick={() => handleSmtpAction('test_smtp')}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {smtpActionLoading === 'test_smtp' ? 'Enviando...' : 'Probar SMTP'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={smtpActionLoading !== null}
                    onClick={() => handleSmtpAction('run_digest')}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-200 text-xs font-mono uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {smtpActionLoading === 'run_digest' ? 'Revisando...' : 'Ejecutar Boletín'}
                    </span>
                  </button>
                </div>
              </div>

              {smtpDiagnostic && (
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-1 ${
                    smtpDiagnostic.ok
                      ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200'
                      : 'bg-red-950/35 border-red-500/35 text-red-200'
                  }`}
                >
                  <div className="flex items-start gap-2 font-medium">
                    {smtpDiagnostic.ok ? (
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    )}
                    <span>{smtpDiagnostic.message}</span>
                  </div>
                  {smtpDiagnostic.details && (
                    <p className="text-[11px] font-mono opacity-85 pl-6">{smtpDiagnostic.details}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <DangerConfirmModal
        isOpen={Boolean(deleteLeadTarget)}
        onClose={() => setDeleteLeadTarget(null)}
        onConfirm={handleConfirmDeleteLead}
        title="Eliminar Solicitud de Plataforma"
        description={
          deleteLeadTarget ? (
            <>
              Se eliminará la solicitud enviada por <strong className="text-white">{deleteLeadTarget.clientName}</strong> ({deleteLeadTarget.email}).
            </>
          ) : null
        }
        confirmLabel="Eliminar Solicitud"
        requiredWord="ELIMINAR"
        requireCaptcha={true}
        tone="danger"
        isLoading={isDeletingLead}
      />
    </div>
  );
};
