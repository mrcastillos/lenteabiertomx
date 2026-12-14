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
  AlertTriangle,
  ZoomIn,
  X,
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
const GOOGLE_CLOUD_CREDENTIALS_URL = 'https://console.cloud.google.com/apis/credentials';
const GOOGLE_DRIVE_LIBRARY_URL = 'https://console.cloud.google.com/apis/library/drive.googleapis.com';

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
  const [zoomedShot, setZoomedShot] = useState<{ src: string; title: string; caption: string } | null>(null);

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
                Ruta base: <strong className="text-amber-300">{studioUrl}</strong> <span className="text-zinc-500">(+ /galeria, /biografia, /contacto)</span>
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
                  title: '2. Configura tu identidad, WhatsApp y enlaces directos',
                  desc: 'En Personalizar Sitio (CMS) sube tu logotipo, favicon, retrato y WhatsApp. Comparte directo tus rutas /galeria, /biografia o /contacto desde Colecciones.',
                },
                {
                  id: 'step-3',
                  title: '3. Crea tu API Key gratuita de Google Drive',
                  desc: 'Sigue los 4 pasos ilustrados de la sección 02 para habilitar Google Drive API en Credenciales de Google Cloud y pegarla en Google Drive.',
                },
                {
                  id: 'step-4',
                  title: '4. Importa tu carpeta, elige portada y comparte el PIN',
                  desc: 'Comparte tu carpeta en Drive como "Cualquier persona con el enlace", fija la foto de portada al pasar el cursor, define vigencia y envía los 2 PINs distintos (apertura y descarga).',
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
                  <span>02 · Guía visual en 4 pasos (100% gratuita)</span>
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl text-white mt-1">
                  Cómo obtener tu API Key de Google Drive sin enredos
                </h2>
                <p className="text-xs text-zinc-400 font-light mt-1 max-w-2xl">
                  Tu API Key permite que StudioPhoto lea tus carpetas de Google Drive de forma directa y segura, sin costo extra ni tarjeta en Google. Haz clic en cualquier captura para verla en grande.
                </p>
              </div>

              <a
                href={GOOGLE_CLOUD_CREDENTIALS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 shrink-0 whitespace-nowrap shadow-lg shadow-amber-500/20"
              >
                <span>Abrir Google Cloud Credenciales</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Copyable referrer URL helper right above the steps so they have it handy */}
            <div className="p-4 rounded-2xl bg-black/45 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-white">
                  URL autorizada para pegar en el Paso 3 (<span className="text-amber-300">Restricciones de sitios web</span>):
                </p>
                <p className="text-xs font-mono text-amber-300 break-all">{REFERRER_ORIGIN_PATTERN}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText(REFERRER_ORIGIN_PATTERN, 'referrer')}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                {copiedKey === 'referrer' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">URL Copiada</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-amber-400" />
                    <span>Copiar URL</span>
                  </>
                )}
              </button>
            </div>

            {/* Paso 1 */}
            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-xs font-mono font-semibold text-amber-400 uppercase tracking-wider">
                    Paso 1
                  </span>
                  <span className="text-zinc-600" aria-hidden="true">·</span>
                  <h3 className="text-sm sm:text-base font-medium text-white">
                    Activa primero "Google Drive API" en tu proyecto
                  </h3>
                </div>
                <a
                  href={GOOGLE_DRIVE_LIBRARY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-mono text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 underline underline-offset-4"
                >
                  <span>Ir directo a habilitar Google Drive API</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-xs text-zinc-300 font-light leading-relaxed">
                1. Entra con tu cuenta Gmail donde guardas tus fotos. Si es la primera vez, arriba a la izquierda presiona el selector de proyecto → <strong className="text-white">Proyecto nuevo</strong> (ej. <code className="text-amber-300">StudioPhoto Drive</code>) y dale <strong className="text-white">Crear</strong>.
                <br />
                2. Entra al enlace de <strong className="text-white">Habilitar Google Drive API</strong> de arriba y presiona el botón azul <strong className="text-amber-300">Habilitar (Enable)</strong>.
                <br />
                3. Luego entra a{' '}
                <a
                  href={GOOGLE_CLOUD_CREDENTIALS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-300 hover:underline font-mono"
                >
                  console.cloud.google.com/apis/credentials
                </a>{' '}
                para crear tu clave.
              </p>
            </div>

            {/* Paso 2 with Screenshot 1 */}
            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-xs font-mono font-semibold text-amber-400 uppercase tracking-wider">
                    Paso 2
                  </span>
                  <span className="text-zinc-600" aria-hidden="true">·</span>
                  <h3 className="text-sm sm:text-base font-medium text-white">
                    Crea la Clave de API y selecciona "Google Drive API"
                  </h3>
                </div>
                <p className="text-xs text-zinc-300 font-light leading-relaxed">
                  En Credenciales haz clic arriba en <strong className="text-white">+ Crear credenciales</strong> → <strong className="text-amber-300">Clave de API</strong>. Se abrirá una ventana como la captura:
                </p>
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-100/90 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Ignora el recuadro azul de "Cuenta de servicio / Gemini":</strong> Google lo muestra por defecto para funciones de inteligencia artificial. <strong>No crees cuenta de servicio</strong> ni clave de autorización.
                  </span>
                </div>
                <p className="text-xs text-zinc-300 font-light leading-relaxed">
                  Solo abre el menú <strong className="text-white">"Elige las restricciones de API"</strong>, busca y marca <strong className="text-amber-300">Google Drive API</strong> y presiona el botón azul <strong className="text-white">Aceptar</strong>.
                </p>
              </div>
              <div className="lg:col-span-6">
                <button
                  type="button"
                  onClick={() =>
                    setZoomedShot({
                      src: '/assets/aistudio/image_f75324b0.png',
                      title: 'Paso 2 · Seleccionar Google Drive API',
                      caption: 'Ignora el recuadro azul de Gemini, marca únicamente "Google Drive API" y presiona Aceptar.',
                    })
                  }
                  className="group relative block w-full overflow-hidden rounded-2xl border border-white/15 bg-black/50 text-left shadow-xl hover:border-amber-500/50 transition-all"
                >
                  <img
                    src="/assets/aistudio/image_f75324b0.png"
                    alt="Ventana Crear clave de API seleccionando Google Drive API y Aceptar"
                    className="w-full max-h-80 object-contain mx-auto bg-white"
                    loading="lazy"
                  />
                  <div className="px-3.5 py-2.5 bg-black/80 border-t border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-300">
                      Marca <strong className="text-amber-300">Google Drive API</strong> y pulsa <strong className="text-white">Aceptar</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-400 shrink-0">
                      <ZoomIn className="w-3.5 h-3.5" />
                      Ampliar
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Paso 3 with Screenshot 2 */}
            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-xs font-mono font-semibold text-amber-400 uppercase tracking-wider">
                    Paso 3
                  </span>
                  <span className="text-zinc-600" aria-hidden="true">·</span>
                  <h3 className="text-sm sm:text-base font-medium text-white">
                    Elige "Sitios web", pega la URL y presiona "Listo"
                  </h3>
                </div>
                <p className="text-xs text-zinc-300 font-light leading-relaxed">
                  Sin salir de esa misma ventana, baja a <strong className="text-white">Restricciones de aplicaciones</strong>:
                </p>
                <ul className="space-y-1.5 text-xs text-zinc-300 font-light leading-relaxed list-disc pl-4">
                  <li>
                    Marca la opción <strong className="text-amber-300">Sitios web</strong>.
                  </li>
                  <li>
                    En el campo <strong className="text-white">Sitio web *</strong> pega la URL copiada arriba (<code className="text-amber-300">{REFERRER_ORIGIN_PATTERN}</code>).
                  </li>
                  <li>
                    <strong className="text-white">Muy importante:</strong> presiona el botón <strong className="text-amber-300">Listo</strong> junto al campo hasta ver que tu sitio aparezca agregado en la lista de abajo (dejará de decir <em>"No hay filas para mostrar"</em>).
                  </li>
                  <li>
                    Al final, haz clic en el botón azul <strong className="text-white">Crear</strong> abajo a la izquierda.
                  </li>
                </ul>
              </div>
              <div className="lg:col-span-6">
                <button
                  type="button"
                  onClick={() =>
                    setZoomedShot({
                      src: '/assets/aistudio/image_a6b79821.png',
                      title: 'Paso 3 · Restricciones de Sitios Web y botón Listo',
                      caption: 'Selecciona Sitios web, pega tu dominio, presiona "Listo" antes de pulsar "Crear".',
                    })
                  }
                  className="group relative block w-full overflow-hidden rounded-2xl border border-white/15 bg-black/50 text-left shadow-xl hover:border-amber-500/50 transition-all"
                >
                  <img
                    src="/assets/aistudio/image_a6b79821.png"
                    alt="Configuración de Sitios web con campo Sitio web, botón Listo y botón Crear"
                    className="w-full max-h-80 object-contain mx-auto bg-white"
                    loading="lazy"
                  />
                  <div className="px-3.5 py-2.5 bg-black/80 border-t border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-300">
                      Elige <strong className="text-amber-300">Sitios web</strong> → pega URL → <strong className="text-white">Listo</strong> → <strong className="text-white">Crear</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-400 shrink-0">
                      <ZoomIn className="w-3.5 h-3.5" />
                      Ampliar
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Paso 4 with Screenshot 3 */}
            <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-xs font-mono font-semibold text-amber-400 uppercase tracking-wider">
                    Paso 4
                  </span>
                  <span className="text-zinc-600" aria-hidden="true">·</span>
                  <h3 className="text-sm sm:text-base font-medium text-white">
                    Copia tu clave "AIzaSy..." y guárdala en StudioPhoto
                  </h3>
                </div>
                <p className="text-xs text-zinc-300 font-light leading-relaxed">
                  Al instante verás la pantalla <strong className="text-white">"Se creó la clave de API"</strong>. Presiona el icono de copiar junto al campo <strong className="text-amber-300">Tu clave de API</strong> (siempre inicia con <code className="text-amber-300">AIzaSy...</code>).
                </p>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  Por último, pégala dentro de StudioPhoto en la pestaña <strong className="text-white">Google Drive → Google Drive API Key (v3)</strong> y pulsa <strong className="text-amber-300">Guardar Clave Drive</strong>. ¡Listo!
                </p>
              </div>
              <div className="lg:col-span-6">
                <button
                  type="button"
                  onClick={() =>
                    setZoomedShot({
                      src: '/assets/aistudio/image_28ccd247.png',
                      title: 'Paso 4 · Copiar tu clave AIzaSy...',
                      caption: 'Usa el botón de copiar que aparece junto a "Tu clave de API" y pégala en StudioPhoto.',
                    })
                  }
                  className="group relative block w-full overflow-hidden rounded-2xl border border-white/15 bg-black/50 text-left shadow-xl hover:border-amber-500/50 transition-all"
                >
                  <img
                    src="/assets/aistudio/image_28ccd247.png"
                    alt="Pantalla final Se creó la clave de API mostrando AIzaSy y botón copiar"
                    className="w-full max-h-80 object-contain mx-auto bg-white"
                    loading="lazy"
                  />
                  <div className="px-3.5 py-2.5 bg-black/80 border-t border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-300">
                      Copia la clave <strong className="text-amber-300">AIzaSy...</strong> y pégala en Google Drive
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-400 shrink-0">
                      <ZoomIn className="w-3.5 h-3.5" />
                      Ampliar
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {onNavigateAdminTab && (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateAdminTab('driveSync')}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
                >
                  <FolderSync className="w-4 h-4" />
                  <span>Ir ahora a la pestaña Google Drive</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <a
                  href={GOOGLE_CLOUD_CREDENTIALS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-mono inline-flex items-center gap-2"
                >
                  <span>console.cloud.google.com/apis/credentials</span>
                  <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                </a>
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
                Galerías privadas visibles, PINs, marcas de agua y vigencia
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-mono uppercase">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Doble PIN y 3 Modos de Exhibición Privada</span>
                </div>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  • <strong className="text-white">Doble PIN de 6 caracteres (siempre distintos):</strong> PIN de Apertura para entrar y PIN de Descarga para bajar originales/ZIP; ambos alfanuméricos sin símbolos raros.<br />
                  • <strong className="text-white">Exhibición dinámica en Colecciones:</strong> Las colecciones públicas y privadas en modo Slide rotan automáticamente hasta <strong className="text-amber-300">10 fotos aleatorias</strong> para lucir tu trabajo; además puedes elegir portada pasando el cursor (<strong className="text-zinc-200">Fijar portada</strong>) en el editor:<br />
                  &nbsp;&nbsp;— <strong className="text-amber-300">Slide de hasta 10 fotos aleatorias</strong>: luce tu trabajo sin revelar toda la sesión.<br />
                  &nbsp;&nbsp;— <strong className="text-zinc-200">Portada difuminada</strong> u <strong className="text-zinc-200">Oculta en catálogo</strong> (accesible solo por Portal o enlace directo).
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#181a1f] border border-white/5 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-mono uppercase">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Vigencia, Avisos al Cliente &amp; Captcha</span>
                </div>
                <p className="text-xs text-zinc-400 font-light leading-relaxed">
                  • <strong className="text-white">Marcas de Agua:</strong> 8 posiciones, 5 tamaños (<strong className="text-zinc-200">XS a XL</strong>), color y opacidad.<br />
                  • <strong className="text-white">Vigencia &amp; Recordatorios Automáticos:</strong> Al fijar fecha límite (<strong className="text-zinc-200">+30 / +90 días</strong>), si agregas el <strong className="text-amber-300">Correo del Cliente</strong> en la colección recibirá avisos automáticos 7, 3, 1 y 0 días antes de caducar (si queda vacío, no se envía ningún correo). También tienes envío manual por Correo y WhatsApp en 1 clic.<br />
                  • <strong className="text-white">Protección Anti-Accidentes:</strong> Borrar colecciones, limpiar registros o restablecer CMS/BD exige palabra clave + <strong className="text-zinc-200">Captcha de seguridad</strong>.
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
                  <span>Filtros, Lightroom &amp; Capture One</span>
                </h3>
                <p>
                  En <strong className="text-zinc-200">Favoritos</strong> y <strong className="text-zinc-200">Descargas</strong> filtra al instante por <strong className="text-white">Galería</strong> o <strong className="text-white">Cliente</strong>. Presiona <strong className="text-amber-300">Lightroom (,)</strong> para copiar los nombres listos para el filtro de texto de Adobe Lightroom, descarga el <strong className="text-zinc-200">.TXT</strong> para Capture One o abre cualquier miniatura en vista rápida sin perder tu lugar en el panel.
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
                  <span>Enlaces Directos, Cotizaciones y Usuarios</span>
                </h3>
                <p>
                  Desde la pestaña <strong className="text-zinc-200">Galerías</strong> copia en 1 clic tus enlaces directos (<code className="text-amber-300">/galeria</code>, <code className="text-amber-300">/biografia</code>, <code className="text-amber-300">/contacto</code>, <code className="text-amber-300">/portal</code>) para compartir en redes y revisa nuevas cotizaciones o accesos asignados.
                </p>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Screenshot Lightbox Modal */}
      {zoomedShot && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setZoomedShot(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-[#121316] border border-white/15 rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm sm:text-base font-medium text-white">{zoomedShot.title}</h3>
                <p className="text-xs text-zinc-400 mt-0.5">{zoomedShot.caption}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedShot(null)}
                className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition-colors"
                aria-label="Cerrar captura"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black/60 p-4 flex items-center justify-center">
              <img
                src={zoomedShot.src}
                alt={zoomedShot.title}
                className="max-h-[75vh] w-auto object-contain rounded-xl bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
