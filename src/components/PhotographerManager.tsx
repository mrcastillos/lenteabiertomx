import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Check,
  Copy,
  ExternalLink,
  Calendar,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Globe,
  ShieldCheck,
  AlertCircle,
  X,
  Clock,
  FolderSync,
  Mail,
  Phone,
  Instagram,
  MapPin,
  Upload,
  Image as ImageIcon,
  Sliders,
  Camera,
} from 'lucide-react';
import { PhotographerTenant } from '../types';
import {
  DEFAULT_TENANT_ID,
  PLATFORM_BASE_URL,
  getPhotographerValidityStatus,
  getTenantPublicUrl,
  sanitizePhotographerSlug,
} from '../services/tenantService';
import {
  savePhotographerToCloud,
  deletePhotographerFromCloud,
  getSiteConfigFromCloud,
  savePhotographerWithResources,
} from '../services/firestoreSync';
import { APPS_SCRIPT_DRIVE_API_URL } from '../services/googleDrive';
import { emitCloudStatus, formatFirestoreErrorReason } from '../services/cloudFeedback';
import { resizeImageToDataUrl, compressDataUrlIfOversized } from '../utils/imageCompressor';

export interface PhotographerPrefillRequest {
  name?: string;
  brandName?: string;
  slug?: string;
  email?: string;
  phone?: string;
  location?: string;
  notes?: string;
}

interface PhotographerManagerProps {
  photographers: PhotographerTenant[];
  activeTenantId?: string;
  onManageTenantSite?: (photographer: PhotographerTenant) => void;
  prefillRequest?: PhotographerPrefillRequest | null;
  onClearPrefill?: () => void;
}

function getTodayIsoCdmx(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDaysToIso(baseIso: string, days: number): string {
  const start = baseIso && /^\d{4}-\d{2}-\d{2}$/.test(baseIso) ? baseIso : getTodayIsoCdmx();
  const [y, m, d] = start.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export const PhotographerManager: React.FC<PhotographerManagerProps> = ({
  photographers,
  activeTenantId,
  onManageTenantSite,
  prefillRequest,
  onClearPrefill,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingBranding, setIsLoadingBranding] = useState(false);
  const [feedback, setFeedback] = useState<{ isError: boolean; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PhotographerTenant | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    brandName: '',
    slug: '',
    email: '',
    phone: '',
    whatsapp: '',
    instagramHandle: '',
    location: '',
    faviconUrl: '',
    logoIconUrl: '',
    portraitUrl: '',
    ownerPassword: '',
    active: true,
    isDefault: false,
    validFrom: getTodayIsoCdmx(),
    validUntil: addDaysToIso(getTodayIsoCdmx(), 30),
    customDomain: '',
    driveApiKey: '',
    driveScriptUrl: '',
    notes: '',
  });

  useEffect(() => {
    if (!prefillRequest) return;
    const today = getTodayIsoCdmx();
    const suggestedSlug = sanitizePhotographerSlug(
      prefillRequest.slug || prefillRequest.brandName || prefillRequest.name || ''
    );
    const digitsOnly = (prefillRequest.phone || '').replace(/\D+/g, '');
    const waNormalized = digitsOnly.length === 10 ? `52${digitsOnly}` : digitsOnly;
    setEditingId(null);
    setSlugTouched(Boolean(prefillRequest.slug));
    setFeedback(null);
    setForm({
      name: prefillRequest.name || '',
      brandName: prefillRequest.brandName || prefillRequest.name || '',
      slug: suggestedSlug,
      email: prefillRequest.email || '',
      phone: prefillRequest.phone || '',
      whatsapp: waNormalized,
      instagramHandle: '',
      location: prefillRequest.location || '',
      faviconUrl: '',
      logoIconUrl: '',
      portraitUrl: '',
      ownerPassword: '',
      active: true,
      isDefault: false,
      validFrom: today,
      validUntil: addDaysToIso(today, 30),
      customDomain: '',
      driveApiKey: '',
      driveScriptUrl: '',
      notes: prefillRequest.notes || '',
    });
    setIsFormOpen(true);
  }, [prefillRequest]);

  const openCreateModal = () => {
    const today = getTodayIsoCdmx();
    onClearPrefill?.();
    setEditingId(null);
    setSlugTouched(false);
    setFeedback(null);
    setForm({
      name: '',
      brandName: '',
      slug: '',
      email: '',
      phone: '',
      whatsapp: '',
      instagramHandle: '',
      location: '',
      faviconUrl: '',
      logoIconUrl: '',
      portraitUrl: '',
      ownerPassword: '',
      active: true,
      isDefault: false,
      validFrom: today,
      validUntil: addDaysToIso(today, 30),
      customDomain: '',
      driveApiKey: '',
      driveScriptUrl: '',
      notes: '',
    });
    setIsFormOpen(true);
  };

  const openEditModal = (p: PhotographerTenant) => {
    onClearPrefill?.();
    setEditingId(p.id);
    setSlugTouched(true);
    setFeedback(null);
    setForm({
      name: p.name || '',
      brandName: p.brandName || '',
      slug: p.slug || '',
      email: p.email || '',
      phone: p.phone || '',
      whatsapp: p.whatsapp || '',
      instagramHandle: p.instagramHandle || '',
      location: p.location || '',
      faviconUrl: '',
      logoIconUrl: '',
      portraitUrl: '',
      ownerPassword: '',
      active: p.active !== false,
      isDefault: Boolean(p.isDefault),
      validFrom: p.validFrom || '',
      validUntil: p.validUntil || '',
      customDomain: p.customDomain || '',
      driveApiKey: p.driveApiKey || '',
      driveScriptUrl: p.driveScriptUrl || '',
      notes: p.notes || '',
    });
    setIsFormOpen(true);

    setIsLoadingBranding(true);
    getSiteConfigFromCloud(p.id)
      .then((cloudCfg) => {
        if (!cloudCfg) return;
        setForm((prev) => ({
          ...prev,
          faviconUrl: cloudCfg.general?.faviconUrl || prev.faviconUrl,
          logoIconUrl: cloudCfg.general?.logoIconUrl || prev.logoIconUrl,
          portraitUrl: cloudCfg.biography?.portraitUrl || prev.portraitUrl,
          whatsapp: prev.whatsapp || cloudCfg.contact?.whatsapp || '',
          phone: prev.phone || cloudCfg.contact?.phone || '',
          instagramHandle: prev.instagramHandle || cloudCfg.contact?.instagramHandle || '',
          location: prev.location || cloudCfg.contact?.locationTitle || '',
        }));
      })
      .finally(() => setIsLoadingBranding(false));
  };

  const handleCloseModal = () => {
    setIsFormOpen(false);
    onClearPrefill?.();
  };

  const handleSavePhotographer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanName = form.name.trim();
    const cleanBrand = (form.brandName || form.name).trim();
    const cleanSlug = sanitizePhotographerSlug(form.slug || cleanName);
    const cleanEmail = form.email.trim();

    if (!cleanName || !cleanBrand || !cleanSlug || !cleanEmail) {
      setFeedback({
        isError: true,
        message: 'Completa Nombre, Marca/Estudio, Ruta URL (slug) y Correo Electrónico.',
      });
      return;
    }

    if (cleanSlug === 'api' || cleanSlug === 'assets' || cleanSlug === 'manual') {
      setFeedback({
        isError: true,
        message: `La ruta "/${cleanSlug}" está reservada por el sistema. Usa otro identificador.`,
      });
      return;
    }

    const slugConflict = photographers.find(
      (p) =>
        p.id !== editingId &&
        p.slug.toLowerCase() === cleanSlug.toLowerCase()
    );
    if (slugConflict) {
      setFeedback({
        isError: true,
        message: `La ruta "/${cleanSlug}" ya pertenece a ${slugConflict.name}. Elige otra ruta.`,
      });
      return;
    }

    setIsSaving(true);
    try {
      const existing = editingId ? photographers.find((p) => p.id === editingId) : undefined;
      const targetId = existing ? existing.id : cleanSlug;

      const rawWaDigits = (form.whatsapp || form.phone).replace(/\D+/g, '');
      const normalizedWa = rawWaDigits.length === 10 ? `52${rawWaDigits}` : rawWaDigits;
      const formattedIg = form.instagramHandle.trim()
        ? form.instagramHandle.trim().startsWith('@')
          ? form.instagramHandle.trim()
          : `@${form.instagramHandle.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/+$/, '')}`
        : '';

      const [optFavicon, optLogo, optPortrait] = await Promise.all([
        form.faviconUrl ? compressDataUrlIfOversized(form.faviconUrl, 128, 128, 0.9, 45000) : Promise.resolve(''),
        form.logoIconUrl ? compressDataUrlIfOversized(form.logoIconUrl, 400, 400, 0.88, 90000) : Promise.resolve(''),
        form.portraitUrl ? compressDataUrlIfOversized(form.portraitUrl, 600, 800, 0.85, 140000) : Promise.resolve(''),
      ]);

      const record: PhotographerTenant = {
        id: targetId,
        slug: cleanSlug,
        name: cleanName,
        brandName: cleanBrand,
        email: cleanEmail,
        phone: form.phone.trim(),
        whatsapp: normalizedWa,
        instagramHandle: formattedIg,
        location: form.location.trim(),
        active: form.active,
        isDefault: targetId === DEFAULT_TENANT_ID ? true : form.isDefault,
        validFrom: form.validFrom.trim(),
        validUntil: form.validUntil.trim(),
        customDomain: form.customDomain.trim(),
        driveApiKey: form.driveApiKey.trim(),
        driveScriptUrl:
          form.driveScriptUrl.trim() ||
          (targetId === DEFAULT_TENANT_ID ? APPS_SCRIPT_DRIVE_API_URL : ''),
        notes: form.notes.trim(),
        createdAt: existing?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await savePhotographerWithResources(record, {
        ownerPassword: form.ownerPassword.trim() || undefined,
        faviconUrl: optFavicon,
        logoIconUrl: optLogo,
        portraitUrl: optPortrait,
      });

      emitCloudStatus({
        type: 'success',
        title: editingId ? 'Espacio actualizado' : 'Nuevo espacio de fotógrafo creado',
        message: `${record.brandName} configurado e independiente en ${PLATFORM_BASE_URL}/${record.slug}`,
      });

      setIsFormOpen(false);
      onClearPrefill?.();
    } catch (err: any) {
      setFeedback({
        isError: true,
        message: formatFirestoreErrorReason(err) || err?.message || 'No se pudo guardar en Firestore.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (p: PhotographerTenant) => {
    try {
      await savePhotographerToCloud({
        ...p,
        active: p.active === false ? true : false,
      });
      emitCloudStatus({
        type: 'success',
        title: p.active === false ? 'Portafolio activado' : 'Portafolio pausado',
        message: `${p.brandName} fue ${p.active === false ? 'reactivado' : 'pausado'} correctamente.`,
      });
    } catch (err) {
      emitCloudStatus({
        type: 'error',
        title: 'Error al cambiar estado',
        message: formatFirestoreErrorReason(err),
      });
    }
  };

  const handleQuickRenew30Days = async (p: PhotographerTenant) => {
    try {
      const today = getTodayIsoCdmx();
      const currentEnd = (p.validUntil || '').trim();
      const baseDate = currentEnd && currentEnd > today ? currentEnd : today;
      const nextEnd = addDaysToIso(baseDate, 30);

      await savePhotographerToCloud({
        ...p,
        active: true,
        validFrom: p.validFrom || today,
        validUntil: nextEnd,
      });
      emitCloudStatus({
        type: 'success',
        title: 'Vigencia extendida +30 días',
        message: `${p.brandName} ahora está vigente hasta ${nextEnd}.`,
      });
    } catch (err) {
      emitCloudStatus({
        type: 'error',
        title: 'No se pudo extender la vigencia',
        message: formatFirestoreErrorReason(err),
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deletePhotographerFromCloud(deleteTarget.id);
      emitCloudStatus({
        type: 'success',
        title: 'Registro eliminado',
        message: `${deleteTarget.brandName} fue eliminado de la tabla de fotógrafos.`,
      });
      setDeleteTarget(null);
    } catch (err: any) {
      emitCloudStatus({
        type: 'error',
        title: 'No se pudo eliminar',
        message: err?.message || formatFirestoreErrorReason(err),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyUrl = (p: PhotographerTenant) => {
    const publicUrl = p.customDomain?.trim()
      ? `https://${p.customDomain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`
      : `${PLATFORM_BASE_URL}/${p.slug}`;
    navigator.clipboard.writeText(publicUrl);
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleCopyOnboardingInvite = (p: PhotographerTenant) => {
    const publicUrl = p.customDomain?.trim()
      ? `https://${p.customDomain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`
      : `${PLATFORM_BASE_URL}/${p.slug}`;
    const inviteText = [
      `Hola ${p.name || p.brandName}, tu espacio profesional en StudioPhoto está listo:`,
      ``,
      `Tu portafolio: ${publicUrl}`,
      `Correo autorizado (Google): ${p.email}`,
      ``,
      `¿Cómo entrar a tu panel por primera vez?`,
      `1. Entra a tu enlace (${publicUrl}) y toca el ícono de candado / Admin.`,
      `2. Presiona el botón blanco "Continuar con Google (Acceso Seguro)" usando tu cuenta ${p.email}.`,
      `3. No necesitas contraseña ni llenar el formulario de credenciales locales.`,
      `4. Al entrar, sigue la ventana inicial para pegar tu Google Drive API Key.`,
    ].join('\n');
    navigator.clipboard.writeText(inviteText);
    setCopiedInviteId(p.id);
    setTimeout(() => setCopiedInviteId(null), 2800);
  };

  const stats = photographers.reduce(
    (acc, p) => {
      const v = getPhotographerValidityStatus(p);
      acc.total += 1;
      if (v.isActive) {
        acc.active += 1;
        if (v.daysRemaining !== null && v.daysRemaining <= 7) acc.expiringSoon += 1;
      } else {
        acc.inactive += 1;
      }
      return acc;
    },
    { total: 0, active: 0, expiringSoon: 0, inactive: 0 }
  );

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-amber-500/25 space-y-6 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-amber-400 text-[11px] uppercase font-mono tracking-widest mb-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>Plataforma Multi-Fotógrafo · studiophotomx.vercel.app</span>
            </div>
            <h3 className="font-editorial text-2xl sm:text-3xl text-white font-medium">
              Fotógrafos, Espacios Independientes & Vigencias
            </h3>
            <p className="text-xs text-zinc-400 font-light mt-1 max-w-2xl">
              Cada fotógrafo opera con identidad aislada: ruta <code className="text-amber-300">/slug</code>, su propio WhatsApp, favicon, logotipo, foto de perfil, Instagram, vigencia, API Key de Google Drive y contraseña de acceso.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>+ Nuevo Fotógrafo / Espacio</span>
          </button>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-black/40 border border-white/5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
              Total de Espacios
            </span>
            <span className="font-editorial text-3xl text-white tabular-nums">{stats.total}</span>
          </div>
          <div className="p-4 rounded-2xl bg-black/40 border border-emerald-500/20">
            <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 block">
              Vigentes y Activos
            </span>
            <span className="font-editorial text-3xl text-emerald-300 tabular-nums">{stats.active}</span>
          </div>
          <div className="p-4 rounded-2xl bg-black/40 border border-amber-500/20">
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 block">
              Por Vencer (≤ 7 días)
            </span>
            <span className="font-editorial text-3xl text-amber-300 tabular-nums">{stats.expiringSoon}</span>
          </div>
          <div className="p-4 rounded-2xl bg-black/40 border border-red-500/20">
            <span className="text-[10px] font-mono uppercase tracking-wider text-red-400 block">
              Pausados / Vencidos
            </span>
            <span className="font-editorial text-3xl text-red-300 tabular-nums">{stats.inactive}</span>
          </div>
        </div>

        {/* Photographers List */}
        <div className="space-y-4">
          {photographers.map((p) => {
            const validity = getPhotographerValidityStatus(p);
            const isCurrentSite = activeTenantId === p.id;
            const localOrPublicUrl = getTenantPublicUrl(p);
            const productionUrl = `${PLATFORM_BASE_URL}/${p.slug}`;
            const hasDriveKey = Boolean(p.driveApiKey?.trim());
            const hasScriptUrl = Boolean(p.driveScriptUrl?.trim());
            const waDisplay = p.whatsapp || p.phone || 'Sin WhatsApp';

            return (
              <div
                key={p.id}
                className={`p-5 rounded-2xl border transition-all ${
                  isCurrentSite
                    ? 'bg-amber-500/[0.04] border-amber-500/40'
                    : 'bg-[#181a1f] border-white/5 hover:border-white/15'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-editorial text-xl text-white font-medium">
                        {p.brandName}
                      </h4>
                      <span className="text-xs text-zinc-400">· {p.name}</span>

                      {p.isDefault && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono uppercase">
                          Estudio Fundador
                        </span>
                      )}

                      {isCurrentSite && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-mono uppercase">
                          Viendo Ahora
                        </span>
                      )}

                      {validity.isActive ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono uppercase">
                          {validity.daysRemaining !== null
                            ? `Activo · ${validity.daysRemaining}d restantes`
                            : 'Activo · Sin límite'}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-md bg-red-500/15 border border-red-500/30 text-red-300 text-[10px] font-mono uppercase">
                          {validity.reason === 'paused'
                            ? 'Pausado'
                            : validity.reason === 'expired'
                            ? 'Vigencia Vencida'
                            : 'Inicia Futuro'}
                        </span>
                      )}
                    </div>

                    {/* Details Grid */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-zinc-400">
                      <span className="font-mono text-amber-300 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5" />
                        studiophotomx.vercel.app/{p.slug}
                        {p.customDomain ? ` (${p.customDomain})` : ''}
                      </span>

                      <span className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        <span>WA: {waDisplay}</span>
                      </span>

                      {p.instagramHandle && (
                        <span className="flex items-center gap-1.5">
                          <Instagram className="w-3.5 h-3.5 text-rose-400" />
                          <span>{p.instagramHandle}</span>
                        </span>
                      )}

                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                        Vigencia: {p.validFrom || 'Inicio'} → {p.validUntil || 'Sin límite'}
                      </span>

                      <span className="flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-zinc-500" />
                        {p.email}
                      </span>

                      <span className="flex items-center gap-1.5">
                        <FolderSync className="w-3.5 h-3.5 text-zinc-500" />
                        Drive:{' '}
                        {hasDriveKey && hasScriptUrl
                          ? 'API Key + Script'
                          : hasDriveKey
                          ? 'API Key Propia'
                          : hasScriptUrl
                          ? 'Apps Script'
                          : 'Pendiente'}
                      </span>
                    </div>

                    {p.notes && (
                      <p className="text-[11px] text-zinc-500 italic">{p.notes}</p>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onManageTenantSite && (
                      <button
                        type="button"
                        onClick={() => onManageTenantSite(p)}
                        className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-md shadow-amber-500/15"
                        title="Abrir el backend completo (galerías, CMS, marca, clientes) de este espacio"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Administrar Todo</span>
                      </button>
                    )}

                    <a
                      href={localOrPublicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs flex items-center gap-1.5 transition-colors"
                      title={`Abrir ${localOrPublicUrl}`}
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                      <span>Abrir Sitio</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleCopyUrl(p)}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs flex items-center gap-1.5 transition-colors"
                      title={`Copiar ${productionUrl}`}
                    >
                      {copiedId === p.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-zinc-400" />
                          <span>Copiar Link</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyOnboardingInvite(p)}
                      className="px-3 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 text-xs flex items-center gap-1.5 transition-colors"
                      title={`Copiar instrucciones de acceso con Google (${p.email})`}
                    >
                      {copiedInviteId === p.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Acceso Copiado</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Copiar Acceso</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickRenew30Days(p)}
                      className="px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-1.5 transition-colors"
                      title="Activar y sumar +30 días a la fecha de vigencia"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>+30 días</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleActive(p)}
                      className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-1.5 transition-colors ${
                        p.active === false
                          ? 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                          : 'bg-zinc-800 hover:bg-zinc-700 border-white/10 text-zinc-300'
                      }`}
                    >
                      {p.active === false ? (
                        <>
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Activar</span>
                        </>
                      ) : (
                        <>
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Pausar</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-1.5 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    {p.id !== DEFAULT_TENANT_ID && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="p-2 rounded-xl bg-red-950/30 hover:bg-red-900/40 border border-red-500/30 text-red-300 transition-colors"
                        title="Eliminar registro de fotógrafo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create / Edit Photographer Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn overflow-y-auto">
          <div className="w-full max-w-3xl bg-[#121316] border border-amber-500/30 rounded-3xl shadow-2xl p-6 sm:p-8 my-8 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/5 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                  {editingId ? 'Editar Espacio, Contacto & Identidad Visual' : 'Alta de Nuevo Fotógrafo'}
                </span>
                <h4 className="font-editorial text-2xl text-white">
                  {editingId ? form.brandName || form.name : 'Crear Portafolio Independiente'}
                </h4>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {feedback && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-center gap-2 ${
                  feedback.isError
                    ? 'bg-red-950/40 border border-red-500/30 text-red-300'
                    : 'bg-emerald-950/40 border border-emerald-500/30 text-emerald-300'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{feedback.message}</span>
              </div>
            )}

            <form onSubmit={handleSavePhotographer} className="space-y-5">
              {/* Basic Name, Brand & Slug */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1">
                    Nombre del Fotógrafo *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        name: val,
                        brandName: prev.brandName || (editingId ? prev.brandName : val),
                        slug: !slugTouched && !editingId ? sanitizePhotographerSlug(val) : prev.slug,
                      }));
                    }}
                    placeholder="Ej. Rafael Mendoza"
                    className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1">
                    Nombre Comercial / Estudio *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.brandName}
                    onChange={(e) => setForm((prev) => ({ ...prev, brandName: e.target.value }))}
                    placeholder="Ej. Rafael Studio"
                    className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1">
                  Ruta URL del Portafolio (Slug) *
                </label>
                <div className="flex items-center bg-[#181a1f] border border-zinc-700 focus-within:border-amber-500 rounded-xl overflow-hidden">
                  <span className="px-3 py-2.5 text-xs font-mono text-zinc-400 bg-black/30 border-r border-zinc-800 shrink-0">
                    studiophotomx.vercel.app/
                  </span>
                  <input
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm((prev) => ({
                        ...prev,
                        slug: sanitizePhotographerSlug(e.target.value),
                      }));
                    }}
                    placeholder="rafael"
                    className="flex-1 bg-transparent px-3 py-2.5 text-xs text-amber-300 font-mono focus:outline-none"
                  />
                </div>
              </div>

              {/* Independent Contact & Credentials */}
              <div className="p-4 rounded-2xl bg-black/35 border border-white/5 space-y-4">
                <span className="text-[11px] font-mono uppercase text-amber-300 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  <span>Contacto Independiente (No se cruza con otros estudios)</span>
                </span>

                <div>
                  <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1">
                    Correo Gmail de Acceso y Contacto *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        email: e.target.value,
                      }))
                    }
                    placeholder="fotografo@gmail.com"
                    className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
                  />
                  <p className="text-[11px] text-emerald-300/90 mt-1.5 leading-relaxed">
                    Llave principal en Firebase: el fotógrafo entra directo tocando{' '}
                    <strong className="text-white">Continuar con Google</strong> con este correo (sin usar contraseña).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1">
                      Teléfono Visible
                    </label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => {
                        const val = e.target.value;
                        const digits = val.replace(/\D+/g, '');
                        const normalized = digits.length === 10 ? `52${digits}` : digits;
                        setForm((prev) => ({
                          ...prev,
                          phone: val,
                          whatsapp: prev.whatsapp ? prev.whatsapp : normalized,
                        }));
                      }}
                      placeholder="+52 55 1234 5678"
                      className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1">
                      Número WhatsApp Directo (con lada, ej. 525512345678)
                    </label>
                    <input
                      type="text"
                      value={form.whatsapp}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          whatsapp: e.target.value.replace(/\D+/g, ''),
                        }))
                      }
                      placeholder="525512345678"
                      className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-emerald-300 font-mono focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1 flex items-center gap-1.5">
                      <Instagram className="w-3 h-3 text-rose-400" />
                      <span>Usuario de Instagram</span>
                    </label>
                    <input
                      type="text"
                      value={form.instagramHandle}
                      onChange={(e) => setForm((prev) => ({ ...prev, instagramHandle: e.target.value }))}
                      placeholder="@estudio.fotografo"
                      className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1 flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-amber-400" />
                      <span>Ciudad / Ubicación</span>
                    </label>
                    <input
                      type="text"
                      value={form.location}
                      onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                      placeholder="Ej. Guadalajara, Jalisco · CDMX"
                      className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase font-mono text-zinc-400 mb-1 flex items-center gap-1.5">
                    <KeyRound className="w-3 h-3 text-amber-400" />
                    <span>
                      {editingId
                        ? 'Nueva Contraseña Local de Respaldo (opcional)'
                        : 'Contraseña Local de Respaldo (opcional — entra con Google)'}
                    </span>
                  </label>
                  <input
                    type="text"
                    value={form.ownerPassword}
                    onChange={(e) => setForm((prev) => ({ ...prev, ownerPassword: e.target.value }))}
                    placeholder={
                      editingId
                        ? 'Dejar vacío para mantener actual'
                        : 'Opcional: solo funciona tras vincular su sesión con Google en ese navegador'
                    }
                    className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none"
                  />
                  <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
                    Para su primer inicio de sesión en cualquier dispositivo nuevo, el fotógrafo debe presionar{' '}
                    <strong className="text-zinc-300">Continuar con Google</strong> con su correo registrado.
                  </p>
                </div>
              </div>

              {/* Independent Branding: Favicon, Logo, Profile Photo */}
              <div className="p-4 rounded-2xl bg-black/35 border border-white/5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase text-amber-300 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Identidad Visual del Estudio (Favicon, Logo y Foto de Perfil)</span>
                  </span>
                  {isLoadingBranding && (
                    <span className="text-[10px] font-mono text-zinc-400">Cargando imágenes...</span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Favicon */}
                  <div className="p-3.5 rounded-xl bg-[#181a1f] border border-white/5 space-y-2.5">
                    <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                      Favicon (Pestaña)
                    </span>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {form.faviconUrl ? (
                          <img src={form.faviconUrl} alt="Favicon" className="w-full h-full object-contain" />
                        ) : (
                          <Globe className="w-5 h-5 text-zinc-600" />
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-mono uppercase cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Subir</span>
                          <input
                            type="file"
                            accept="image/png,image/x-icon,image/svg+xml,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const dataUrl = await resizeImageToDataUrl(file, 128, 128, 0.9);
                              if (dataUrl) setForm((prev) => ({ ...prev, faviconUrl: dataUrl }));
                            }}
                          />
                        </label>
                        {form.faviconUrl && (
                          <button
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, faviconUrl: '' }))}
                            className="text-[10px] text-left text-zinc-500 hover:text-red-400"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={form.faviconUrl}
                      onChange={(e) => setForm((prev) => ({ ...prev, faviconUrl: e.target.value }))}
                      placeholder="o URL de favicon"
                      className="w-full bg-black/40 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-300 font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  {/* Logo */}
                  <div className="p-3.5 rounded-xl bg-[#181a1f] border border-white/5 space-y-2.5">
                    <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                      Logo del Estudio
                    </span>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {form.logoIconUrl ? (
                          <img src={form.logoIconUrl} alt="Logo" className="w-full h-full object-contain" />
                        ) : (
                          <Camera className="w-5 h-5 text-zinc-600" />
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-mono uppercase cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Subir</span>
                          <input
                            type="file"
                            accept="image/png,image/svg+xml,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const dataUrl = await resizeImageToDataUrl(file, 400, 400, 0.88);
                              if (dataUrl) setForm((prev) => ({ ...prev, logoIconUrl: dataUrl }));
                            }}
                          />
                        </label>
                        {form.logoIconUrl && (
                          <button
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, logoIconUrl: '' }))}
                            className="text-[10px] text-left text-zinc-500 hover:text-red-400"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={form.logoIconUrl}
                      onChange={(e) => setForm((prev) => ({ ...prev, logoIconUrl: e.target.value }))}
                      placeholder="o URL de logo"
                      className="w-full bg-black/40 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-300 font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  {/* Portrait / Profile Photo */}
                  <div className="p-3.5 rounded-xl bg-[#181a1f] border border-white/5 space-y-2.5">
                    <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                      Foto de Perfil / Retrato
                    </span>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {form.portraitUrl ? (
                          <img src={form.portraitUrl} alt="Retrato" className="w-full h-full object-cover" />
                        ) : (
                          <span className="font-editorial text-lg text-zinc-500">
                            {(form.name || form.brandName || 'F').charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-mono uppercase cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Subir</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const dataUrl = await resizeImageToDataUrl(file, 600, 800, 0.85);
                              if (dataUrl) setForm((prev) => ({ ...prev, portraitUrl: dataUrl }));
                            }}
                          />
                        </label>
                        {form.portraitUrl && (
                          <button
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, portraitUrl: '' }))}
                            className="text-[10px] text-left text-zinc-500 hover:text-red-400"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={form.portraitUrl}
                      onChange={(e) => setForm((prev) => ({ ...prev, portraitUrl: e.target.value }))}
                      placeholder="o URL de retrato"
                      className="w-full bg-black/40 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-300 font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              </div>

              {/* Vigencia */}
              <div className="p-4 rounded-2xl bg-black/35 border border-white/5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase text-amber-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Vigencia & Estado del Espacio</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          validUntil: addDaysToIso(prev.validFrom || getTodayIsoCdmx(), 30),
                        }))
                      }
                      className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300"
                    >
                      +1 mes
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          validUntil: addDaysToIso(prev.validFrom || getTodayIsoCdmx(), 90),
                        }))
                      }
                      className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300"
                    >
                      +3 meses
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          validUntil: addDaysToIso(prev.validFrom || getTodayIsoCdmx(), 365),
                        }))
                      }
                      className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300"
                    >
                      +1 año
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, validUntil: '' }))}
                      className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300"
                    >
                      Sin límite
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase font-mono text-zinc-500 mb-1">
                      Fecha de Inicio
                    </label>
                    <input
                      type="date"
                      value={form.validFrom}
                      onChange={(e) => setForm((prev) => ({ ...prev, validFrom: e.target.value }))}
                      className="w-full bg-[#181a1f] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-mono text-zinc-500 mb-1">
                      Fecha de Fin (vacío = sin vencimiento)
                    </label>
                    <input
                      type="date"
                      value={form.validUntil}
                      onChange={(e) => setForm((prev) => ({ ...prev, validUntil: e.target.value }))}
                      className="w-full bg-[#181a1f] border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
                      className="rounded border-zinc-600 text-amber-500 focus:ring-amber-500"
                    />
                    <span>Portafolio habilitado</span>
                  </label>
                </div>
              </div>

              {/* Google Drive Config */}
              <div className="p-4 rounded-2xl bg-black/35 border border-white/5 space-y-3">
                <span className="text-[11px] font-mono uppercase text-amber-300 flex items-center gap-1.5">
                  <FolderSync className="w-3.5 h-3.5" />
                  <span>Google Drive del Fotógrafo (API Key o Apps Script)</span>
                </span>

                <div>
                  <label className="block text-[10px] uppercase font-mono text-zinc-400 mb-1">
                    Google Drive API Key (para leer carpetas compartidas con enlace)
                  </label>
                  <input
                    type="text"
                    value={form.driveApiKey}
                    onChange={(e) => setForm((prev) => ({ ...prev, driveApiKey: e.target.value }))}
                    placeholder="AIzaSy..."
                    className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-mono text-zinc-400 mb-1">
                    URL de Google Apps Script Web App (opcional / alternativo)
                  </label>
                  <input
                    type="url"
                    value={form.driveScriptUrl}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, driveScriptUrl: e.target.value }))
                    }
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full bg-[#181a1f] border border-zinc-700 focus:border-amber-500 rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] uppercase font-mono text-zinc-400 mb-1">
                    Dominio Propio en Vercel (Opcional)
                  </label>
                  <input
                    type="text"
                    value={form.customDomain}
                    onChange={(e) => setForm((prev) => ({ ...prev, customDomain: e.target.value }))}
                    placeholder="ej. fotos.rafael.com"
                    className="w-full bg-[#181a1f] border border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-mono text-zinc-400 mb-1">
                    Notas Internas (Plan / Acuerdos)
                  </label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder="Ej. Plan Anual / Renovación cada día 1"
                    className="w-full bg-[#181a1f] border border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/5">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2.5 rounded-xl text-xs font-mono uppercase text-zinc-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isSaving ? 'Guardando...' : editingId ? 'Guardar Cambios' : 'Crear Espacio Ahora'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md bg-[#141518] border border-red-500/30 rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-editorial text-xl text-white">Eliminar Fotógrafo</h4>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  Se eliminará el acceso de <strong className="text-white">{deleteTarget.brandName}</strong> (<code className="text-amber-300">/{deleteTarget.slug}</code>) de la tabla de fotógrafos. Si solo deseas suspenderlo temporalmente, usa el botón <strong>Pausar</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-mono uppercase text-zinc-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold uppercase tracking-wider"
              >
                {isDeleting ? 'Eliminando...' : 'Eliminar Registro'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
