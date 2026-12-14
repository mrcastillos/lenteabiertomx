import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';

interface DangerConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  requiredWord: string;
  requireCaptcha?: boolean;
  tone?: 'danger' | 'warning';
  isLoading?: boolean;
  errorMessage?: string | null;
}

const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createCaptchaCode(length: number = 5): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CAPTCHA_ALPHABET[Math.floor(Math.random() * CAPTCHA_ALPHABET.length)];
  }
  return code;
}

export const DangerConfirmModal: React.FC<DangerConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar Acción',
  requiredWord,
  requireCaptcha = true,
  tone = 'danger',
  isLoading = false,
  errorMessage = null,
}) => {
  const [wordInput, setWordInput] = useState('');
  const [captchaCode, setCaptchaCode] = useState(() => createCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setWordInput('');
    setCaptchaInput('');
    setCaptchaCode(createCaptchaCode());
  }, [isOpen, title, requiredWord]);

  useEffect(() => {
    if (!isOpen || isLoading) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isLoading, onClose]);

  const captchaGlyphs = useMemo(() => {
    return captchaCode.split('').map((char, idx) => ({
      char,
      x: 24 + idx * 38,
      y: 36 + (idx % 2 === 0 ? -4 : 5),
      rotate: ((idx * 17) % 21) - 10,
      color: idx % 2 === 0 ? '#fbbf24' : '#f8fafc',
    }));
  }, [captchaCode]);

  if (!isOpen) return null;

  const expectedWord = requiredWord.trim().toUpperCase();
  const isWordMatched = wordInput.trim().toUpperCase() === expectedWord;
  const isCaptchaMatched =
    !requireCaptcha || captchaInput.trim().toUpperCase() === captchaCode;
  const canSubmit = isWordMatched && isCaptchaMatched && !isLoading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onConfirm();
  };

  const borderTone =
    tone === 'warning' ? 'border-amber-500/40' : 'border-red-500/40';
  const iconBgTone =
    tone === 'warning'
      ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
      : 'bg-red-500/20 border-red-500/40 text-red-400';
  const buttonTone =
    tone === 'warning'
      ? 'bg-amber-500 hover:bg-amber-400 text-black'
      : 'bg-red-600 hover:bg-red-500 text-white';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-md bg-[#141518] border ${borderTone} rounded-3xl p-6 space-y-5 shadow-2xl text-zinc-200`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${iconBgTone}`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-red-300/90 flex items-center gap-1 mb-0.5">
              <ShieldAlert className="w-3 h-3" />
              <span>Verificación de Seguridad</span>
            </span>
            <h4 className="font-editorial text-xl text-white leading-snug">{title}</h4>
            <div className="text-xs text-zinc-400 mt-1 leading-relaxed">{description}</div>
          </div>
        </div>

        {/* Step 1: Required keyword */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <label className="text-zinc-300 font-medium">
              1. Escribe exactamente:{' '}
              <code className="text-amber-300 font-mono font-bold bg-amber-500/10 px-1.5 py-0.5 rounded select-all">
                {expectedWord}
              </code>
            </label>
            {isWordMatched && (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-mono text-[10px]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Correcto</span>
              </span>
            )}
          </div>
          <input
            type="text"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={wordInput}
            onChange={(e) => setWordInput(e.target.value)}
            placeholder={`Escribe ${expectedWord}`}
            className={`w-full bg-[#181a1f] border rounded-xl px-4 py-2.5 text-xs text-white font-mono uppercase tracking-wider focus:outline-none ${
              isWordMatched
                ? 'border-emerald-500/50 focus:border-emerald-400'
                : 'border-red-500/35 focus:border-amber-400'
            }`}
          />
        </div>

        {/* Step 2: Visual Captcha */}
        {requireCaptcha && (
          <div className="space-y-2 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-300 font-medium">
                2. Ingresa el código visual anti-accidentes:
              </span>
              {isCaptchaMatched && (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-mono text-[10px]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verificado</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex-1 rounded-xl overflow-hidden bg-[#0c0d0e] border border-white/10 select-none">
                <svg
                  viewBox="0 0 210 56"
                  className="w-full h-14 block"
                  aria-label="Código visual de seguridad"
                >
                  <defs>
                    <pattern id="captchaGrid" width="14" height="14" patternUnits="userSpaceOnUse">
                      <path
                        d="M 14 0 L 0 0 0 14"
                        fill="none"
                        stroke="rgba(255,255,255,0.05)"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>
                  <rect width="210" height="56" fill="url(#captchaGrid)" />
                  <path
                    d="M 6 18 Q 70 42, 130 16 T 204 34"
                    fill="none"
                    stroke="rgba(251,191,36,0.35)"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                  <path
                    d="M 10 42 Q 90 12, 198 40"
                    fill="none"
                    stroke="rgba(248,113,113,0.28)"
                    strokeWidth="1.2"
                  />
                  {captchaGlyphs.map((glyph, i) => (
                    <text
                      key={`${captchaCode}-${i}`}
                      x={glyph.x}
                      y={glyph.y}
                      fill={glyph.color}
                      fontSize="24"
                      fontWeight="700"
                      fontFamily="monospace"
                      transform={`rotate(${glyph.rotate} ${glyph.x} ${glyph.y})`}
                    >
                      {glyph.char}
                    </text>
                  ))}
                </svg>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCaptchaCode(createCaptchaCode());
                  setCaptchaInput('');
                }}
                title="Generar otro código visual"
                aria-label="Generar otro código visual"
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-amber-300 transition-colors shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={captchaCode.length}
              value={captchaInput}
              onChange={(e) => setCaptchaInput(e.target.value)}
              placeholder="Escribe los 5 caracteres del recuadro"
              className={`w-full bg-[#181a1f] border rounded-xl px-4 py-2.5 text-xs text-white font-mono uppercase tracking-[0.25em] focus:outline-none ${
                isCaptchaMatched
                  ? 'border-emerald-500/50 focus:border-emerald-400'
                  : 'border-white/10 focus:border-amber-400'
              }`}
            />
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/35 text-xs text-red-200">
            {errorMessage}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-mono uppercase text-zinc-400 hover:text-white disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className={`px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed ${buttonTone}`}
          >
            {isLoading ? 'Procesando...' : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
