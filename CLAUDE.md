# MAKIZEN · Menú digital (demo / propuesta)

Responde siempre en español.

## Forma de trabajo (memoria)
- **Siempre usar las mejores skills disponibles** para cada tarea, antes de empezar a diseñar o programar: p. ej. `frontend-design`, `emil-design-eng` y `apple-design` para interfaz y movimiento; `web-design-guidelines` y `design:accessibility-review` para auditar; `writing-guidelines` / `design:ux-copy` para textos; `engineering:testing-strategy` para pruebas. Si hay una skill más específica para la tarea, preferirla.

## Objetivo
Construir una **demo navegable** del menú digital (web móvil / PWA) de **MAKIZEN Sushi & Mariscos** (Puerto Peñasco, Sonora) para presentarla al restaurante como propuesta.
- Debe sentirse **moderna y llamativa**, con **animación en todo el menú** (entrada de la página, cambio de categoría, tarjetas al hacer scroll, apertura del detalle del platillo, micro-interacciones), fiel a la estética real del lugar.
- Mobile-first: casi todos llegan escaneando un QR desde el teléfono.
- Bilingüe ES (principal) / EN.

## Paso 1 (obligatorio antes de diseñar): investigar la marca real
Usa Chrome (Claude in Chrome, con la sesión del usuario iniciada en Instagram y Facebook). Trabaja en una pestaña nueva y solo lee: no des "me gusta", no sigas cuentas, no comentes ni envíes mensajes.

1. Instagram https://www.instagram.com/makizen.puertopenasco/
   - Foto de perfil: ábrela en grande y guarda una captura como `public/brand/logo-perfil.png`.
   - Las ~17 publicaciones: abre cada una; guarda capturas de 3–5 representativas en `public/brand/posts/` (platillos, local, promos con texto).
   - Captions y hashtags: cópialos tal cual (tono de voz, idioma, emojis, promos, precios mencionados).
   - Historias destacadas: nombres y contenido (menú, ubicación, promos).
   - Comentarios: idioma (¿hay inglés?), qué elogian y qué critican.
2. Facebook: busca la página "Makizen Sushi y Marisco" (Puerto Peñasco; no confundir con "Maki-Zen" de Puebla).
   - Portada y foto de perfil (capturas en `public/brand/`), sección Información (dirección exacta, teléfono, WhatsApp), reseñas, fotos del local y del menú.
3. La cartilla (menú actual en internet): busca el enlace en la bio de Instagram, los destacados o la página de Facebook. Transcribe categorías, platillos, tamaños y precios.
4. Paleta: corre `python3 scripts/extraer_paleta.py public/brand/logo-perfil.png public/brand/posts/*` (requiere `pip3 install pillow`) y asigna roles (fondo, primario, acento, texto) con lo que salga.

Entregable: llena `docs/marca-actual.md` (ya tiene la plantilla) y `src/data/menu.json`. Después actualiza la sección de identidad visual de `docs/estudio-de-esencia.html` con los datos reales.
No inventar identidad: todo lo visual sale de lo que tienen. Si algo no existe, decirlo.

## Pedidos: por WhatsApp (decidido; propuesta en docs/propuesta-menu-digital.html)
- Las comandas se mandan por WhatsApp a `negocio.whatsapp`. Sin pago en línea ni pedidos guardados en servidor.
- "Mi lista": platillo, opción (sabor), cantidad 1–20, nota ≤ 80; máx. 30 líneas. Estado en localStorage (`makizen-lista`, versión `v:1`, caduca a las 12 h) siempre en try/catch; se sanea contra el menú vigente (agotados fuera del total, precios actualizados, platillos inexistentes fuera).
- Tres modalidades: **en mesa** (mesa 1–99 desde `?src=qr-mesa-N`, guardada en sessionStorage y quitada de la URL), **para llevar** (nombre + hora) y **a domicilio** (nombre + dirección + referencias; envío lo confirma el restaurante).
- Mensaje en ES o EN según el idioma, con el nombre del platillo siempre en español, subtotal en MXN con IVA y "Precio final lo confirma el restaurante". La lógica pura vive en `src/lib/pedido.ts` con pruebas.
- Pago: **efectivo o tarjeta** (se paga en el local o al recibir; nunca en línea). En efectivo se puede indicar con cuánto se paga para llevar cambio.
- Cada pedido lleva un **folio** corto (p. ej. `MZ-4F7K`) dentro del mensaje. Tras enviarlo se muestra el **seguimiento** guardado en el teléfono (localStorage): el primer paso (enviado) es real; los siguientes son orientativos y el estado real lo confirma el restaurante por WhatsApp. El seguimiento en vivo llega con el panel del dueño (fase 2).
- En mesa: se elige la mesa en un **plano visto desde arriba** (`src/data/mesas.json`). El plano y la disponibilidad son **ilustrativos y por confirmar con el restaurante** (se dice en pantalla); la disponibilidad en vivo es de la fase 2. El QR de mesa la preselecciona.
- Para llevar: hora del **mismo día** en un selector de ranuras de 15 min dentro del horario (o "lo antes posible").
- A domicilio: además de dirección y referencias, se puede marcar la ubicación en un **mapa** (Leaflet, carga diferida solo al elegir domicilio) o con **"usar mi ubicación"** (geolocalización del navegador, con permiso). El mensaje incluye el enlace de Google Maps con las coordenadas.

## Ver en tu mesa (AR)
- Botón «Ver en tu mesa» en la ficha de los platillos con `ar` en `src/data/menu.json` (hoy solo `tuna-roca-roll`) y distintivo «3D» en su tarjeta. Abre un visor modal (`src/scripts/visor-ar.ts`, plantilla `src/components/VisorAR.astro`, estilos `src/styles/ar.css?inline`).
- `<model-viewer>` 4.4.0 (Google, con three 0.183) autoalojado y con `import()` diferido: ni él ni el visor van en la carga inicial ni en el precache (`scripts/sw.mjs` → globIgnores; `scripts/verificar-dist.mjs` lo comprueba). Los modelos `/modelos/*` no pasan por el service worker (Scene Viewer y Quick Look los piden fuera); caché HTTP en `public/_headers`.
- La superficie la detecta el teléfono: iPhone → AR Quick Look (USDZ), Android → WebXR o Scene Viewer (GLB, URL https absoluta). `ar-scale="fixed"` (tamaño real, sin pellizcar) y `ar-placement="floor"` (superficie horizontal). Computadora → QR generado al compilar que abre `/?ar=<id>` (ficha + visor). Teléfono sin AR → solo girarlo en 3D.
- Medidas: plato ≈ 34 × 16 cm (rango acordado 31–38), confianza media: en pantalla siempre «Tamaño aproximado…». `menu.json → ar.medidas` copia la caja real del modelo (34.1 × 16.3 × 5.3 cm). Con una medida con cinta en el restaurante se rehace el modelo y se vuelve exacta.
- Modelos en `public/modelos/` (Tuna Roca Roll: GLB ≈ 4.7 MB, USDZ ≈ 3.6 MB, póster WebP). El GLB va en glTF 2.0 **núcleo** (JPEG/PNG, sin meshopt, sin Draco, sin cuantizar, sin WebP): model-viewer 4.4 no trae activo el decodificador meshopt (pediría un script externo) y Scene Viewer no garantiza esas extensiones. Metros, +Y arriba, apoyado en y = 0.
- Lógica pura en `src/lib/ar.ts` (`tests/ar.test.ts`); e2e en `e2e/ar.mjs` (GLB de prueba en memoria, nunca en `public/`). `Permissions-Policy` incluye `xr-spatial-tracking=(self)`; `camera` sigue en `()` (WebXR no usa getUserMedia).

## Lo que ya sabemos (verificado el 8 nov 2026)
- Nombre en IG: "MAKIZEN SUSHI & MARISCOS", @makizen.puertopenasco, 680 seguidores, 17 posts.
- Bio: "Sushi & Mariscos estilo Sinaloa · Puerto Peñasco, Sonora · Lun/Mié/Jue 1 a 9 pm | Vie-Dom 1 a 10 pm · (638) 156-0660". Cierra martes.
- Facebook: "Makizen Sushi y Marisco". Uber Eats: "Makizen Sushi Y Mariscos" (Blvd. Freemont y Josefa Ortiz de Domínguez #330, sin confirmar).
- Abrió ~10 oct 2026, "cocina estilo Culiacán". Reseñas destacan: camarón roca, aguachiles, tostadas de atún, rollos sinaloenses.
- Público: locales y turismo nacional (Sonora/BC) + turistas de Arizona y snowbirds (inglés).
- Ojo: existe otro "Maki-Zen" en Puebla; no confundir.
- Documento completo de bases: `docs/bases-menu-digital.html`.

## Decisiones técnicas (ver docs/bases-menu-digital.html)
- Astro 7.4.x (Node 24 LTS; Astro exige >= 22.23.4), Tailwind CSS 4.3.x con tokens en `@theme`, TypeScript estricto, zod para el esquema de `src/data/menu.json`.
- PWA: service worker generado después del build (`scripts/sw.mjs`, workbox-build); precache solo del shell, navegación red-primero. Hosting: Cloudflare Workers Static Assets conectado a GitHub (`wrangler.jsonc`, `public/_headers`).
- Para la demo: datos en `src/data/menu.json` (sin Supabase todavía).
- Animación: elegir lo mejor para el proyecto (p. ej. View Transitions de Astro, CSS scroll-driven animations, Motion o GSAP), justificando peso y rendimiento. Siempre respetar `prefers-reduced-motion` y no romper el scroll ni la legibilidad.

## Reglas
- Precios en MXN con IVA incluido y textos en español como principales; USD como "≈ referencia" visible en ambos idiomas, con tipo de cambio y fecha (Profeco / LFPC art. 7 Bis).
- Lógica pura (horario, precios, pedido, mesa, SEO) en `src/lib/` con pruebas vitest. Nunca `innerHTML` con texto del cliente; escapar datos interpolados.
- Etiquetas de platillo: picante 0–3 (icono + texto, nunca solo color), crudo/curtido, empanizado/natural/horneado, nuevo, favorito, agotado (visible en gris).
- Accesibilidad AA, objetivos táctiles >= 44 px, texto base >= 16 px, zoom permitido.
- Rama de trabajo: `claude/affectionate-hawking-ps3z4n`. Commits en español, claros.
