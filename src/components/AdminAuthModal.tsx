import React, { useState } from 'react';
import {
  Lock,
  X,
  ShieldAlert,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import {
  getStoredUsers,
  setAdminLoggedIn,
  setSuperAdminLoggedIn,
  setCurrentUser,
} from '../services/userService';
import {
  SUPER_ADMIN_EMAIL,
  firebaseSignOut,
  signInWithGoogleAuth,
} from '../services/firebase';
import { getActiveTenantId } from '../services/tenantService';

interface AdminAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (isSuperAdmin?: boolean) => void;
  logoUrl?: string;
  brandName?: string;
  tenantId?: string;
  authorizedEmail?: string;
  isPlatformRoot?: boolean;
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  logoUrl,
  brandName,
  tenantId,
  authorizedEmail,
  isPlatformRoot = false,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  if (!isOpen) return null;

  const cleanAuthorizedEmail = (authorizedEmail || '').trim();

  const handleGoogleLogin = async () => {
    setError(null);
    setIsGoogleLoading(true);
    try {
      const fbUser = await signInWithGoogleAuth();
      const email = (fbUser?.email || '').trim().toLowerCase();
      if (!email) {
        await firebaseSignOut().catch(() => {});
        setError('No se pudo verificar el correo de tu cuenta de Google.');
        return;
      }

      const targetTenantId = tenantId || getActiveTenantId();
      if (email === SUPER_ADMIN_EMAIL) {
        setAdminLoggedIn(true, targetTenantId);
        setSuperAdminLoggedIn(true);
        onSuccess(true);
        onClose();
        return;
      }

      const expectedStudioEmail = cleanAuthorizedEmail.toLowerCase();
      if (!isPlatformRoot && expectedStudioEmail && email === expectedStudioEmail) {
        const matchedStored = getStoredUsers(targetTenantId).find(
          (u) => (u.email || '').trim().toLowerCase() === email && u.role !== 'cliente'
        );
        if (matchedStored) {
          setCurrentUser(matchedStored);
        }
        setAdminLoggedIn(true, targetTenantId);
        setSuperAdminLoggedIn(false);
        onSuccess(false);
        onClose();
        return;
      }

      await firebaseSignOut().catch(() => {});
      setError(
        isPlatformRoot
          ? `La cuenta ${fbUser.email} no tiene permisos de Super Administrador.`
          : `La cuenta ${fbUser.email} no coincide con el correo Gmail autorizado para este estudio (${cleanAuthorizedEmail || SUPER_ADMIN_EMAIL}).`
      );
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Inicio de sesión cancelado.');
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'este dominio';
        setError(
          `El dominio "${host}" aún no está autorizado en Firebase Console (Authentication → Settings → Authorized domains).`
        );
      } else {
        setError(err?.message || 'No se pudo iniciar sesión con Google.');
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-md bg-[#121316] border border-amber-500/30 rounded-3xl shadow-2xl p-6 sm:p-8 text-zinc-200 overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white p-2 rounded-full hover:bg-white/5 transition-colors"
          aria-label="Cerrar modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-amber-500/10 overflow-hidden">
            {logoUrl ? (
              <img src={logoUrl} alt={brandName || 'Logo'} className="w-full h-full object-cover" />
            ) : (
              <Lock className="w-6 h-6" />
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] uppercase font-mono tracking-widest mb-2">
            <KeyRound className="w-3 h-3" />
            <span>Zona Restringida · Google Auth</span>
          </div>

          <h3 className="font-editorial text-2xl sm:text-3xl text-white font-medium">
            Acceso al Backend
          </h3>
          <p className="text-xs text-zinc-400 font-light mt-1">
            Panel exclusivo para el titular del estudio. Ingresa con tu cuenta verificada de Google para gestionar galerías, PINs y respaldos en Firestore.
          </p>
        </div>

        <div className="space-y-3 mb-4">
          <button
            type="button"
            disabled={isGoogleLoading}
            onClick={handleGoogleLogin}
            className="w-full py-3.5 px-4 rounded-xl bg-white hover:bg-zinc-100 text-zinc-900 font-semibold text-xs tracking-wide transition-all shadow-lg flex items-center justify-center gap-2.5 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {isGoogleLoading
                ? 'Conectando con Google...'
                : 'Continuar con Google (Acceso Seguro)'}
            </span>
          </button>

          {!isPlatformRoot && cleanAuthorizedEmail ? (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-center text-emerald-200 leading-relaxed">
              Titular autorizado: entra directo con tu correo Gmail{' '}
              <span className="font-mono text-white font-medium block mt-0.5">{cleanAuthorizedEmail}</span>
            </div>
          ) : (
            <p className="text-[11px] text-center text-zinc-500 leading-relaxed">
              Acceso único protegido mediante verificación de identidad con Google y Firebase Auth.
            </p>
          )}
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-300 text-xs flex items-start gap-2 animate-shake">
            <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-white/5 text-center text-[11px] text-zinc-500">
          <span>Protección activa © {brandName || 'StudioPhoto'}</span>
        </div>
      </div>
    </div>
  );
};
