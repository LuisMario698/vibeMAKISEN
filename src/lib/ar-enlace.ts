// «Ver en tu mesa»: enlace profundo ?ar=<id> (lógica pura, sin DOM).
// Está aparte de ar.ts para que el paquete principal (app.ts) solo cargue esto; el resto de
// la lógica del visor llega con la carga diferida de visor-ar.ts.

export const PARAMETRO_AR = 'ar';

/** Id del platillo pedido con ?ar=… si existe y tiene modelo; si no, null. */
export function arDeBusqueda(search: string, conModelo: readonly string[]): string | null {
  const v = new URLSearchParams(search).get(PARAMETRO_AR);
  if (!v || !/^[a-z0-9-]{1,60}$/.test(v)) return null;
  return conModelo.includes(v) ? v : null;
}

/** La misma URL sin ?ar (para dejarla limpia tras abrir el visor). */
export function sinParametroAR(href: string): string {
  const u = new URL(href);
  u.searchParams.delete(PARAMETRO_AR);
  return u.pathname + u.search + u.hash;
}

/** Enlace que abre la ficha con el visor en el teléfono (el del QR en computadora). */
export function enlaceAR(sitio: string, id: string, idioma: 'es' | 'en'): string {
  const u = new URL(idioma === 'en' ? '/en/' : '/', sitio);
  u.searchParams.set(PARAMETRO_AR, id);
  return u.href;
}

