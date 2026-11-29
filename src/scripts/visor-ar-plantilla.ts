// «Ver en tu mesa»: marcado del diálogo del visor 3D / AR, construido con nodos (createElement).
// Llega con el paquete diferido visor-ar: no va en el HTML del menú (antes era un <template>
// de ~6.5 KB en cada carga de / y /en/). Todo el texto es fijo y entra como textContent;
// el nombre del platillo y las medidas los pone visor-ar.ts después, también como texto.
// El icono de «Ponerlo en mi mesa» es el mismo trazo que src/components/IconoAR.astro.

const SVG = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number | boolean | undefined>;
type Hijo = Node | string | null | undefined | false;

function poner(el: Element, a: Attrs) {
  for (const [k, v] of Object.entries(a)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : String(v));
  }
}
function agregar(el: Element, hijos: Hijo[]) {
  for (const h of hijos) if (h) el.append(typeof h === 'string' ? document.createTextNode(h) : h);
}

/** Elemento HTML con atributos e hijos (los textos van como nodos de texto). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, a: Attrs = {}, ...hijos: Hijo[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  poner(el, a);
  agregar(el, hijos);
  return el;
}

/** Elemento SVG. */
function s(tag: string, a: Attrs = {}, ...hijos: Hijo[]): SVGElement {
  const el = document.createElementNS(SVG, tag);
  poner(el, a);
  agregar(el, hijos);
  return el;
}

/** Texto bilingüe: <span lang="es">…</span><span lang="en">…</span> (el CSS del idioma oculta uno). */
export function bi(es: string, en: string): DocumentFragment {
  const f = document.createDocumentFragment();
  f.append(h('span', { lang: 'es' }, es), h('span', { lang: 'en' }, en));
  return f;
}

const icono = (viewBox: string, tam: number, grueso: number | undefined, ...hijos: Hijo[]) =>
  s('svg', { viewBox, width: tam, height: tam, fill: 'none', stroke: 'currentColor', 'stroke-width': grueso, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, ...hijos);

/** Mismo dibujo que IconoAR.astro: un cubo dentro de las esquinas de un visor de cámara. */
function iconoAR(tam: number, grueso: number) {
  const el = icono('0 0 24 24', tam, grueso,
    s('path', { class: 'ar-ico-visor', d: 'M3 8V5.6A2.6 2.6 0 0 1 5.6 3H8M16 3h2.4A2.6 2.6 0 0 1 21 5.6V8M21 16v2.4a2.6 2.6 0 0 1-2.6 2.6H16M8 21H5.6A2.6 2.6 0 0 1 3 18.4V16' }),
    s('path', { class: 'ar-ico-cubo', d: 'M12 6.9 16.6 9.5v5L12 17.1l-4.6-2.6v-5L12 6.9ZM7.4 9.5 12 12.1l4.6-2.6M12 12.1v5' }),
    s('circle', { cx: 12, cy: 9.45, r: 0.95, fill: 'currentColor', stroke: 'none' }));
  el.setAttribute('class', 'ar-ico');
  el.setAttribute('focusable', 'false');
  return el;
}

function paso(i: number, ico: SVGElement, es: string, en: string) {
  return h('li', { style: `--i:${i}` }, ico, h('span', {}, bi(es, en)));
}
const icoPaso = (...hijos: Hijo[]) => s('svg', { class: 'var-paso-ico', viewBox: '0 0 40 40', 'aria-hidden': 'true' }, ...hijos);

/** Construye el diálogo completo (sin el nombre ni las medidas del platillo ni sus QR). */
export function crearDialogoAR(): HTMLDialogElement {
  const cerrar = h('button', { type: 'button', 'data-cerrar-ar': true, autofocus: true, class: 'var-cerrar presionable tap', 'aria-label': 'Cerrar / Close' },
    icono('0 0 24 24', 22, 2.2, s('path', { d: 'M6 6l12 12M18 6 6 18' })));

  const escena = h('div', { class: 'var-escena zona-marmol', 'data-escena': true },
    h('img', { class: 'var-poster', 'data-poster': true, alt: '', decoding: 'async' }),
    h('div', { class: 'var-visor', 'data-visor': true }),
    h('p', { class: 'var-medida-chip' },
      icono('0 0 24 24', 18, 1.7, s('path', { d: 'M3 12h18M3 9v6M21 9v6M7 12v-2M11 12v-2.6M15 12v-2M19 12v-1.4' })),
      h('span', { class: 'sr-only' }, bi('Tamaño del plato: ', 'Plate size: ')),
      h('span', { 'data-medida': true })),
    h('p', { class: 'var-pista', 'data-pista': true, 'aria-hidden': 'true' }, bi('Arrastra para girarlo', 'Drag to turn it')),
    h('div', { class: 'var-carga', 'data-carga': true, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'aria-labelledby': 'var-carga-txt' },
      h('span', { id: 'var-carga-txt', class: 'sr-only' }, bi('Cargando el platillo en 3D', 'Loading the dish in 3D')),
      h('b')),
    h('div', { class: 'var-error', 'data-error': true, role: 'alert', hidden: true },
      h('p', { class: 'var-error-txt', 'data-error-txt': true }),
      h('button', { type: 'button', 'data-reintentar': true, class: 'boton-linea presionable' },
        icono('0 0 24 24', 18, 2, s('path', { d: 'M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5' })),
        bi('Reintentar', 'Try again'))));

  const lado = h('div', { class: 'var-lado' },
    h('p', { id: 'var-aviso', class: 'var-aviso', 'data-aviso': true },
      h('span', { lang: 'es' }, 'Hecho de un video del platillo real; el corte es ilustrativo, según la carta. Medida y emplatado aproximados.'),
      ' ',
      h('span', { lang: 'en' }, 'Made from a video of the real dish; the cut is illustrative, based on the menu. Size and plating are approximate.')),

    h('div', { class: 'var-qr-bloque', 'data-solo': 'ver-en-telefono' },
      h('div', { class: 'var-qr', 'data-qr': true }),
      h('p', { class: 'var-qr-txt' }, bi('Para verlo sobre tu mesa, escanea este código con la cámara de tu teléfono.', "To see it on your table, scan this code with your phone's camera."))),

    h('div', { class: 'var-nota-bloque', 'data-solo': 'solo-3d' },
      h('p', { class: 'var-nota' },
        h('span', { lang: 'es' }, 'Este navegador no puede ponerlo en tu mesa. Abre esta página en Safari (iPhone) o Chrome (Android) para verlo ahí; aquí puedes girarlo en 3D.'),
        ' ',
        h('span', { lang: 'en' }, "This browser can't place it on your table. Open this page in Safari (iPhone) or Chrome (Android) to see it there; you can turn it in 3D here.")),
      h('button', { type: 'button', 'data-copiar-ar': true, class: 'boton-linea presionable var-copiar' },
        icono('0 0 24 24', 18, 2, s('rect', { x: 8, y: 8, width: 12, height: 12, rx: 2.5 }), s('path', { d: 'M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8' })),
        bi('Copiar enlace', 'Copy link'))),

    h('div', { class: 'var-pasos-bloque', 'data-solo': 'ar ver-en-telefono' },
      h('p', { class: 'var-pasos-titulo', 'data-solo': 'ver-en-telefono' }, bi('Ya en tu teléfono:', 'Then, on your phone:')),
      h('ol', { class: 'var-pasos' },
        paso(0, icoPaso(
          s('rect', { x: 13, y: 4, width: 14, height: 22, rx: 3 }), s('path', { d: 'M18 7.5h4' }), s('path', { class: 'var-oro', d: 'M6 34h28' }),
          s('path', { class: 'var-oro var-tenue', d: 'M20 26v5', 'stroke-dasharray': '1.5 2.5' })),
        'Apunta la cámara a tu mesa.', 'Point your camera at your table.'),
        paso(1, icoPaso(
          s('rect', { x: 13, y: 8, width: 14, height: 22, rx: 3 }), s('path', { class: 'var-oro', d: 'M7 15c-2 3-2 7 0 10M33 15c2 3 2 7 0 10' })),
        'Mueve el teléfono despacio hasta que el platillo se asiente en la mesa.', 'Move your phone slowly until the dish settles on the table.'),
        paso(2, icoPaso(
          s('ellipse', { class: 'var-oro', cx: 20, cy: 31, rx: 13, ry: 4 }), s('path', { d: 'M20 23V9.5a2.2 2.2 0 0 1 4.4 0V18l4.4 1.2a2.6 2.6 0 0 1 1.9 2.9L30 26' }),
          s('circle', { class: 'var-oro var-relleno', cx: 20, cy: 31, r: 1.4 })),
        'Queda sobre tu mesa a su tamaño aproximado; arrástralo con un dedo para moverlo (no se agranda con los dedos).',
        'It sits on your table at about its real size; drag it with one finger to move it (pinch-to-resize is off).'))),

    h('p', { class: 'var-estado', 'data-estado-ar': true, role: 'status', 'aria-live': 'polite' }),

    h('button', { type: 'button', 'data-poner': true, class: 'boton-oro presionable var-poner', 'data-solo': 'ar' },
      iconoAR(22, 2), bi('Ponerlo en mi mesa', 'Put it on my table')));

  return h('dialog', { id: 'visor-ar', class: 'visor-ar', 'aria-labelledby': 'var-titulo', 'aria-describedby': 'var-aviso', 'aria-modal': 'true' },
    h('div', { class: 'var-panel' },
      h('header', { class: 'var-cabeza' },
        h('div', { class: 'min-w-0' },
          h('h2', { id: 'var-titulo', class: 'var-titulo' }, bi('Ver en tu mesa', 'See it on your table')),
          h('p', { class: 'var-platillo', 'data-nombre': true })),
        cerrar),
      escena,
      lado));
}

/** QR estáticos (generados al compilar en src/pages/modelos/qr/) del platillo, uno por idioma.
 * loading="lazy": el del idioma oculto no se pide. */
export function qrsDe(id: string, nombre: { es: string; en: string }): Node[] {
  const img = (lang: 'es' | 'en', alt: string) =>
    // loading va antes que src: así el navegador no empieza a pedirlo al crear el elemento.
    h('img', { loading: 'lazy', decoding: 'async', lang, width: 120, height: 120, alt, src: `/modelos/qr/${encodeURIComponent(id)}-${lang}.svg` });
  return [img('es', `Código QR que abre ${nombre.es} en tu teléfono`), img('en', `QR code that opens ${nombre.en} on your phone`)];
}
