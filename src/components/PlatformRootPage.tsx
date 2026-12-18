import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Lock,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Send,
  LayoutDashboard,
  Check,
  ChevronLeft,
  ChevronRight,
  Images,
  Eye,
  Heart,
  Users,
  Camera,
} from 'lucide-react';
import {
  BookingInquiry,
  PhotographerTenant,
  PlatformPlanConfig,
  PlatformPricingConfig,
  StudioActivityStats,
} from '../types';
import {
  DEFAULT_TENANT_ID,
  PLATFORM_INQUIRIES_TENANT_ID,
  getPhotographerValidityStatus,
  getTenantPublicUrl,
  getTenantSectionUrl,
  sanitizePhotographerSlug,
} from '../services/tenantService';
import {
  computeEffectivePlanPricing,
  getEffectiveDiscountStatus,
} from '../services/platformPricingService';
import {
  saveInquiryToCloud,
  subscribeToStudioActivity,
  recordStudioProfileVisit,
  getStoredStudioActivity,
  fetchPlatformDirectoryShowcase,
  StudioShowcaseBundle,
} from '../services/firestoreSync';
import { emitCloudStatus, formatFirestoreErrorReason } from '../services/cloudFeedback';
import { ThemedCameraIcon } from './ThemedCameraIcon';
import heroShowcaseImg from '../assets/images/studiophoto_hero_showcase_1796144348060.jpg';
import galleryPreviewImg from '../assets/images/studiophoto_gallery_preview_1796144348179.jpg';

interface HeroSlideItem {
  url: string;
  title: string;
  studioName: string;
  studioUrl?: string;
}

const HeroPhotoReel: React.FC<{
  slides: HeroSlideItem[];
}> = ({ slides }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [brokenUrls, setBrokenUrls] = useState<Set<string>>(() => new Set());

  const validSlides = useMemo(
    () => slides.filter((s) => s.url && !brokenUrls.has(s.url)),
    [slides, brokenUrls]
  );

  const safeIndex = validSlides.length > 0 ? activeIndex % validSlides.length : 0;
  const activeSlide = validSlides[safeIndex] || {
    url: heroShowcaseImg,
    title: 'Estudio de edición y portafolios fotográficos StudioPhoto',
    studioName: 'StudioPhoto',
  };

  useEffect(() => {
    if (validSlides.length <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % validSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [validSlides.length, isPaused]);

  const handleMarkBroken = (url: string) => {
    setBrokenUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  return (
    <div
      className="group relative h-full min-h-[340px] sm:min-h-[420px] rounded-3xl overflow-hidden border border-white/15 bg-[#121316] shadow-[0_30px_90px_-30px_rgba(245,158,11,0.22)]"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {validSlides.map((slide, idx) => {
        const isCurrent = idx === safeIndex;
        return (
          <img
            key={`${slide.url}-${idx}`}
            src={slide.url}
            alt={isCurrent ? `${slide.title} · ${slide.studioName}` : ''}
            referrerPolicy="no-referrer"
            onError={() => handleMarkBroken(slide.url)}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-out ${
              isCurrent ? 'opacity-100 animate-ken-burns' : 'opacity-0 pointer-events-none'
            }`}
            draggable={false}
          />
        );
      })}

      {/* Editorial Scrim */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35 pointer-events-none" />

      {/* Top Interactive Slide Segments */}
      {validSlides.length > 1 && (
        <div className="absolute top-4 left-4 right-4 z-10 flex items-center gap-1.5">
          {validSlides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Ver fotografía destacada ${idx + 1}`}
              className="flex-1 py-1.5 group/bar cursor-pointer"
            >
              <span
                className={`block h-0.5 w-full rounded-full transition-all duration-300 ${
                  idx === safeIndex
                    ? 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.65)]'
                    : 'bg-white/25 group-hover/bar:bg-white/55'
                }`}
              />
            </button>
          ))}
        </div>
      )}

      {/* Prev / Next Arrows */}
      {validSlides.length > 1 && (
        <div className="absolute inset-y-0 left-3 right-3 z-10 flex items-center justify-between pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev - 1 + validSlides.length) % validSlides.length)}
            aria-label="Foto anterior"
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center transition-transform hover:scale-105"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev + 1) % validSlides.length)}
            aria-label="Siguiente foto"
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white flex items-center justify-center transition-transform hover:scale-105"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bottom Live Credit Strip */}
      <div className="absolute bottom-4 left-4 right-4 z-10 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-400">
            Muestra editorial en vivo
          </p>
          <p className="font-editorial text-xl sm:text-2xl text-white truncate">
            {activeSlide.studioName}
            {activeSlide.title ? (
              <span className="text-zinc-300 font-sans text-xs font-light ml-2">
                · {activeSlide.title}
              </span>
            ) : null}
          </p>
        </div>
        {activeSlide.studioUrl ? (
          <a
            href={activeSlide.studioUrl}
            className="px-3.5 py-2 rounded-xl bg-black/70 hover:bg-amber-500 border border-white/15 hover:border-amber-400 text-zinc-100 hover:text-black text-[11px] font-medium uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 backdrop-blur-md"
          >
            <span>Abrir estudio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        ) : null}
      </div>
    </div>
  );
};

const StudioShowcaseCard: React.FC<{
  studio: PhotographerTenant;
  showcase?: StudioShowcaseBundle;
  staggerIndex: number;
}> = ({ studio, showcase, staggerIndex }) => {
  const targetUrl = getTenantPublicUrl(studio);
  const galleriesUrl = getTenantSectionUrl(studio, 'galleries');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [brokenUrls, setBrokenUrls] = useState<Set<string>>(() => new Set());

  const slidePhotos = useMemo(() => {
    const raw = showcase?.slidePhotos || [];
    return raw.filter((item) => item.url && !brokenUrls.has(item.url));
  }, [showcase?.slidePhotos, brokenUrls]);

  const safeIndex = slidePhotos.length > 0 ? activeIndex % slidePhotos.length : 0;
  const activePhoto = slidePhotos[safeIndex] || null;
  const avatarUrl = showcase?.logoUrl || showcase?.portraitUrl || '';

  useEffect(() => {
    setActiveIndex(0);
  }, [studio.id]);

  useEffect(() => {
    if (slidePhotos.length <= 1 || isPaused) return;
    let intervalId: number | undefined;
    const initialDelay = (staggerIndex % 4) * 650;
    const startTimer = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        setActiveIndex((prev) => (prev + 1) % slidePhotos.length);
      }, 3600);
    }, initialDelay);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [slidePhotos.length, isPaused, staggerIndex]);

  const handleMarkBroken = (url: string) => {
    setBrokenUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  const profileVisits = showcase?.activity.profileVisits || 0;
  const galleryViews = showcase?.galleryViewsTotal || 0;
  const favoritesCount = showcase?.activity.favoritesCount || 0;
  const galleriesCount = showcase?.galleriesCount || 0;

  return (
    <article
      className="group rounded-3xl bg-[#13151b] border border-white/12 hover:border-amber-400/55 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)] hover:shadow-[0_28px_70px_-24px_rgba(245,158,11,0.2)] transition-all duration-300 hover:-translate-y-1.5 overflow-hidden flex flex-col justify-between"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Interactive 16:10 Cinema Slideshow Stage */}
      <div className="relative aspect-[16/10] bg-[#0b0c10] overflow-hidden">
        {slidePhotos.length > 0 ? (
          <>
            {activePhoto && (
              <img
                src={activePhoto.url}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-35 pointer-events-none select-none transition-opacity duration-700"
                draggable={false}
              />
            )}
            {slidePhotos.map((photo, idx) => {
              const isCurrent = idx === safeIndex;
              return (
                <img
                  key={`${studio.id}-slide-${idx}`}
                  src={photo.url}
                  alt={isCurrent ? `${studio.brandName} · ${photo.galleryTitle}` : ''}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  referrerPolicy="no-referrer"
                  onError={() => handleMarkBroken(photo.url)}
                  className={`absolute inset-0 z-[1] w-full h-full object-contain transition-all duration-700 ease-out group-hover:scale-[1.03] ${
                    isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                  draggable={false}
                />
              );
            })}
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#191c24] via-[#111318] to-[#0a0b0e] flex flex-col items-center justify-center gap-2.5 text-zinc-400 p-6">
            <div className="w-12 h-12 rounded-full border border-amber-500/30 bg-amber-500/10 flex items-center justify-center text-amber-400">
              <Camera className="w-5 h-5" />
            </div>
            <p className="font-editorial text-xl text-white text-center">{studio.brandName}</p>
            <p className="text-[11px] text-zinc-400 text-center">
              Portafolio independiente listo para estrenar sesiones
            </p>
          </div>
        )}

        {/* Measured Top & Bottom Contrast Scrims */}
        <div className="absolute inset-0 z-[2] bg-gradient-to-t from-black/95 via-black/30 to-black/55 pointer-events-none" />

        {/* Clickable Top Hairline Progress Bars */}
        {slidePhotos.length > 1 && (
          <div className="absolute top-3 left-3.5 right-3.5 z-10 flex items-center gap-1">
            {slidePhotos.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Ver foto ${idx + 1} de ${studio.brandName}`}
                className="flex-1 py-1 cursor-pointer group/seg"
              >
                <span
                  className={`block h-0.5 w-full rounded-full transition-all duration-300 ${
                    idx === safeIndex
                      ? 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.7)]'
                      : 'bg-white/25 group-hover/seg:bg-white/60'
                  }`}
                />
              </button>
            ))}
          </div>
        )}

        {/* Top Bar Meta */}
        <div className="absolute top-6 left-4 right-4 z-[3] flex items-center justify-between gap-2 pointer-events-none">
          <span className="text-[10px] font-mono text-amber-300/95 truncate drop-shadow">
            studiophotomx.vercel.app/{studio.slug}
          </span>
          {slidePhotos.length > 1 && (
            <span className="text-[10px] font-mono tabular-nums text-zinc-200/90 shrink-0 drop-shadow">
              {safeIndex + 1} / {slidePhotos.length}
            </span>
          )}
        </div>

        {/* Manual Slide Arrows on Hover */}
        {slidePhotos.length > 1 && (
          <div className="absolute inset-y-0 left-2.5 right-2.5 z-10 flex items-center justify-between pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <button
              type="button"
              onClick={() =>
                setActiveIndex((prev) => (prev - 1 + slidePhotos.length) % slidePhotos.length)
              }
              aria-label={`Foto anterior de ${studio.brandName}`}
              className="pointer-events-auto w-8 h-8 rounded-full bg-black/70 hover:bg-amber-500 border border-white/15 hover:border-amber-400 text-white hover:text-black flex items-center justify-center transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % slidePhotos.length)}
              aria-label={`Siguiente foto de ${studio.brandName}`}
              className="pointer-events-auto w-8 h-8 rounded-full bg-black/70 hover:bg-amber-500 border border-white/15 hover:border-amber-400 text-white hover:text-black flex items-center justify-center transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Studio Identity Bottom Overlay */}
        <a
          href={targetUrl}
          className="absolute bottom-3.5 left-4 right-4 z-[4] flex items-end gap-3 group/title"
        >
          <div className="w-11 h-11 rounded-full border border-amber-400/50 bg-[#14161c] overflow-hidden shrink-0 flex items-center justify-center shadow-lg">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={studio.brandName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <ThemedCameraIcon variant="camera" size={18} className="text-amber-400" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            {activePhoto && (
              <p className="text-[10px] text-zinc-300/90 truncate">
                {activePhoto.category} · {activePhoto.galleryTitle}
                {activePhoto.highlightTag ? (
                  <span className="text-amber-300"> · {activePhoto.highlightTag}</span>
                ) : null}
              </p>
            )}
            <h3 className="font-editorial text-2xl sm:text-[26px] text-white group-hover/title:text-amber-300 transition-colors leading-tight truncate">
              {studio.brandName}
            </h3>
            <p className="text-[11px] text-zinc-300/85 truncate">
              {studio.name}
              {studio.location ? ` · ${studio.location}` : ''}
            </p>
          </div>
        </a>
      </div>

      {/* Live Studio Activity Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-white/10 bg-[#0e1015] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] mb-0.5">
            <Users className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">Visitas perfil</span>
          </div>
          <p className="font-mono tabular-nums text-sm font-medium text-white">
            {profileVisits.toLocaleString('es-MX')}
          </p>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] mb-0.5">
            <Eye className="w-3 h-3 text-sky-400 shrink-0" />
            <span className="truncate">Vistas galerías</span>
          </div>
          <p className="font-mono tabular-nums text-sm font-medium text-white">
            {galleryViews.toLocaleString('es-MX')}
          </p>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] mb-0.5">
            <Heart className="w-3 h-3 text-rose-400 shrink-0" />
            <span className="truncate">Favoritas</span>
          </div>
          <p className="font-mono tabular-nums text-sm font-medium text-white">
            {favoritesCount.toLocaleString('es-MX')}
          </p>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] mb-0.5">
            <Images className="w-3 h-3 text-emerald-400 shrink-0" />
            <span className="truncate">Colecciones</span>
          </div>
          <p className="font-mono tabular-nums text-sm font-medium text-white">
            {galleriesCount.toLocaleString('es-MX')}
          </p>
        </div>
      </div>

      {/* Action Footer Links */}
      <div className="px-5 py-3.5 border-t border-white/10 bg-[#12141a] flex items-center justify-between gap-3">
        <a
          href={galleriesUrl}
          className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-[11px] text-zinc-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Images className="w-3.5 h-3.5 text-amber-400" />
          <span>Ver galerías</span>
        </a>

        <a
          href={targetUrl}
          className="text-xs font-medium uppercase tracking-wider text-amber-400 hover:text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <span>Visitar portafolio</span>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </a>
      </div>
    </article>
  );
};

interface PlatformRootPageProps {
  photographers: PhotographerTenant[];
  platformPricing: PlatformPricingConfig;
  isSuperAdmin: boolean;
  onOpenSuperAdminLogin: () => void;
  onEnterMasterConsole: () => void;
}

export const PlatformRootPage: React.FC<PlatformRootPageProps> = ({
  photographers,
  platformPricing,
  isSuperAdmin,
  onOpenSuperAdminLogin,
  onEnterMasterConsole,
}) => {
  const plans = platformPricing.plans;
  const currency = platformPricing.currency || 'MXN';
  const discountStatus = getEffectiveDiscountStatus(platformPricing.discount);
  const monthlyPlan = plans.find((p) => p.id === 'mensual') || plans[0];
  const monthlyBasePrice = monthlyPlan ? monthlyPlan.basePrice : 299;

  const defaultSelectedId =
    plans.find((p) => p.highlight)?.id || plans[2]?.id || plans[0]?.id || 'semestral';
  const [selectedPlanId, setSelectedPlanId] =
    useState<PlatformPlanConfig['id']>(defaultSelectedId);
  const [form, setForm] = useState({
    name: '',
    brandName: '',
    desiredSlug: '',
    email: '',
    phone: '',
    location: '',
    message: '',
  });
  const [honeypot, setHoneypot] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const lastSubmittedAtRef = useRef<number>(0);
  const [platformActivity, setPlatformActivity] = useState<StudioActivityStats>(() =>
    getStoredStudioActivity(PLATFORM_INQUIRIES_TENANT_ID)
  );
  const [directoryShowcase, setDirectoryShowcase] = useState<Record<string, StudioShowcaseBundle>>({});

  useEffect(() => {
    const unsub = subscribeToStudioActivity(setPlatformActivity, PLATFORM_INQUIRIES_TENANT_ID);
    recordStudioProfileVisit(PLATFORM_INQUIRIES_TENANT_ID).catch(() => {});
    fetchPlatformDirectoryShowcase()
      .then((bundle) => setDirectoryShowcase(bundle))
      .catch(() => {});
    return () => unsub();
  }, []);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];
  const selectedPlanComputed = computeEffectivePlanPricing(
    selectedPlan,
    platformPricing,
    monthlyBasePrice
  );

  const handleChoosePlan = (plan: PlatformPlanConfig) => {
    setSelectedPlanId(plan.id);
    setSubmitted(false);
    const el = document.getElementById('adquiere');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeStudios = photographers.filter((p) => getPhotographerValidityStatus(p).isActive);
  const founderStudio =
    photographers.find((p) => p.id === DEFAULT_TENANT_ID || p.isDefault) || activeStudios[0];
  const founderUrl = founderStudio
    ? getTenantPublicUrl(founderStudio)
    : `/${DEFAULT_TENANT_ID}`;

  const directoryTotals = useMemo(() => {
    let profileVisits = 0;
    let galleryViews = 0;
    let favorites = 0;
    let collections = 0;
    for (const studio of activeStudios) {
      const entry = directoryShowcase[studio.id];
      if (!entry) continue;
      profileVisits += entry.activity.profileVisits || 0;
      galleryViews += entry.galleryViewsTotal || 0;
      favorites += entry.activity.favoritesCount || 0;
      collections += entry.galleriesCount || 0;
    }
    return { profileVisits, galleryViews, favorites, collections };
  }, [activeStudios, directoryShowcase]);

  const heroSlides = useMemo<HeroSlideItem[]>(() => {
    const dynamicItems: HeroSlideItem[] = [];
    for (const studio of activeStudios) {
      const entry = directoryShowcase[studio.id];
      if (!entry || entry.slidePhotos.length === 0) continue;
      const sample = entry.slidePhotos[0];
      if (sample?.url) {
        dynamicItems.push({
          url: sample.url,
          title: sample.galleryTitle,
          studioName: studio.brandName,
          studioUrl: getTenantPublicUrl(studio),
        });
      }
      if (dynamicItems.length >= 4) break;
    }
    return [
      ...dynamicItems,
      {
        url: heroShowcaseImg,
        title: 'Flujo editorial de alta precisión',
        studioName: 'StudioPhoto',
      },
      {
        url: galleryPreviewImg,
        title: 'Presentación de colecciones privadas',
        studioName: 'StudioPhoto',
      },
    ];
  }, [activeStudios, directoryShowcase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (honeypot.trim().length > 0) {
      setSubmitted(true);
      return;
    }

    const cleanName = form.name.trim();
    const cleanBrand = (form.brandName || form.name).trim();
    const cleanSlug = sanitizePhotographerSlug(form.desiredSlug || cleanBrand);
    const cleanEmail = form.email.trim().toLowerCase();
    const cleanPhone = form.phone.replace(/\D/g, '');
    const cleanMessage = form.message.trim();

    if (!cleanName) {
      setFormError('Por favor escribe tu nombre completo.');
      return;
    }
    if (cleanSlug === 'api' || cleanSlug === 'assets' || cleanSlug === 'manual') {
      setFormError(`La ruta "/${cleanSlug}" está reservada por el sistema. Elige otro nombre para tu estudio.`);
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setFormError('Por favor ingresa un correo electrónico válido.');
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setFormError('El WhatsApp debe contener exactamente 10 dígitos numéricos (ej. 5512345678).');
      return;
    }

    const now = Date.now();
    if (now - lastSubmittedAtRef.current < 12000) {
      setFormError('Espera unos segundos antes de enviar otra solicitud.');
      return;
    }
    lastSubmittedAtRef.current = now;

    const promoTag = discountStatus.isActive
      ? `${discountStatus.percentage}% OFF${
          discountStatus.validUntilLabel ? ` hasta ${discountStatus.validUntilLabel}` : ''
        }`
      : '';
    const serviceSummary = `Plan ${selectedPlan.name} (${selectedPlanComputed.finalFormatted} ${currency}) · ${cleanBrand} (/${cleanSlug || 'estudio'})`;
    const budgetSummary = discountStatus.isActive
      ? `${selectedPlan.name} · ${selectedPlanComputed.finalFormatted} ${currency} (${promoTag})`
      : `${selectedPlan.name} · ${selectedPlanComputed.finalFormatted} ${currency}`;

    const inquiry: BookingInquiry = {
      id: `lead-${now}`,
      photographerId: PLATFORM_INQUIRIES_TENANT_ID,
      clientName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      serviceType: serviceSummary.slice(0, 148),
      location: form.location.trim(),
      budgetRange: budgetSummary.slice(0, 148),
      message:
        cleanMessage ||
        `Solicitud de espacio independiente en studiophotomx.vercel.app/${cleanSlug} con Plan ${selectedPlan.name} (${selectedPlanComputed.finalFormatted} ${currency} ${selectedPlan.periodLabel}${
          discountStatus.isActive
            ? `, ${promoTag}, precio regular ${selectedPlanComputed.regularFormatted} ${currency}`
            : ''
        }).`,
      createdAt: new Date(now).toISOString(),
      status: 'nuevo',
    };

    setIsSubmitting(true);
    try {
      await saveInquiryToCloud(inquiry, PLATFORM_INQUIRIES_TENANT_ID);
      setSubmitted(true);
      emitCloudStatus({
        type: 'success',
        title: 'Solicitud enviada',
        message: 'Recibimos tu solicitud para activar tu espacio en StudioPhoto.',
      });
    } catch (err) {
      setFormError(
        formatFirestoreErrorReason(err) || 'No se pudo enviar tu solicitud. Inténtalo de nuevo.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0d0e] text-[#e6e8eb] font-sans flex flex-col">
      {/* 3-Zone Editorial Header */}
      <header className="sticky top-0 z-40 bg-[#0c0d0e]/95 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 sm:h-20 flex items-center justify-between gap-8">
          <a href="/" className="flex items-center gap-3 text-left whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-full border border-amber-400/35 flex items-center justify-center bg-amber-400/10">
              <ThemedCameraIcon variant="camera" size={16} className="text-amber-400" />
            </div>
            <span className="font-editorial text-xl sm:text-2xl tracking-[0.14em] font-medium text-white uppercase">
              Studio<span className="text-amber-400">Photo</span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs uppercase tracking-[0.16em] text-zinc-400">
            <a href="#que-es" className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Qué es
            </a>
            <a href="#estudios" className="hover:text-amber-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Estudios en vivo
            </a>
            <a href="#planes" className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Planes
            </a>
            <a href="#adquiere" className="hover:text-amber-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Adquiere tu espacio
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {isSuperAdmin ? (
              <button
                type="button"
                onClick={onEnterMasterConsole}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow-lg shadow-amber-500/15 whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Panel General</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSuperAdminLogin}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 hover:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span>Acceso Admin</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.11),transparent_58%)] pointer-events-none"
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-8 pt-12 sm:pt-18 pb-16 sm:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between space-y-8 py-2 animate-fadeRise">
                <div className="space-y-5">
                  <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-400">
                    StudioPhoto · studiophotomx.vercel.app/tu-estudio
                  </p>
                  <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-white font-normal leading-[1.05] tracking-tight text-balance">
                    Tu <span className="text-amber-400">Studio</span> en la nube para <span className="text-amber-400">Photo</span>grafía profesional.
                  </h1>
                  <p className="text-sm sm:text-base text-zinc-400 font-light leading-relaxed max-w-xl">
                    <strong className="text-zinc-200 font-medium">StudioPhoto</strong> reúne tu centro de trabajo digital (<em className="text-zinc-200 not-italic">Studio</em>) y tus colecciones editoriales (<em className="text-zinc-200 not-italic">Photo</em>) en un solo espacio: enlaces directos por sección (<code className="text-amber-300">/galeria</code>, <code className="text-amber-300">/biografia</code>, <code className="text-amber-300">/contacto</code>), Google Drive con EXIF real en fracción, presentación en TV, escudo anticopia y portal privado con PIN.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <a
                    href="#adquiere"
                    className="px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-widest inline-flex items-center gap-2 transition-all hover:-translate-y-0.5 shadow-lg shadow-amber-500/20"
                  >
                    <span>Adquiere tu espacio</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>

                  <a
                    href="#estudios"
                    className="px-5 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-amber-400/40 text-zinc-200 text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-all"
                  >
                    <span>Explorar estudios en vivo</span>
                    <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                  </a>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-6 border-t border-white/10">
                  <div>
                    <span className="font-editorial text-3xl text-white tabular-nums block">
                      {activeStudios.length}
                    </span>
                    <span className="text-[11px] text-zinc-500 uppercase tracking-wider">
                      Estudios activos
                    </span>
                  </div>
                  <div>
                    <span className="font-editorial text-3xl text-amber-400 tabular-nums block">
                      {(directoryTotals.profileVisits + Math.max(1, platformActivity.profileVisits)).toLocaleString('es-MX')}
                    </span>
                    <span className="text-[11px] text-zinc-500 uppercase tracking-wider">
                      Visitas totales
                    </span>
                  </div>
                  <div>
                    <span className="font-editorial text-3xl text-white tabular-nums block">
                      {directoryTotals.galleryViews.toLocaleString('es-MX')}
                    </span>
                    <span className="text-[11px] text-zinc-500 uppercase tracking-wider">
                      Vistas en galerías
                    </span>
                  </div>
                  <div>
                    <span className="font-editorial text-3xl text-white block">100%</span>
                    <span className="text-[11px] text-zinc-500 uppercase tracking-wider">
                      Marca propia
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <HeroPhotoReel slides={heroSlides} />
              </div>
            </div>
          </div>
        </section>

        {/* Animated Editorial Marquee Ribbon */}
        <div
          className="studio-marquee-container border-y border-white/10 bg-[#090a0d] py-3.5 overflow-hidden select-none"
          aria-hidden="true"
        >
          <div className="studio-marquee-track text-[11px] font-mono uppercase tracking-[0.22em] text-zinc-400">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-8 pr-8 shrink-0">
                <span className="text-amber-400">Portafolios independientes</span>
                <span className="text-zinc-600">·</span>
                <span>Galerías con slide de hasta 10 fotos</span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-200">Google Drive con EXIF real</span>
                <span className="text-zinc-600">·</span>
                <span>Modo Presentación TV &amp; Cast</span>
                <span className="text-zinc-600">·</span>
                <span className="text-amber-400">Lightroom &amp; Capture One en 1 clic</span>
                <span className="text-zinc-600">·</span>
                <span>Avisos automáticos de vigencia</span>
                <span className="text-zinc-600">·</span>
                <span>Doble PIN alfanumérico</span>
                <span className="text-zinc-600">·</span>
              </div>
            ))}
          </div>
        </div>

        {/* Qué es / Capacidades */}
        <section id="que-es" className="bg-[#0f1013] py-16 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-5">
                <div className="aspect-[4/3] rounded-3xl overflow-hidden border border-white/10 bg-[#121316] shadow-2xl group">
                  <img
                    src={galleryPreviewImg}
                    alt="Impresiones editoriales y presentación de galerías StudioPhoto"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 space-y-8">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-400 mb-2">
                    Qué incluye cada espacio
                  </p>
                  <h2 className="font-editorial text-3xl sm:text-4xl text-white font-normal">
                    Todo listo para mostrar, entregar y vender tu trabajo fotográfico
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="p-6 rounded-2xl bg-[#14161a] border border-white/10 hover:border-amber-500/35 hover:-translate-y-1 transition-all duration-300 space-y-2">
                    <span className="font-editorial text-2xl text-amber-400 font-semibold block">
                      01
                    </span>
                    <h3 className="font-editorial text-xl text-white">
                      Identidad y Contacto Propio
                    </h3>
                    <p className="text-xs text-zinc-400 font-light leading-relaxed">
                      Tu logotipo, favicon, foto de perfil, biografía, Instagram y WhatsApp propios. Nada se cruza con otros fotógrafos.
                    </p>
                  </div>

                  <div className="p-6 rounded-2xl bg-[#14161a] border border-white/10 hover:border-amber-500/35 hover:-translate-y-1 transition-all duration-300 space-y-2">
                    <span className="font-editorial text-2xl text-amber-400 font-semibold block">
                      02
                    </span>
                    <h3 className="font-editorial text-xl text-white">
                      Galerías con Slide de 10 Fotos y Doble PIN
                    </h3>
                    <p className="text-xs text-zinc-400 font-light leading-relaxed">
                      Muestra colecciones públicas o privadas como slide aleatorio de hasta 10 fotos (o portada difuminada), portada elegida con 1 clic en hover, doble PIN independiente de 6 caracteres y solicitud directa por WhatsApp.
                    </p>
                  </div>

                  <div className="p-6 rounded-2xl bg-[#14161a] border border-white/10 hover:border-amber-500/35 hover:-translate-y-1 transition-all duration-300 space-y-2">
                    <span className="font-editorial text-2xl text-amber-400 font-semibold block">
                      03
                    </span>
                    <h3 className="font-editorial text-xl text-white">
                      Google Drive + EXIF Real &amp; Presentación TV
                    </h3>
                    <p className="text-xs text-zinc-400 font-light leading-relaxed">
                      Conecta tu API Key de Drive sin pagar almacenamiento extra: lee cámara, lente y velocidad exacta (1/250s), reproduce video y presenta en modo cine o Cast a TV.
                    </p>
                  </div>

                  <div className="p-6 rounded-2xl bg-[#14161a] border border-white/10 hover:border-amber-500/35 hover:-translate-y-1 transition-all duration-300 space-y-2">
                    <span className="font-editorial text-2xl text-amber-400 font-semibold block">
                      04
                    </span>
                    <h3 className="font-editorial text-xl text-white">
                      Lightroom, Avisos de Vigencia &amp; Seguridad
                    </h3>
                    <p className="text-xs text-zinc-400 font-light leading-relaxed">
                      Filtra descargas y favoritas por galería o cliente y exporta directo a Adobe Lightroom y Capture One (.TXT). Envía avisos automáticos por correo/WhatsApp antes de caducar, protege borrados con captcha de seguridad y genera PDFs con QR.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Estudios Activos - Escaparate Visual Destacado */}
        <section
          id="estudios"
          className="relative border-y border-amber-500/20 bg-gradient-to-b from-[#07080b] via-[#0e1016] to-[#08090c] py-20 sm:py-28 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.10),transparent_62%)] pointer-events-none"
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-8 space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/10 pb-6">
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-400">
                  Escaparate en vivo · Fotógrafos reales en producción
                </p>
                <h2 className="font-editorial text-3xl sm:text-5xl text-white font-normal text-balance">
                  Estudios publicados en StudioPhoto
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl font-light">
                  Recorre el trabajo real de cada fotógrafo directamente desde aquí y comprueba la actividad viva de cada portafolio independiente.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-zinc-300 shrink-0">
                <span>
                  <strong className="text-white">{activeStudios.length}</strong> estudios
                </span>
                <span className="text-zinc-600" aria-hidden="true">·</span>
                <span>
                  <strong className="text-amber-400">
                    {directoryTotals.profileVisits.toLocaleString('es-MX')}
                  </strong>{' '}
                  visitas
                </span>
                <span className="text-zinc-600" aria-hidden="true">·</span>
                <span>
                  <strong className="text-white">
                    {directoryTotals.galleryViews.toLocaleString('es-MX')}
                  </strong>{' '}
                  vistas en galerías
                </span>
                <span className="text-zinc-600" aria-hidden="true">·</span>
                <span>
                  <strong className="text-white">
                    {directoryTotals.favorites.toLocaleString('es-MX')}
                  </strong>{' '}
                  favoritas
                </span>
              </div>
            </div>

            {activeStudios.length === 0 ? (
              <div className="p-12 rounded-3xl bg-[#121316] border border-white/10 text-center text-xs text-zinc-400">
                Aún no hay estudios publicados en el directorio.
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 gap-8 ${
                  activeStudios.length === 1
                    ? 'max-w-3xl mx-auto'
                    : activeStudios.length <= 4
                    ? 'lg:grid-cols-2'
                    : 'md:grid-cols-2 xl:grid-cols-3'
                }`}
              >
                {activeStudios.map((studio, index) => (
                  <StudioShowcaseCard
                    key={studio.id}
                    studio={studio}
                    showcase={directoryShowcase[studio.id]}
                    staggerIndex={index}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Planes y Costos */}
        <section id="planes" className="border-t border-white/5 py-16 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/5 pb-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-400">
                  {discountStatus.isActive
                    ? `${discountStatus.badgeLabel} · ${discountStatus.percentage}% de descuento${
                        discountStatus.validUntilLabel
                          ? ` hasta el ${discountStatus.validUntilLabel}`
                          : ''
                      }`
                    : platformPricing.sectionEyebrow}
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl text-white font-normal text-balance">
                  {platformPricing.sectionTitle}
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  <strong className="text-zinc-200 font-medium">StudioPhoto</strong> — Tu{' '}
                  <span className="text-amber-400 font-medium">Studio</span> en la nube para{' '}
                  <span className="text-amber-400 font-medium">Photo</span>grafía profesional: 0% comisiones por entrega y cero rentas extra por almacenamiento en dólares.
                </p>
              </div>
              <p className="text-xs text-zinc-400 max-w-md leading-relaxed">
                {discountStatus.isActive ? (
                  <>
                    Activa tu estudio con{' '}
                    <strong className="text-white font-medium">
                      {discountStatus.percentage}% de descuento
                    </strong>{' '}
                    en cualquier vigencia
                    {discountStatus.validUntilLabel ? (
                      <>
                        {' '}
                        contratando antes del{' '}
                        <strong className="text-amber-300 font-medium">
                          {discountStatus.validUntilLabel}
                        </strong>
                      </>
                    ) : null}
                    . Conecta tu propio Google Drive y entrega sin límites de gigabytes.
                  </>
                ) : (
                  platformPricing.sectionSubtitle
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
              {plans.map((plan) => {
                const isSelected = selectedPlanId === plan.id;
                const computed = computeEffectivePlanPricing(
                  plan,
                  platformPricing,
                  monthlyBasePrice
                );

                return (
                  <div
                    key={plan.id}
                    className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border transition-all duration-300 hover:-translate-y-1 ${
                      plan.highlight
                        ? 'bg-[#15171c] border-amber-500/45 shadow-[0_20px_50px_-24px_rgba(245,158,11,0.28)]'
                        : 'bg-[#121316] border-white/10 hover:border-amber-500/30'
                    }`}
                  >
                    <div className="space-y-5">
                      <div className="space-y-1.5">
                        <p
                          className={`text-[11px] font-mono tracking-wider ${
                            plan.highlight || computed.discountActive
                              ? 'text-amber-400'
                              : 'text-zinc-400'
                          }`}
                        >
                          {computed.savingsLabel}
                        </p>
                        <h3 className="font-editorial text-2xl text-white font-medium">
                          {plan.name}
                        </h3>
                      </div>

                      <div className="pb-5 border-b border-white/5">
                        {computed.discountActive && (
                          <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 tabular-nums mb-1">
                            <span className="line-through">
                              {computed.regularFormatted} {currency}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400">
                              {computed.discountPercent}% OFF
                              {discountStatus.validUntilLabel
                                ? ` hasta ${discountStatus.validUntilLabel}`
                                : ''}
                            </span>
                          </div>
                        )}
                        <div className="flex items-baseline gap-2">
                          <span className="font-editorial text-4xl text-white tabular-nums">
                            {computed.finalFormatted}
                          </span>
                          <span className="text-xs text-zinc-400 font-mono">
                            {currency} · {plan.periodLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-400/90 font-mono tabular-nums mt-1">
                          Equivalente a {computed.monthlyEquivalentFormatted}
                        </p>
                      </div>

                      <p className="text-xs text-zinc-400 font-light leading-relaxed">
                        {plan.summary}
                      </p>

                      <ul className="space-y-2.5 text-xs text-zinc-300">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <span className="font-light leading-relaxed">{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleChoosePlan(plan)}
                      className={`w-full py-3 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
                        plan.highlight || isSelected
                          ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-lg shadow-amber-500/15'
                          : 'bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200'
                      }`}
                    >
                      {isSelected ? `Plan ${plan.name} seleccionado` : `Elegir Plan ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Adquiere tu espacio */}
        <section id="adquiere" className="border-t border-white/5 bg-[#0f1013] py-16 sm:py-24">
          <div className="max-w-5xl mx-auto px-4 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-5">
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-amber-400">
                  Adquiere tu espacio
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl text-white font-normal leading-tight">
                  Solicita tu portafolio en studiophotomx.vercel.app
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 font-light leading-relaxed">
                  Déjanos tus datos y la ruta que deseas para tu estudio. Activamos tu espacio con fecha de vigencia, acceso administrativo propio y configuración inicial lista para subir tus sesiones.
                </p>
                <div className="p-5 rounded-2xl bg-[#14161a] border border-white/5 space-y-2 text-xs text-zinc-300">
                  <p className="font-medium text-white">Incluye desde el primer día:</p>
                  <p className="text-zinc-400 font-light">
                    • Enlaces directos compartibles (<code className="text-amber-300">/tu-nombre/galeria</code>, <code className="text-amber-300">/biografia</code>, <code className="text-amber-300">/contacto</code>)
                  </p>
                  <p className="text-zinc-400 font-light">
                    • Favicon, logo, retrato, Instagram y WhatsApp propios
                  </p>
                  <p className="text-zinc-400 font-light">
                    • Galerías con slide de 10 fotos, Google Drive, Lightroom y avisos de vigencia
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="p-7 sm:p-9 rounded-3xl bg-[#121316] border border-white/10 shadow-2xl">
                  {submitted ? (
                    <div className="text-center py-10 space-y-4">
                      <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-7 h-7" />
                      </div>
                      <h3 className="font-editorial text-3xl text-white">
                        ¡Solicitud Recibida!
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                        Gracias, <strong className="text-white">{form.name}</strong>. Revisaremos tu solicitud para activar{' '}
                        <code className="text-amber-300">
                          studiophotomx.vercel.app/{sanitizePhotographerSlug(form.desiredSlug || form.brandName || form.name) || 'tu-estudio'}
                        </code>{' '}
                        y te contactaremos por WhatsApp o correo.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitted(false);
                          setForm({
                            name: '',
                            brandName: '',
                            desiredSlug: '',
                            email: '',
                            phone: '',
                            location: '',
                            message: '',
                          });
                        }}
                        className="text-xs uppercase tracking-widest text-amber-400 hover:underline pt-2"
                      >
                        Enviar otra solicitud
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                      <h3 className="font-editorial text-2xl text-white font-medium mb-1">
                        Adquiere tu Espacio en StudioPhoto
                      </h3>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-2">
                          {discountStatus.isActive
                            ? `Plan Seleccionado (${discountStatus.percentage}% OFF${
                                discountStatus.validUntilLabel
                                  ? ` hasta ${discountStatus.validUntilLabel}`
                                  : ''
                              }) *`
                            : 'Plan de Vigencia Seleccionado *'}
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {plans.map((plan) => {
                            const active = selectedPlanId === plan.id;
                            const computed = computeEffectivePlanPricing(
                              plan,
                              platformPricing,
                              monthlyBasePrice
                            );
                            return (
                              <button
                                key={plan.id}
                                type="button"
                                onClick={() => setSelectedPlanId(plan.id)}
                                className={`px-3 py-2.5 rounded-xl border text-left transition-colors ${
                                  active
                                    ? 'bg-amber-500/15 border-amber-500/60 text-white'
                                    : 'bg-[#181a1f] border-zinc-800 text-zinc-400 hover:border-zinc-600'
                                }`}
                              >
                                <span className="text-[11px] font-medium block truncate">
                                  {plan.name}
                                </span>
                                {computed.discountActive && (
                                  <span className="text-[10px] font-mono text-zinc-500 line-through tabular-nums block">
                                    {computed.regularFormatted}
                                  </span>
                                )}
                                <span className="text-xs font-mono text-amber-400 tabular-nums">
                                  {computed.finalFormatted} {currency}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                            Tu Nombre Completo *
                          </label>
                          <input
                            type="text"
                            required
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            placeholder="Ej. Rafael Mendoza"
                            className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                            Nombre de tu Estudio / Marca *
                          </label>
                          <input
                            type="text"
                            required
                            value={form.brandName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                brandName: val,
                                desiredSlug: prev.desiredSlug ? prev.desiredSlug : sanitizePhotographerSlug(val),
                              }));
                            }}
                            placeholder="Ej. Rafael Studio"
                            className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                          Ruta Deseada para tu Portafolio *
                        </label>
                        <div className="flex items-center bg-[#181a1f] border border-zinc-800 focus-within:border-amber-500/60 rounded-xl overflow-hidden">
                          <span className="px-3 py-2.5 text-xs font-mono text-zinc-400 bg-black/30 border-r border-zinc-800 shrink-0">
                            studiophotomx.vercel.app/
                          </span>
                          <input
                            type="text"
                            required
                            value={form.desiredSlug}
                            onChange={(e) =>
                              setForm({ ...form, desiredSlug: sanitizePhotographerSlug(e.target.value) })
                            }
                            placeholder="rafael-studio"
                            className="flex-1 bg-transparent px-3 py-2.5 text-xs text-amber-300 font-mono focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                            Correo Electrónico *
                          </label>
                          <input
                            type="email"
                            required
                            value={form.email}
                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                            placeholder="estudio@correo.com"
                            className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                            WhatsApp (10 dígitos) *
                          </label>
                          <input
                            type="tel"
                            inputMode="numeric"
                            maxLength={10}
                            required
                            value={form.phone}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                              setForm({ ...form, phone: digits });
                              if (formError) setFormError(null);
                            }}
                            placeholder="5512345678"
                            className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500/60"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
                          Ciudad / País y comentarios
                        </label>
                        <input
                          type="text"
                          value={form.location}
                          onChange={(e) => setForm({ ...form, location: e.target.value })}
                          placeholder="Ej. Guadalajara, Jalisco · Fotografía de bodas y retrato"
                          className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60 mb-3"
                        />
                        <textarea
                          rows={3}
                          value={form.message}
                          onChange={(e) => setForm({ ...form, message: e.target.value })}
                          placeholder="Cuéntanos qué tipo de fotografía realizas o qué plan de vigencia necesitas..."
                          className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60 resize-none"
                        />
                      </div>

                      <div className="hidden" aria-hidden="true">
                        <input
                          type="text"
                          tabIndex={-1}
                          autoComplete="off"
                          value={honeypot}
                          onChange={(e) => setHoneypot(e.target.value)}
                        />
                      </div>

                      {formError && (
                        <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{formError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs tracking-widest uppercase transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" />
                        <span>{isSubmitting ? 'Enviando...' : 'Solicitar Activación de Espacio'}</span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/5 bg-[#090a0c] py-8 text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1">
            <p>© {new Date().getFullYear()} StudioPhoto · Tu Studio en la nube para Photografía profesional.</p>
            <span className="text-zinc-700" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px] text-zinc-400">
              Visitas: {Math.max(1, platformActivity.profileVisits).toLocaleString('es-MX')}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <a href={founderUrl} className="text-zinc-400 hover:text-amber-400 transition-colors">
              Lente Abierto MX (/lenteabiertomx)
            </a>
            <span className="text-zinc-700" aria-hidden="true">·</span>
            {isSuperAdmin ? (
              <button
                type="button"
                onClick={onEnterMasterConsole}
                className="text-amber-400 hover:text-amber-300 transition-colors"
              >
                Ir al Panel General
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSuperAdminLogin}
                className="text-zinc-400 hover:text-white transition-colors"
              >
                Iniciar sesión Super Admin
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
