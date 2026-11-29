// Revisa la salida del build antes de publicar.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

const fallas = [];
const debe = (cond, msg) => { if (!cond) fallas.push(msg); };
for (const f of ['index.html', 'en/index.html', 'offline/index.html', '404.html', 'sw.js', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml', '_headers', 'og/makizen.jpg'])
  debe(existsSync(`dist/${f}`), `falta dist/${f}`);
const html = readFileSync('dist/index.html', 'utf8');
const en = readFileSync('dist/en/index.html', 'utf8');
const indexar = process.env.PUBLIC_INDEXAR === 'true';
debe(indexar || html.includes('noindex'), 'la página debe llevar noindex mientras sea demo');
debe(html.includes('application/ld+json'), 'falta el JSON-LD');
debe(en.includes('lang="en"'), '/en/ debe declarar lang="en"');
debe(!/<\/script>\s*<\/script>/.test(html), 'JSON embebido mal escapado');
const sw = readFileSync('dist/sw.js', 'utf8');
debe(sw.includes('offline/index.html'), 'el service worker debe precachear la página sin conexión');
debe(!sw.includes('url:"index.html"'), 'el HTML no debe ir en el precache (se quedaría pegado)');
// Modo presentación (?demo=1): su paquete se descarga aparte, nunca en el precache ni en el HTML.
const demo = existsSync('dist/_astro') ? readdirSync('dist/_astro').filter((f) => f.startsWith('presentacion')) : [];
debe(demo.some((f) => f.endsWith('.js')), 'falta el paquete aparte del modo presentación (import dinámico)');
debe(demo.every((f) => !sw.includes(f)), 'el modo presentación no debe ir en el precache del service worker');
debe(demo.every((f) => !html.includes(f) && !en.includes(f)), 'el modo presentación no debe cargarse desde el HTML');
// Guía del comensal: su código llega aparte tras la intro (import dinámico), fuera del precache.
const guia = existsSync('dist/_astro') ? readdirSync('dist/_astro').filter((f) => f.startsWith('guia') && f.endsWith('.js')) : [];
debe(guia.length > 0, 'falta el paquete aparte de la guía del comensal (import dinámico)');
debe(guia.every((f) => !sw.includes(f) && !html.includes(f) && !en.includes(f)), 'la guía del comensal no debe ir en el precache ni cargarse desde el HTML');
// Sus estilos viajan dentro de ese paquete (?inline): ni una hoja enlazada que bloquee el render en el
// HTML inicial ni reglas suyas metidas en otra hoja del sitio (tampoco las del modo presentación).
const PROPIO = /\.gp-enso|\.cp-panel|\.gc-mini|\.pz-escena|\.pz-final-panel|\.var-panel|\.var-escena/;
for (const [ruta, h] of [['/', html], ['/en/', en]]) {
  debe(!PROPIO.test(h), `${ruta}: el HTML trae estilos de la guía o de la presentación en línea`);
  const hojas = [...h.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).filter((l) => /rel=["']?stylesheet/.test(l)).map((l) => l.match(/href=["']?\/?([^"' >]+)/)?.[1] ?? '');
  for (const f of hojas) {
    debe(!/(^|\/)_astro\/(guia|presentacion)/.test(f), `${ruta}: enlaza ${f}, la hoja de la guía o de la presentación (debe ir aparte)`);
    const css = existsSync(`dist/${f}`) ? readFileSync(`dist/${f}`, 'utf8') : '';
    debe(!PROPIO.test(css), `${ruta}: la hoja ${f} trae estilos de la guía o de la presentación (deben llegar con su paquete)`);
  }
}
// «Ver en tu mesa»: el visor y <model-viewer> (three.js) llegan aparte, solo al tocar el botón.
const astro = existsSync('dist/_astro') ? readdirSync('dist/_astro') : [];
const visor = astro.filter((f) => /^(visor-ar|model-viewer)[.-].*\.js$/.test(f));
debe(visor.some((f) => f.startsWith('model-viewer')) && visor.some((f) => f.startsWith('visor-ar')), 'faltan los paquetes aparte del visor 3D (visor-ar y model-viewer)');
debe(visor.every((f) => !sw.includes(f) && !html.includes(f) && !en.includes(f)), 'el visor 3D no debe ir en el precache ni cargarse desde el HTML');
const principal = astro.filter((f) => f.endsWith('.js') && !visor.includes(f)).some((f) => /customElements\.define\(["']model-viewer/.test(readFileSync(`dist/_astro/${f}`, 'utf8')));
debe(!principal, '<model-viewer> quedó dentro de otro paquete (debe ir solo en el suyo)');
// El marcado del diálogo del visor llega con su paquete: no pesa en cada carga del menú.
for (const [ruta, h] of [['/', html], ['/en/', en]]) debe(!/tpl-visor-ar|id=["']?visor-ar\b|Ponerlo en mi mesa/.test(h), `${ruta}: el HTML trae el marcado del visor 3D (debe llegar con el paquete visor-ar)`);
// Modelos que pide menu.json: GLB válido (cabecera «glTF»), USDZ (zip «PK») y póster. Si aún no
// están (los genera otro paso), se avisa sin fallar: el visor muestra «no disponible» y la ficha sigue.
const menu = JSON.parse(readFileSync('src/data/menu.json', 'utf8'));
const faltan = [];
for (const p of menu.categorias.flatMap((c) => c.platillos).filter((x) => x.ar)) {
  for (const [tipo, magia] of [['glb', 'glTF'], ['usdz', 'PK'], ['poster', null]]) {
    const ruta = `dist${p.ar[tipo]}`;
    if (!existsSync(ruta)) { faltan.push(ruta); continue; }
    if (magia) debe(readFileSync(ruta).subarray(0, magia.length).toString('latin1') === magia, `${ruta} no parece un ${tipo.toUpperCase()} válido`);
    if (tipo === 'glb' && magia) {
      // El mismo GLB sirve al visor de la página, a WebXR y a Scene Viewer (Android, cerrado). La documentación oficial
      // de Scene Viewer no se ha podido consultar desde el entorno de trabajo, así que la regla es la más estricta:
      // glTF 2.0 núcleo SIN extensiones (nada de Draco, meshopt, KHR_mesh_quantization, Basis ni WebP; model-viewer 4.4
      // además no trae activo meshopt y bajaría Draco/Basis de gstatic.com), atributos de vértice en float (sin UV en
      // enteros normalizados) y texturas en JPEG baseline o PNG de 8 bits sin paleta: la misma forma que el GLB original.
      const b = readFileSync(ruta);
      const jl = b.readUInt32LE(12);
      const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
      const ext = [...new Set([...(json.extensionsUsed ?? []), ...(json.extensionsRequired ?? [])])];
      debe(!ext.length, `${ruta} usa ${ext.join(', ')}: debe ir en glTF 2.0 núcleo sin extensiones (JPEG/PNG, sin compresión de mallas)`);
      const acc = json.accessors ?? [];
      for (const m of json.meshes ?? []) for (const pr of m.primitives ?? []) {
        for (const [sem, i] of Object.entries(pr.attributes ?? {})) {
          if (/^(JOINTS|WEIGHTS)_/.test(sem)) continue;
          debe(acc[i]?.componentType === 5126, `${ruta}: ${sem} no va en float (UV o normales en enteros: forma poco habitual que Scene Viewer no documenta)`);
        }
        if (pr.indices !== undefined) debe([5121, 5123, 5125].includes(acc[pr.indices]?.componentType), `${ruta}: índices con un tipo no válido`);
      }
      const bin = b.subarray(20 + jl + 8);
      const formato = (im) => {
        if (im.bufferView === undefined) return `externa (${im.uri})`;
        const bv = json.bufferViews[im.bufferView], d = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
        if (d[0] === 0xff && d[1] === 0xd8) {   // JPEG: el primer SOF dice si es baseline (C0/C1) o progresivo (C2)
          for (let i = 2; i + 4 <= d.length && d[i] === 0xff;) { const mk = d[i + 1]; if (mk === 0xc0 || mk === 0xc1) return 'ok'; if (mk >= 0xc2 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) return 'JPEG no baseline (progresivo)'; i += 2 + d.readUInt16BE(i + 2); }
          return 'JPEG sin SOF';
        }
        if (d.subarray(1, 4).toString('latin1') === 'PNG') return d[24] === 8 && [0, 2, 4, 6].includes(d[25]) ? 'ok' : `PNG de ${d[24]} bits, tipo ${d[25]}`;
        return im.mimeType ?? 'desconocido';
      };
      for (const [k, im] of (json.images ?? []).entries()) { const f = formato(im); debe(f === 'ok', `${ruta}: textura ${im.name ?? k} en ${f}; debe ser JPEG baseline o PNG de 8 bits sin paleta`); }
      // Mapa de normales en JPEG: sin submuestreo de color (4:4:4). En una textura de normales R y G guardan la dirección;
      // con 4:2:0 se guardan a media resolución y se pierde el relieve fino (granos del arroz en los primeros planos).
      const muestreo = (d) => { for (let i = 2; i + 4 <= d.length && d[i] === 0xff;) { const mk = d[i + 1]; if (mk === 0xc0 || mk === 0xc1) { const nc = d[i + 9], f = []; for (let c = 0; c < nc; c++) f.push(d[i + 11 + 3 * c]); return f; } i += 2 + d.readUInt16BE(i + 2); } return null; };
      const normales = new Set((json.materials ?? []).map((m) => m.normalTexture?.index).filter((i) => i !== undefined).map((i) => json.textures?.[i]?.source));
      for (const k of normales) {
        const im = json.images?.[k]; if (!im || im.bufferView === undefined) continue;
        const bv = json.bufferViews[im.bufferView], d = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
        if (d[0] !== 0xff || d[1] !== 0xd8) continue;
        const f = muestreo(d);
        debe(f && f.every((x) => x === f[0]), `${ruta}: el mapa de normales ${im.name ?? k} es JPEG con submuestreo de color (debe ir en 4:4:4 para no perder relieve)`);
      }
      // Escena por defecto explícita: sin «scene», glTF permite que un visor (Scene Viewer es cerrado) no dibuje nada.
      debe(Number.isInteger(json.scene) && json.scene >= 0 && json.scene < (json.scenes?.length ?? 0), `${ruta} no declara la escena por defecto («scene»)`);
      // Lo descarga el visor de la página al abrirse (datos móviles): máximo 4.2 MB (Tuna Roca Roll: 4.12 MB; el mapa
      // de normales va tal cual el original, porque recomprimirlo borraba el relieve del arroz en los primeros planos).
      debe(b.length <= 4_200_000, `${ruta} pesa ${(b.length / 1e6).toFixed(2)} MB (máximo 4.2 MB para el visor en datos móviles)`);
    }
    if (tipo === 'usdz') debe(statSync(ruta).size < 8 * 1024 * 1024, `${ruta} pesa demasiado para AR Quick Look en datos móviles (máximo 8 MB)`);
  }
  // QR de computadora → teléfono: los genera src/pages/modelos/qr/[archivo].ts al compilar. Si ese archivo no está
  // en git (pasó: un «qr/» en .gitignore lo ocultaba), en Cloudflare el visor de computadora muestra un QR roto.
  for (const idioma of ['es', 'en']) {
    const qr = `dist/modelos/qr/${p.id}-${idioma}.svg`;
    debe(existsSync(qr) && readFileSync(qr, 'utf8').includes('<svg'), `falta ${qr} (QR de «Ver en tu mesa» en computadora)`);
  }
}
if (faltan.length) console.warn(`verificar-dist: aviso, faltan modelos 3D (el botón «Ver en tu mesa» mostrará «no disponible»):\n  ${faltan.join('\n  ')}`);
const cabeceras = readFileSync('dist/_headers', 'utf8');
debe(/xr-spatial-tracking=\(self\)/.test(cabeceras), '_headers: Permissions-Policy debe permitir xr-spatial-tracking=(self) para WebXR');
debe(/model\/gltf-binary/.test(cabeceras) && /model\/vnd\.usdz\+zip/.test(cabeceras), '_headers: faltan los Content-Type de .glb y .usdz');
const total = (re) => [...sw.matchAll(re)].map((m) => m[1]).filter((f) => existsSync(`dist/${f}`)).reduce((s, f) => s + statSync(`dist/${f}`).size, 0);
const shell = total(/url:"([^"]+)"/g);
debe(shell < 600 * 1024, `precache de ${Math.round(shell / 1024)} KB (máximo 600 KB)`);
if (fallas.length) { console.error('verificar-dist:\n- ' + fallas.join('\n- ')); process.exit(1); }
console.log(`verificar-dist: todo bien (precache ${Math.round(shell / 1024)} KB)`);
