// «Ver en tu mesa» (visor 3D / realidad aumentada) de punta a punta con Playwright contra `astro preview`.
// Uso: npm run build && (npx astro preview --port 4373 &) && BASE=http://127.0.0.1:4373 node e2e/ar.mjs
// Los modelos reales (public/modelos/) no hacen falta: la prueba responde con un GLB mínimo hecho
// aquí (un plato plano de 34 × 16.2 cm) y con el recorte del platillo como póster. Nada se escribe en public/.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(require.resolve('playwright', { paths: ['/usr/local/lib/node_modules', '/usr/lib/node_modules'] })); }
const { chromium } = pw;

const BASE = process.env.BASE ?? 'http://localhost:4373';
const CAPTURAS = process.env.CAPTURAS; // carpeta opcional para guardar capturas
let fallas = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) fallas++; };

const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** GLB mínimo y válido: una caja de 0.34 × 0.012 × 0.162 m (el plato), con material dorado. */
function glbDePrueba() {
  const [x, y, z] = [0.17, 0.012, 0.081];
  const v = [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], [-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]];
  const caras = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const pos = Buffer.alloc(v.length * 12);
  v.flat().forEach((n, i) => pos.writeFloatLE(n, i * 4));
  const idx = Buffer.alloc(caras.length * 3 * 2);
  caras.flat().forEach((n, i) => idx.writeUInt16LE(n, i * 2));
  const bin = Buffer.concat([pos, idx]);
  const gltf = {
    asset: { version: '2.0', generator: 'e2e/ar.mjs' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.68, 0.55, 0.24, 1], metallicFactor: 0, roughnessFactor: 0.6 } }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 }, { buffer: 0, byteOffset: pos.length, byteLength: idx.length, target: 34963 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: v.length, type: 'VEC3', min: [-x, 0, -z], max: [x, y, z] },
      { bufferView: 1, componentType: 5123, count: caras.length * 3, type: 'SCALAR' },
    ],
  };
  const relleno = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
  const json = relleno(Buffer.from(JSON.stringify(gltf)), 0x20);
  const datos = relleno(bin, 0);
  const cab = Buffer.alloc(12); cab.write('glTF', 0, 'latin1'); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(12 + 8 + json.length + 8 + datos.length, 8);
  const trozo = (b, tipo) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(tipo, 4); return Buffer.concat([h, b]); };
  return Buffer.concat([cab, trozo(json, 0x4e4f534a), trozo(datos, 0x004e4942)]);
}
const GLB = glbDePrueba();
const POSTER = readFileSync(new URL('../dist/menu/tuna-roca-roll.webp', import.meta.url));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {

async function contexto(o = {}, { glb = 'bien' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: UA_ANDROID, locale: 'es-MX', serviceWorkers: 'block', ...o });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('makizen-guia-off', '1'); } catch { /* sin almacenamiento */ } });
  const page = await ctx.newPage();
  const errores = [];
  const pedidas = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  page.on('request', (r) => pedidas.push(r.url()));
  await page.route('https://wa.me/**', (r) => r.abort());
  const estado = { glb };
  await page.route('**/modelos/tuna-roca-roll.glb*', (r) => (estado.glb === 'bien'
    ? r.fulfill({ status: 200, contentType: 'model/gltf-binary', body: GLB })
    : r.fulfill({ status: 404, contentType: 'text/plain', body: 'no' })));
  await page.route('**/modelos/tuna-roca-roll.usdz', (r) => r.fulfill({ status: 200, contentType: 'model/vnd.usdz+zip', body: Buffer.from('PK\u0003\u0004') }));
  await page.route('**/modelos/tuna-roca-roll-poster.webp', (r) => r.fulfill({ status: 200, contentType: 'image/webp', body: POSTER }));
  return { ctx, page, errores, pedidas, estado };
}

const delVisor = (u) => /\/_astro\/(model-viewer|visor-ar)[.-]/.test(u);
const hojaCerrada = (page) => page.waitForFunction(() => !document.querySelector('#hoja').open && !document.querySelector('#morfo:not([hidden]), .vuelo'), null, { timeout: 6000 });
async function abrirFicha(page, id) {
  await page.locator(`[data-abrir="${id}"]`).scrollIntoViewIfNeeded();
  await page.locator(`[data-abrir="${id}"]`).click();
  // Una vez de cada varias el primer toque cae mientras la tarjeta aún se anima al entrar: se repite una vez.
  if (!(await page.waitForSelector('#hoja[open]', { timeout: 6000 }).catch(() => null))) {
    await page.locator(`[data-abrir="${id}"]`).click();
    await page.waitForSelector('#hoja[open]');
  }
  await page.waitForFunction(() => document.querySelector('#hoja').classList.contains('panel-listo'), null, { timeout: 5000 });
  await page.waitForTimeout(700);
}
const listo = (page) => page.waitForFunction(() => document.querySelector('#visor-ar')?.dataset.mv === 'listo', null, { timeout: 30000 });
const atrib = (page) => page.evaluate(() => {
  const mv = document.querySelector('#visor-ar model-viewer');
  return mv ? Object.fromEntries([...mv.attributes].map((a) => [a.name, a.value])) : null;
});
const focoEnVisor = (page) => page.evaluate(() => !!document.activeElement?.closest('#visor-ar'));
const captura = async (page, nombre) => { if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` }); };

/* ── 1 · Teléfono Android (Scene Viewer / WebXR), español ── */
{
  console.log('\nteléfono Android 390×844 (es)');
  const { ctx, page, errores, pedidas } = await contexto();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const tarjeta = page.locator('article.producto:has([data-abrir="tuna-roca-roll"])');
  ok(await tarjeta.locator('.chip-3d').count() === 1, 'la tarjeta del Tuna Roca Roll lleva el distintivo 3D');
  ok(await page.locator('.chip-3d').count() === 1, 'solo una tarjeta tiene distintivo 3D');
  await abrirFicha(page, 'tuna-roca-roll');
  const btn = page.locator('#hoja-ar');
  ok(await btn.isVisible(), 'la ficha muestra «Ver en tu mesa»');
  ok((await btn.textContent())?.includes('Ver en tu mesa'), 'texto en español');
  const caja = await btn.boundingBox();
  ok(caja && caja.height >= 44 && caja.width >= 44, `objetivo táctil ≥ 44 px (${caja && Math.round(caja.height)} px)`);
  const agregar = await page.locator('#hoja-agregar').boundingBox();
  ok(agregar && caja && (caja.y + caja.height <= agregar.y || caja.y >= agregar.y + agregar.height), 'no tapa la barra de «Agregar»');
  ok(await page.locator('#hoja-agregar').isVisible(), 'la barra de «Agregar» sigue visible');
  ok(!pedidas.some(delVisor), 'antes de tocar: no se descargó ni el visor ni <model-viewer>');
  ok(await page.evaluate(() => !document.getElementById('visor-ar') && !document.getElementById('tpl-visor-ar')), 'antes de tocar: el marcado del visor no está en la página (llega con su paquete)');
  ok(await page.evaluate(() => !customElements.get('model-viewer')), 'antes de tocar: <model-viewer> no está definido');
  await captura(page, 'ar-ficha-telefono');

  await btn.click();
  await page.waitForSelector('#visor-ar[open]');
  ok(pedidas.some((u) => /\/_astro\/visor-ar[.-]/.test(u)) && pedidas.some((u) => /\/_astro\/model-viewer[.-]/.test(u)), 'al tocar: se descargan el visor y <model-viewer> (paquetes aparte)');
  ok(await focoEnVisor(page), 'el foco queda dentro del visor');
  ok(await page.locator('#visor-ar').getAttribute('aria-modal') === 'true', 'aria-modal="true"');
  ok((await page.locator('#var-titulo').textContent())?.includes('Ver en tu mesa'), 'título del diálogo: «Ver en tu mesa»');
  ok(await page.evaluate(() => !!document.querySelector('#visor-ar:modal') && document.querySelector('#hoja').open), 'el visor es modal sobre la ficha');
  await listo(page);
  const a = await atrib(page);
  ok(!!a, 'hay un <model-viewer> en el visor');
  ok(a?.src === `${new URL(BASE).origin}/modelos/tuna-roca-roll.glb`, `src absoluto al GLB (${a?.src})`);
  ok(a?.['ios-src']?.endsWith('/modelos/tuna-roca-roll.usdz'), 'ios-src al USDZ');
  ok(a && 'ar' in a && a['ar-modes'] === 'webxr scene-viewer quick-look', 'ar y ar-modes="webxr scene-viewer quick-look"');
  ok(a?.['ar-scale'] === 'fixed' && a?.['ar-placement'] === 'floor', 'ar-scale="fixed" y ar-placement="floor" (tamaño real, superficie horizontal)');
  ok(a && 'camera-controls' in a && a['touch-action'] === 'pan-y', 'camera-controls y touch-action="pan-y"');
  ok(a && Number(a['shadow-intensity']) > 0 && a['environment-image'] === 'neutral', 'sombra y entorno neutro');
  ok(a && 'auto-rotate' in a, 'gira solo (sin movimiento reducido)');
  ok(await page.locator('#visor-ar').getAttribute('data-modo') === 'ar', 'Android: se ofrece ponerlo en la mesa');
  const poner = page.locator('#visor-ar [data-poner]');
  ok(await poner.isVisible() && await poner.isEnabled(), 'botón «Ponerlo en mi mesa» visible y activo');
  ok((await page.locator('.var-pasos li').count()) === 3 && await page.locator('.var-pasos').isVisible(), 'tres pasos antes de abrir la cámara');
  ok((await page.locator('#visor-ar [data-aviso]').textContent())?.includes('Medida y emplatado aproximados.'), 'aviso: modelo de un video real, tamaño aproximado y emplatado que puede variar');
  ok((await page.locator('#visor-ar [data-aviso]').textContent())?.includes('el corte es ilustrativo, según la carta.'), 'aviso: el corte de las puntas es ilustrativo');
  ok(await page.evaluate(() => document.querySelector('#visor-ar [data-carga]').getAttribute('aria-hidden') === 'true'), 'con el modelo listo, la barra de carga sale del árbol accesible');
  ok(!/progressbar/.test(await page.locator('#visor-ar').ariaSnapshot()), 'el árbol accesible no anuncia «Cargando» con el modelo listo');
  // Textos de model-viewer en español (sin el «Use mouse, touch…» ni «Live announcements» en inglés).
  const sombra = await page.evaluate(() => { const r = document.querySelector('#visor-ar model-viewer').shadowRoot; return { img: r.querySelector('[role="img"]')?.getAttribute('aria-label'), region: r.querySelector('[role="region"]')?.getAttribute('aria-label') }; });
  ok(sombra.img === 'Tuna Roca Roll en 3D, a su tamaño real aproximado. Arrastra o usa las flechas del teclado para girarlo.', `nombre accesible del modelo en español (${sombra.img})`);
  ok(sombra.region === 'Avisos del visor 3D', `región de avisos en español (${sombra.region})`);
  ok(!/Use mouse|Live announcements|View from stage/.test(await page.locator('#visor-ar').ariaSnapshot()), 'árbol accesible del visor sin textos en inglés');
  ok((await page.locator('.var-pasos li').nth(2).textContent())?.includes('arrástralo con un dedo'), 'paso 3: se coloca solo y se arrastra (no «toca para colocarlo»)');
  ok((await page.locator('.var-pasos li').nth(2).textContent())?.includes('a su tamaño aproximado'), 'paso 3: tamaño aproximado (no «a tamaño real»)');
  const chicos = await page.evaluate(() => ['.var-aviso', '.var-medida-chip', '.var-pasos li', '.var-estado', '.var-pista'].filter((q) => parseFloat(getComputedStyle(document.querySelector(q)).fontSize) < 16));
  ok(chicos.length === 0, `textos del visor ≥ 16 px${chicos.length ? ` (menores: ${chicos.join(', ')})` : ''}`);
  ok((await page.locator('#visor-ar [data-medida]').textContent())?.includes('≈ 34 × 16 cm'), 'medida ≈ 34 × 16 cm');
  ok(await page.evaluate(() => { const b = document.querySelector('[data-poner]').getBoundingClientRect(); return b.bottom <= innerHeight && b.height >= 44; }), 'el botón principal cabe en pantalla');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin scroll horizontal');
  await captura(page, 'ar-visor-telefono');
  // activateAR() se llama en el mismo toque (en la prueba se sustituye: no hay Scene Viewer).
  await page.evaluate(() => { const mv = document.querySelector('#visor-ar model-viewer'); mv.activateAR = () => { window.__ar = (window.__ar ?? 0) + 1; return Promise.resolve(); }; });
  await poner.click();
  ok(await page.evaluate(() => window.__ar) === 1, '«Ponerlo en mi mesa» llama a activateAR()');
  await page.evaluate(() => document.querySelector('#visor-ar model-viewer').dispatchEvent(new CustomEvent('ar-status', { detail: { status: 'session-started' } })));
  ok((await page.locator('#visor-ar [data-estado-ar]').textContent())?.includes('apunta a tu mesa'), 'ar-status session-started → «Cámara abierta»');
  await page.evaluate(() => document.querySelector('#visor-ar model-viewer').dispatchEvent(new CustomEvent('ar-status', { detail: { status: 'failed' } })));
  ok((await page.locator('#visor-ar [data-estado-ar]').textContent())?.includes('No se pudo abrir la cámara'), 'ar-status failed → mensaje');
  ok(await page.locator('#visor-ar').getAttribute('data-modo') === 'solo-3d' && await poner.isHidden(), 'tras fallar, queda la vista 3D');
  ok(await page.locator('#visor-ar .var-nota-bloque').isHidden(), 'tras fallar la cámara no se pide «abrir en Safari o Chrome» (ya está en uno que admite AR)');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#visor-ar').open, null, { timeout: 4000 });
  ok(await page.evaluate(() => document.activeElement?.id) === 'hoja-ar', 'al cerrar, el foco vuelve a «Ver en tu mesa»');
  ok(await page.evaluate(() => document.querySelector('#hoja').open), 'la ficha sigue abierta');
  ok(await page.locator('#visor-ar model-viewer').count() === 0, 'al cerrar se libera <model-viewer>');
  // Volver a abrir y cerrar con el botón.
  await btn.click();
  await page.waitForSelector('#visor-ar[open]');
  await listo(page);
  ok(await page.locator('#visor-ar').getAttribute('data-modo') === 'ar', 'al volver a abrir se ofrece de nuevo la cámara');
  await page.locator('#visor-ar [data-cerrar-ar]').click();
  await page.waitForFunction(() => !document.querySelector('#visor-ar').open, null, { timeout: 4000 });
  ok(await page.evaluate(() => document.activeElement?.id) === 'hoja-ar', 'cerrar con × también devuelve el foco');
  await page.keyboard.press('Escape');
  await hojaCerrada(page);
  // Otro platillo, sin modelo: sin botón.
  await abrirFicha(page, 'avocado-roll');
  ok(await page.locator('#hoja-ar').isHidden(), 'un platillo sin modelo no muestra «Ver en tu mesa»');
  ok(!pedidas.some((u) => /\/modelos\/qr\//.test(u)), 'en el teléfono no se pide ningún QR');
  await page.keyboard.press('Escape');
  await hojaCerrada(page);
  ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
  await ctx.close();
}

/* ── 2 · iPhone sin AR Quick Look (Chromium no tiene rel="ar"), inglés, movimiento reducido ── */
{
  console.log('\niPhone sin AR 390×844 (en, movimiento reducido)');
  const { ctx, page, errores } = await contexto({ userAgent: UA_IPHONE, locale: 'en-US', reducedMotion: 'reduce' });
  await page.goto(`${BASE}/en/`, { waitUntil: 'networkidle' });
  await abrirFicha(page, 'tuna-roca-roll');
  ok((await page.locator('#hoja-ar').textContent())?.includes('See it on your table'), 'botón en inglés');
  await page.locator('#hoja-ar').click();
  await page.waitForSelector('#visor-ar[open]');
  await listo(page);
  ok((await page.locator('#var-titulo').textContent())?.includes('See it on your table'), 'título en inglés');
  ok(await page.locator('#visor-ar').getAttribute('data-modo') === 'solo-3d', 'teléfono sin AR → vista 3D');
  ok((await page.locator('.var-nota').textContent())?.includes("This browser can't place it on your table"), 'habla del navegador, no del teléfono');
  ok((await page.locator('.var-nota').textContent())?.includes('Safari (iPhone) or Chrome (Android)'), 'dice dónde abrirlo para verlo en la mesa');
  const copiar = page.locator('#visor-ar [data-copiar-ar]');
  const cajaC = await copiar.boundingBox();
  ok(await copiar.isVisible() && cajaC && cajaC.height >= 44, `botón «Copy link» visible y ≥ 44 px (${cajaC && Math.round(cajaC.height)} px)`);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  await copiar.click();
  await page.waitForFunction(() => document.querySelector('#visor-ar [data-estado-ar]')?.textContent?.includes('Link copied'), null, { timeout: 3000 }).catch(() => undefined);
  ok((await page.locator('#visor-ar [data-estado-ar]').textContent())?.includes('Link copied'), '«Copy link» confirma la copia');
  ok(await page.evaluate(() => navigator.clipboard.readText()).catch(() => '') === `${new URL(BASE).origin}/en/?ar=tuna-roca-roll`, 'el enlace copiado abre el visor en inglés');
  ok(await page.evaluate(() => { const r = document.querySelector('#visor-ar model-viewer').shadowRoot; return r.querySelector('[role="img"]')?.getAttribute('aria-label')?.endsWith('Drag or use the arrow keys to turn it.') && r.querySelector('[role="region"]')?.getAttribute('aria-label') === '3D viewer announcements'; }), 'textos de model-viewer propios en inglés');
  ok(await page.locator('#visor-ar [data-poner]').isHidden(), 'sin botón de cámara');
  ok((await page.locator('#visor-ar [data-aviso]').textContent())?.includes('Size and plating are approximate.'), 'aviso en inglés');
  ok((await page.locator('#visor-ar [data-aviso]').textContent())?.includes('the cut is illustrative, based on the menu.'), 'aviso en inglés: corte ilustrativo');
  ok((await page.locator('.var-pasos li').nth(2).textContent())?.includes('at about its real size'), 'paso 3 en inglés: tamaño aproximado');
  ok((await page.locator('#visor-ar [data-medida]').textContent())?.includes('in)'), 'medida con pulgadas en inglés');
  const a = await atrib(page);
  ok(a && !('auto-rotate' in a), 'movimiento reducido: no gira solo');
  ok(await focoEnVisor(page), 'el foco queda dentro del visor');
  await captura(page, 'ar-visor-iphone-en');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#visor-ar').open, null, { timeout: 4000 });
  ok(await page.evaluate(() => document.activeElement?.id) === 'hoja-ar', 'el foco vuelve al botón');
  ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
  await ctx.close();
}

/* ── 3 · Computadora: QR para abrirlo en el teléfono ── */
{
  console.log('\ncomputadora 1440×900 (es)');
  const { ctx, page, errores } = await contexto({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, userAgent: undefined });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await abrirFicha(page, 'tuna-roca-roll');
  ok(await page.locator('#hoja').getAttribute('data-forma') === 'ventana', 'ficha como ventana');
  ok(await page.locator('#hoja-ar').isVisible(), 'la ventana muestra «Ver en tu mesa»');
  await captura(page, 'ar-ficha-computadora');
  await page.locator('#hoja-ar').click();
  await page.waitForSelector('#visor-ar[open]');
  await listo(page);
  ok(await page.locator('#visor-ar').getAttribute('data-modo') === 'ver-en-telefono', 'computadora → ruta del QR');
  const qr = page.locator('.var-qr[data-qr="tuna-roca-roll"]');
  await page.waitForFunction(() => { const i = document.querySelector('.var-qr[data-qr="tuna-roca-roll"] img[lang="es"]'); return i?.complete && i.naturalWidth > 0; }, null, { timeout: 8000 }).catch(() => undefined);
  ok(await page.evaluate(() => !document.querySelector('.var-qr img[lang="en"]').currentSrc), 'no se pide el QR del otro idioma');
  ok(await qr.isVisible() && await qr.locator('img[lang="es"]').evaluate((i) => i.complete && i.naturalWidth > 0 && i.currentSrc.endsWith('/modelos/qr/tuna-roca-roll-es.svg')), 'muestra el QR (archivo estático del idioma)');
  ok((await page.locator('.var-qr-txt').textContent())?.includes('escanea este código'), 'explica qué hacer con el QR');
  ok(await page.locator('#visor-ar [data-poner]').isHidden(), 'sin botón de cámara en computadora');
  ok(await page.locator('.var-pasos').isVisible(), 'muestra los pasos para el teléfono');
  ok(await page.evaluate(() => document.querySelector('#visor-ar model-viewer')?.canActivateAR === false), '<model-viewer> confirma: sin AR en computadora');
  ok(await focoEnVisor(page), 'el foco queda dentro del visor');
  const enlace = await page.evaluate(() => document.querySelector('.var-qr[data-qr="tuna-roca-roll"] img[lang="es"]')?.alt);
  ok(enlace?.includes('Tuna Roca Roll'), 'el QR tiene nombre accesible');
  await captura(page, 'ar-visor-computadora');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#visor-ar').open, null, { timeout: 4000 });
  ok(await page.evaluate(() => document.activeElement?.id) === 'hoja-ar', 'el foco vuelve al botón');
  ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
  await ctx.close();
}

/* ── 4 · Enlace del QR (?ar=…) y modelo no disponible con reintento ── */
{
  console.log('\nenlace ?ar= y error de carga');
  const { ctx, page, errores, estado } = await contexto({}, { glb: 'falla' });
  await page.goto(`${BASE}/?ar=tuna-roca-roll`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#visor-ar[open]', { timeout: 8000 });
  ok(!new URL(page.url()).searchParams.has('ar'), 'la dirección queda sin ?ar');
  ok(await page.evaluate(() => document.querySelector('#hoja').open), 'abre la ficha debajo del visor');
  await page.waitForFunction(() => document.querySelector('#visor-ar')?.dataset.mv === 'error', null, { timeout: 20000 });
  ok(await page.locator('#visor-ar [data-error]').isVisible(), 'modelo no disponible: mensaje visible');
  ok((await page.locator('#visor-ar [data-error-txt]').textContent())?.includes('no está disponible'), 'dice qué pasó');
  ok(await page.locator('#visor-ar [data-poner]').isDisabled(), 'sin modelo, el botón de cámara no se activa');
  ok(await page.locator('#visor-ar [data-poner]').isHidden() && await page.locator('#visor-ar .var-pasos-bloque').isHidden(), 'con error solo queda «Reintentar» (sin pasos ni botón que parezca activo)');
  estado.glb = 'bien';
  await page.locator('#visor-ar [data-reintentar]').click();
  await listo(page);
  ok(await page.locator('#visor-ar [data-error]').isHidden(), 'reintentar: el modelo carga');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#visor-ar').open, null, { timeout: 4000 });
  ok(await page.evaluate(() => document.querySelector('#hoja').open), 'la ficha sigue funcionando');
  // Sin conexión antes de tener el visor: aviso y la ficha sigue igual (sin recargar).
  await page.keyboard.press('Escape');
  await hojaCerrada(page);
  const otra = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA_ANDROID, locale: 'es-MX', serviceWorkers: 'block' });
  await otra.addInitScript(() => { try { sessionStorage.setItem('makizen-guia-off', '1'); } catch { /* nada */ } });
  const p2 = await otra.newPage();
  const err2 = [];
  p2.on('pageerror', (e) => err2.push(e.message));
  await p2.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await abrirFicha(p2, 'tuna-roca-roll');
  await otra.setOffline(true);
  await p2.locator('#hoja-ar').click();
  await p2.waitForTimeout(800);
  ok(await p2.evaluate(() => document.querySelector('#hoja').open && !document.querySelector('#visor-ar')?.open), 'sin conexión: la ficha sigue abierta, sin recargar');
  ok((await p2.locator('#aviso-flotante').textContent())?.includes('Sin conexión'), 'sin conexión: aviso visible');
  ok(err2.length === 0, `sin errores de página${err2.length ? ': ' + err2.join(' | ') : ''}`);
  await otra.close();
  // El 404 del GLB de prueba sale en consola como recurso fallido: es lo esperado aquí.
  const otros = errores.filter((e) => !/404|Failed to load resource/.test(e));
  ok(otros.length === 0, `sin otros errores de consola${otros.length ? ': ' + otros.join(' | ') : ''}`);
  await ctx.close();
}


  /* ── 5 · Teléfono bajo (360×640): el panel se desplaza y el botón principal se alcanza ── */
  {
    console.log('\nteléfono bajo 360×640 (es)');
    const { ctx, page, errores } = await contexto({ viewport: { width: 360, height: 640 } });
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await abrirFicha(page, 'tuna-roca-roll');
    await page.locator('#hoja-ar').click();
    await page.waitForSelector('#visor-ar[open]');
    await listo(page);
    const poner = page.locator('#visor-ar [data-poner]');
    await poner.scrollIntoViewIfNeeded();
    ok(await page.evaluate(() => { const b = document.querySelector('#visor-ar [data-poner]').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), 'el botón «Ponerlo en mi mesa» se alcanza desplazando el panel');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin scroll horizontal');
    await captura(page, 'ar-visor-telefono-bajo');
    ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
