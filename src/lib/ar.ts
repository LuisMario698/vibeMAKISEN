// «Ver en tu mesa» (realidad aumentada): lógica pura, sin DOM.
// La interfaz (src/scripts/visor-ar.ts) mide las capacidades del navegador y aquí se decide
// qué mostrar. La detección de superficie la hace el propio teléfono: AR Quick Look en iPhone
// (USDZ), WebXR o Scene Viewer en Android (GLB), todo a través de <model-viewer>.

export type EstrategiaAR = 'quick-look' | 'webxr' | 'scene-viewer' | 'ver-en-telefono' | 'solo-3d';

export type Capacidades = {
  /** document.createElement('a').relList.supports('ar') (Safari en iPhone/iPad). */
  quickLook: boolean;
  /** navigator.xr.isSessionSupported('immersive-ar') resolvió true. */
  webxr: boolean;
  /** Agente de usuario de Android. */
  android: boolean;
  /** Firefox (no abre Scene Viewer) u Oculus. */
  sinSceneViewer: boolean;
  /** Teléfono o tableta (puntero grueso o agente móvil). */
  movil: boolean;
};

/** Lee lo que hace falta del agente de usuario y del puntero (para no repetir la lógica en el navegador). */
export function capacidadesDe(o: { ua: string; plataforma?: string; puntosTactiles?: number; punteroGrueso?: boolean; relAr?: boolean; webxr?: boolean }): Capacidades {
  const ua = o.ua ?? '';
  const ipadComoMac = o.plataforma === 'MacIntel' && (o.puntosTactiles ?? 0) > 1;
  const ios = /iPad|iPhone|iPod/.test(ua) || ipadComoMac;
  const android = /android/i.test(ua);
  // En iPhone, Chrome/Edge/Firefox/Google usan WebKit y también abren Quick Look.
  const iosTerceros = ios && /CriOS\/|EdgiOS\/|FxiOS\/|DuckDuckGo\//.test(ua);
  return {
    quickLook: ios && (Boolean(o.relAr) || iosTerceros) && !/GSA\//.test(ua),
    webxr: Boolean(o.webxr),
    android,
    sinSceneViewer: /firefox/i.test(ua) || /OculusBrowser/.test(ua),
    movil: ios || android || /Mobi|Tablet/i.test(ua) || Boolean(o.punteroGrueso),
  };
}

/**
 * Qué camino toma «Ver en tu mesa»:
 * - quick-look: iPhone/iPad con AR Quick Look (USDZ).
 * - webxr: Chrome en Android con ARCore (sesión inmersiva en el navegador).
 * - scene-viewer: Android sin WebXR (abre la app de Google con el GLB).
 * - ver-en-telefono: computadora; se ofrece un QR para abrirlo en el teléfono.
 * - solo-3d: teléfono sin AR; se puede girar en 3D.
 */
export function estrategiaAR(c: Capacidades): EstrategiaAR {
  if (c.quickLook) return 'quick-look';
  if (c.webxr) return 'webxr';
  if (c.android && !c.sinSceneViewer) return 'scene-viewer';
  return c.movil ? 'solo-3d' : 'ver-en-telefono';
}

/** Corrige la estrategia cuando <model-viewer> ya sabe si puede abrir AR (canActivateAR). */
export function estrategiaFinal(inicial: EstrategiaAR, puedeAR: boolean, movil: boolean): EstrategiaAR {
  if (permiteAR(inicial) && !puedeAR) return movil ? 'solo-3d' : 'ver-en-telefono';
  return inicial;
}

export const permiteAR = (e: EstrategiaAR) => e === 'quick-look' || e === 'webxr' || e === 'scene-viewer';

/* ── Medidas ── */
export type Medidas = { anchoCm: number; fondoCm: number; altoCm?: number | undefined };

const CM_POR_PULGADA = 2.54;
const redondear = (n: number, d = 0) => { const k = 10 ** d; return Math.round(n * k) / k; };

/**
 * Texto corto de la huella del plato: «≈ 34 × 16 cm». En inglés se suman pulgadas para
 * los visitantes de Estados Unidos: «≈ 34 × 16 cm (13.4 × 6.4 in)».
 */
export function textoMedidas(m: Medidas, idioma: 'es' | 'en' = 'es'): string {
  const cm = `≈ ${redondear(m.anchoCm)} × ${redondear(m.fondoCm)} cm`;
  if (idioma === 'es') return cm;
  return `${cm} (${redondear(m.anchoCm / CM_POR_PULGADA, 1)} × ${redondear(m.fondoCm / CM_POR_PULGADA, 1)} in)`;
}

/** Medidas razonables para un platillo (5–80 cm de lado; alto opcional 0.5–40 cm). */
export function medidasValidas(m: Medidas): boolean {
  const lado = (n: number) => Number.isFinite(n) && n >= 5 && n <= 80;
  const alto = m.altoCm === undefined || (Number.isFinite(m.altoCm) && m.altoCm >= 0.5 && m.altoCm <= 40);
  return lado(m.anchoCm) && lado(m.fondoCm) && alto;
}

/* ── Rutas de los modelos ── */
export type TipoModelo = 'glb' | 'usdz' | 'poster';
const EXT: Record<TipoModelo, RegExp> = { glb: /\.glb$/, usdz: /\.usdz$/, poster: /\.(webp|png|jpg|jpeg|avif)$/ };

/**
 * Ruta local y segura de un modelo: dentro de /modelos/, nombre en minúsculas, sin «..»,
 * sin dobles diagonales, sin parámetros ni esquema, y con la extensión del tipo.
 */
export function rutaModeloValida(ruta: string, tipo: TipoModelo): boolean {
  if (typeof ruta !== 'string' || ruta.length > 120) return false;
  return /^\/modelos\/[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)*\.[a-z0-9]+$/.test(ruta) && EXT[tipo].test(ruta);
}

/**
 * URL absoluta del GLB, la que recibe Scene Viewer (corre fuera del navegador: necesita https,
 * salvo en pruebas locales). Devuelve null si no se puede usar.
 */
export function urlAbsolutaModelo(ruta: string, origen: string): string | null {
  try {
    const u = new URL(ruta, origen);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return null;
    return u.href;
  } catch { return null; }
}

/* ── Enlace profundo (?ar=<id>): vive aparte, en ar-enlace.ts, porque lo usa el paquete principal ── */
export { PARAMETRO_AR, arDeBusqueda, sinParametroAR, enlaceAR } from './ar-enlace';

/* ── Carga ── */
/** Avance de <model-viewer> (0–1) a porcentaje entero 0–100. */
export function porcentaje(avance: unknown): number {
  const n = typeof avance === 'number' && Number.isFinite(avance) ? avance : 0;
  return Math.round(Math.min(1, Math.max(0, n)) * 100);
}

export type FallaCarga = 'sin-conexion' | 'no-disponible';
/** Por qué no cargó: sin red (navigator.onLine === false) o el archivo/visor no respondió. */
export const fallaDeCarga = (enLinea: boolean): FallaCarga => (enLinea ? 'no-disponible' : 'sin-conexion');
