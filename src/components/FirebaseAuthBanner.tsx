import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  SUPER_ADMIN_EMAIL,
  firebaseSignOut,
  signInWithGoogleAuth,
  subscribeToFirebaseAuth,
} from '../services/firebase';

interface FirebaseAuthBannerProps {
  expectedEmail?: string;
  isSuperAdminMode?: boolean;
  onAuthChanged?: (user: User | null) => void;
}

export const FirebaseAuthBanner: React.FC<FirebaseAuthBannerProps> = ({
  expectedEmail,
  isSuperAdminMode = false,
  onAuthChanged,
}) => {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeToFirebaseAuth((user) => {
      setFbUser(user);
      if (onAuthChanged) onAuthChanged(user);
    });
    return () => unsub();
  }, []);

  const currentEmail = (fbUser?.email || '').trim().toLowerCase();
  const targetEmail = (expectedEmail || '').trim().toLowerCase();
  const isAuthorized = Boolean(
    fbUser &&
      (currentEmail === SUPER_ADMIN_EMAIL ||
        (!isSuperAdminMode && targetEmail && currentEmail === targetEmail))
  );

  const handleConnectGoogle = async () => {
    setAuthError(null);
    setIsConnecting(true);
    try {
      const user = await signInWithGoogleAuth();
      const email = (user?.email || '').trim().toLowerCase();
      if (
        email !== SUPER_ADMIN_EMAIL &&
        (isSuperAdminMode || !targetEmail || email !== targetEmail)
      ) {
        await firebaseSignOut().catch(() => {});
        setAuthError(
          isSuperAdminMode
            ? `Inicia sesión con la cuenta de Super Administrador (${SUPER_ADMIN_EMAIL}).`
            : `Inicia sesión con el correo del estudio (${expectedEmail || SUPER_ADMIN_EMAIL}).`
        );
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `Agrega "${host}" en Firebase Console → Authentication → Authorized domains para autorizar desde este dominio.`
        );
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setAuthError(err?.message || 'No se pudo conectar Firebase Auth.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  if (isAuthorized) {
    return null;
  }

  return (
    <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-amber-200 font-medium">
            Autorización de Google requerida para guardar cambios en Firestore
          </p>
          <p className="text-zinc-300 font-light leading-relaxed">
            Las reglas de seguridad (`firestore.rules`) protegen tus fotos y datos contra cambios no autorizados. Conecta tu cuenta{' '}
            <strong className="text-white">
              {isSuperAdminMode ? SUPER_ADMIN_EMAIL : expectedEmail || SUPER_ADMIN_EMAIL}
            </strong>{' '}
            para habilitar escrituras y lectura de registros privados.
          </p>
          {authError && (
            <p className="text-red-300 pt-1">{authError}</p>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={isConnecting}
        onClick={handleConnectGoogle}
        className="px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-100 text-zinc-900 font-semibold text-xs flex items-center gap-2 shrink-0 transition-colors shadow disabled:opacity-50 whitespace-nowrap"
      >
        <ShieldCheck className="w-4 h-4 text-emerald-600" />
        <span>{isConnecting ? 'Conectando...' : 'Autorizar con Google'}</span>
      </button>
    </div>
  );
};
