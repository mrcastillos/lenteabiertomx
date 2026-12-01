import {
  PlatformDiscountConfig,
  PlatformPlanConfig,
  PlatformPricingConfig,
} from '../types';

export const PLATFORM_PRICING_DOC_ID = 'platform_pricing';
const PLATFORM_PRICING_STORAGE_KEY = 'studiophoto_platform_pricing_v1';

const SPANISH_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export const DEFAULT_PLATFORM_PRICING_CONFIG: PlatformPricingConfig = {
  currency: 'MXN',
  sectionEyebrow: 'Planes y precios en México (MXN)',
  sectionTitle: 'Elige la vigencia ideal para tu estudio fotográfico',
  sectionSubtitle:
    'Sin comisiones por descarga ni costos ocultos por almacenamiento: conecta tu propio Google Drive y paga únicamente tu espacio activo.',
  discount: {
    enabled: true,
    percentage: 50,
    validUntil: '2026-12-31',
    badgeLabel: 'Promo de lanzamiento',
  },
  plans: [
    {
      id: 'mensual',
      name: 'Mensual',
      basePrice: 299,
      monthsCount: 1,
      periodLabel: 'por mes',
      summary: 'Ideal para probar la plataforma o cubrir entregas de un mes específico.',
      features: [
        'Ruta propia studiophotomx.vercel.app/tu-estudio',
        'Galerías ilimitadas con tu Google Drive',
        'Portal de clientes con PIN de apertura y descarga',
        'Logo, favicon, perfil y WhatsApp independientes',
      ],
    },
    {
      id: 'trimestral',
      name: 'Trimestral',
      basePrice: 799,
      monthsCount: 3,
      periodLabel: 'cada 3 meses',
      summary: 'Pensado para temporada de bodas, XV años y sesiones de estudio.',
      features: [
        'Todo lo del plan Mensual sin comisiones por venta',
        'Descargas individuales y en .ZIP en alta resolución',
        'Selección de favoritas con registro de clientes',
        'Exportador de portafolio PDF con código QR',
      ],
    },
    {
      id: 'semestral',
      name: 'Semestral',
      basePrice: 1490,
      monthsCount: 6,
      periodLabel: 'cada 6 meses',
      summary: 'El equilibrio perfecto para estudios con flujo constante de clientes.',
      highlight: true,
      features: [
        'Todo lo del plan Trimestral con tarifa preferencial',
        'CMS completo: colores, temas, biografía y paquetes',
        'Marcas de agua personalizadas por galería',
        'Soporte prioritario por WhatsApp en tu activación',
      ],
    },
    {
      id: 'anual',
      name: 'Anual',
      basePrice: 2690,
      monthsCount: 12,
      periodLabel: 'al año',
      summary: 'Asegura tu tarifa durante todo un año para consolidar tu marca fotográfica.',
      features: [
        'Todo lo del plan Semestral con vigencia de 12 meses',
        'Conexión opcional de dominio propio (.com / .mx)',
        'Configuración asistida inicial de Google Drive y marca',
        'Acceso anticipado a nuevas mejoras de la plataforma',
      ],
    },
  ],
};

export function formatMxnCurrency(amount: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return `$${safe.toLocaleString('es-MX')}`;
}

export function formatSpanishPromoDate(yyyyMmDd?: string): string {
  if (!yyyyMmDd || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd.trim())) return '';
  const [yearStr, monthStr, dayStr] = yyyyMmDd.trim().split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const monthName = SPANISH_MONTHS[month - 1];
  if (!monthName || !day) return yyyyMmDd;
  const currentYear = new Date().getFullYear();
  return year === currentYear ? `${day} de ${monthName}` : `${day} de ${monthName} de ${year}`;
}

export function getTodayIsoDate(): string {
  try {
    return new Date().toLocaleDateString('en-CA');
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export interface EffectiveDiscountStatus {
  isEnabled: boolean;
  isExpired: boolean;
  isActive: boolean;
  percentage: number;
  validUntil: string;
  validUntilLabel: string;
  badgeLabel: string;
}

export function getEffectiveDiscountStatus(
  discount?: Partial<PlatformDiscountConfig> | null
): EffectiveDiscountStatus {
  const isEnabled = Boolean(discount?.enabled);
  const rawPct = Number(discount?.percentage ?? 0);
  const percentage = Number.isFinite(rawPct) ? Math.min(95, Math.max(0, Math.round(rawPct))) : 0;
  const validUntil = typeof discount?.validUntil === 'string' ? discount.validUntil.trim() : '';
  const today = getTodayIsoDate();
  const isExpired = Boolean(validUntil && /^\d{4}-\d{2}-\d{2}$/.test(validUntil) && today > validUntil);
  const isActive = isEnabled && percentage > 0 && !isExpired;
  const validUntilLabel = formatSpanishPromoDate(validUntil);
  const badgeLabel = (discount?.badgeLabel || '').trim() || 'Descuento especial';

  return {
    isEnabled,
    isExpired,
    isActive,
    percentage,
    validUntil,
    validUntilLabel,
    badgeLabel,
  };
}

export interface ComputedPlanPricing {
  regularPrice: number;
  finalPrice: number;
  regularFormatted: string;
  finalFormatted: string;
  monthlyEquivalentFormatted: string;
  discountActive: boolean;
  discountPercent: number;
  discountSavingsAmount: number;
  savingsLabel: string;
}

export function computeEffectivePlanPricing(
  plan: PlatformPlanConfig,
  pricing: PlatformPricingConfig,
  monthlyReferenceBasePrice: number
): ComputedPlanPricing {
  const discountStatus = getEffectiveDiscountStatus(pricing.discount);
  const regularPrice = Math.max(0, Math.round(Number(plan.basePrice) || 0));
  const finalPrice = discountStatus.isActive
    ? Math.max(0, Math.floor(regularPrice * (1 - discountStatus.percentage / 100)))
    : regularPrice;

  const monthsCount = Math.max(1, Number(plan.monthsCount) || 1);
  const monthlyEquivalent = Math.round(finalPrice / monthsCount);
  const discountSavingsAmount = Math.max(0, regularPrice - finalPrice);
  const currency = pricing.currency || 'MXN';

  let savingsLabel = '';
  if (discountStatus.isActive) {
    if (plan.highlight) {
      savingsLabel = `Más elegido · ${discountStatus.percentage}% OFF`;
    } else if (monthsCount === 1) {
      savingsLabel = `${discountStatus.percentage}% OFF · Sin plazo forzoso`;
    } else {
      savingsLabel = `${discountStatus.percentage}% OFF · Ahorras ${formatMxnCurrency(discountSavingsAmount)} ${currency}`;
    }
  } else {
    const multiMonthBaseline = Math.max(0, monthlyReferenceBasePrice) * monthsCount;
    const multiMonthSavings = Math.max(0, multiMonthBaseline - finalPrice);
    if (plan.highlight) {
      savingsLabel =
        multiMonthSavings > 0
          ? `Más elegido · Ahorras ${formatMxnCurrency(multiMonthSavings)}`
          : 'Más elegido';
    } else if (monthsCount === 1) {
      savingsLabel = 'Sin plazo forzoso';
    } else if (multiMonthSavings > 0) {
      savingsLabel = `Ahorras ${formatMxnCurrency(multiMonthSavings)} ${currency}`;
    } else {
      savingsLabel = plan.periodLabel;
    }
  }

  return {
    regularPrice,
    finalPrice,
    regularFormatted: formatMxnCurrency(regularPrice),
    finalFormatted: formatMxnCurrency(finalPrice),
    monthlyEquivalentFormatted: `${formatMxnCurrency(monthlyEquivalent)} ${currency} / mes`,
    discountActive: discountStatus.isActive,
    discountPercent: discountStatus.percentage,
    discountSavingsAmount,
    savingsLabel,
  };
}

export function normalizePlatformPricingConfig(
  raw?: Partial<PlatformPricingConfig> | null
): PlatformPricingConfig {
  const base = DEFAULT_PLATFORM_PRICING_CONFIG;
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const rawDiscount = raw.discount || base.discount;
  const pct = Number(rawDiscount.percentage);
  const normalizedDiscount: PlatformDiscountConfig = {
    enabled: typeof rawDiscount.enabled === 'boolean' ? rawDiscount.enabled : base.discount.enabled,
    percentage: Number.isFinite(pct) ? Math.min(95, Math.max(0, Math.round(pct))) : base.discount.percentage,
    validUntil: typeof rawDiscount.validUntil === 'string' ? rawDiscount.validUntil.trim() : '',
    badgeLabel:
      typeof rawDiscount.badgeLabel === 'string' && rawDiscount.badgeLabel.trim()
        ? rawDiscount.badgeLabel.trim()
        : base.discount.badgeLabel,
  };

  const incomingPlans = Array.isArray(raw.plans) && raw.plans.length > 0 ? raw.plans : base.plans;
  const normalizedPlans: PlatformPlanConfig[] = base.plans.map((defaultPlan) => {
    const match = incomingPlans.find((p) => p && p.id === defaultPlan.id);
    if (!match) return defaultPlan;
    const basePrice = Number(match.basePrice);
    const monthsCount = Number(match.monthsCount);
    const features = Array.isArray(match.features)
      ? match.features.map((f) => String(f || '').trim()).filter(Boolean)
      : defaultPlan.features;

    return {
      id: defaultPlan.id,
      name: typeof match.name === 'string' && match.name.trim() ? match.name.trim() : defaultPlan.name,
      basePrice: Number.isFinite(basePrice) && basePrice >= 0 ? Math.round(basePrice) : defaultPlan.basePrice,
      monthsCount:
        Number.isFinite(monthsCount) && monthsCount >= 1
          ? Math.round(monthsCount)
          : defaultPlan.monthsCount,
      periodLabel:
        typeof match.periodLabel === 'string' && match.periodLabel.trim()
          ? match.periodLabel.trim()
          : defaultPlan.periodLabel,
      summary:
        typeof match.summary === 'string' && match.summary.trim()
          ? match.summary.trim()
          : defaultPlan.summary,
      highlight: typeof match.highlight === 'boolean' ? match.highlight : Boolean(defaultPlan.highlight),
      features: features.length > 0 ? features : defaultPlan.features,
    };
  });

  return {
    currency:
      typeof raw.currency === 'string' && raw.currency.trim()
        ? raw.currency.trim().toUpperCase().slice(0, 8)
        : base.currency,
    sectionEyebrow:
      typeof raw.sectionEyebrow === 'string' && raw.sectionEyebrow.trim()
        ? raw.sectionEyebrow.trim()
        : base.sectionEyebrow,
    sectionTitle:
      typeof raw.sectionTitle === 'string' && raw.sectionTitle.trim()
        ? raw.sectionTitle.trim()
        : base.sectionTitle,
    sectionSubtitle:
      typeof raw.sectionSubtitle === 'string' && raw.sectionSubtitle.trim()
        ? raw.sectionSubtitle.trim()
        : base.sectionSubtitle,
    discount: normalizedDiscount,
    plans: normalizedPlans,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function getStoredPlatformPricing(): PlatformPricingConfig {
  try {
    const raw = localStorage.getItem(PLATFORM_PRICING_STORAGE_KEY);
    if (!raw) return DEFAULT_PLATFORM_PRICING_CONFIG;
    return normalizePlatformPricingConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_PLATFORM_PRICING_CONFIG;
  }
}

export function saveStoredPlatformPricing(config: PlatformPricingConfig): void {
  try {
    localStorage.setItem(PLATFORM_PRICING_STORAGE_KEY, JSON.stringify(config));
  } catch {}
}
