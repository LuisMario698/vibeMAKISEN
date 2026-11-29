// «Ver en tu mesa»: visor 3D y realidad aumentada del platillo (interfaz).
// Se carga aparte (import dinámico desde hoja.ts) solo cuando alguien toca «Ver en tu mesa»;
// <model-viewer> (Google, con three.js) es otro paquete aparte que se pide al abrir el visor:
// nada de esto va en la carga inicial ni en el precache del service worker.
//
// La detección de la mesa la hace el teléfono: AR Quick Look en iPhone (USDZ), WebXR o
// Scene Viewer en Android (GLB). ar-scale="fixed" mantiene el tamaño real y
// ar-placement="floor" coloca el platillo sobre una superficie horizontal (la mesa).
// Qué camino se ofrece lo decide src/lib/ar.ts. Todo el texto entra como nodos.
import estilos from '../styles/ar.css?inline';
import {
  capacidadesDe, enlaceAR, estrategiaAR, estrategiaFinal, fallaDeCarga, permiteAR, porcentaje, textoMedidas, urlAbsolutaModelo,
  type Capacidades, type EstrategiaAR, type FallaCarga,
} from '../lib/ar';
import { crearDialogoAR, qrsDe } from './visor-ar-plantilla';
import { $, $$, anunciar, esEscritorio, esIngles, ponerBi, reducir, type PlatilloCliente } from './comun';

type ModelViewer = HTMLElement & { canActivateAR: boolean; loaded: boolean; activateAR(): Promise<void> };
type Modo = 'ar' | 'ver-en-telefono' | 'solo-3d';

if (!document.getElementById('ar-estilos')) {
  const hoja = document.createElement('style');
  hoja.id = 'ar-estilos';
  hoja.textContent = estilos;
  document.head.append(hoja);
}

let cargaMV: Promise<unknown> | null = null;
/** El paquete de <model-viewer> se pide una vez; si falla (sin red), se puede reintentar. */
const cargarModelViewer = () => (cargaMV ??= import('@google/model-viewer').catch((e: unknown) => { cargaMV = null; throw e; }));

let dlg: HTMLDialogElement | null = null;
let actual: PlatilloCliente | null = null;
let disparador: HTMLElement | null = null;
let mv: ModelViewer | null = null;
let cap: Capacidades = capacidadesDe({ ua: '' });
/** Lo que permite el dispositivo (sin contar a model-viewer) y lo que se muestra ahora. */
let base: EstrategiaAR = 'solo-3d';
let estrategia: EstrategiaAR = 'solo-3d';
/** Tras un error del modelo se pide con ?r=N: model-viewer guarda en memoria también las cargas fallidas. */
let reintentos = 0;
let cerrando = false;
let turno = 0;

const modoDe = (e: EstrategiaAR): Modo => (permiteAR(e) ? 'ar' : e === 'ver-en-telefono' ? 'ver-en-telefono' : 'solo-3d');

function capacidades(): Capacidades {
  const a = document.createElement('a');
  return capacidadesDe({
    ua: navigator.userAgent,
    plataforma: navigator.platform,
    puntosTactiles: navigator.maxTouchPoints,
    punteroGrueso: matchMedia('(pointer: coarse)').matches,
    relAr: Boolean(a.relList?.supports?.('ar')),
  });
}

/** WebXR con sesión inmersiva de AR (Chrome en Android con ARCore). */
async function hayWebXR(): Promise<boolean> {
  const xr = (navigator as Navigator & { xr?: { isSessionSupported?: (m: string) => Promise<boolean> } }).xr;
  if (!xr?.isSessionSupported) return false;
  try {
    return await Promise.race([xr.isSessionSupported('immersive-ar'), new Promise<boolean>((r) => setTimeout(() => r(false), 1500))]);
  } catch { return false; }
}

function dialogo(): HTMLDialogElement {
  if (dlg) return dlg;
  // El marcado llega con este paquete diferido (no va en el HTML del menú).
  const d = crearDialogoAR();
  document.body.append(d);
  $('[data-cerrar-ar]', d)!.addEventListener('click', () => void cerrar());
  d.addEventListener('cancel', (ev) => { ev.preventDefault(); void cerrar(); });
  // Toque en el fondo (fuera de la ventana, en computadora): cerrar.
  d.addEventListener('click', (ev) => { if (ev.target === d) void cerrar(); });
  // Si el navegador lo cierra por su cuenta (gesto atrás, Escape repetido), se limpia igual.
  d.addEventListener('close', limpiar);
  $('[data-reintentar]', d)!.addEventListener('click', () => void cargar());
  $('[data-poner]', d)!.addEventListener('click', ponerEnLaMesa);
  $('[data-copiar-ar]', d)!.addEventListener('click', () => void copiarEnlace());
  const poster = $<HTMLImageElement>('[data-poster]', d)!;
  poster.addEventListener('error', () => { poster.hidden = true; });
  dlg = d;
  return d;
}

/** Abre el visor del platillo. `boton` recibe el foco al cerrar. */
export async function abrirVisor(p: PlatilloCliente, boton: HTMLElement | null) {
  const ar = p.ar;
  if (!ar) return;
  const d = dialogo();
  if (d.open || cerrando) return;
  actual = p;
  disparador = boton;
  const mi = ++turno;

  ponerBi($('[data-nombre]', d)!, p.nombre.es, p.nombre.en);
  ponerBi($('[data-medida]', d)!, textoMedidas(ar.medidas, 'es'), textoMedidas(ar.medidas, 'en'));
  $('[data-aviso]', d)!.hidden = !ar.aproximado;
  const qr = $<HTMLElement>('[data-qr]', d)!;
  if (qr.dataset.qr !== p.id) { qr.dataset.qr = p.id; qr.replaceChildren(...qrsDe(p.id, p.nombre)); }
  const poster = $<HTMLImageElement>('[data-poster]', d)!;
  poster.hidden = false;
  poster.src = ar.poster;
  delete d.dataset.girado;
  delete d.dataset.fallo;
  $('[data-estado-ar]', d)!.textContent = '';

  cap = capacidades();
  base = estrategiaAR(cap);
  // Scene Viewer corre fuera del navegador y necesita la URL https del modelo.
  if (base === 'scene-viewer' && !urlAbsolutaModelo(ar.glb, location.href)) base = 'solo-3d';
  estrategia = base;
  aplicarModo();

  d.showModal();
  entrar(d);
  void cargar();
  // Chrome con ARCore: la sesión inmersiva se ofrece en el navegador (WebXR) en vez de Scene Viewer.
  if (cap.android && !cap.quickLook) {
    const xr = await hayWebXR();
    if (mi === turno && xr && base === 'scene-viewer') { cap = { ...cap, webxr: true }; base = 'webxr'; revisarAR(); }
  }
}

function aplicarModo() {
  const d = dlg!;
  const modo = modoDe(estrategia);
  d.dataset.modo = modo;
  d.dataset.estrategia = estrategia;
  $$<HTMLElement>('[data-solo]', d).forEach((el) => { el.hidden = !el.dataset.solo!.split(' ').includes(modo); });
}

function entrar(d: HTMLDialogElement) {
  d.dataset.entra = '1';
  const quieto = reducir();
  const fotogramas = quieto ? [{ opacity: 0 }, { opacity: 1 }]
    : esEscritorio() ? [{ opacity: 0, transform: 'scale(0.97)' }, { opacity: 1, transform: 'none' }]
      : [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }];
  d.animate(fotogramas, { duration: quieto ? 160 : 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  try { d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: quieto ? 160 : 260, easing: 'ease-out', pseudoElement: '::backdrop' }); } catch { /* sin animación del fondo */ }
}

/* ── Carga del visor y del modelo ── */
function estadoMV(e: 'esperando' | 'cargando' | 'listo' | 'error') {
  dlg!.dataset.mv = e;
  // La barra de carga sale del árbol accesible cuando ya no carga (el fundido es solo visual).
  const barra = $('[data-carga]', dlg!)!;
  if (e === 'listo' || e === 'error') barra.setAttribute('aria-hidden', 'true');
  else barra.removeAttribute('aria-hidden');
  const poner = $<HTMLButtonElement>('[data-poner]', dlg!)!;
  poner.disabled = e !== 'listo';
}

function avance(n: number) {
  const barra = $('[data-carga]', dlg!)!;
  barra.style.setProperty('--avance', String(n / 100));
  barra.setAttribute('aria-valuenow', String(n));
}

const FALLAS: Record<FallaCarga, [string, string]> = {
  'sin-conexion': ['Sin conexión. El platillo en 3D necesita internet: conéctate y vuelve a intentarlo.', "You're offline. The 3D dish needs internet: reconnect and try again."],
  'no-disponible': ['El platillo en 3D no está disponible en este momento. Vuelve a intentarlo en un rato.', "The 3D dish isn't available right now. Please try again in a bit."],
};

function fallar(f: FallaCarga) {
  if (!dlg?.open) return;
  reintentos++;
  estadoMV('error');
  const [es, en] = FALLAS[f];
  ponerBi($('[data-error-txt]', dlg)!, es, en);
  $('[data-error]', dlg)!.hidden = false;
}

async function cargar() {
  const d = dlg!;
  const p = actual;
  if (!p?.ar) return;
  const mi = turno;
  $('[data-error]', d)!.hidden = true;
  estadoMV('esperando');
  avance(0);
  try {
    await cargarModelViewer();
  } catch {
    if (mi === turno) fallar(fallaDeCarga(navigator.onLine));
    return;
  }
  if (!d.open || mi !== turno) return;
  estadoMV('cargando');
  crearVisor(p);
}

function crearVisor(p: PlatilloCliente) {
  const ar = p.ar!;
  const d = dlg!;
  const el = document.createElement('model-viewer') as ModelViewer;
  const abs = (r: string) => urlAbsolutaModelo(r, location.href) ?? r;
  const glb = abs(ar.glb) + (reintentos ? `?r=${reintentos}` : '');
  const atributos: Record<string, string> = {
    src: glb,
    'ios-src': abs(ar.usdz),
    poster: ar.poster,
    alt: esIngles() ? `${p.nombre.en} in 3D, at its approximate real size` : `${p.nombre.es} en 3D, a su tamaño real aproximado`,
    ar: '',
    'ar-modes': 'webxr scene-viewer quick-look',
    'ar-scale': 'fixed',
    'ar-placement': 'floor',
    'camera-controls': '',
    'touch-action': 'pan-y',
    'disable-pan': '',
    'interaction-prompt': 'none',
    // Textos para lectores de pantalla en el idioma de la página (model-viewer los trae en inglés).
    a11y: JSON.stringify(esIngles() ? A11Y.en : A11Y.es),
    // Vista 3/4, la misma del póster (az 20°, polar 54°, fov 30°): sin salto al cambiar del póster al modelo.
    'camera-orbit': '20deg 54deg auto',
    'field-of-view': '30deg',
    'min-camera-orbit': 'auto 10deg auto',
    'max-camera-orbit': 'auto 84deg auto',
    'shadow-intensity': '1',
    'shadow-softness': '0.9',
    'environment-image': 'neutral',
    exposure: '1.05',
    loading: 'eager',
    reveal: 'auto',
  };
  // Con movimiento reducido no gira solo.
  if (!reducir()) Object.assign(atributos, { 'auto-rotate': '', 'auto-rotate-delay': '900', 'rotation-per-second': '12deg' });
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  // Sin la barra de progreso propia de model-viewer: se usa el hilo de oro de la escena.
  const sinBarra = document.createElement('span');
  sinBarra.slot = 'progress-bar';
  el.append(sinBarra);

  el.addEventListener('progress', (ev) => avance(porcentaje((ev as unknown as CustomEvent<{ totalProgress?: number }>).detail?.totalProgress)));
  el.addEventListener('load', () => {
    if (mv !== el) return;
    avance(100);
    estadoMV('listo');
    revisarAR(false);
    // canActivateAR se resuelve aparte (la prueba de WebXR es asíncrona y puede llegar después
    // del modelo): solo se quita la cámara cuando ya hubo tiempo de saberlo, sin parpadeos.
    for (const [ms, bajar] of [[400, false], [1500, true], [4000, true]] as const) setTimeout(() => { if (mv === el) revisarAR(bajar); }, ms);
  });
  el.addEventListener('error', () => { if (mv === el) fallar(fallaDeCarga(navigator.onLine)); });
  el.addEventListener('camera-change', (ev) => {
    if ((ev as CustomEvent<{ source?: string }>).detail?.source === 'user-interaction') d.dataset.girado = '1';
  });
  el.addEventListener('ar-status', (ev) => alEstadoAR((ev as CustomEvent<{ status: string }>).detail?.status));
  traducirSombra(el);
  mv = el;
  $('[data-visor]', d)!.replaceChildren(el);
  d.dataset.mv = 'cargando';
  // El póster propio se queda hasta que model-viewer pinta el suyo (mismo encuadre).
  void customElements.whenDefined('model-viewer').then(() => { if (mv === el) $<HTMLImageElement>('[data-poster]', d)!.hidden = true; });
}

/* ── Textos accesibles de <model-viewer> en el idioma de la página ── */
const A11Y = {
  es: {
    'interaction-prompt': 'Arrastra o usa las flechas del teclado para girarlo.',
    front: 'Vista de frente', right: 'Vista desde la derecha', back: 'Vista desde atrás', left: 'Vista desde la izquierda',
    'upper-front': 'Vista desde arriba, de frente', 'upper-right': 'Vista desde arriba, por la derecha',
    'upper-back': 'Vista desde arriba, por detrás', 'upper-left': 'Vista desde arriba, por la izquierda',
    'lower-front': 'Vista desde abajo, de frente', 'lower-right': 'Vista desde abajo, por la derecha',
    'lower-back': 'Vista desde abajo, por detrás', 'lower-left': 'Vista desde abajo, por la izquierda',
  },
  en: {
    'interaction-prompt': 'Drag or use the arrow keys to turn it.',
    front: 'Front view', right: 'View from the right', back: 'View from the back', left: 'View from the left',
    'upper-front': 'View from above, front', 'upper-right': 'View from above, right side',
    'upper-back': 'View from above, back', 'upper-left': 'View from above, left side',
    'lower-front': 'View from below, front', 'lower-right': 'View from below, right side',
    'lower-back': 'View from below, back', 'lower-left': 'View from below, left side',
  },
} as const;

/** Etiquetas fijas en inglés de la plantilla interna de model-viewer (el atributo a11y no las cubre). */
const SOMBRA: [string, string, string][] = [
  ['[role="region"]', 'Avisos del visor 3D', '3D viewer announcements'],
  ['#default-poster', 'Cargando el platillo en 3D', 'Loading the dish in 3D'],
  ['#default-ar-button', 'Ponerlo en mi mesa', 'Put it on my table'],
  ['#default-exit-webxr-ar-button', 'Salir de la cámara', 'Exit camera'],
];
const CARGANDO = { es: 'Cargando', en: 'Loading' };

function traducirSombra(el: ModelViewer) {
  const raiz = el.shadowRoot;
  if (!raiz) return;
  const en = esIngles();
  for (const [sel, es, ing] of SOMBRA) raiz.querySelector(sel)?.setAttribute('aria-label', en ? ing : es);
  // Aviso «Loading» que model-viewer escribe en su región de estado (solo si tiene el foco).
  const vivo = raiz.querySelector<HTMLElement>('#status');
  if (!vivo || en) return;
  const traducir = () => { if (vivo.textContent === CARGANDO.en) vivo.textContent = CARGANDO.es; };
  new MutationObserver(traducir).observe(vivo, { childList: true, characterData: true, subtree: true });
}

/** Copia el enlace de esta ficha con el visor (para abrirlo en Safari o Chrome). */
async function copiarEnlace() {
  const p = actual;
  if (!p) return;
  const url = enlaceAR(location.origin, p.id, esIngles() ? 'en' : 'es');
  try {
    await navigator.clipboard.writeText(url);
    estado('Enlace copiado: pégalo en Safari (iPhone) o Chrome (Android).', 'Link copied: paste it in Safari (iPhone) or Chrome (Android).');
  } catch {
    // Sin portapapeles (permiso o navegador): se muestra el enlace para copiarlo a mano.
    estado(`Copia este enlace: ${url}`, `Copy this link: ${url}`);
  }
}

/** Si <model-viewer> sabe que no puede abrir AR aquí, se ofrece girarlo en 3D (o el QR). */
function revisarAR(bajar = true) {
  let final = mv && dlg?.dataset.mv === 'listo' ? estrategiaFinal(base, mv.canActivateAR, cap.movil) : base;
  if (!bajar && permiteAR(estrategia) && !permiteAR(final)) final = estrategia;
  if (final !== estrategia) { estrategia = final; aplicarModo(); }
}

function ponerEnLaMesa() {
  if (!mv || !permiteAR(estrategia)) return;
  // Debe llamarse en el mismo toque (Quick Look y Scene Viewer piden un gesto del usuario).
  mv.activateAR().catch(() => alEstadoAR('failed'));
}

function estado(es: string, en: string) {
  if (!dlg) return;
  ponerBi($('[data-estado-ar]', dlg)!, es, en);
}

function alEstadoAR(s: string | undefined) {
  if (s === 'session-started') { estado('Cámara abierta: apunta a tu mesa.', 'Camera on: point it at your table.'); return; }
  if (s === 'object-placed') { estado('Listo, ya está en tu mesa.', "Done, it's on your table."); anunciar('Listo, ya está en tu mesa.', "Done, it's on your table."); return; }
  if (s === 'not-presenting') { $('[data-estado-ar]', dlg!)!.textContent = ''; return; }
  if (s === 'failed') {
    estado('No se pudo abrir la cámara. Revisa el permiso de cámara del navegador; mientras, aquí puedes girarlo en 3D.',
      "The camera didn't open. Check your browser's camera permission; meanwhile, you can turn it in 3D here.");
    // La cámara falló en un navegador que sí admite AR: la nota de «abre Safari o Chrome» no aplica.
    if (dlg) dlg.dataset.fallo = '1';
    if (permiteAR(base)) { base = cap.movil ? 'solo-3d' : 'ver-en-telefono'; revisarAR(); }
  }
}

/* ── Cerrar ── */
async function cerrar() {
  const d = dlg;
  if (!d?.open || cerrando) return;
  cerrando = true;
  const quieto = reducir();
  const salida = quieto ? [{ opacity: 1 }, { opacity: 0 }]
    : esEscritorio() ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }]
      : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(16px)' }];
  await d.animate(salida, { duration: quieto ? 120 : 180, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => undefined);
  d.close();
  d.getAnimations().forEach((a) => a.cancel());
  cerrando = false;
}

function limpiar() {
  const d = dlg!;
  turno++;
  // Fuera <model-viewer>: libera la memoria de la tarjeta gráfica (al volver se crea otro; el modelo ya está en caché).
  $('[data-visor]', d)!.replaceChildren();
  mv = null;
  delete d.dataset.entra;
  delete d.dataset.mv;
  const vuelve = disparador;
  disparador = null;
  if (vuelve?.isConnected) vuelve.focus({ preventScroll: true });
}
