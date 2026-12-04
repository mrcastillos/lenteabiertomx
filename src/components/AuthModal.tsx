import React, { useState } from 'react';
import { X, Camera } from 'lucide-react';
import { UserProfile } from '../types';
import { loginUser, registerUser } from '../services/userService';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
  logoUrl?: string;
  brandName?: string;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  logoUrl,
  brandName,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (mode === 'login') {
        if (!email) {
          setError('Por favor introduce tu correo electrónico o usuario.');
          setIsLoading(false);
          return;
        }
        const user = loginUser(email, password);
        setEmail('');
        setPassword('');
        onSuccess(user);
        onClose();
      } else {
        if (!name.trim() || !email.trim()) {
          setError('Por favor completa tu nombre y correo electrónico.');
          setIsLoading(false);
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
          setError('Por favor introduce un correo electrónico válido.');
          setIsLoading(false);
          return;
        }
        if (!/^\d{10}$/.test(phone.trim())) {
          setError('El teléfono debe contener exactamente 10 dígitos numéricos (sin letras ni símbolos).');
          setIsLoading(false);
          return;
        }
        const newUser = registerUser({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role: 'cliente',
          phone: phone.trim(),
          whatsapp: phone.trim(),
          instagram,
          bio: '',
          detailedBio: `${name.trim()} - Cliente en ${brandName || 'StudioPhoto'}.`,
        });
        onSuccess(newUser);
        onClose();
      }
    } catch (err: any) {
      setError(err.message || 'Error en la autenticación.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-md bg-[#121316] border border-white/10 rounded-3xl shadow-2xl p-6 sm:p-8 text-zinc-200">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-zinc-400 hover:text-white p-2 rounded-full hover:bg-white/5 transition-colors"
          aria-label="Cerrar modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-3 overflow-hidden shadow-lg shadow-amber-500/10">
            {logoUrl ? (
              <img src={logoUrl} alt={brandName || 'Logo'} className="w-full h-full object-cover" />
            ) : (
              <Camera className="w-6 h-6" />
            )}
          </div>
          <h3 className="font-editorial text-2xl sm:text-3xl text-white font-medium">
            {mode === 'login' ? `Acceso para Clientes` : 'Registro de Cliente'}
          </h3>
          <p className="text-xs text-zinc-400 font-light mt-1">
            {mode === 'login'
              ? `Ingresa a tu cuenta de cliente en ${brandName || 'StudioPhoto'}`
              : 'Regístrate para guardar tus favoritas y descargar tus colecciones'}
          </p>
        </div>

        {/* Tab switch */}
        <div className="flex rounded-xl bg-black/40 p-1 mb-6 border border-white/5 text-xs uppercase font-mono tracking-wider">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 rounded-lg transition-all ${
              mode === 'login'
                ? 'bg-amber-500 text-black font-semibold shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-2 rounded-lg transition-all ${
              mode === 'register'
                ? 'bg-amber-500 text-black font-semibold shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Registrarse
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Nombre Completo *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Sofía Valdés"
                className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
              />
            </div>
          )}

          <div>
            <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
              {mode === 'login' ? 'Usuario o Correo Electrónico *' : 'Correo Electrónico *'}
            </label>
            <input
              type={mode === 'login' ? 'text' : 'email'}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={mode === 'login' ? 'usuario o correo@ejemplo.com' : 'correo@ejemplo.com'}
              className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1 flex items-center justify-between">
                  <span>Teléfono (10 dígitos) *</span>
                  <span className="font-mono text-zinc-500">{phone.length}/10</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  maxLength={10}
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="7771234567"
                  className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                  Instagram
                </label>
                <input
                  type="text"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="@usuario"
                  className="w-full bg-[#181a1f] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500/60"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-400 text-center animate-pulse pt-1">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-black font-semibold text-xs tracking-wider uppercase transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 mt-2"
          >
            {isLoading
              ? 'Procesando...'
              : mode === 'login'
              ? 'Iniciar Sesión'
              : 'Completar Registro'}
          </button>
        </form>
      </div>
    </div>
  );
};
