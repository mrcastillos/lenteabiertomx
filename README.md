# StudioPhoto · Plataforma SaaS Multi-Fotógrafo de Portafolios, Galerías & Entrega Privada

[![Vercel Deployment](https://img.shields.io/badge/Deploy-Vercel-black?style=for-the-badge&logo=vercel)](https://studiophotomx.vercel.app)
[![React 19](https://img.shields.io/badge/React-19.0-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Firebase Auth & Firestore](https://img.shields.io/badge/Firebase-Auth_%26_Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Instagram](https://img.shields.io/badge/@lente.abierto.mx-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/lente.abierto.mx)

**Tu propio estudio fotográfico profesional en la nube, listo para entregar galerías con marca de agua, cobrar por tu trabajo y enamorar a cada cliente.**

**[StudioPhoto](https://studiophotomx.vercel.app)** nació como la plataforma editorial de **Lente Abierto MX** (`@lente.abierto.mx`, dirigida por **Martín Castillo**) y evolucionó en una arquitectura **SaaS Multi-Fotógrafo** donde cada estudio obtiene su propia URL limpia (`studiophotomx.vercel.app/<tu-estudio>` o dominio personalizado), sincronización en tiempo real en **Cloud Firestore**, acceso seguro con **Google / Firebase Auth**, importación directa desde **Google Drive**, **Portafolio PDF con QR sin IA**, **Boletín SMTP automático de actividad**, y un **CMS completo** personalizable desde el navegador.

🌐 **Plataforma & Planes de Lanzamiento (50% OFF):** [https://studiophotomx.vercel.app](https://studiophotomx.vercel.app)  
📸 **Estudio Fundador en Vivo:** [https://studiophotomx.vercel.app/lenteabiertomx](https://studiophotomx.vercel.app/lenteabiertomx)  
📞 **Contrataciones y Demos:** +52 777 374 3420 · `casm830903@gmail.com`

---

## 📑 Tabla de Contenidos

1. [¿Por qué contratar tu espacio en StudioPhoto?](#-por-qué-contratar-tu-espacio-en-studiophoto)
2. [Planes Flexibles, Promoción de Lanzamiento & Gestión Dinámica](#-planes-flexibles-promoción-de-lanzamiento--gestión-dinámica)
3. [Manual Privado del Fotógrafo & Guía de API Key](#-manual-privado-del-fotógrafo--guía-de-api-key)
4. [Boletín Automático por Espacio vía SMTP (Mañana, Tarde y Noche)](#-boletín-automático-por-espacio-vía-smtp-mañana-tarde-y-noche)
5. [Arquitectura de Base de Datos, Firebase Auth & Protección Anti-Spam](#-arquitectura-de-base-de-datos-firebase-auth--protección-anti-spam)
6. [Todas las Funcionalidades del Estudio](#-todas-las-funcionalidades-del-estudio)
7. [Estructura del Proyecto](#-estructura-del-proyecto)
8. [Stack Tecnológico](#-stack-tecnológico)
9. [Variables de Entorno, Despliegue en Vercel & Desarrollo Local](#-variables-de-entorno-despliegue-en-vercel--despliegue-local)
10. [Contacto & Autor](#-contacto--autor)

---

## 🎯 ¿Por qué contratar tu espacio en StudioPhoto?

La mayoría de los fotógrafos pagan suscripciones costosas en inglés o entregan enlaces genéricos de Drive donde sus fotos pierden prestigio y control. **StudioPhoto** reúne todo tu flujo comercial y de entrega en un solo espacio bajo tu propia marca:

- **URL Independiente o Dominio Propio:** Tu marca en `studiophotomx.vercel.app/tu-estudio` (o tu propio dominio) con logotipo, favicon, colores, biografía, equipo técnico y paquetes editables al instante.
- **Cero Costos de Almacenamiento en Fotos Pesadas:** Importa y re-sincroniza carpetas completas directamente desde tu **Google Drive** en un clic (`🔄 Actualizar desde Drive`), conservando los originales en tu nube y mostrando galerías rápidas y protegidas.
- **Galerías Privadas Visibles sin Exponer el Contenido:** Elige si tus colecciones privadas se exhiben en *Colecciones* como un **Slide aleatorio de 5 fotos** con candado, con **Portada difuminada** o **Ocultas** solo en Portal Clientes. Al hacer clic, se exige el PIN e incluye solicitud directa por WhatsApp al fotógrafo titular.
- **Entrega Privada con Doble PIN y Vigencia:** PIN de apertura para colecciones confidenciales, PIN independiente para descargas `.JPG` / `.ZIP` en máxima resolución y fecha de expiración automática.
- **Control Total de Clientes (Leads, Descargas y Favoritos):** Cada descarga y fotografía marcada como favorita ❤️ queda auditada con nombre, correo y teléfono verificado a 10 dígitos, lista para exportar a CSV o copiar para **Adobe Lightroom**.
- **Portafolio Editorial en PDF con QR en Segundos:** Genera un PDF profesional listo para enviar a novios, marcas o wedding planners sin depender de herramientas externas de IA.

---

## 💎 Planes Flexibles, Promoción de Lanzamiento & Gestión Dinámica

La página principal (`studiophotomx.vercel.app`) presenta una vitrina comercial orientada a la conversión con **4 planes sin complicaciones** y **50% de descuento de lanzamiento hasta el 31 de diciembre**:

| Plan | Vigencia | Precio Regular | Lanzamiento (50% OFF) |
| :--- | :--- | :---: | :---: |
| **Mensual** | 1 mes | $298 MXN | **$149 MXN** |
| **Trimestral** | 3 meses | $798 MXN | **$399 MXN** *(~$133/mes)* |
| **Semestral** *(Recomendado)* | 6 meses | $1,490 MXN | **$745 MXN** *(~$124/mes)* |
| **Anual** | 12 meses | $2,690 MXN | **$1,345 MXN** *(~$112/mes)* |

### Control Dinámico desde la Consola Master (`Planes y Descuentos`)
El Super Administrador no necesita editar código ni volver a desplegar para ajustar campañas comerciales:
- **Editor en Vivo (`PlatformPricingManager`):** Cambia costos base por plan, textos de la sección, beneficios y nombre de la promoción en tiempo real sobre `siteConfig/platform_pricing`.
- **Descuento Programable por Vigencia:** Activa o desactiva descuentos porcentuales con fecha límite (`validUntil`). Al expirar la fecha, la plataforma vuelve automáticamente al precio regular.
- **Solicitudes Directas con Cálculo Vivo:** Al seleccionar un plan, el formulario de contratación calcula el precio final, el ahorro y la etiqueta vigente y registra el lead en la Consola Master.

---

## 📖 Manual Privado del Fotógrafo & Guía de API Key

Para acompañar a cada fotógrafo que contrata su espacio sin saturar la interfaz pública de sus clientes:

- **Ruta Directa Compartible (`/manual`):** Página editorial privada oculta de la barra de navegación y del buscador público (`studiophotomx.vercel.app/manual`), diseñada para enviarse únicamente por WhatsApp o correo a nuevos estudios contratados.
- **Pestaña Integrada en el Backend (`Manual`):** Cada fotógrafo autenticado también tiene acceso permanente al manual dentro de su propio panel administrativo (y en la Consola Master).
- **Contenido Práctico Paso a Paso con Capturas Ampliables:**
  1. Guía visual en **4 pasos claros** con enlace directo a `https://console.cloud.google.com/apis/credentials`, advertencia explícita para ignorar el aviso azul de Gemini/Cuentas de servicio, selección de `Google Drive API`, restricción por `Sitios web` (botón **Listo → Crear**) y copiado de clave `AIzaSy...`.
  2. Cómo compartir carpetas en Drive e importar cientos de fotos y metadatos EXIF con un clic.
  3. Uso completo de los **3 modos de galerías privadas** (`slide`, `blurred`, `hidden`), marcas de agua (`WatermarkCanvas`), PIN de apertura/descarga, vigencias, CMS visual, temas de temporada, favoritos y exportación de Portafolio PDF.

---

## 📬 Boletín Automático por Espacio vía SMTP (Mañana, Tarde y Noche)

Implementado 100% en servidor (`/api/newsletter-digest.ts` + Vercel Cron Jobs) en formato **E-Card editorial** sin saturar la bandeja del fotógrafo:

- **3 Resúmenes Programados al Día (`America/Mexico_City`):**
  - **Mañana (`09:00` h):** Agrupa la actividad ocurrida desde las 20:00 h de la noche anterior.
  - **Tarde (`14:00` h):** Agrupa la actividad desde las 09:00 h.
  - **Noche (`20:00` h):** Agrupa la actividad desde las 14:00 h.
- **Boletín E-Card Solo con Colecciones Activas:** Muestra miniaturas y E-cards **únicamente de las colecciones que tuvieron movimientos reales en el bloque**, separando claramente las **novedades del bloque** (`+N en bloque`) del **acumulado histórico** (`Total: X`) en KPIs de Favoritos, Descargas, Vistas y Contactos.
- **Respeto Estricto a Horarios de Descanso (`22:00 – 08:59` h):** Bloqueo automático nocturno en el servidor; cualquier movimiento nocturno se incluye limpiamente en el boletín de las 09:00 h.
- **Cero Exposición de Datos Personales:** El boletín consulta métricas sin PII (`studioActivity`) y resúmenes visuales de galerías, enviando el enlace seguro para revisar el detalle completo dentro del panel autenticado.

---

## 🛡️ Arquitectura de Base de Datos, Firebase Auth & Protección Anti-Spam

Toda la plataforma opera en tiempo real con **Firebase Authentication** y **Cloud Firestore** (`onSnapshot` + cola de reintentos `flushPendingCloudLogs`), blindada bajo reglas estrictas:

| Colección Firestore | Función & Aislamiento |
| :--- | :--- |
| `photographers` | Directorio maestro por estudio (`slug`, dominio personalizado, `validFrom`/`validUntil`, `active`, credenciales Drive, `email` Gmail titular y `reportEmail`). Solo el Super Admin crea/borra; cada dueño entra con Google Auth y edita únicamente su perfil operativo. |
| `galleries` | Colecciones aisladas por `photographerId`, orden manual (`displayOrder`), visibilidad privada (`privateVisibility`: `'slide' \| 'blurred' \| 'hidden'`), marca de agua, PINs, `viewsCount` (+1 acotado) y `expiresAt`. |
| `siteConfig` | CMS independiente por estudio (`main` para fundador, `<photographerId>` para tenants y `platform_pricing` para precios/descuentos globales). |
| `inquiries` | Cotizaciones por estudio y leads de contratación (`__platform__`). Lectura exclusiva del estudio propietario o Super Admin. |
| `downloadLogs` / `favoriteLogs` | Auditoría en vivo de descargas (`.JPG`/`.ZIP`) y favoritos ❤️. Lectura bloqueada al público; solo accesible al dueño del espacio o Super Admin. |
| `studioActivity` | Contadores y timestamps **100% libres de PII** (`inquiriesCount`, `downloadsCount`, `favoritesCount`) con incremento monotónico (`+1`) para disparar boletines sin exponer datos de clientes. |
| `users` | Cuentas básicas de **clientes** (sin acceso administrativo local ni privilegios backend) protegidas contra lectura pública. |

### Capas Anti-Spam, Compresión & Hardening
- **Backend 100% Protegido con Google Auth (`email_verified == true`):** Se eliminó el acceso local al Backend y a la Consola Master; únicamente el correo Gmail asignado al titular (`isTenantOwner`) o Super Admin (`isSuperAdmin`) puede iniciar sesión administrativa. Los clientes conservan acceso básico exclusivo de lectura/favoritos/descargas.
- **Honeypot Invisible + Enfriamiento Anti-Flood:** Los formularios públicos de contacto y contratación incluyen campos trampa invisibles para bots y bloqueo temporal entre envíos consecutivos.
- **Validación Estricta en Servidor (`firestore.rules`) y Cliente:** Listas blancas de llaves (`keys().hasOnly`), validación de enum (`privateVisibility`), regex de correo válido, teléfono obligatorio de **10 dígitos numéricos**, tamaño máximo de campos y bloqueo de URLs privadas/locales (anti-SSRF) en `/api/download`.
- **Compresión y Carga Diferida (`Code Splitting`):** Los paneles administrativos (`AdminPanel`, `RootAdminConsole`, `PhotographerManualPage`), `jsPDF`, `JSZip`, `Firebase` e íconos se dividen en *chunks* independientes con minificación `esbuild`, compresión CSS y eliminación de código muerto/debug en producción; las imágenes subidas al CMS se comprimen automáticamente en cliente (`imageCompressor.ts`).

---

## ✨ Todas las Funcionalidades del Estudio

1. **Navegación Editorial & Historial Nativo (`pushState` / `popstate`):** Inicio directo en Biografía, navegación sincronizada con el botón *Atrás* en móviles y escritorio sin saturar el historial en el visor Lightbox.
2. **Exhibición Segura de Galerías Privadas (`slide` / `blurred` / `hidden`):** Presume sesiones privadas con un slide automático de **5 fotos aleatorias** (o portada difuminada) protegidas por PIN de acceso y botón directo de **solicitud de PIN por WhatsApp** al fotógrafo titular.
3. **Galerías Editoriales Íntegras (`object-contain`):** Portadas sin recortes sobre halo ambiental difuminado, clicables en alta resolución, orden manual de galerías y 5 modos rápidos de ordenamiento de fotos.
4. **Exportador de Portafolio PDF (Sin IA, con QR):** Tema Oscuro Editorial o Claro Imprimible, fecha viva, selección de colecciones, tarifas editables y código QR escaneable.
5. **Campanita de Notificaciones Sincronizada en la Nube:** Agrupa descargas, favoritos y cotizaciones con estado de lectura persistido entre dispositivos.
6. **Enlaces Directos Compartibles (`?galeria=...&foto=...`):** Desbloqueo automático por PIN al abrir enlaces privados y deshabilitación automática de descargas al vencer la vigencia de la galería.
7. **Motor de Marcas de Agua (`WatermarkCanvas`) & Anticopia:** 8 estilos/posiciones, 5 tamaños (`XS`–`XL`), color y opacidad en vivo, más bloqueo preventivo de clic derecho y arrastre.
8. **Sincronización con Google Drive:** Compatible con **Drive API Key v3** (con lectura automática de metadatos EXIF) y OAuth opcional.
9. **CMS Completo, Instagram Oficial & Temas de Temporada:** Presets instantáneos (Oscuro Editorial, Blanco Galería, Navidad, Halloween, San Valentín, Primavera), iconos vectoriales temáticos y sonido opcional de obturador mecánico en el footer.

---

## 📁 Estructura del Proyecto

```text
studiophoto/
├── api/
│   ├── download.ts                     # Proxy serverless seguro para descarga .JPG sin CORS (anti-SSRF)
│   └── newsletter-digest.ts            # Boletín E-Card SMTP por estudio (3 horarios, descanso y solo colecciones activas)
├── public/assets/aistudio/             # Capturas oficiales de guía rápida del Manual de API Key (depuradas)
├── firebase-applet-config.json         # Configuración del proyecto Firebase / Firestore
├── firebase-blueprint.json             # Esquema estructural sincronizado de colecciones Firestore
├── firestore.rules                     # Reglas hardened con Google Auth exclusivo, privateVisibility y anti-spam
├── vercel.json                         # Reescritura SPA multi-estudio y 3 Cron Jobs diarios (09:00, 14:00, 20:00 CDMX)
├── .env.example                        # Plantilla de variables SMTP y CRON_SECRET para producción
└── src/
    ├── components/
    │   ├── AdminAuthModal.tsx          # Inicio de sesión administrativo exclusivo con Google Auth
    │   ├── AdminNotificationBell.tsx   # Campanita de alertas en tiempo real sincronizada en Firestore
    │   ├── AdminPanel.tsx              # Backend completo por estudio (Galerías, Drive, CMS, Temas, Manual, Auditoría)
    │   ├── AuthModal.tsx               # Acceso y registro básico para clientes
    │   ├── BiographyPage.tsx           # Portada editorial de estudio (Biografía, Principios, Equipo Técnico)
    │   ├── ClientPortalPage.tsx        # Portal privado por PIN de apertura (protegido contra adivinación parcial)
    │   ├── CloudSyncToast.tsx          # Feedback visual de sincronización en nube
    │   ├── ContactPage.tsx             # Cotizaciones con honeypot anti-spam, 10 dígitos y WhatsApp directo
    │   ├── FavoriteAuthModal.tsx       # Registro validado al marcar favoritos ❤️
    │   ├── FirebaseAuthBanner.tsx      # Recordatorio de vinculación Google Auth para escrituras protegidas
    │   ├── Footer.tsx                  # Pie dinámico con control de sonido de obturador y enlaces fijos
    │   ├── GalleryGrid.tsx             # Catálogo público con modo slide aleatorio (5 fotos), difuminado u oculto en privadas
    │   ├── GalleryView.tsx             # Vista editorial, ordenamiento rápido, favoritos y descarga .ZIP/.JPG
    │   ├── InstagramFeed.tsx           # Carrusel oficial de publicaciones de Instagram
    │   ├── Navbar.tsx                  # Barra de navegación editorial responsiva
    │   ├── PhotoLightbox.tsx           # Visor HD con zoom, EXIF, favoritos y enlace directo por foto
    │   ├── PhotographerManager.tsx     # Gestión de fotógrafos, correo Gmail titular, rutas, vigencias y Drive keys
    │   ├── PhotographerManualPage.tsx  # Manual del Fotógrafo (/manual) + guía ilustrada en 4 pasos para API Key
    │   ├── PinModal.tsx                # Validación de PIN de descarga, WhatsApp y registro en Firestore
    │   ├── PlatformPricingManager.tsx  # Editor en vivo de precios, vigencias y descuentos por lanzamiento
    │   ├── PlatformRootPage.tsx        # Landing comercial de StudioPhoto con planes y contratación anti-spam
    │   ├── PortfolioExportModal.tsx    # Exportador de Portafolio Profesional en PDF con QR
    │   ├── RootAdminConsole.tsx        # Consola Master del Super Admin (Estudios, Planes, Manual, BD)
    │   ├── ThemedCameraIcon.tsx        # Iconos vectoriales adaptativos según tema de temporada
    │   ├── UserProfilePage.tsx         # Perfil editable y colecciones asignadas
    │   └── WatermarkCanvas.tsx         # Motor Canvas de marcas de agua en tiempo real
    ├── services/
    │   ├── cloudFeedback.ts            # Emisor global de alertas de nube
    │   ├── firebase.ts                 # Firebase App, Firestore y Google Auth (login seguro + Drive OAuth opcional)
    │   ├── firestoreSync.ts            # Sincronización multi-tenant + registro sin PII en studioActivity
    │   ├── googleDrive.ts              # Lector Drive API Key v3 (con EXIF real) y OAuth opcional
    │   ├── platformPricingService.ts   # Cálculo dinámico de precios, ahorros y vigencia de promociones
    │   ├── portfolioPdfGenerator.ts    # Generador PDF determinista (jsPDF + QRCode)
    │   ├── storage.ts                  # Caché local aislada por estudio y cola de reintentos
    │   ├── tenantService.ts            # Enrutamiento /<slug>, /manual, dominios propios y vigencias
    │   ├── userService.ts              # Sesiones por espacio y control de acceso
    │   └── zipDownloader.ts            # Empaquetado masivo .ZIP en navegador
    ├── utils/
    │   ├── imageCompressor.ts          # Compresión automática de imágenes para CMS y portadas
    │   ├── shutterSound.ts             # Síntesis local Web Audio API de disparo de obturador
    │   └── themePresets.ts             # Paletas de temporada y contraste dinámico
    ├── types/index.ts                  # Tipado estricto TypeScript
    ├── App.tsx                         # Router principal con carga diferida (React.lazy) para paneles admin
    └── main.tsx                        # Punto de entrada React 19
```

---

## 🛠️ Stack Tecnológico

- **Frontend:** [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Tailwind CSS v4](https://tailwindcss.com/)
- **Empaquetado y Compresión:** [Vite 8](https://vitejs.dev/) (`esbuild` minificado, `cssMinify`, chunks separados y *code splitting* con `React.lazy`)
- **Autenticación y Base de Datos:** [Firebase Authentication](https://firebase.google.com/docs/auth) (Google Sign-In) + [Cloud Firestore](https://firebase.google.com/docs/firestore)
- **Backend Serverless & Boletines:** [Vercel Functions](https://vercel.com/docs/functions) + [Vercel Cron Jobs](https://vercel.com/docs/cron-jobs) + [Nodemailer (SMTP)](https://nodemailer.com/)
- **PDF, QR & ZIP en Cliente:** [jsPDF](https://parall.ax/products/jspdf) + [qrcode](https://github.com/soldair/node-qrcode) + [JSZip](https://stuk.github.io/jszip/)

---

## 🚀 Variables de Entorno, Despliegue en Vercel & Desarrollo Local

### 1. Desarrollo Local

Requisitos previos: [Node.js](https://nodejs.org/) v18+ o [Bun](https://bun.sh/).

```bash
git clone https://github.com/mrcastillos/lenteabiertomx.git
cd lenteabiertomx
npm install   # o bun install
npm run dev   # inicia en http://localhost:3000
```

Verificación de compilación y tipado:
```bash
npm run build # genera bundle optimizado y comprimido en /dist
npm run lint  # verifica tipos TypeScript sin errores
```

### 2. Despliegue en Vercel + Boletín SMTP Automático

1. Conecta tu repositorio en [Vercel](https://vercel.com) (`vite build`, salida `dist`).
2. En **Vercel → Settings → Environment Variables**, agrega:
   - `SMTP_USER`: Cuenta Gmail desde la que saldrán los boletines (ej. `tucorreo@gmail.com`).
   - `SMTP_PASS`: **Contraseña de aplicación** de 16 caracteres generada en `myaccount.google.com/apppasswords` (con verificación en 2 pasos activa).
   - `CRON_SECRET`: Token secreto aleatorio para autorizar las ejecuciones automáticas de `vercel.json`.
   - *(Opcional)* `SMTP_FROM`: Remitente visible (ej. `StudioPhoto <tucorreo@gmail.com>`), `SMTP_HOST` (por defecto `smtp.gmail.com`) y `SMTP_PORT` (por defecto `465`).
3. En **Firebase Console → Authentication → Settings → Authorized domains**, asegúrate de tener agregado `studiophotomx.vercel.app` (y tu dominio personalizado si aplica).
4. Cada *push* a `main` desplegará el sitio, las funciones `/api/download` y `/api/newsletter-digest`, y activará automáticamente los **3 Cron Jobs diarios** (09:00, 14:00 y 20:00 CDMX).

---

## 📩 Contacto & Autor

* **Fotógrafo & Director:** Martín Castillo
* **Marca Fundadora:** Lente Abierto MX
* **Plataforma Comercial:** [studiophotomx.vercel.app](https://studiophotomx.vercel.app)
* **Instagram:** [@lente.abierto.mx](https://instagram.com/lente.abierto.mx)
* **WhatsApp:** [+52 777 374 3420](https://wa.me/527773743420)
* **Correo Electrónico:** [casm830903@gmail.com](mailto:casm830903@gmail.com)
* **Cobertura:** Cuernavaca · Ciudad de México · Oaxaca · San Miguel de Allende · Todo México y Destinos.

---

*StudioPhoto / Lente Abierto MX © Todos los derechos reservados. Plataforma de portafolios, entrega privada en alta fidelidad y espacios independientes para fotógrafos profesionales.*
