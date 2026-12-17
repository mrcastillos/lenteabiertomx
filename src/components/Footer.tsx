import React, { useState, useEffect } from 'react';
import { Instagram, Mail, Phone, MapPin, Shield, Heart, Volume2, VolumeX } from 'lucide-react';
import { SiteContentConfig } from '../types';
import { DEFAULT_SITE_CONTENT } from '../services/storage';
import { ThemedCameraIcon } from './ThemedCameraIcon';
import {
  isShutterSoundEnabled,
  setShutterSoundEnabled,
  subscribeShutterSoundPreference,
  playShutterClick,
} from '../utils/shutterSound';

export interface FooterStudioStats {
  profileVisits: number;
  galleryViews: number;
  favoritesCount: number;
  downloadsCount: number;
}

interface FooterProps {
  onSelectTab: (tab: 'galleries' | 'biography' | 'contact' | 'portal' | 'admin' | 'profile') => void;
  onOpenAdminAuth: () => void;
  isAdmin: boolean;
  contactConfig?: SiteContentConfig['contact'];
  generalConfig?: SiteContentConfig['general'];
  studioStats?: FooterStudioStats;
}

export const Footer: React.FC<FooterProps> = ({
  onSelectTab,
  onOpenAdminAuth,
  isAdmin,
  contactConfig = DEFAULT_SITE_CONTENT.contact,
  generalConfig,
  studioStats,
}) => {
  const contact = contactConfig || DEFAULT_SITE_CONTENT.contact;
  const rawWa = (contact.whatsapp || contact.phone || '').replace(/[^0-9]/g, '');
  const whatsappNumber = rawWa.length === 10 ? `52${rawWa}` : rawWa;
  const igHandle = (contact.instagramHandle || '').trim();
  const formattedIg = igHandle ? (igHandle.startsWith('@') ? igHandle : `@${igHandle}`) : '';
  const igUrl = formattedIg ? `https://instagram.com/${formattedIg.replace(/^@/, '')}` : '';
  const brandTitle = generalConfig?.brandName || 'Estudio Fotográfico';

  const [shutterEnabled, setShutterEnabled] = useState<boolean>(() => isShutterSoundEnabled());

  useEffect(() => {
    return subscribeShutterSoundPreference(setShutterEnabled);
  }, []);

  const handleToggleShutterSound = () => {
    const next = !shutterEnabled;
    setShutterSoundEnabled(next);
    setShutterEnabled(next);
    if (next) {
      playShutterClick(true);
    }
  };

  return (
    <footer className="border-t border-white/5 bg-[#090a0c] text-zinc-400 font-sans text-xs pt-16 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-white/5">
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full border border-amber-400/40 flex items-center justify-center bg-amber-400/10 overflow-hidden">
                {generalConfig?.logoIconUrl ? (
                  <img src={generalConfig.logoIconUrl} alt="Logo" className="w-full h-full object-cover" />
                ) : (
                  <ThemedCameraIcon variant="camera" size={18} className="text-amber-400" />
                )}
              </div>
              <span className="font-editorial text-2xl tracking-[0.2em] font-medium text-white uppercase">
                {brandTitle}
              </span>
            </div>
            <p className="text-zinc-400 font-light leading-relaxed max-w-md text-sm">
              {generalConfig?.footerDescription ||
                'Plataforma de portafolio y entrega privada de galerías fotográficas de alta fidelidad.'}
            </p>
            <div className="flex items-center gap-4 pt-2 text-zinc-300">
              {igUrl && (
                <a
                  href={igUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 hover:text-rose-400 transition-colors"
                  aria-label={`Instagram ${formattedIg}`}
                  title={formattedIg}
                >
                  <Instagram className="w-4 h-4" />
                </a>
              )}
              {contact.email && (
                <a
                  href={`mailto:${contact.email}`}
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 hover:text-amber-400 transition-colors"
                  aria-label={`Correo ${contact.email}`}
                  title={contact.email}
                >
                  <Mail className="w-4 h-4" />
                </a>
              )}
              {whatsappNumber && (
                <a
                  href={`https://wa.me/${whatsappNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 hover:text-emerald-400 transition-colors"
                  aria-label={`WhatsApp ${contact.phone || whatsappNumber}`}
                  title={contact.phone || whatsappNumber}
                >
                  <Phone className="w-4 h-4" />
                </a>
              )}
            </div>
            {(formattedIg || contact.phone) && (
              <p className="text-[11px] text-zinc-500 font-mono">
                {formattedIg && (
                  <>
                    Instagram:{' '}
                    <a href={igUrl} target="_blank" rel="noreferrer" className="text-amber-400/90 hover:underline">
                      {formattedIg}
                    </a>
                  </>
                )}
                {formattedIg && contact.phone ? ' · ' : ''}
                {contact.phone ? `Tel: ${contact.phone}` : ''}
              </p>
            )}
          </div>

          {/* Quick links */}
          <div className="space-y-3">
            <h5 className="font-editorial text-base text-zinc-200 tracking-wider uppercase font-semibold">
              Explorar
            </h5>
            <ul className="space-y-2 text-zinc-400 text-xs tracking-wider uppercase">
              <li>
                <button
                  onClick={() => onSelectTab('biography')}
                  className="hover:text-amber-400 transition-colors"
                >
                  Biografía & Filosofía
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSelectTab('galleries')}
                  className="hover:text-amber-400 transition-colors"
                >
                  Todas las Galerías
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSelectTab('portal')}
                  className="hover:text-amber-400 transition-colors"
                >
                  Portal de Clientes
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSelectTab('contact')}
                  className="hover:text-amber-400 transition-colors"
                >
                  Cotizaciones & Agenda
                </button>
              </li>
              <li>
                {isAdmin ? (
                  <button
                    onClick={() => onSelectTab('admin')}
                    className="hover:text-amber-400 transition-colors text-amber-500/80 flex items-center gap-1"
                  >
                    <span>Panel Backend (Activo)</span>
                  </button>
                ) : (
                  <button
                    onClick={onOpenAdminAuth}
                    className="hover:text-amber-400 transition-colors text-zinc-500 hover:text-zinc-300 flex items-center gap-1"
                  >
                    <span>Acceso Fotógrafo (Admin)</span>
                  </button>
                )}
              </li>
            </ul>
          </div>

          {/* Details / Location */}
          <div className="space-y-3">
            <h5 className="font-editorial text-base text-zinc-200 tracking-wider uppercase font-semibold">
              Estudio & Cobertura
            </h5>
            <div className="space-y-2 text-xs text-zinc-400">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <span>{contact.locationTitle || 'México'}</span>
              </p>
              <p className="flex items-center gap-2 pt-2">
                <Shield className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>{generalConfig?.footerSecurityText || 'Descargas seguras protegidas con PIN & Marcas de agua'}</span>
              </p>
              {studioStats && (
                <div className="pt-3">
                  <div
                    className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 space-y-2.5"
                    aria-label="Estadísticas del estudio"
                  >
                    <p className="text-[10px] tracking-[0.18em] uppercase text-zinc-500">
                      Actividad del estudio
                    </p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                      <div>
                        <p className="text-sm font-mono tabular-nums font-medium text-white leading-none">
                          {studioStats.profileVisits.toLocaleString('es-MX')}
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-1">Visitas al perfil</p>
                      </div>
                      <div>
                        <p className="text-sm font-mono tabular-nums font-medium text-white leading-none">
                          {studioStats.galleryViews.toLocaleString('es-MX')}
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-1">Vistas en galerías</p>
                      </div>
                      <div>
                        <p className="text-sm font-mono tabular-nums font-medium text-white leading-none">
                          {studioStats.favoritesCount.toLocaleString('es-MX')}
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-1">Favoritas</p>
                      </div>
                      <div>
                        <p className="text-sm font-mono tabular-nums font-medium text-white leading-none">
                          {studioStats.downloadsCount.toLocaleString('es-MX')}
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-1">Descargas</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-[11px] text-zinc-500">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-3 gap-y-1.5">
            <p>© {new Date().getFullYear()} {brandTitle}. Todos los derechos reservados.</p>
            <span className="hidden sm:inline text-zinc-700" aria-hidden="true">·</span>
            <nav aria-label="Enlaces fijos del estudio" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={() => onSelectTab('biography')}
                className="text-zinc-400 hover:text-amber-400 transition-colors underline-offset-2 hover:underline"
              >
                Biografía
              </button>
              {igUrl && (
                <>
                  <span className="text-zinc-700" aria-hidden="true">·</span>
                  <a
                    href={igUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-zinc-400 hover:text-rose-400 transition-colors inline-flex items-center gap-1 underline-offset-2 hover:underline"
                  >
                    <Instagram className="w-3 h-3" />
                    <span>Instagram</span>
                  </a>
                </>
              )}
              {whatsappNumber && (
                <>
                  <span className="text-zinc-700" aria-hidden="true">·</span>
                  <a
                    href={`https://wa.me/${whatsappNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-zinc-400 hover:text-emerald-400 transition-colors inline-flex items-center gap-1 underline-offset-2 hover:underline"
                  >
                    <Phone className="w-3 h-3" />
                    <span>WhatsApp</span>
                  </a>
                </>
              )}
            </nav>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            <button
              type="button"
              data-no-shutter="true"
              onClick={handleToggleShutterSound}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-zinc-300 transition-colors whitespace-nowrap shrink-0"
              title={shutterEnabled ? 'Silenciar sonido de obturador' : 'Activar sonido de obturador al dar clic'}
            >
              {shutterEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
              )}
              <span>{shutterEnabled ? 'Obturador: Activo' : 'Obturador: Silencio'}</span>
            </button>

            <p className="flex items-center gap-1 shrink-0">
              <span>Hecho con dedicación para fotografía de alta fidelidad</span>
              <Heart className="w-3 h-3 text-amber-500 fill-amber-500" />
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};
