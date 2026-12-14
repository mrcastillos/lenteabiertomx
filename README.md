# StudioPhoto · Tu Studio en la nube para Photografía profesional

[![Vercel Deployment](https://img.shields.io/badge/Deploy-Vercel-black?style=for-the-badge&logo=vercel)](https://studiophotomx.vercel.app)
[![React 19](https://img.shields.io/badge/React-19.0-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Firebase Auth & Firestore](https://img.shields.io/badge/Firebase-Auth_%26_Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Instagram](https://img.shields.io/badge/@lente.abierto.mx-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/lente.abierto.mx)

> **StudioPhoto** — *Tu **Studio** en la nube para **Photo**grafía profesional.*

**[StudioPhoto](https://studiophotomx.vercel.app)** nació como la plataforma editorial de **Lente Abierto MX** (`@lente.abierto.mx`, dirigida por **Martín Castillo**) y evolucionó en una arquitectura **SaaS Multi-Fotógrafo** donde **Studio** representa tu centro de control comercial en la nube y **Photo** el alma editorial de tus colecciones: cada estudio obtiene su propia URL limpia (`studiophotomx.vercel.app/<tu-estudio>` o dominio personalizado), sincronización en tiempo real en **Cloud Firestore**, acceso administrativo exclusivo con **Google Auth**, conexión directa a **Google Drive (API Key v3 con EXIF real)**, **Visor HD con Modo Presentación / Cine para TV**, **Escudo Anticopia multicapa**, **Portafolio PDF con QR sin IA**, **Boletín E-Card SMTP automático** y un **CMS visual completo** editable desde el navegador.

🌐 **Plataforma & Planes de Lanzamiento (50% OFF):** [https://studiophotomx.vercel.app](https://studiophotomx.vercel.app)  
📸 **Estudio Fundador en Vivo:** [https://studiophotomx.vercel.app/lenteabiertomx](https://studiophotomx.vercel.app/lenteabiertomx)  
📞 **Contrataciones y Demos:** +52 777 374 3420 · `casm830903@gmail.com`

---

## 📑 Tabla de Contenidos

1. [¿Qué diferencia a StudioPhoto de otras plataformas?](#-qué-diferencia-a-studiophoto-de-otras-plataformas)
2. [¿Por qué contratar tu espacio en StudioPhoto?](#-por-qué-contratar-tu-espacio-en-studiophoto)
3. [Planes Flexibles, Promoción de Lanzamiento & Gestión Dinámica](#-planes-flexibles-promoción-de-lanzamiento--gestión-dinámica)
4. [Visor Editorial, Modo Presentación, TV Cast & Escudo Anticopia](#-visor-editorial-modo-presentación-tv-cast--escudo-anticopia)
5. [Manual Privado del Fotógrafo & Guía Ilustrada de API Key](#-manual-privado-del-fotógrafo--guía-ilustrada-de-api-key)
6. [Boletín Automático E-Card vía SMTP (Mañana, Tarde y Noche)](#-boletín-automático-e-card-vía-smtp-mañana-tarde-y-noche)
7. [Arquitectura de Base de Datos, Firebase Auth & Hardening](#-arquitectura-de-base-de-datos-firebase-auth--hardening)
8. [Todas las Funcionalidades del Estudio](#-todas-las-funcionalidades-del-estudio)
9. [Estructura del Proyecto](#-estructura-del-proyecto)
10. [Stack Tecnológico](#-stack-tecnológico)
11. [Variables de Entorno, Despliegue en Vercel & Desarrollo Local](#-variables-de-entorno-despliegue-en-vercel--desarrollo-local)
12. [Contacto & Autor](#-contacto--autor)

---

## 🏆 ¿Qué diferencia a StudioPhoto de otras plataformas?

La mayoría de los estudios fotográficos terminan eligiendo entre dos extremos incómodos: pagar **mensualidades altas en dólares** por almacenamiento limitado en plataformas en inglés, o mandar **enlaces fríos de Google Drive** sin marca, sin protección y sin experiencia para el cliente. **StudioPhoto combina lo mejor de ambos mundos**:

| Capacidad | StudioPhoto | Plataformas Tradicionales (Pixieset / Pic-Time) | Enlaces Genéricos de Google Drive |
| :--- | :---: | :---: | :---: |
| **Almacenamiento propio sin pagar TB extra** | ✅ **Tu propio Google Drive (API Key v3)** | ❌ Planes topados por GB/TB en USD | ⚠️ Sin diseño ni marca profesional |
| **Comisiones por venta o entrega** | ✅ **0% comisiones** | ⚠️ Comisiones o planes caros | ✅ Gratis pero sin flujo comercial |
| **Galerías visibles con Slide dinámico** | ✅ **Slide de hasta 10 fotos aleatorias (públicas y privadas)** | ❌ Ocultas o solo portada estática | ❌ No existe portafolio |
| **Enlaces directos por sección del estudio** | ✅ **`/<estudio>/galeria`, `/biografia`, `/contacto`, `/portal`** | ⚠️ Solo galería suelta | ❌ Carpeta genérica |
| **Recuperación directa de PIN por WhatsApp** | ✅ **1 clic al WhatsApp del estudio** | ❌ Formularios genéricos por correo | ❌ Inexistente |
| **Modo Presentación & Cine compatible con TV (Cast)** | ✅ **3s / 5s / 8s + ocultamiento de controles + marca de agua** | ⚠️ Básico y sin protección activa | ❌ Visor simple sin presentación |
| **Ficha Técnica EXIF real en fracción (`1/250s`)** | ✅ **Cámara, lente, `f/`, `ISO` y fracción exacta** | ⚠️ Parcial | ❌ Solo propiedades ocultas |
| **Marca de Agua dinámica + Escudo Anti-Captura** | ✅ **Canvas 8 posiciones + velo anti-PrintScreen/Print** | ⚠️ Marca fija básica | ❌ Cualquiera descarga o captura |
| **Favoritas filtrables para Lightroom y Capture One** | ✅ **Filtro por galería/cliente + copia `,` Lightroom + `.TXT`** | ✅ En planes de pago | ❌ Manual archivo por archivo |
| **Avisos de expiración por Correo & WhatsApp** | ✅ **Auto 7/3/1/0 días al `clientEmail` de la colección + 1 clic** | ⚠️ Genérico sin WhatsApp | ❌ Inexistente |
| **Seguridad anti-accidentes en borrados/resets** | ✅ **Palabra clave + Captcha SVG verificador** | ⚠️ Confirmación simple | ❌ Peligro de borrado |
| **Portafolio PDF con código QR sin depender de IA** | ✅ **Generación instantánea 100% determinista** | ❌ No incluido | ❌ Inexistente |
| **Boletín E-Card automático (Mañana/Tarde/Noche)** | ✅ **Solo envía cuando hay actividad real** | ❌ Correos individuales o spam | ❌ Sin notificaciones de cliente |
| **Idioma, soporte y cobro en MXN** | ✅ **100% Español Editorial · Planes en MXN** | ❌ Interfaz/soporte centrado en inglés | ⚠️ Genérico |

### Identidad & Ventajas Clave frente a la Competencia
1. **¿Por qué el nombre `StudioPhoto`?** En el mundo de plataformas digitales (`YouTube Studio`, `Android Studio`, `StudioBinder`), **`Studio`** define al **software y centro de trabajo en la nube**, mientras **`Photo`** define tu especialidad (**Photo**grafía profesional). No es una traducción literal de un local físico: es **tu *Studio* en la nube para *Photo*grafía profesional**, diseñado desde cero para el mercado en español.
2. **Tus colecciones públicas y privadas cobran vida:** En lugar de portadas estáticas que nadie nota, StudioPhoto rota automáticamente un **slide de hasta 10 fotos aleatorias** en colecciones públicas y privadas (o muestra portada difuminada con candado) además de permitir elegir la portada con **un clic en hover** dentro del editor.
3. **Enlaces directos listos para redes sociales:** Comparte tu catálogo completo (`studiophotomx.vercel.app/<estudio>/galeria`), tu biografía (`/<estudio>/biografia`), cotizaciones (`/<estudio>/contacto`) o portal privado (`/<estudio>/portal`) en 1 clic sin obligar al prospecto a navegar manualmente.
4. **Presenta tus sesiones en sala o televisión en grande:** Puedes proyectar cualquier galería desde tu laptop, tablet o celular hacia una Smart TV con **Chrome Cast, AirPlay o Smart View** usando el **Modo Presentación + Modo Cine** — la interfaz desaparece tras 3.2 s y conserva la marca de agua protectora mientras disfrutan las fotos en familia.
5. **Flujo real para Adobe Lightroom & Capture One + Avisos de Vigencia:** Filtra descargas y favoritas por **galería** o **cliente**, abre miniaturas en vista rápida sin perder tu pestaña en el Backend, copia nombres separados por coma listos para **Lightroom**, descarga `.TXT` para **Capture One** y notifica automáticamente al `clientEmail` de la colección (y por WhatsApp) antes de que venza su galería.

---

## 🎯 ¿Por qué contratar tu espacio en StudioPhoto?

- **URL Independiente o Dominio Propio + Rutas por Sección:** Tu marca en `studiophotomx.vercel.app/tu-estudio` con enlaces directos `/galeria`, `/biografia`, `/contacto` y `/portal`, logotipo, favicon, colores, biografía, equipo técnico y paquetes editables al instante.
- **Importación Directa de Fotos y Video desde Google Drive:** Sincroniza y actualiza carpetas completas en un clic (`🔄 Actualizar desde Drive`), elige la portada pasando el cursor (`Fijar portada`), leyendo dimensiones, miniaturas HD, reproducción de video en visor y **metadatos EXIF reales**.
- **Entrega Privada con Doble PIN Alfanumérico (6 caracteres) y Vigencia:** PIN de apertura para colecciones confidenciales, PIN siempre distinto para descargas `.JPG` / `.ZIP` en máxima resolución y recordatorios automáticos por correo (solo cuando la colección tiene `clientEmail`) y WhatsApp antes de caducar.
- **Control Total de Clientes (Filtros, Lightroom/Capture One & Retorno Intacto):** Cada descarga y fotografía marcada como favorita ❤️ queda auditada con nombre, correo y teléfono verificado a **10 dígitos**, filtrable por galería/cliente, navegable en lightbox sin salir del Backend y exportable en CSV, lista Lightroom (`,`) o `.TXT` para Capture One.
- **Protección Anti-Accidentes con Captcha & Portafolio PDF con QR:** Todas las acciones destructivas (borrar galerías, usuarios, logs o restablecer BD/CMS) requieren palabra clave y **Captcha SVG**. Además genera PDFs editoriales con QR en segundos sin depender de herramientas externas de IA.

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

## 🎬 Visor Editorial, Modo Presentación, TV Cast & Escudo Anticopia

El componente `PhotoLightbox.tsx` junto con `WatermarkCanvas.tsx` e `index.css` convierten la revisión de fotos en una experiencia de cine protegida:

### 1. Modo Presentación & Transmisión a TV (Cast)
- **Botón `Presentar` / `Pausar` + Barra Espaciadora:** Inicia o detiene el pase automático de diapositivas con indicador visual y **barra de progreso dorada** superior sincronizada con cada foto.
- **Selector de Ritmo (`3s` · `5s` · `8s`):** Alterna en un clic la duración por fotografía.
- **Precarga Inteligente & Seguimiento:** Precarga en segundo plano la siguiente fotografía para evitar parpadeos y centra automáticamente la miniatura activa en la tira inferior.
- **Modo Cine (Inmersivo):** Tras **3.2 segundos** sin actividad, oculta la barra superior, flechas y miniaturas; basta mover el ratón o tocar la pantalla para recuperarlos al instante.
- **Pausa Segura Automática:** Se pausa automáticamente al abrir la **Ficha Técnica**, iniciar una descarga, cambiar de pestaña o llegar a un video integrado de Drive.
- **Compatible con TV (`Cast` / `AirPlay` / `Smart View`):** Diseñado para enviarse desde **Google Chrome → Transmitir pestaña**, **AirPlay** o proyección inalámbrica Android directamente a cualquier pantalla o Smart TV **conservando la marca de agua y el bloqueo por PIN**.

### 2. Ficha Técnica EXIF Real en Formato Fotográfico
- Al sincronizar desde **Google Drive API Key v3**, StudioPhoto extrae cámara (`make + model`), lente, apertura (`f/4.5`), sensibilidad (`ISO 100`) y **velocidad de obturación convertida automáticamente a fracción exacta** (ej. `0.004s` → **`1/250s`**).

### 3. Escudo Multicapa Anti-Captura, Copyright & Anti-Impresión
- **Marca de Agua Canvas en Tiempo Real:** Renderizado no removible por CSS tradicional, configurable en **8 posiciones/estilos** (esquinas, centro, mosaico diagonal, pie editorial), **5 tamaños (`XS`–`XL`)**, color y opacidad en vivo.
- **Bloqueo de Clic Derecho, Arrastre y Selección:** Clases `.protected-photo` (`-webkit-user-drag: none`, `user-select: none`) y prevención de menú contextual sobre las obras.
- **Protección de Impresión y "Guardar como PDF" (`@media print`):** Oculta automáticamente las fotografías al intentar imprimir la página y muestra un aviso legal de derechos de autor.
- **Velo Anti-Captura por Teclado y Cambio de App:** Intercepta combinaciones como `ImprPant` (`PrintScreen`), `Ctrl/Cmd + P`, `Ctrl/Cmd + S` y `Cmd/Ctrl + Shift + S / 3 / 4 / 5` activando durante **1.8 s** un escudo difuminado de privacidad (y reemplazando el portapapeles de texto con el aviso de copyright), además de difuminar automáticamente la obra cuando la pestaña o app pasa a segundo plano (`visibilitychange`).
- **Original Limpio Solo Bajo PIN:** Únicamente quien valida teléfono a 10 dígitos y el **PIN de descarga** recibe la imagen original sin marcas de agua vía `/api/download` o empaquetado `.ZIP`.

---

## 📖 Manual Privado del Fotógrafo & Guía Ilustrada de API Key

Para acompañar a cada fotógrafo que contrata su espacio sin saturar la interfaz pública de sus clientes:

- **Ruta Directa Compartible (`/manual`):** Página editorial privada oculta de la barra de navegación y del buscador público (`studiophotomx.vercel.app/manual`), diseñada para enviarse por WhatsApp o correo a nuevos estudios.
- **Pestaña Integrada en el Backend (`Manual`):** Cada fotógrafo autenticado también tiene acceso permanente al manual dentro de su propio panel administrativo (y en la Consola Master).
- **Contenido Práctico Paso a Paso con Capturas Ampliables:**
  1. **Guía visual en 4 pasos con capturas ampliables (lightbox propio):** Incluye enlace directo a `https://console.cloud.google.com/apis/credentials`, advertencia clara para **ignorar el aviso azul de Gemini / Cuentas de servicio**, selección de **Google Drive API**, restricción por **Sitios web** (recordando presionar **Listo** antes de **Crear**) y copiado de clave `AIzaSy...`.
  2. **Sincronización de Carpetas y Metadatos EXIF:** Cómo compartir carpetas en Drive en modo público de solo lectura y actualizar fotos o videos con un clic.
  3. **Guía Operativa Completa:** Los **3 modos de galerías privadas** (`slide`, `blurred`, `hidden`), configuración de marcas de agua (`WatermarkCanvas`), PIN de apertura/descarga, vigencias, CMS visual, temas de temporada, favoritos y exportación de Portafolio PDF.

---

## 📬 Boletín Automático E-Card vía SMTP (Mañana, Tarde y Noche)

Implementado 100% en servidor (`/api/newsletter-digest.ts` + Vercel Cron Jobs) en formato **E-Card editorial** sin saturar la bandeja del fotógrafo:

- **3 Resúmenes Programados al Día (`America/Mexico_City`):**
  - **Mañana (`09:00` h):** Agrupa la actividad ocurrida desde las 20:00 h de la noche anterior.
  - **Tarde (`14:00` h):** Agrupa la actividad desde las 09:00 h.
  - **Noche (`20:00` h):** Agrupa la actividad desde las 14:00 h.
- **Boletín E-Card Solo con Colecciones Activas:** Muestra miniaturas y E-cards **únicamente de las colecciones que tuvieron movimientos reales en el bloque**, separando claramente las **novedades del bloque** (`+N en bloque`) del **acumulado histórico** (`Total: X`) en KPIs de Favoritos, Descargas, Vistas y Contactos.
- **Avisos de Vigencia al Cliente (`clientEmail` únicamente):** En la edición matutina (`09:00` h CDMX), si una colección próxima a caducar (7, 3, 1 o 0 días) tiene un correo registrado en `Correo del Cliente`, envía un E-Card amigable invitándolo a respaldar sus fotos; **si no hay correo en la colección, no se envía ningún correo**. También permite envío manual inmediato o recordatorio por WhatsApp desde el Backend.
- **Respeto Estricto a Horarios de Descanso (`22:00 – 08:59` h):** Bloqueo automático nocturno en el servidor; cualquier movimiento nocturno se entrega limpiamente en el boletín de las 09:00 h.
- **Cero Exposición de Datos Personales:** El boletín consulta métricas sin PII (`studioActivity`) y resúmenes visuales de galerías, enviando el enlace seguro para revisar el detalle completo dentro del panel autenticado.

---

## 🛡️ Arquitectura de Base de Datos, Firebase Auth & Hardening

Toda la plataforma opera en tiempo real con **Firebase Authentication** y **Cloud Firestore** (`onSnapshot` + cola de reintentos `flushPendingCloudLogs`), blindada bajo reglas estrictas:

| Colección Firestore | Función & Aislamiento |
| :--- | :--- |
| `photographers` | Directorio maestro por estudio (`slug`, dominio personalizado, `validFrom`/`validUntil`, `active`, `driveApiKey`, `email` Gmail titular y `reportEmail`). Solo el Super Admin crea/borra; cada dueño entra con Google Auth y edita únicamente su perfil operativo. |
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

1. **Enlaces Directos por Sección & Navegación Nativa (`pushState` / `popstate`):** Comparte URLs directas (`/<estudio>/galeria`, `/biografia`, `/contacto`, `/portal`) y navega sincronizado con el botón *Atrás*; al previsualizar miniaturas desde *Descargas* o *Favoritos*, cierras el visor y regresas exactamente a tu pestaña del Backend.
2. **Slide de hasta 10 Fotos Aleatorias & Selector Hover de Portada:** Exhibe colecciones públicas y privadas en un slide dinámico de hasta **10 fotos aleatorias** (o portada difuminada / oculta) protegidas por doble PIN de 6 caracteres con botón de **solicitud por WhatsApp** y selección visual de portada en hover.
3. **Visor HD con Presentación, TV Cast & Escudo Anticopia:** Pase automático (`3s/5s/8s`), modo cine con ocultamiento de controles, precarga de siguiente foto, protección `@media print`, velo anti-captura y soporte para video desde Drive.
4. **Galerías Editoriales Íntegras (`object-contain`):** Portadas sin recortes sobre halo ambiental difuminado, clicables en alta resolución, orden manual de galerías y 5 modos rápidos de ordenamiento de fotos (`Original`, `Más recientes`, `Más antiguas`, `Nombre A–Z`, `Aleatorio`).
5. **Filtros, Lightroom/Capture One & Portafolio PDF con QR:** Filtra *Descargas* y *Favoritos* por galería o cliente, copia favoritas para **Adobe Lightroom (`,`)**, descarga lista `.TXT` para **Capture One** o genera un Portafolio PDF con QR escaneable.
6. **Recordatorios de Vigencia (Correo & WhatsApp) + Campanita en la Nube:** Avisos automáticos (solo si la colección tiene `clientEmail`) y botones manuales por Correo/WhatsApp antes de caducar, además de notificaciones de actividad persistidas en Firestore.
7. **Seguridad Anti-Accidentes con Captcha SVG:** Confirmación obligatoria con palabra clave y captcha visual al eliminar galerías, usuarios, historiales o restablecer CMS/base de datos.
8. **Sincronización Exclusiva con Google Drive API Key v3:** Configuración simplificada con una sola clave por estudio (más OAuth opcional), importación por carpeta y lectura automática de **EXIF real con velocidad en fracción (`1/250s`)**.
9. **CMS Completo, Instagram Oficial & Temas de Temporada:** Presets instantáneos (Oscuro Editorial, Blanco Galería, Navidad, Halloween, San Valentín, Primavera), iconos vectoriales temáticos y sonido opcional de obturador mecánico en el footer.

---

## 📁 Estructura del Proyecto

```text
studiophoto/
├── api/
│   ├── download.ts                     # Proxy serverless seguro para descarga .JPG sin CORS (anti-SSRF)
│   └── newsletter-digest.ts            # Boletín E-Card SMTP por estudio y avisos automáticos/manuales de vigencia al clientEmail
├── public/assets/aistudio/             # Capturas oficiales de guía rápida del Manual de API Key
├── firebase-applet-config.json         # Configuración del proyecto Firebase / Firestore
├── firebase-blueprint.json             # Esquema estructural sincronizado de colecciones Firestore
├── firestore.rules                     # Reglas hardened con Google Auth exclusivo, privateVisibility y anti-spam
├── vercel.json                         # Reescritura SPA multi-estudio y 3 Cron Jobs diarios (09:00, 14:00, 20:00 CDMX)
├── .env.example                        # Plantilla de variables SMTP y CRON_SECRET para producción
└── src/
    ├── components/
    │   ├── AdminAuthModal.tsx          # Inicio de sesión administrativo exclusivo con Google Auth
    │   ├── AdminNotificationBell.tsx   # Campanita de alertas en tiempo real sincronizada en Firestore
    │   ├── AdminPanel.tsx              # Backend por estudio (Galerías, selector visual de portada, Lightroom/Capture One, avisos, CMS)
    │   ├── AuthModal.tsx               # Acceso y registro básico para clientes
    │   ├── BiographyPage.tsx           # Portada editorial de estudio (Biografía, Principios, Equipo Técnico)
    │   ├── ClientPortalPage.tsx        # Portal privado por PIN de apertura (protegido contra adivinación parcial)
    │   ├── CloudSyncToast.tsx          # Feedback visual de sincronización en nube
    │   ├── ContactPage.tsx             # Cotizaciones con honeypot anti-spam, 10 dígitos y WhatsApp directo
    │   ├── DangerConfirmModal.tsx      # Modal de confirmación con captcha SVG visual y frase exacta para borrados destructivos
    │   ├── FavoriteAuthModal.tsx       # Registro validado al marcar favoritos ❤️
    │   ├── FirebaseAuthBanner.tsx      # Recordatorio de vinculación Google Auth para escrituras protegidas
    │   ├── Footer.tsx                  # Pie dinámico con control de sonido de obturador y enlaces fijos
    │   ├── GalleryGrid.tsx             # Catálogo público con modo slide aleatorio (hasta 10 fotos), difuminado u oculto en privadas
    │   ├── GalleryView.tsx             # Vista editorial, ordenamiento rápido, favoritos y descarga .ZIP/.JPG
    │   ├── InstagramFeed.tsx           # Carrusel oficial de publicaciones de Instagram
    │   ├── Navbar.tsx                  # Barra de navegación editorial responsiva
    │   ├── PhotoLightbox.tsx           # Visor HD, Modo Presentación (3s/5s/8s), Cine/TV Cast, EXIF fraccionario y Escudo Anticopia
    │   ├── PhotographerManager.tsx     # Gestión de fotógrafos, correo Gmail titular, rutas, vigencias y Drive API Key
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
    │   ├── googleDrive.ts              # Lector Drive API Key v3 (EXIF real, velocidad en fracción y video) + OAuth opcional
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
    ├── index.css                       # Estilos globales, temas dinámicos, @media print anticopia y animaciones de presentación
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

*StudioPhoto · Tu Studio en la nube para Photografía profesional (Lente Abierto MX) © Todos los derechos reservados.*
