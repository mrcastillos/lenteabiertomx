import React, { useState } from 'react';
import { Lock, ArrowRight, ShieldCheck, Heart, MessageCircle } from 'lucide-react';
import { Gallery } from '../types';
import {
  setGalleryAccessVerifiedInSession,
  setGalleryPinVerifiedInSession,
  setClientSessionInfo,
  getClientSessionInfo,
} from '../services/storage';
import { normalizePinForCompare } from '../utils/pinGenerator';
import { ThemedCameraIcon } from './ThemedCameraIcon';

interface ClientPortalPageProps {
  galleries: Gallery[];
  onSelectGallery: (gallery: Gallery) => void;
  favorites: string[];
  logoUrl?: string;
  brandName?: string;
  whatsappNumber?: string;
  photographerName?: string;
}

export const ClientPortalPage: React.FC<ClientPortalPageProps> = ({
  galleries,
  onSelectGallery,
  logoUrl,
  brandName = 'este estudio',
  whatsappNumber = '',
  photographerName = '',
}) => {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const rawWa = (whatsappNumber || '').replace(/[^0-9]/g, '');
  const cleanWa = rawWa.length === 10 ? `52${rawWa}` : rawWa;

  const handleAccess = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (!cleanPin) {
      setError(true);
      setErrorMessage('Por favor ingresa la clave PIN privada de tu galería.');
      return;
    }

    // Match gallery strictly by accessPin when configured; only legacy galleries without accessPin fall back to downloadPin/email/slug/id
    const normalizedPin = normalizePinForCompare(cleanPin);
    const lowerClean = cleanPin.toLowerCase();
    const match = galleries.find((g) => {
      if (g.accessPin && g.accessPin.trim()) {
        return normalizePinForCompare(g.accessPin) === normalizedPin;
      }
      return (
        Boolean(g.downloadPin && normalizePinForCompare(g.downloadPin) === normalizedPin) ||
        Boolean(g.clientEmail && g.clientEmail.trim().toLowerCase() === lowerClean) ||
        g.slug.toLowerCase() === lowerClean ||
        g.id.toLowerCase() === lowerClean
      );
    });

    if (match) {
      setError(false);
      setGalleryAccessVerifiedInSession(match.id);
      if (
        (!match.accessPin || !match.accessPin.trim()) &&
        match.downloadPin &&
        normalizePinForCompare(match.downloadPin) === normalizedPin
      ) {
        setGalleryPinVerifiedInSession(match.id);
      }
      if (match.clientEmail && !getClientSessionInfo()) {
        setClientSessionInfo({
          name: match.clientName || 'Cliente',
          email: match.clientEmail,
        });
      }
      onSelectGallery(match);
    } else {
      setError(true);
      setErrorMessage(
        `Clave de apertura no encontrada o incorrecta. Verifica el código enviado por ${brandName} (es distinto al PIN de descarga).`
      );
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-16 sm:py-24 text-zinc-200">
      {/* Header */}
      <div className="text-center max-w-xl mx-auto mb-10 space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-950/20 overflow-hidden">
          {logoUrl ? (
            <img src={logoUrl} alt={brandName || 'Logo'} className="w-full h-full object-cover" />
          ) : (
            <Lock className="w-6 h-6" />
          )}
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-white font-normal leading-tight">
          Portal Privado de Clientes
        </h1>
        <p className="text-xs sm:text-sm text-zinc-400 font-light leading-relaxed">
          Ingresa la clave PIN privada o el código exclusivo asignado por <span className="text-zinc-200 font-medium">{brandName}</span> para acceder a tu colección fotográfica.
        </p>
      </div>

      {/* Access Form Card */}
      <div className="max-w-md mx-auto p-7 sm:p-9 rounded-3xl bg-[#121316] border border-white/10 shadow-2xl mb-12">
        <form onSubmit={handleAccess} className="space-y-4">
          <div>
            <label className="block text-[11px] uppercase tracking-widest text-zinc-400 mb-2 font-mono flex items-center justify-between">
              <span>Clave PIN Privada de Galería</span>
              <span className="text-[10px] text-amber-400/90 font-medium flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Acceso Seguro
              </span>
            </label>
            <input
              type="text"
              autoFocus
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                if (error) setError(false);
              }}
              placeholder="Ej. K7M4P9"
              className={`w-full bg-[#181a1f] border text-center font-mono uppercase text-lg tracking-[0.25em] text-white py-3.5 px-4 rounded-xl focus:outline-none transition-all ${
                error
                  ? 'border-red-500/80 bg-red-950/20'
                  : 'border-zinc-700 focus:border-amber-500/80 focus:ring-2 focus:ring-amber-500/20'
              }`}
            />
          </div>

          {error && (
            <p className="text-xs text-red-400 text-center animate-pulse">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-3.5 px-4 bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-black font-semibold text-xs tracking-widest uppercase rounded-xl transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
          >
            <span>Desbloquear Mi Galería</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {cleanWa && (
          <div className="mt-6 pt-5 border-t border-white/5 text-center text-[11px] text-zinc-400 space-y-1.5">
            <p>¿Extraviaste tu clave o aún no la recibes?</p>
            <a
              href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                `Hola${photographerName ? ` ${photographerName}` : ''}, solicito la clave de mi galería en ${brandName}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="text-amber-400 hover:text-amber-300 font-medium inline-flex items-center gap-1 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Solicitar clave a {photographerName || brandName} por WhatsApp</span>
            </a>
          </div>
        )}
      </div>

      {/* Security & Client Experience Features (No PINs exposed!) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto pt-4 border-t border-white/5">
        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-center space-y-1.5">
          <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto mb-2">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
            100% Privado y Confidencial
          </h4>
          <p className="text-[11px] text-zinc-500 leading-relaxed font-light">
            Tus fotografías están protegidas con PIN de apertura y PIN independiente de descarga.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-center space-y-1.5">
          <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center mx-auto mb-2">
            <ThemedCameraIcon variant="shutter" size={18} />
          </div>
          <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
            Descargas en Alta Calidad
          </h4>
          <p className="text-[11px] text-zinc-500 leading-relaxed font-light">
            Descarga individual en .JPG o archivo .ZIP completo sin marcas de agua dentro de la vigencia asignada.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-center space-y-1.5">
          <div className="w-8 h-8 rounded-full bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto mb-2">
            <Heart className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
            Selección para Álbum
          </h4>
          <p className="text-[11px] text-zinc-500 leading-relaxed font-light">
            Marca tus fotos favoritas con el corazón ❤️ para que el fotógrafo prepare tu entrega física o retoque.
          </p>
        </div>
      </div>
    </div>
  );
};
