import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  KeyRound,
  FolderSync,
  Shield,
  Palette,
  FileDown,
  Users,
  Copy,
  Check,
  ExternalLink,
  Heart,
  Lock,
  CheckCircle2,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import { PLATFORM_BASE_URL } from '../services/tenantService';
import { ThemedCameraIcon } from './ThemedCameraIcon';

export type ManualSectionId =
  | 'all'
  | 'quickstart'
  | 'apikey'
  | 'import'
  | 'security'
  | 'cms'
  | 'clients';

interface PhotographerManualPageProps {
  embedded?: boolean;
  studioSlug?: string;
  brandName?: string;
  initialSection?: ManualSectionId;
  onNavigateAdminTab?: (
    tab:
      | 'galleries'
      | 'portalConfig'
      | 'driveSync'
      | 'newGallery'
      | 'siteCms'
      | 'users'
      | 'downloads'
      | 'favorites'
  ) => void;
}

const VALID_SECTIONS: ManualSectionId[] = [
  'all',
  'quickstart',
  'apikey',
  'import',
  'security',
  'cms',
  'clients',
];

function resolveInitialSection(explicit?: ManualSectionId): ManualSectionId {
  if (explicit && VALID_SECTIONS.includes(explicit)) {
    return explicit;
  }
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const paramSection = params.get('section') as ManualSectionId | null;
    if (paramSection && VALID_SECTIONS.includes(paramSection)) {
      return paramSection;
    }
    const hashSection = window.location.hash.replace(/^#/, '') as ManualSectionId;
    if (hashSection && VALID_SECTIONS.includes(hashSection)) {
      return hashSection;
    }
  }
  return 'all';
}

const MANUAL_URL = `${PLATFORM_BASE_URL}/manual`;
const REFERRER_ORIGIN_PATTERN = `${PLATFORM_BASE_URL}/*`;

export const PhotographerManualPage: React.FC<PhotographerManualPageProps> = ({
  embedded = false,
  studioSlug,
  brandName = 'tu estudio',
  initialSection,
  onNavigateAdminTab,
}) => {
  const [activeSection, setActiveSection] = useState<ManualSectionId>(() =>
    resolveInitialSection(initialSection)
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (initialSection && VALID_SECTIONS.includes(initialSection)) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const toggleChecklist = (id: string) => {
    setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const showSection = (id: Exclude<ManualSectionId, 'all'>) =>
    activeSection === 'all' || activeSection === id;

  const studioUrl = studioSlug
    ? `${PLATFORM_BASE_URL}/${studioSlug}`
    : `${PLATFORM_BASE_URL}/tu-estudio`;

  return (
    <div
      className={
        embedded
          ? 'space-y-8 animate-fadeIn text-zinc-200'
          : 'min-h-screen bg-[#0c0d0e] text-[#e6e8eb] font-sans py-10 sm:py-16 px-4 sm:px-8'
      }
    >
      <div className={embedded ? 'space-y-8' : 'max-w-5xl mx-auto space-y-10'}>
        {/* Header Card */}
        <div className="p-6 sm:p-9 rounded-3xl bg-[#121316] border border-amber-500/25 shadow-2xl space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-white/5 pb-6">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-amber-400">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Guía Privada para Fotógrafos · StudioPhoto</span>
              </div>
              <h1 className="font-editorial text-3xl sm:text-4xl text-white font-normal text-balance">
                Manual de Importación, API Key de Google Drive y Uso del Sitio
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 font-light leading-relaxed max-w-2xl">
                Aquí tienes paso a paso cómo obtener tu propia <strong className="text-zinc-200">API Key de Google Drive</strong> gratuita, importar tus carpetas de fotografías sin límites de almacenamiento, configurar tus PINs privados y personalizar por completo <strong className="text-amber-300">{brandName}</strong>.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => copyText(MANUAL_URL, 'manual-url')}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-lg shadow-amber-500/15"
              >
                {copiedKey === 'manual-url' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Enlace del Manual Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Link del Manual</span>
                  </>
                )}
              </button>

              {!embedded && (
                <a
                  href="/"
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ThemedCameraIcon variant="camera" size={14} className="text-amber-400" />
                  <span>Ir a StudioPhoto</span>
                </a>
              )}
            </div>
          </div>

          {/* Interactive Section Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'Ver todo el manual' },
                { id: 'quickstart', label: '01. Primeros pasos' },
                { id: 'apikey', label: '02. Obtener API Key Drive' },
                { id: 'import', label: '03. Importar galerías' },
                { id: 'security', label: '04. PINs y marca de agua' },
                { id: 'cms', label: '05. Identidad y WhatsApp' },
                { id: 'clients', label: '06. Descargas, favoritas y PDF' },
              ] as { id: ManualSectionId; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono tracking-wider transition-colors whitespace-nowrap ${
                  activeSection === item.id
                    ? 'bg-amber-500 text-black font-semibold'
                    : 'bg-[#181a1f] text-zinc-400 hover:text-white border border-white/5'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* SECTION 01: QUICKSTART CHECKLIST */}
        {showSection('quickstart') && (
          <section className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400">
                  01 · Arranque rápido en 10 minutos
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-1">
                  Lista de configuración inicial de tu espacio
                </h2>
              </div>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">
                Ruta de tu estudio: <strong className="text-amber-300">{studioUrl}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {[
                {
                  id: 'step-1',
                  title: '1. Inicia sesión en tu Backend con Google',
                  desc: 'Entra a tu URL privada, abre el menú de acceso administrativo y presiona "Continuar con Google" con el correo Gmail asignado a tu estudio.',
                },
                {
                  id: 'step-2',
                  title: '2. Configura tu identidad y WhatsApp',
                  desc: 'En Personalizar Sitio (CMS) sube tu logotipo, favicon, foto de perfil, Instagram y WhatsApp propio.',
                },
                {
                  id: 'step-3',
                  title: '3. Crea tu API Key gratuita de Google Drive',
                  desc: 'Sigue la sección 02 de este manual para habilitar Google Drive API en Google Cloud y pegarla en la pestaña Google Drive.',
                },
                {
                  id: 'step-4',
                  title: '4. Sube tu primera carpeta y comparte el PIN',
                  desc: 'Comparte tu carpeta en Drive como "Cualquier persona con el enlace", impórtala y envía a tu cliente el link directo con su PIN.',
                },
              ].map((step) => {
                const done = Boolean(checkedSteps[step.id]);
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => toggleChecklist(step.id)}
                    className={`p-4 rounded-2xl border text-left transition-colors flex items-start gap-3.5 ${
                      done
                        ? 'bg-emerald-950/20 border-emerald-500/40'
                        : 'bg-[#181a1f] border-white/5 hover:border-white/15'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        done ? 'text-emerald-400' : 'text-zinc-600'
                      }`}
                    />
                    <div className="space-y-1">
                      <p className={`text-sm font-medium ${done ? 'text-emerald-200 line-through' : 'text-white'}`}>
                        {step.title}
                      </p>
                      <p className="text-xs text-zinc-400 font-light leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 02: HOW TO GET GOOGLE DRIVE API KEY */}
        {showSection('apikey') && (
          <section id="apikey" className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-amber-500/30 space-y-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-5">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>02 · Guía paso a paso (100% gratuita)</span>
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-1">
                  Cómo obtener tu API Key de Google Drive
                </h2>
                <p className="text-xs text-zinc-400 font-light mt-1 max-w-2xl">
                  Tu API Key permite que StudioPhoto lea tus carpetas de Google Drive de forma directa y segura sin cobrar almacenamiento extra y sin mezclarse con otros fotógrafos. No requiere tarjeta ni pagos en Google.
                </p>
              </div>

              <a
                href="https://console.cloud.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
              >
                <span>Abrir Google Cloud Console</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="space-y-4">
              {[
                {
                  num: 'Paso 1',
                  title: 'Inicia sesión y crea un proyecto en Google Cloud',
                  body: 'Ingresa a console.cloud.google.com con tu cuenta de Google/Gmail donde subes tus fotografías. Arriba a la izquierda, haz clic en el selector de proyecto y presiona "Proyecto nuevo". Ponle un nombre fácil (por ejemplo: StudioPhoto Drive) y presiona Crear.',
                },
                {
                  num: 'Paso 2',
                  title: 'Habilita la API de Google Drive',
                  body: 'Asegúrate de tener seleccionado tu proyecto nuevo. En el menú lateral izquierdo entra a "API y servicios" → "Biblioteca" (Library). En el buscador escribe "Google Drive API", haz clic en el resultado oficial de Google y presiona el botón azul "Habilitar" (Enable).',
                },
                {
                  num: 'Paso 3',
                  title: 'Genera tu Clave de API (API Key)',
                  body: 'En el mismo menú de "API y servicios", entra a "Credenciales" (Credentials). Haz clic arriba en "+ Crear credenciales" y selecciona "Clave de API" (API key). En segundos aparecerá una ventana con tu clave (empieza con AIza...). Cópiala.',
                },
                {
                  num: 'Paso 4',
                  title: 'Protege tu API Key para que solo funcione en tu estudio (Recomendado)',
                  body: 'En esa misma pantalla, haz clic en "Editar clave de API". En "Restricciones de aplicación" selecciona "Sitios web" (Websites) y agrega el dominio autorizado de abajo. Luego en "Restricciones de API" marca "Restringir clave" y selecciona únicamente "Google Drive API". Guarda los cambios.',
                },
                {
                  num: 'Paso 5',
                  title: 'Guárdala en StudioPhoto',
                  body: 'Pega tu API Key en la pestaña "Google Drive" dentro de tu Backend (o compártela con el administrador de la plataforma para dejarla fija en tu ficha de fotógrafo). A partir de ese momento todas tus importaciones usarán tu propia cuota gratuita de Google.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2"
                >
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="text-xs font-mono font-semibold text-amber-400 uppercase tracking-wider">
                      {step.num}
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <h3 className="text-sm sm:text-base font-medium text-white">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-400 font-light leading-relaxed">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>

            {/* Copyable referrer URL helper */}
            <div className="p-4 rounded-2xl bg-black/40 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-white">
                  URL para copiar en "Restricciones de sitio web" de Google Cloud:
                </p>
                <p className="text-xs font-mono text-amber-300">{REFERRER_ORIGIN_PATTERN}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText(REFERRER_ORIGIN_PATTERN, 'referrer')}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                {copiedKey === 'referrer' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-amber-400" />
                    <span>Copiar URL</span>
                  </>
                )}
              </button>
            </div>

            {onNavigateAdminTab && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateAdminTab('driveSync')}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
                >
                  <FolderSync className="w-4 h-4" />
                  <span>Ir ahora a la pestaña Google Drive</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </section>
        )}

        {/* SECTION 03: IMPORTING & SYNCING GALLERIES */}
        {showSection('import') && (
          <section className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
            <div className="border-b border-white/5 pb-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 flex items-center gap-1.5">
                <FolderSync className="w-3.5 h-3.5" />
                <span>03 · Flujo de importación de carpetas</span>
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-1">
                Cómo preparar tu carpeta en Drive e importarla sin errores
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2.5">
                <span className="font-editorial text-2xl text-amber-400 block">01</span>
                <h3 className="text-sm font-medium text-white">Prepara las fotos y permisos</h3>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  Sube tus JPG exportados a una carpeta en Google Drive. Haz clic derecho sobre la carpeta → <strong className="text-zinc-200">Compartir</strong> → cambia Acceso general a <strong className="text-amber-300">"Cualquier persona con el enlace" (Lector)</strong>.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2.5">
                <span className="font-editorial text-2xl text-amber-400 block">02</span>
                <h3 className="text-sm font-medium text-white">Pega el enlace en "+ Crear Colección" o "Google Drive"</h3>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  Copia el enlace completo de la carpeta (o solo su ID) y pégalo en el campo de carpeta de Drive. StudioPhoto extraerá automáticamente las miniaturas rápidas y la alta resolución para el visor y descargas.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2.5">
                <span className="font-editorial text-2xl text-amber-400 block">03</span>
                <h3 className="text-sm font-medium text-white">Actualiza cambios con 1 clic</h3>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  ¿Agregaste más fotos o eliminaste algunas en Drive después de crear la galería? En la pestaña <strong className="text-zinc-200">Colecciones</strong> presiona <strong className="text-amber-300">Actualizar desde Drive</strong> y la galería se sincroniza al instante.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-black/35 border border-white/5 text-xs text-zinc-400 leading-relaxed">
              <strong className="text-white">Tip profesional para galerías de 300+ fotos:</strong> Exporta tus fotos para entrega web en JPG lado largo de <strong className="text-zinc-200">2048px a 3000px</strong> (calidad 85–90%). Así se ven nítidas en pantallas Retina/4K, cargan rapidísimo en celular y la descarga en `.ZIP` termina en segundos sin trabar el navegador del cliente.
            </div>
          </section>
        )}

        {/* SECTION 04: PINS, WATERMARKS & EXPIRATION */}
        {showSection('security') && (
          <section className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
            <div className="border-b border-white/5 pb-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>04 · Privacidad y protección de tu trabajo</span>
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-1">
                PIN de apertura, PIN de descarga, marcas de agua y vigencia
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-mono uppercase">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Doble PIN Inteligente</span>
                </div>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  • <strong className="text-white">PIN de Apertura (Galería Privada):</strong> Oculta la galería al público general; solo entra quien tenga este PIN desde Portal Clientes o tu enlace directo.<br />
                  • <strong className="text-white">PIN de Descarga:</strong> Permite que el cliente vea las muestras con marca de agua, elija favoritas ❤️ y solo pueda bajar los JPG/.ZIP cuando liquide su sesión y le des este segundo PIN.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-mono uppercase">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Marcas de Agua y Expiración</span>
                </div>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  • Personaliza texto, tamaño (<strong className="text-zinc-200">XS a XL</strong>), color, opacidad y <strong className="text-zinc-200">8 posiciones</strong> (centro, diagonal repetida, esquinas).<br />
                  • Define fecha límite (<strong className="text-zinc-200">+30 días, +90 días</strong> o fecha exacta): al vencer, el cliente sigue viendo la muestra, pero se bloquean automáticamente las descargas.
                </p>
              </div>
            </div>

            {onNavigateAdminTab && (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateAdminTab('portalConfig')}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-2"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ir a Portal Clientes & PINs</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateAdminTab('newGallery')}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-2"
                >
                  <span>+ Crear Nueva Colección</span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* SECTION 05: BRANDING, CMS & INDEPENDENT CONTACT */}
        {showSection('cms') && (
          <section className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
            <div className="border-b border-white/5 pb-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5" />
                <span>05 · Personalización completa (CMS)</span>
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-1">
                Tu marca, colores, biografía y WhatsApp independiente
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs text-zinc-400 font-light leading-relaxed">
              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <h3 className="text-sm font-medium text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-400" />
                  <span>Identidad, Logo, Favicon y Temas</span>
                </h3>
                <p>
                  En <strong className="text-zinc-200">Personalizar Sitio (CMS) → General y Apariencia</strong> sube tu logotipo, tu icono favicon (para la pestaña del navegador), edita los textos del encabezado y elige entre paletas prediseñadas (Oscuro Editorial, Blanco Galería o temas de temporada) o tus propios colores exactos.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <h3 className="text-sm font-medium text-white">
                  WhatsApp, Instagram, Biografía y Costos
                </h3>
                <p>
                  En la pestaña <strong className="text-zinc-200">Contacto e Instagram</strong> configura tu número de WhatsApp a 10 dígitos o con lada (ej. <code className="text-amber-300">525512345678</code>): todos los botones de contacto, footer y solicitud de PIN de tus clientes llegarán directo a tu teléfono. También puedes editar tus paquetes de precios y equipo fotográfico.
                </p>
              </div>
            </div>

            {onNavigateAdminTab && (
              <button
                type="button"
                onClick={() => onNavigateAdminTab('siteCms')}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-2"
              >
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>Abrir Personalizar Sitio (CMS)</span>
              </button>
            )}
          </section>
        )}

        {/* SECTION 06: DOWNLOADS, FAVORITES, LIGHTROOM & PDF EXPORT */}
        {showSection('clients') && (
          <section className="p-6 sm:p-8 rounded-3xl bg-[#121316] border border-white/10 space-y-6">
            <div className="border-b border-white/5 pb-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-rose-400" />
                <span>06 · Operación diaria con tus clientes</span>
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-1">
                Favoritas para Lightroom, auditoría, usuarios y Portafolio PDF
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-zinc-400 font-light leading-relaxed">
              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <h3 className="text-sm font-medium text-white flex items-center gap-2">
                  <Heart className="w-4 h-4 text-rose-400" />
                  <span>Favoritas ❤️ y Lightroom</span>
                </h3>
                <p>
                  Cuando tus clientes marcan sus fotos favoritas, verás el registro en <strong className="text-zinc-200">Favoritos</strong> con su nombre, teléfono y miniatura. Usa el botón de copiar lista para pegarla directo en el filtro de <strong className="text-amber-300">Adobe Lightroom</strong> y agilizar tu entrega final.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <h3 className="text-sm font-medium text-white flex items-center gap-2">
                  <FileDown className="w-4 h-4 text-amber-400" />
                  <span>Portafolio PDF con QR</span>
                </h3>
                <p>
                  En la parte superior derecha del Backend haz clic en <strong className="text-zinc-200">Exportar Portafolio (PDF)</strong>. Elige estilo Oscuro o Claro, selecciona tus mejores galerías y descarga un dossier profesional listo para enviar por WhatsApp con enlaces clicables y código QR.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <h3 className="text-sm font-medium text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400" />
                  <span>Usuarios, Cotizaciones y Enlaces</span>
                </h3>
                <p>
                  Revisa nuevas solicitudes de servicio en <strong className="text-zinc-200">Cotizaciones</strong>, registra cuentas privadas para clientes o editores en <strong className="text-zinc-200">Usuarios & Seguridad</strong>, y comparte enlaces directos por galería o por fotografía exacta.
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
