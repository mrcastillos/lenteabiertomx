import React, { useEffect, useState, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Download,
  Heart,
  Info,
  Maximize2,
  Minimize2,
  Camera,
  Layers,
  Lock,
  Share2,
  Check,
  ArrowUpDown,
  Shuffle,
  Play,
  Pause,
  ShieldCheck,
} from 'lucide-react';
import { Photo, Gallery, PhotoSortOrder } from '../types';
import { WatermarkCanvas } from './WatermarkCanvas';
import { downloadSingleCleanPhoto } from '../services/zipDownloader';
import {
  formatShutterSpeed,
  getDriveVideoPreviewUrl,
  getMediaThumbnailCandidates,
  isVideoMedia,
} from '../services/googleDrive';
import { getAccessToken } from '../services/firebase';
import {
  getClientSessionInfo,
  recordDownloadLog,
  recordFavoriteLog,
  removeFavoriteLog,
  isGalleryPinVerifiedInSession,
  getPhotoFavoriteCount,
  getGalleryShareUrl,
} from '../services/storage';

interface PhotoLightboxProps {
  gallery: Gallery;
  photos: Photo[];
  currentIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (newIndex: number) => void;
  isFavorite: boolean;
  onToggleFavorite: (photoId: string) => void;
  onRequestPin: (actionType: 'single', onSuccess: () => void) => void;
  onRequestFavorite?: (photo: Photo) => void;
  isPinVerified: boolean;
  isExpired?: boolean;
  sortOrder?: PhotoSortOrder;
  onChangeSortOrder?: (order: PhotoSortOrder) => void;
  onReshuffle?: () => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  gallery,
  photos,
  currentIndex,
  isOpen,
  onClose,
  onNavigate,
  isFavorite,
  onToggleFavorite,
  onRequestPin,
  onRequestFavorite,
  isPinVerified,
  isExpired = false,
  sortOrder = 'default',
  onChangeSortOrder,
  onReshuffle,
}) => {
  const [showInfo, setShowInfo] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isCaptureShielded, setIsCaptureShielded] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(false);
  const [slideshowSeconds, setSlideshowSeconds] = useState<3 | 5 | 8>(5);
  const [isControlsIdle, setIsControlsIdle] = useState(false);
  const [stripAttemptById, setStripAttemptById] = useState<Record<string, number>>({});
  const [mainImageAttempt, setMainImageAttempt] = useState(0);
  const activeThumbRef = React.useRef<HTMLButtonElement | null>(null);

  const currentPhoto = photos[currentIndex];
  const isCurrentVideo = isVideoMedia(currentPhoto);
  const driveEmbedUrl = isCurrentVideo ? getDriveVideoPreviewUrl(currentPhoto) : null;
  const favCount = currentPhoto ? getPhotoFavoriteCount(currentPhoto.id) : 0;

  const handleToggleFavClick = () => {
    const client = getClientSessionInfo();
    const hasValidPhone = Boolean(client?.phone && /^\d{10}$/.test(client.phone.trim()));
    if (!isFavorite && (!client || !client.email?.trim() || !hasValidPhone)) {
      if (onRequestFavorite) {
        onRequestFavorite(currentPhoto);
        return;
      }
    }
    onToggleFavorite(currentPhoto.id);
    if (!isFavorite && client) {
      recordFavoriteLog({
        galleryId: gallery.id,
        galleryTitle: gallery.title,
        photoId: currentPhoto.id,
        photoTitle: currentPhoto.title || 'Foto de Colección',
        photoUrl: currentPhoto.url,
        photoThumbnailUrl: currentPhoto.thumbnailUrl || currentPhoto.url,
        userName: client.name,
        userEmail: client.email,
        userPhone: client.phone,
      });
    } else if (isFavorite && client) {
      removeFavoriteLog(currentPhoto.id, client.email);
    }
  };

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      onNavigate(currentIndex - 1);
    } else {
      onNavigate(photos.length - 1);
    }
  }, [currentIndex, photos.length, onNavigate]);

  const handleNext = useCallback(() => {
    if (currentIndex < photos.length - 1) {
      onNavigate(currentIndex + 1);
    } else {
      onNavigate(0);
    }
  }, [currentIndex, photos.length, onNavigate]);

  // Keyboard navigation + anti-capture shortcuts & tab-background privacy veil
  useEffect(() => {
    if (!isOpen) {
      setIsCaptureShielded(false);
      setIsTabHidden(false);
      return;
    }

    let shieldTimer: number | null = null;
    const triggerCaptureShield = () => {
      setIsCaptureShielded(true);
      try {
        navigator.clipboard?.writeText(
          'Contenido protegido por derechos de autor · Descarga autorizada únicamente mediante PIN.'
        );
      } catch {}
      if (shieldTimer) window.clearTimeout(shieldTimer);
      shieldTimer = window.setTimeout(() => setIsCaptureShielded(false), 1800);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const lower = (e.key || '').toLowerCase();
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;

      if (
        e.key === 'PrintScreen' ||
        e.code === 'PrintScreen' ||
        (isCmdOrCtrl && (lower === 'p' || lower === 's')) ||
        (isCmdOrCtrl && e.shiftKey && (lower === 's' || lower === '3' || lower === '4' || lower === '5'))
      ) {
        e.preventDefault();
        triggerCaptureShield();
        return;
      }

      if (e.key === ' ' || e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'SELECT' && tag !== 'INPUT' && tag !== 'TEXTAREA' && photos.length > 1) {
          e.preventDefault();
          setIsSlideshowPlaying((prev) => (isCurrentVideo ? false : !prev));
          return;
        }
      }

      if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'i' || e.key === 'I') {
        setShowInfo((prev) => !prev);
      }
    };

    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (shieldTimer) window.clearTimeout(shieldTimer);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isOpen, handleNext, handlePrev, onClose, photos.length, isCurrentVideo]);

  // Reset main-image fallback attempt whenever active slide changes
  useEffect(() => {
    setMainImageAttempt(0);
  }, [currentPhoto?.id]);

  // Preload next slide image so slideshow transitions are instant
  useEffect(() => {
    if (!isOpen || photos.length <= 1) return;
    const nextPhoto = photos[(currentIndex + 1) % photos.length];
    const nextSrc = nextPhoto && !isVideoMedia(nextPhoto) ? getMediaThumbnailCandidates(nextPhoto, 2048)[0] : '';
    if (nextSrc) {
      const preloadImg = new Image();
      preloadImg.referrerPolicy = 'no-referrer';
      preloadImg.src = nextSrc;
    }
  }, [isOpen, currentIndex, photos]);

  // Reset slideshow when closing or switching to a video slide
  useEffect(() => {
    if (!isOpen || photos.length <= 1) {
      setIsSlideshowPlaying(false);
      setIsControlsIdle(false);
      return;
    }
    if (isCurrentVideo && isSlideshowPlaying) {
      setIsSlideshowPlaying(false);
    }
  }, [isOpen, photos.length, isCurrentVideo, isSlideshowPlaying]);

  const isSlideshowActivelyTicking =
    isOpen &&
    isSlideshowPlaying &&
    photos.length > 1 &&
    !showInfo &&
    !isDownloading &&
    !isTabHidden &&
    !isCaptureShielded &&
    !isCurrentVideo;

  // Auto-advance timer for Presentación mode
  useEffect(() => {
    if (!isSlideshowActivelyTicking) return;
    const timer = window.setTimeout(() => {
      handleNext();
    }, slideshowSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [isSlideshowActivelyTicking, slideshowSeconds, currentIndex, handleNext]);

  // Cinema idle fade while playing presentation (wakes immediately on pointer/touch)
  useEffect(() => {
    if (!isSlideshowPlaying || !isOpen || showInfo || isCaptureShielded) {
      setIsControlsIdle(false);
      return;
    }
    const timer = window.setTimeout(() => setIsControlsIdle(true), 3200);
    return () => window.clearTimeout(timer);
  }, [isSlideshowPlaying, isOpen, showInfo, isCaptureShielded, currentIndex]);

  // Keep active thumbnail visible in bottom strip
  useEffect(() => {
    if (!isOpen) return;
    activeThumbRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [isOpen, currentIndex]);

  // Prevent scroll when lightbox open & keep fullscreen button icon in sync
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, [isOpen]);

  if (!isOpen || !currentPhoto) return null;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const executeDownload = async () => {
    try {
      setIsDownloading(true);
      const token = await getAccessToken();
      await downloadSingleCleanPhoto(currentPhoto, gallery.title, token);
    } catch (err) {
      console.error('Error downloading clean photo', err);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownloadClick = () => {
    if (isExpired || isCurrentVideo) return;
    const client = getClientSessionInfo();
    const pinVerified = isPinVerified || isGalleryPinVerifiedInSession(gallery.id);
    const hasValidPhone = Boolean(client?.phone && /^\d{10}$/.test(client.phone.trim()));
    if (!client || !client.email?.trim() || !hasValidPhone || (gallery.downloadPin && !pinVerified)) {
      onRequestPin('single', executeDownload);
    } else {
      recordDownloadLog({
        galleryId: gallery.id,
        galleryTitle: gallery.title,
        photoId: currentPhoto.id,
        photoTitle: currentPhoto.title || 'Foto Individual',
        photoUrl: currentPhoto.url,
        photoThumbnailUrl: currentPhoto.thumbnailUrl || currentPhoto.url,
        type: 'single',
        userName: client.name,
        userEmail: client.email,
        userPhone: client.phone,
      });
      executeDownload();
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(getGalleryShareUrl(gallery, currentPhoto.id));
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const cycleSlideshowSpeed = () => {
    setSlideshowSeconds((prev) => (prev === 5 ? 8 : prev === 8 ? 3 : 5));
  };

  const wakeCinemaControls = () => {
    if (isControlsIdle) {
      setIsControlsIdle(false);
    }
  };

  const hideCinemaChrome = isSlideshowPlaying && isControlsIdle && !showInfo && !isCaptureShielded;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#08090a] text-zinc-100 select-none"
      onContextMenu={(e) => e.preventDefault()}
      onMouseMove={wakeCinemaControls}
      onTouchStart={wakeCinemaControls}
    >
      {/* Top Bar */}
      <header
        className={`relative h-16 px-4 sm:px-6 flex items-center justify-between border-b border-white/5 bg-black/60 backdrop-blur-md z-30 transition-opacity duration-500 ${
          hideCinemaChrome ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="font-editorial text-lg tracking-[0.15em] text-zinc-300 hidden sm:inline">
            {gallery.title}
          </span>
          <span className="text-xs tracking-widest text-zinc-400 bg-white/5 px-2.5 py-1 rounded-full font-mono">
            {currentIndex + 1} / {photos.length}
          </span>
          {gallery.downloadPin && (
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full hidden md:inline-flex items-center gap-1 ${
                isPinVerified
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
              }`}
            >
              <Lock className="w-3 h-3" />
              {isPinVerified ? 'PIN Verificado' : 'PIN Requerido'}
            </span>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Quick Sort inside Lightbox Visor */}
          {onChangeSortOrder && (
            <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-full px-2.5 py-1 text-[11px] text-zinc-300">
              <ArrowUpDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                value={sortOrder}
                onChange={(e) => onChangeSortOrder(e.target.value as PhotoSortOrder)}
                aria-label="Ordenar fotografías"
                className="bg-transparent text-zinc-200 focus:outline-none cursor-pointer pr-1 max-w-[96px] sm:max-w-none"
              >
                <option value="default" className="bg-[#121316] text-white">Orden original</option>
                <option value="newest" className="bg-[#121316] text-white">Más recientes</option>
                <option value="oldest" className="bg-[#121316] text-white">Más antiguas</option>
                <option value="name-asc" className="bg-[#121316] text-white">Nombre A–Z</option>
                <option value="random" className="bg-[#121316] text-white">Aleatorio</option>
              </select>
              {onReshuffle && (
                <button
                  type="button"
                  onClick={onReshuffle}
                  className={`p-1 rounded-full transition-colors ${
                    sortOrder === 'random'
                      ? 'text-amber-300 bg-amber-500/20'
                      : 'text-zinc-400 hover:text-white hover:bg-white/10'
                  }`}
                  title="Mezclar en orden aleatorio"
                  aria-label="Orden aleatorio"
                >
                  <Shuffle className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {/* Favorite button with count */}
          <button
            onClick={handleToggleFavClick}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full transition-all text-xs font-mono ${
              isFavorite
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30'
                : favCount > 0
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
            title={isFavorite ? 'En tus favoritos' : 'Guardar en Favoritos'}
            aria-label="Favorito"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current text-white' : favCount > 0 ? 'fill-rose-400 text-rose-400' : ''}`} />
            {favCount > 0 && <span className="font-bold text-[11px]">{favCount}</span>}
          </button>

          {/* Info toggle */}
          <button
            onClick={() => setShowInfo(!showInfo)}
            className={`p-2 rounded-full transition-colors ${
              showInfo ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
            title="Datos de Toma"
            aria-label="Detalles de toma"
          >
            <Info className="w-5 h-5" />
          </button>

          {/* Share */}
          <button
            onClick={handleShare}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            title="Copiar enlace de esta fotografía"
            aria-label="Compartir fotografía"
          >
            {copiedLink ? <Check className="w-5 h-5 text-emerald-400" /> : <Share2 className="w-5 h-5" />}
          </button>

          {/* Fullscreen */}
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors hidden sm:inline-flex"
            title="Pantalla Completa"
            aria-label="Pantalla completa"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>

          {/* Download Clean Button (images only) or Streaming badge (videos) */}
          {isCurrentVideo ? (
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-zinc-300 text-[11px] font-medium tracking-wide"
              title="Los videos se reproducen en línea directo desde Google Drive sin consumir descargas"
            >
              <Play className="w-3 h-3 text-amber-400 fill-current" />
              Streaming · Solo Vista
            </span>
          ) : (
            <button
              onClick={handleDownloadClick}
              disabled={isDownloading || isExpired}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 active:scale-95 text-black font-semibold text-xs tracking-wider uppercase transition-all shadow-md shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
              title={isExpired ? 'Descargas expiradas' : 'Descargar fotografía limpia sin marca de agua'}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isExpired ? 'Descargas Expiradas' : isDownloading ? 'Descargando...' : 'Descargar Original'}
              </span>
            </button>
          )}

          {/* Slideshow / Presentación toggle + speed selector */}
          {photos.length > 1 && (
            <div
              className={`inline-flex items-center rounded-full border transition-all ${
                isSlideshowPlaying
                  ? 'bg-amber-500/20 border-amber-500/45 text-amber-300'
                  : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <button
                type="button"
                disabled={isCurrentVideo}
                onClick={() => setIsSlideshowPlaying((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium tracking-wide disabled:opacity-40 disabled:cursor-not-allowed"
                title={
                  isCurrentVideo
                    ? 'Pausado durante videos'
                    : isSlideshowPlaying
                    ? 'Pausar presentación (Espacio)'
                    : 'Iniciar presentación automática (Espacio)'
                }
                aria-label={isSlideshowPlaying ? 'Pausar presentación' : 'Iniciar presentación'}
              >
                {isSlideshowPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span className="hidden md:inline">Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-amber-400 fill-current" />
                    <span className="hidden md:inline">Presentar</span>
                  </>
                )}
              </button>
              {isSlideshowPlaying && (
                <button
                  type="button"
                  onClick={cycleSlideshowSpeed}
                  className="pr-2.5 pl-1.5 py-1.5 border-l border-amber-500/30 text-[10px] font-mono font-semibold text-amber-200 hover:text-white transition-colors"
                  title="Cambiar velocidad de cambio (3s / 5s / 8s)"
                  aria-label="Cambiar velocidad de presentación"
                >
                  {slideshowSeconds}s
                </button>
              )}
            </div>
          )}

          {/* Close */}
          <button
            onClick={onClose}
            className="p-2 ml-1 text-zinc-400 hover:text-white hover:bg-white/10 rounded-full transition-colors"
            aria-label="Cerrar visor"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Subtle golden slideshow progress hairline */}
        {isSlideshowActivelyTicking && (
          <div
            key={`${currentIndex}-${slideshowSeconds}`}
            className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500 animate-slide-progress pointer-events-none"
            style={{ animationDuration: `${slideshowSeconds}s` }}
          />
        )}
      </header>

      {/* Main Photo View Area */}
      <div className="relative flex-1 flex flex-col items-center justify-center p-2 sm:p-6 overflow-hidden">
        {/* Navigation Arrows */}
        {photos.length > 1 && (
          <>
            <button
              onClick={handlePrev}
              className={`absolute left-3 sm:left-6 z-30 p-3 rounded-full bg-black/40 hover:bg-black/80 text-white/80 hover:text-white backdrop-blur-sm border border-white/10 transition-all hover:scale-105 ${
                hideCinemaChrome ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
              aria-label="Foto anterior"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              onClick={handleNext}
              className={`absolute right-3 sm:right-6 z-30 p-3 rounded-full bg-black/40 hover:bg-black/80 text-white/80 hover:text-white backdrop-blur-sm border border-white/10 transition-all hover:scale-105 ${
                hideCinemaChrome ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
              aria-label="Foto siguiente"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}

        {/* Photo / Video Container */}
        <div className="relative max-w-full max-h-[75vh] sm:max-h-[77vh] flex items-center justify-center">
          {isCurrentVideo ? (
            driveEmbedUrl ? (
              <iframe
                key={currentPhoto.id}
                src={driveEmbedUrl}
                title={currentPhoto.title || 'Reproductor de video'}
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                className="w-[90vw] max-w-4xl aspect-video max-h-[73vh] sm:max-h-[75vh] rounded-lg shadow-2xl border border-white/10 bg-black"
              />
            ) : (
              <video
                key={currentPhoto.id}
                src={currentPhoto.url}
                poster={currentPhoto.thumbnailUrl}
                controls
                playsInline
                preload="metadata"
                controlsList="nodownload"
                onContextMenu={(e) => e.preventDefault()}
                className="max-h-[73vh] sm:max-h-[75vh] max-w-[92vw] rounded-sm shadow-2xl bg-black"
              />
            )
          ) : (
            <>
              {(() => {
                const mainCandidates = getMediaThumbnailCandidates(currentPhoto, 2048);
                const activeMainSrc = mainCandidates[mainImageAttempt] || currentPhoto.url;
                return (
                  <img
                    src={activeMainSrc}
                    alt={currentPhoto.title}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    onContextMenu={(e) => e.preventDefault()}
                    onError={() => {
                      if (mainImageAttempt + 1 < mainCandidates.length) {
                        setMainImageAttempt((prev) => prev + 1);
                      }
                    }}
                    className={`max-h-[73vh] sm:max-h-[75vh] max-w-[92vw] object-contain select-none shadow-2xl rounded-sm protected-photo transition-all duration-200 ${
                      isCaptureShielded || isTabHidden ? 'blur-2xl opacity-15 scale-95' : ''
                    }`}
                  />
                );
              })()}

              {/* Watermark overlay (only visible in viewer, never on downloaded file!) */}
              <WatermarkCanvas watermark={gallery.watermark} seed={currentPhoto.id} />

              {/* Privacy veil on PrintScreen / Save / Tab hide */}
              {(isCaptureShielded || isTabHidden) && (
                <div className="absolute inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
                  <div className="px-4 py-3 rounded-2xl bg-black/85 border border-amber-500/40 backdrop-blur-md text-center shadow-2xl max-w-xs">
                    <ShieldCheck className="w-6 h-6 text-amber-400 mx-auto mb-1.5" />
                    <p className="text-xs font-medium text-white">
                      Captura protegida por derechos de autor
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Descarga la versión original autorizada con tu PIN.
                    </p>
                  </div>
                </div>
              )}

              {/* Invisible Anti-Drag & Right-Click Interceptor Layer */}
              <div
                className="absolute inset-0 z-20 cursor-default bg-transparent"
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
              />
            </>
          )}
        </div>

        {/* Discrete Centered Photo Name Below Image */}
        {currentPhoto.title && (
          <p
            className={`mt-2.5 sm:mt-3 px-4 max-w-[88vw] sm:max-w-2xl text-center text-[11px] sm:text-xs text-zinc-400/85 font-light tracking-[0.06em] truncate select-text transition-opacity duration-500 ${
              hideCinemaChrome ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
            title={currentPhoto.title}
          >
            {currentPhoto.title}
          </p>
        )}

        {/* EXIF / Info Drawer (Bottom-sheet on mobile, floating panel on desktop) */}
        {showInfo && (
          <aside className="absolute w-full sm:w-85 inset-x-0 bottom-0 top-auto sm:inset-x-auto sm:right-4 sm:bottom-4 sm:top-20 max-h-[85vh] bg-[#121316]/95 border border-white/10 backdrop-blur-xl rounded-t-3xl sm:rounded-2xl p-5 z-40 shadow-2xl flex flex-col justify-between overflow-y-auto animate-fadeIn">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                <h4 className="font-editorial text-lg tracking-wider text-amber-300 font-medium">
                  Ficha Técnica
                </h4>
                <button
                  onClick={() => setShowInfo(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <span className="text-zinc-500 uppercase tracking-widest text-[10px] block mb-1">
                    Título de la Obra
                  </span>
                  <p className="text-zinc-200 font-medium text-sm">{currentPhoto.title}</p>
                  {currentPhoto.caption && (
                    <p className="text-zinc-400 mt-1 leading-relaxed">{currentPhoto.caption}</p>
                  )}
                </div>

                <div>
                  <span className="text-zinc-500 uppercase tracking-widest text-[10px] block mb-1">
                    Colección
                  </span>
                  <p className="text-zinc-300">{gallery.title}</p>
                </div>

                {gallery.location && (
                  <div>
                    <span className="text-zinc-500 uppercase tracking-widest text-[10px] block mb-1">
                      Ubicación
                    </span>
                    <p className="text-zinc-300">{gallery.location}</p>
                  </div>
                )}

                {/* Favorite count indicator */}
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 border border-white/5 text-zinc-300 text-xs font-mono">
                  <Heart className={`w-3.5 h-3.5 ${favCount > 0 ? 'fill-rose-400 text-rose-400' : 'text-zinc-500'}`} />
                  <span>
                    {favCount > 0
                      ? `${favCount} ${favCount === 1 ? 'cliente la guardó en favoritos' : 'clientes la guardaron en favoritos'}`
                      : 'Aún sin favoritos guardados'}
                  </span>
                </div>

                {/* Camera & EXIF specs - ONLY rendered if genuine camera metadata exists on photo */}
                {(currentPhoto.exif?.camera ||
                  currentPhoto.exif?.lens ||
                  currentPhoto.exif?.aperture ||
                  currentPhoto.exif?.shutterSpeed ||
                  currentPhoto.exif?.iso) && (
                  <div className="pt-2 border-t border-white/5 space-y-2.5">
                    {currentPhoto.exif.camera && (
                      <div className="flex items-center gap-2 text-zinc-300">
                        <Camera className="w-3.5 h-3.5 text-amber-400" />
                        <span>{currentPhoto.exif.camera}</span>
                      </div>
                    )}
                    {currentPhoto.exif.lens && (
                      <div className="flex items-center gap-2 text-zinc-300">
                        <Layers className="w-3.5 h-3.5 text-amber-400" />
                        <span>{currentPhoto.exif.lens}</span>
                      </div>
                    )}
                    {(currentPhoto.exif.aperture || currentPhoto.exif.shutterSpeed || currentPhoto.exif.iso) && (
                      <div className="grid grid-cols-3 gap-2 bg-white/5 p-2 rounded-lg text-center font-mono text-[11px] text-zinc-300">
                        {currentPhoto.exif.aperture && (
                          <div>
                            <span className="text-[9px] text-zinc-500 block">APERTURA</span>
                            {currentPhoto.exif.aperture}
                          </div>
                        )}
                        {currentPhoto.exif.shutterSpeed && (
                          <div>
                            <span className="text-[9px] text-zinc-500 block">VELOCIDAD</span>
                            {formatShutterSpeed(currentPhoto.exif.shutterSpeed) || currentPhoto.exif.shutterSpeed}
                          </div>
                        )}
                        {currentPhoto.exif.iso && (
                          <div>
                            <span className="text-[9px] text-zinc-500 block">SENSIBILIDAD</span>
                            {currentPhoto.exif.iso}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-[11px] text-amber-300/90 leading-relaxed">
                  {isCurrentVideo
                    ? 'Este video se reproduce en streaming directo desde Google Drive para garantizar fluidez sin consumir tráfico de descarga. La descarga de archivos de video está deshabilitada en la galería.'
                    : 'Esta fotografía visualizada en pantalla cuenta con marca de agua protectora. Al descargarla obtendrás el archivo original en resolución nativa sin marcas de agua.'}
                </div>
              </div>
            </div>

            {!isCurrentVideo && (
              <button
                onClick={handleDownloadClick}
                disabled={isExpired || isDownloading}
                className="mt-4 w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs tracking-wider uppercase rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                {isExpired ? 'Descargas Expiradas' : 'Descargar Archivo Original'}
              </button>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Thumbnail Filmstrip */}
      <footer
        className={`h-20 px-4 bg-black/70 backdrop-blur-md border-t border-white/5 flex items-center justify-center overflow-x-auto gap-2.5 py-2 transition-opacity duration-500 ${
          hideCinemaChrome ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {photos.map((p, idx) => {
          const thumbIsVideo = isVideoMedia(p);
          const stripCandidates = getMediaThumbnailCandidates(p, 240);
          const stripSrc = stripCandidates[stripAttemptById[p.id] || 0] || null;
          return (
            <button
              key={p.id}
              ref={idx === currentIndex ? activeThumbRef : null}
              onClick={() => onNavigate(idx)}
              className={`relative flex-shrink-0 h-14 w-20 rounded-md overflow-hidden bg-[#141518] transition-all ${
                idx === currentIndex
                  ? 'ring-2 ring-amber-400 scale-105 opacity-100'
                  : 'opacity-40 hover:opacity-80'
              }`}
            >
              {stripSrc ? (
                <img
                  src={stripSrc}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setStripAttemptById((prev) => ({
                      ...prev,
                      [p.id]: (prev[p.id] || 0) + 1,
                    }))
                  }
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              ) : null}
              {thumbIsVideo && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                  <span className="w-6 h-6 rounded-full bg-black/75 border border-amber-400/60 flex items-center justify-center text-amber-400">
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </footer>
    </div>
  );
};
