import React, { useState, useEffect, useMemo } from 'react';
import { Lock, Search, MapPin, ArrowRight, ShieldCheck, Eye, Heart, Clock, Share2, Check } from 'lucide-react';
import { Gallery, SiteContentConfig, FavoriteLog, PrivateGalleryVisibility } from '../types';
import { ThemedCameraIcon } from './ThemedCameraIcon';
import {
  getStoredCategories,
  DEFAULT_SITE_CONTENT,
  getGalleryFavoriteCount,
  getGalleryExpirationStatus,
} from '../services/storage';
import { getMediaThumbnailCandidates, isVideoMedia } from '../services/googleDrive';

interface GalleryGridProps {
  galleries: Gallery[];
  onSelectGallery: (gallery: Gallery) => void;
  onOpenPortal: () => void;
  heroConfig?: SiteContentConfig['hero'];
  favorites?: string[];
  favoriteLogs?: FavoriteLog[];
  galleriesShareUrl?: string;
  brandName?: string;
}

function getEffectivePrivateVisibility(gallery: Gallery): PrivateGalleryVisibility {
  if (!gallery.isPrivate) return 'slide';
  return gallery.privateVisibility || 'slide';
}

function pickRandomSlideUrls(gallery: Gallery, maxCount: number = 10): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (url?: string) => {
    const clean = (url || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    candidates.push(clean);
  };

  for (const photo of gallery.photos) {
    if (isVideoMedia(photo)) continue;
    const thumbCandidates = getMediaThumbnailCandidates(photo, 800);
    pushUnique(thumbCandidates[0] || photo.thumbnailUrl || photo.url);
  }

  if (candidates.length === 0) {
    pushUnique(gallery.coverPhotoUrl);
  }

  if (candidates.length <= 1) {
    return candidates;
  }

  // Fisher-Yates shuffle on mount so each collection rotates up to 10 random photos
  const pool = [...candidates];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, maxCount);
}

const GallerySlideCover: React.FC<{ gallery: Gallery; staggerIndex?: number }> = ({
  gallery,
  staggerIndex = 0,
}) => {
  const slides = useMemo(
    () => pickRandomSlideUrls(gallery, 10),
    // Re-pick only if gallery id or photo count changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gallery.id, gallery.photos.length, gallery.coverPhotoUrl]
  );
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    if (slides.length <= 1) return;
    let intervalId: number | undefined;
    const initialDelay = (staggerIndex % 4) * 650;
    const startTimer = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        setActiveIndex((prev) => (prev + 1) % slides.length);
      }, 3200);
    }, initialDelay);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [slides.length, gallery.id, staggerIndex]);

  const activeUrl = slides[activeIndex] || gallery.coverPhotoUrl;

  return (
    <>
      <img
        src={activeUrl}
        alt=""
        aria-hidden="true"
        loading="lazy"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-30 pointer-events-none select-none transition-all duration-700"
        draggable={false}
      />
      {slides.map((src, idx) => (
        <img
          key={`${gallery.id}-slide-${idx}`}
          src={src}
          alt={idx === activeIndex ? gallery.title : ''}
          loading={idx === 0 ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 z-[1] w-full h-full object-contain transition-all duration-700 ease-out group-hover:scale-[1.03] ${
            idx === activeIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          draggable={false}
        />
      ))}

      {/* Compact Slide Indicator Dots + Counter (up to 10 slides) */}
      {slides.length > 1 && (
        <div
          className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/10"
          aria-hidden="true"
        >
          <div className="flex items-center gap-1">
            {slides.map((_, idx) => (
              <span
                key={idx}
                className={`h-1 rounded-full transition-all duration-300 ${
                  idx === activeIndex ? 'w-3 bg-amber-400' : 'w-1 bg-white/35'
                }`}
              />
            ))}
          </div>
          <span className="text-[9px] font-mono text-zinc-300 tabular-nums pl-1 border-l border-white/15">
            {activeIndex + 1}/{slides.length}
          </span>
        </div>
      )}
    </>
  );
};

export const GalleryGrid: React.FC<GalleryGridProps> = ({
  galleries,
  onSelectGallery,
  onOpenPortal,
  heroConfig = DEFAULT_SITE_CONTENT.hero,
  favorites,
  favoriteLogs,
  galleriesShareUrl,
  brandName,
}) => {
  const hero = heroConfig || DEFAULT_SITE_CONTENT.hero;
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCatalogUrl, setCopiedCatalogUrl] = useState(false);
  const dynamicCategories = ['Todas', ...getStoredCategories()];

  const resolvedShareUrl = useMemo(() => {
    if (galleriesShareUrl) return galleriesShareUrl;
    if (typeof window !== 'undefined') return window.location.href.split('?')[0];
    return '';
  }, [galleriesShareUrl]);

  const handleShareAllGalleries = async () => {
    if (!resolvedShareUrl) return;
    try {
      await navigator.clipboard.writeText(resolvedShareUrl);
      setCopiedCatalogUrl(true);
      window.setTimeout(() => setCopiedCatalogUrl(false), 2600);
    } catch {
      if (navigator.share) {
        navigator
          .share({
            title: `Galerías · ${brandName || 'StudioPhoto'}`,
            url: resolvedShareUrl,
          })
          .catch(() => {});
      }
    }
  };

  // Show public galleries + private galleries configured as 'slide' or 'blurred'; omit 'hidden'
  const filtered = galleries.filter((g) => {
    if (g.isPrivate && getEffectivePrivateVisibility(g) === 'hidden') {
      return false;
    }
    const matchesCategory =
      selectedCategory === 'Todas' || g.category.toLowerCase() === selectedCategory.toLowerCase();
    const q = searchQuery.toLowerCase().trim();
    const isBlurredPrivate = g.isPrivate && getEffectivePrivateVisibility(g) === 'blurred';
    const matchesSearch =
      !q ||
      g.title.toLowerCase().includes(q) ||
      (!isBlurredPrivate && g.clientName && g.clientName.toLowerCase().includes(q)) ||
      (g.location && g.location.toLowerCase().includes(q)) ||
      (g.category && g.category.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
      {/* Editorial Hero Header */}
      <div className="text-center max-w-3xl mx-auto mb-14 space-y-4">
        {hero.badge && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs uppercase tracking-[0.25em]">
            <ThemedCameraIcon variant="shutter" size={16} className="text-amber-400" />
            <span>{hero.badge}</span>
          </div>
        )}
        <h1 className="font-editorial text-3xl sm:text-5xl md:text-6xl text-white font-normal leading-[1.15] tracking-tight">
          {hero.title}
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 font-light leading-relaxed">
          {hero.subtitle}
        </p>

        {/* Client Access Callout & Share Full Catalog Link */}
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          <button
            onClick={onOpenPortal}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-zinc-300 hover:text-amber-400 py-2 px-4 rounded-full bg-white/5 border border-white/10 hover:border-amber-400/40 transition-all"
          >
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>{hero.clientPortalCta || '¿Eres cliente? Accede a tu galería privada con tu PIN'}</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </button>

          {resolvedShareUrl && (
            <button
              type="button"
              onClick={handleShareAllGalleries}
              title={`Copiar enlace directo a todas las galerías: ${resolvedShareUrl}`}
              className={`inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest py-2 px-4 rounded-full border transition-all ${
                copiedCatalogUrl
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-zinc-300 hover:text-amber-300 hover:border-amber-400/40'
              }`}
            >
              {copiedCatalogUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Enlace copiado</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Compartir Galerías</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 mb-8 sm:mb-10 pb-6 border-b border-white/5">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-none sm:flex-wrap sm:justify-center -mx-4 px-4 sm:mx-0 sm:px-0">
          {dynamicCategories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs uppercase tracking-wider transition-all flex-shrink-0 ${
                selectedCategory === cat
                  ? 'bg-amber-500 text-black font-semibold shadow-md shadow-amber-500/20'
                  : 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative w-full md:w-72 flex-shrink-0">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por boda, lugar o cliente..."
            className="w-full bg-[#141518] border border-white/10 text-xs text-zinc-200 placeholder-zinc-500 rounded-full pl-9 pr-4 py-2 focus:outline-none focus:border-amber-500/50"
          />
        </div>
      </div>

      {/* Galleries Grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-20 bg-white/[0.02] border border-white/5 rounded-2xl p-8">
          <div className="mb-3 flex justify-center text-zinc-500">
            <ThemedCameraIcon variant="vintage" size={44} />
          </div>
          <h3 className="text-lg font-editorial text-zinc-300 mb-1">
            No se encontraron galerías
          </h3>
          <p className="text-xs text-zinc-500 mb-4">
            Intenta con otro filtro de categoría o término de búsqueda.
          </p>
          <button
            onClick={() => {
              setSelectedCategory('Todas');
              setSearchQuery('');
            }}
            className="text-xs uppercase tracking-widest text-amber-400 hover:underline"
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filtered.map((gallery, cardIndex) => {
            const viewsCount = gallery.viewsCount || 0;
            const favCount = getGalleryFavoriteCount(gallery, favoriteLogs, favorites);
            const isPrivate = Boolean(gallery.isPrivate);
            const privateMode = getEffectivePrivateVisibility(gallery);
            const isBlurredPrivate = isPrivate && privateMode === 'blurred';

            return (
              <article
                key={gallery.id}
                onClick={() => onSelectGallery(gallery)}
                className="group cursor-pointer flex flex-col bg-[#121316] rounded-2xl overflow-hidden border border-white/5 hover:border-amber-500/30 transition-all duration-500 hover:-translate-y-1 shadow-xl hover:shadow-2xl hover:shadow-black/60"
              >
                {/* Cover Thumbnail / 10-Photo Dynamic Slide / Blurred Lock */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0c0d0e]">
                  {isBlurredPrivate ? (
                    <>
                      <img
                        src={gallery.coverPhotoUrl}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-45 brightness-50 pointer-events-none select-none transition-transform duration-700 group-hover:scale-[1.3]"
                        draggable={false}
                      />
                      <div className="relative z-[3] w-full h-full flex flex-col items-center justify-center p-4 text-center">
                        <div className="w-12 h-12 rounded-2xl bg-black/75 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-xl backdrop-blur-md mb-2 group-hover:scale-110 transition-transform">
                          <Lock className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-300 bg-black/70 px-3 py-1 rounded-full border border-amber-500/25 backdrop-blur-md">
                          Contenido Privado · PIN
                        </span>
                      </div>
                    </>
                  ) : (
                    <GallerySlideCover gallery={gallery} staggerIndex={cardIndex} />
                  )}
                  <div className="absolute inset-0 z-[2] bg-gradient-to-t from-[#121316] via-transparent to-black/30 pointer-events-none" />

                  {/* Top Badges */}
                  <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-[0.2em] px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-amber-300 border border-white/10 shrink-0">
                        {gallery.category}
                      </span>
                      {isPrivate && (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/90 text-black font-semibold shadow-md shrink-0"
                          title="Colección privada: requiere clave PIN para acceder"
                        >
                          <Lock className="w-3 h-3" />
                          <span>Privada</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center flex-wrap justify-end gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/70 backdrop-blur-md text-zinc-200 border border-white/10 text-[10px] font-mono tabular-nums"
                        title={`${viewsCount} ${viewsCount === 1 ? 'vista' : 'vistas'}`}
                      >
                        <Eye className="w-3.5 h-3.5 text-sky-400" />
                        <span>{viewsCount}</span>
                      </span>

                      <span
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/70 backdrop-blur-md text-zinc-200 border border-white/10 text-[10px] font-mono tabular-nums"
                        title={`${favCount} ${favCount === 1 ? 'favorito' : 'favoritos'} en fotos de esta galería`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            favCount > 0 ? 'fill-rose-400 text-rose-400' : 'text-rose-400/80'
                          }`}
                        />
                        <span>{favCount}</span>
                      </span>

                      {gallery.downloadPin && (
                        <span
                          className="p-1.5 rounded-full bg-black/70 backdrop-blur-md text-amber-400 border border-white/10"
                          title="Descarga protegida con PIN"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </span>
                      )}
                      {gallery.watermark.enabled && (
                        <span
                          className="p-1.5 rounded-full bg-black/70 backdrop-blur-md text-emerald-400 border border-white/10"
                          title="Marca de agua activa"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Photo counter overlay */}
                  <div className="absolute bottom-3 right-3 z-10">
                    <span className="text-[11px] font-mono tracking-wider px-2 py-0.5 rounded bg-black/70 backdrop-blur-md text-zinc-300 border border-white/10 flex items-center gap-1.5">
                      <ThemedCameraIcon variant="camera" size={14} className="text-amber-400" />
                      {gallery.photos.length} fotos
                    </span>
                  </div>
                </div>

                {/* Gallery Info Body */}
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-editorial text-2xl text-white font-normal group-hover:text-amber-300 transition-colors leading-snug mb-2">
                      {gallery.title}
                    </h3>
                    <p className="text-xs text-zinc-400 font-light line-clamp-2 leading-relaxed mb-4">
                      {gallery.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/5 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <div className="space-y-0.5 min-w-0">
                      {!isBlurredPrivate && gallery.clientName && (
                        <span className="block text-zinc-300 font-medium truncate">{gallery.clientName}</span>
                      )}
                      {gallery.location && (
                        <span className="flex items-center gap-1 text-zinc-400 truncate">
                          <MapPin className="w-3 h-3 text-amber-400/80 shrink-0" />
                          <span className="truncate">{gallery.location}</span>
                        </span>
                      )}
                      {(() => {
                        const exp = getGalleryExpirationStatus(gallery);
                        if (!exp.hasExpiration) return null;
                        return (
                          <span
                            className={`flex items-center gap-1 text-[10px] font-mono ${
                              exp.isExpired ? 'text-rose-400' : 'text-zinc-400'
                            }`}
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {exp.isExpired
                                ? `Expirada (${exp.formattedDate})`
                                : `Vigente hasta ${exp.formattedDate}`}
                            </span>
                          </span>
                        );
                      })()}
                    </div>

                    <span className="text-amber-400 group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 uppercase tracking-widest text-[10px] font-semibold shrink-0">
                      {isPrivate ? (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Ingresar PIN</span>
                        </>
                      ) : (
                        <>
                          <span>Abrir</span>
                          <ArrowRight className="w-3 h-3" />
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
