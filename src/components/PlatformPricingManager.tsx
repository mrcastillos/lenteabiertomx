import React, { useState, useEffect } from 'react';
import {
  Percent,
  Calendar,
  Save,
  RotateCcw,
  Star,
  CheckCircle2,
  AlertCircle,
  Power,
} from 'lucide-react';
import { PlatformPlanConfig, PlatformPricingConfig } from '../types';
import {
  DEFAULT_PLATFORM_PRICING_CONFIG,
  computeEffectivePlanPricing,
  getEffectiveDiscountStatus,
  normalizePlatformPricingConfig,
} from '../services/platformPricingService';

interface PlatformPricingManagerProps {
  pricing: PlatformPricingConfig;
  onSavePricing: (nextPricing: PlatformPricingConfig) => Promise<void>;
}

export const PlatformPricingManager: React.FC<PlatformPricingManagerProps> = ({
  pricing,
  onSavePricing,
}) => {
  const [draft, setDraft] = useState<PlatformPricingConfig>(() =>
    normalizePlatformPricingConfig(pricing)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setDraft(normalizePlatformPricingConfig(pricing));
  }, [pricing]);

  const discountStatus = getEffectiveDiscountStatus(draft.discount);
  const monthlyPlan = draft.plans.find((p) => p.id === 'mensual') || draft.plans[0];
  const monthlyBasePrice = monthlyPlan ? monthlyPlan.basePrice : 299;

  const handleToggleDiscount = () => {
    setDraft((prev) => ({
      ...prev,
      discount: {
        ...prev.discount,
        enabled: !prev.discount.enabled,
      },
    }));
    setStatusMessage(null);
  };

  const handleUpdatePlan = (
    planId: PlatformPlanConfig['id'],
    patch: Partial<PlatformPlanConfig>
  ) => {
    setDraft((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => (p.id === planId ? { ...p, ...patch } : p)),
    }));
    setStatusMessage(null);
  };

  const handleSetHighlightedPlan = (planId: PlatformPlanConfig['id']) => {
    setDraft((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => ({
        ...p,
        highlight: p.id === planId,
      })),
    }));
    setStatusMessage(null);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const normalized = normalizePlatformPricingConfig(draft);
      await onSavePricing(normalized);
      setStatusMessage({
        type: 'success',
        text: 'Precios y configuración de descuento publicados en vivo en la portada.',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'No se pudieron guardar los cambios en Firestore.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const reset = normalizePlatformPricingConfig(DEFAULT_PLATFORM_PRICING_CONFIG);
      setDraft(reset);
      await onSavePricing(reset);
      setConfirmReset(false);
      setStatusMessage({
        type: 'success',
        text: 'Se restablecieron los 4 paquetes y la promoción base.',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Error al restablecer la configuración.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Save Bar */}
      <div className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400">
            Control Comercial en Vivo · studiophotomx.vercel.app
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl text-white">
            Planes, Precios y Descuentos Promocionales
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            Cualquier ajuste en porcentajes, vigencia o costos de cada paquete se guarda en Firestore y se actualiza al instante en la portada principal sin necesidad de editar ni subir archivos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {confirmReset ? (
            <div className="flex items-center gap-2 bg-red-950/30 border border-red-500/30 rounded-xl px-3 py-2">
              <span className="text-xs text-red-200">¿Restablecer base?</span>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmReset}
                className="px-3 py-1 rounded-lg bg-red-500 hover:bg-red-400 text-black text-xs font-semibold transition-colors"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 text-xs transition-colors"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer base</span>
            </button>
          )}

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider flex items-center gap-2 transition-colors shadow-lg shadow-amber-500/15 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Publicando...' : 'Guardar y Publicar'}</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
              : 'bg-red-950/35 border-red-500/35 text-red-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Global Promotional Discount Controls */}
      <div className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-5">
          <div className="space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400">
              01. Campaña de Descuento Global
            </p>
            <h3 className="font-editorial text-xl sm:text-2xl text-white">
              Descuento en todos los paquetes
            </h3>
            <p className="text-xs text-zinc-400">
              {discountStatus.isActive
                ? `Activo en portada: ${discountStatus.percentage}% de descuento${
                    discountStatus.validUntilLabel
                      ? ` hasta el ${discountStatus.validUntilLabel}`
                      : ' (vigencia abierta)'
                  }.`
                : discountStatus.isEnabled && discountStatus.isExpired
                ? `Vigencia vencida el ${discountStatus.validUntilLabel}. Actualiza la fecha para reactivar o desactiva el interruptor.`
                : 'Descuento apagado: la portada muestra el precio regular de cada paquete.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleDiscount}
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold uppercase tracking-wider flex items-center gap-2 transition-colors shrink-0 ${
              draft.discount.enabled
                ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>
              {draft.discount.enabled ? 'Descuento Habilitado' : 'Descuento Deshabilitado'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-2">
            <label className="block text-[11px] uppercase tracking-wider text-zinc-400">
              Porcentaje de Descuento (%)
            </label>
            <div className="flex items-center bg-[#181a1f] border border-zinc-800 focus-within:border-amber-500/60 rounded-xl overflow-hidden">
              <span className="px-3 py-2.5 text-zinc-400 border-r border-zinc-800">
                <Percent className="w-3.5 h-3.5 text-amber-400" />
              </span>
              <input
                type="number"
                min={0}
                max={95}
                value={draft.discount.percentage}
                onChange={(e) => {
                  const val = Math.min(95, Math.max(0, Number(e.target.value) || 0));
                  setDraft((prev) => ({
                    ...prev,
                    discount: { ...prev.discount, percentage: val },
                  }));
                  setStatusMessage(null);
                }}
                className="flex-1 bg-transparent px-3 py-2.5 text-sm font-mono text-white tabular-nums focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {[10, 20, 30, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    setDraft((prev) => ({
                      ...prev,
                      discount: { ...prev.discount, percentage: pct, enabled: true },
                    }));
                    setStatusMessage(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums border transition-colors ${
                    draft.discount.percentage === pct
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] uppercase tracking-wider text-zinc-400">
              Vigencia Hasta (Fecha Límite)
            </label>
            <div className="flex items-center bg-[#181a1f] border border-zinc-800 focus-within:border-amber-500/60 rounded-xl overflow-hidden">
              <span className="px-3 py-2.5 text-zinc-400 border-r border-zinc-800">
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
              </span>
              <input
                type="date"
                value={draft.discount.validUntil || ''}
                onChange={(e) => {
                  setDraft((prev) => ({
                    ...prev,
                    discount: { ...prev.discount, validUntil: e.target.value },
                  }));
                  setStatusMessage(null);
                }}
                className="flex-1 bg-transparent px-3 py-2.5 text-xs font-mono text-white focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  const year = new Date().getFullYear();
                  setDraft((prev) => ({
                    ...prev,
                    discount: { ...prev.discount, validUntil: `${year}-12-31` },
                  }));
                  setStatusMessage(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-zinc-300"
              >
                31 de diciembre
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft((prev) => ({
                    ...prev,
                    discount: { ...prev.discount, validUntil: '' },
                  }));
                  setStatusMessage(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-zinc-300"
              >
                Sin fecha límite
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] uppercase tracking-wider text-zinc-400">
              Nombre / Motivo de Campaña
            </label>
            <input
              type="text"
              value={draft.discount.badgeLabel || ''}
              onChange={(e) => {
                setDraft((prev) => ({
                  ...prev,
                  discount: { ...prev.discount, badgeLabel: e.target.value },
                }));
                setStatusMessage(null);
              }}
              placeholder="Ej. Promo de lanzamiento"
              className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
            />
            <p className="text-[11px] text-zinc-500">
              Ej. Promo de lanzamiento, Buen Fin, Temporada Bodas.
            </p>
          </div>
        </div>

        {/* Section Header Text Overrides */}
        <div className="pt-5 border-t border-white/5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
              Título de la Sección en Portada
            </label>
            <input
              type="text"
              value={draft.sectionTitle}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, sectionTitle: e.target.value }));
                setStatusMessage(null);
              }}
              className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5">
              Subtítulo Informativo (cuando no hay promo)
            </label>
            <input
              type="text"
              value={draft.sectionSubtitle}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, sectionSubtitle: e.target.value }));
                setStatusMessage(null);
              }}
              className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Package Costs & Features Editor */}
      <div className="space-y-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400">
            02. Costo y Beneficios por Paquete
          </p>
          <h3 className="font-editorial text-xl sm:text-2xl text-white">
            Edita el precio base de cada plan ({draft.currency})
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {draft.plans.map((plan) => {
            const computed = computeEffectivePlanPricing(plan, draft, monthlyBasePrice);

            return (
              <div
                key={plan.id}
                className={`p-6 rounded-3xl border space-y-5 ${
                  plan.highlight
                    ? 'bg-[#15171c] border-amber-500/45'
                    : 'bg-[#121316] border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-4">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 block">
                      Paquete · {plan.monthsCount}{' '}
                      {plan.monthsCount === 1 ? 'mes' : 'meses'}
                    </span>
                    <h4 className="font-editorial text-2xl text-white">{plan.name}</h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSetHighlightedPlan(plan.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 transition-colors ${
                      plan.highlight
                        ? 'bg-amber-500 text-black font-semibold border-amber-400'
                        : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>{plan.highlight ? 'Destacado (Más elegido)' : 'Destacar'}</span>
                  </button>
                </div>

                {/* Live Customer Preview */}
                <div className="p-4 rounded-2xl bg-black/35 border border-white/5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono text-zinc-400 block">
                      Vista previa en portada
                    </span>
                    <div className="flex items-baseline gap-2.5 mt-0.5">
                      {computed.discountActive && (
                        <span className="text-xs font-mono text-zinc-500 line-through tabular-nums">
                          {computed.regularFormatted}
                        </span>
                      )}
                      <span className="font-editorial text-3xl text-amber-300 tabular-nums">
                        {computed.finalFormatted} {draft.currency}
                      </span>
                      <span className="text-xs text-zinc-400 font-mono">
                        {plan.periodLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-mono text-emerald-400 block tabular-nums">
                      {computed.monthlyEquivalentFormatted}
                    </span>
                    <span className="text-[11px] text-zinc-500">{computed.savingsLabel}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                      Nombre
                    </label>
                    <input
                      type="text"
                      value={plan.name}
                      onChange={(e) => handleUpdatePlan(plan.id, { name: e.target.value })}
                      className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                      Costo Regular ({draft.currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={plan.basePrice}
                      onChange={(e) =>
                        handleUpdatePlan(plan.id, {
                          basePrice: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-3 py-2 text-xs font-mono text-white tabular-nums focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                      Etiqueta Periodo
                    </label>
                    <input
                      type="text"
                      value={plan.periodLabel}
                      onChange={(e) =>
                        handleUpdatePlan(plan.id, { periodLabel: e.target.value })
                      }
                      className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                    Descripción Corta
                  </label>
                  <input
                    type="text"
                    value={plan.summary}
                    onChange={(e) => handleUpdatePlan(plan.id, { summary: e.target.value })}
                    className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                    Beneficios Incluidos (uno por línea)
                  </label>
                  <textarea
                    rows={4}
                    value={plan.features.join('\n')}
                    onChange={(e) =>
                      handleUpdatePlan(plan.id, {
                        features: e.target.value.split('\n'),
                      })
                    }
                    className="w-full bg-[#181a1f] border border-zinc-800 focus:border-amber-500/60 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none leading-relaxed"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
