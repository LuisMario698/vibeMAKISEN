import { describe, expect, it } from 'vitest';
import {
  arDeBusqueda, capacidadesDe, enlaceAR, estrategiaAR, estrategiaFinal, fallaDeCarga, medidasValidas, permiteAR, porcentaje,
  rutaModeloValida, sinParametroAR, textoMedidas, urlAbsolutaModelo, type Capacidades,
} from '../src/lib/ar';
import { menu, ModeloAR } from '../src/data/schema';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  iphoneGoogle: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/340.0 Mobile/15E148 Safari/604.1',
  ipadComoMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

describe('capacidades y estrategia', () => {
  const de = (o: Parameters<typeof capacidadesDe>[0]) => estrategiaAR(capacidadesDe(o));
  it('iPhone con Safari y rel="ar" → Quick Look', () => {
    expect(de({ ua: UA.iphone, relAr: true })).toBe('quick-look');
  });
  it('iPhone sin rel="ar" (WebView rara) → solo 3D', () => {
    expect(de({ ua: UA.iphone, relAr: false })).toBe('solo-3d');
  });
  it('Chrome en iPhone también abre Quick Look; la app de Google no', () => {
    expect(de({ ua: UA.iphoneChrome })).toBe('quick-look');
    expect(de({ ua: UA.iphoneGoogle, relAr: true })).toBe('solo-3d');
  });
  it('iPad que se presenta como Mac (pantalla táctil) cuenta como iOS', () => {
    expect(de({ ua: UA.ipadComoMac, plataforma: 'MacIntel', puntosTactiles: 5, relAr: true })).toBe('quick-look');
    expect(de({ ua: UA.ipadComoMac, plataforma: 'MacIntel', puntosTactiles: 0, relAr: false })).toBe('ver-en-telefono');
  });
  it('Android: WebXR si hay sesión inmersiva; si no, Scene Viewer', () => {
    expect(de({ ua: UA.android, webxr: true })).toBe('webxr');
    expect(de({ ua: UA.android, webxr: false })).toBe('scene-viewer');
  });
  it('Firefox en Android no abre Scene Viewer → solo 3D', () => {
    expect(de({ ua: UA.androidFirefox })).toBe('solo-3d');
  });
  it('computadora → QR para verlo en el teléfono', () => {
    expect(de({ ua: UA.mac })).toBe('ver-en-telefono');
    expect(de({ ua: UA.windows, punteroGrueso: false })).toBe('ver-en-telefono');
  });
  it('pantalla táctil sin AR (tableta Windows) → solo 3D', () => {
    expect(de({ ua: UA.windows, punteroGrueso: true })).toBe('solo-3d');
  });
  it('si <model-viewer> dice que no puede, se baja a 3D o a QR', () => {
    expect(estrategiaFinal('scene-viewer', false, true)).toBe('solo-3d');
    expect(estrategiaFinal('webxr', false, false)).toBe('ver-en-telefono');
    expect(estrategiaFinal('quick-look', true, true)).toBe('quick-look');
    expect(estrategiaFinal('ver-en-telefono', true, false)).toBe('ver-en-telefono');
  });
  it('permiteAR solo para los tres caminos con cámara', () => {
    const todas = ['quick-look', 'webxr', 'scene-viewer', 'ver-en-telefono', 'solo-3d'] as const;
    expect(todas.filter(permiteAR)).toEqual(['quick-look', 'webxr', 'scene-viewer']);
  });
  it('capacidades vacías no revientan', () => {
    const c: Capacidades = capacidadesDe({ ua: '' });
    expect(c).toEqual({ quickLook: false, webxr: false, android: false, sinSceneViewer: false, movil: false });
  });
});

describe('medidas', () => {
  it('texto en español con «≈» y enteros', () => {
    expect(textoMedidas({ anchoCm: 34, fondoCm: 16.2 })).toBe('≈ 34 × 16 cm');
    expect(textoMedidas({ anchoCm: 30.6, fondoCm: 14.4 }, 'es')).toBe('≈ 31 × 14 cm');
  });
  it('en inglés suma pulgadas', () => {
    expect(textoMedidas({ anchoCm: 34, fondoCm: 16.2 }, 'en')).toBe('≈ 34 × 16 cm (13.4 × 6.4 in)');
  });
  it('rango razonable', () => {
    expect(medidasValidas({ anchoCm: 34, fondoCm: 16.2, altoCm: 4.1 })).toBe(true);
    expect(medidasValidas({ anchoCm: 340, fondoCm: 16 })).toBe(false);
    expect(medidasValidas({ anchoCm: 34, fondoCm: 2 })).toBe(false);
    expect(medidasValidas({ anchoCm: 34, fondoCm: 16, altoCm: 0 })).toBe(false);
    expect(medidasValidas({ anchoCm: Number.NaN, fondoCm: 16 })).toBe(false);
  });
});

describe('rutas del modelo', () => {
  it('acepta rutas locales en /modelos/ con su extensión', () => {
    expect(rutaModeloValida('/modelos/tuna-roca-roll.glb', 'glb')).toBe(true);
    expect(rutaModeloValida('/modelos/tuna-roca-roll.usdz', 'usdz')).toBe(true);
    expect(rutaModeloValida('/modelos/tuna-roca-roll-poster.webp', 'poster')).toBe(true);
    expect(rutaModeloValida('/modelos/rollos/tuna.glb', 'glb')).toBe(true);
  });
  it('rechaza extensiones cruzadas, otras carpetas y trucos de ruta', () => {
    for (const r of ['/modelos/tuna.usdz', '/fotos/tuna.glb', 'modelos/tuna.glb', '/modelos/../sw.js.glb', '/modelos//tuna.glb',
      'https://otro.com/modelos/tuna.glb', '//otro.com/modelos/tuna.glb', '/modelos/Tuna.glb', '/modelos/tuna.glb?x=1', '/modelos/tuna.glb#a', 'javascript:alert(1)//.glb', `/modelos/${'a'.repeat(130)}.glb`])
      expect(rutaModeloValida(r, 'glb'), r).toBe(false);
    expect(rutaModeloValida('/modelos/tuna.glb', 'poster')).toBe(false);
  });
  it('URL absoluta para Scene Viewer: https (o localhost en pruebas)', () => {
    expect(urlAbsolutaModelo('/modelos/tuna-roca-roll.glb', 'https://vibemakisen.luismario698g.workers.dev/en/')).toBe('https://vibemakisen.luismario698g.workers.dev/modelos/tuna-roca-roll.glb');
    expect(urlAbsolutaModelo('/modelos/a.glb', 'http://localhost:4329/')).toBe('http://localhost:4329/modelos/a.glb');
    expect(urlAbsolutaModelo('/modelos/a.glb', 'http://192.168.0.5:4321/')).toBeNull();
    expect(urlAbsolutaModelo('/modelos/a.glb', 'no es url')).toBeNull();
  });
});

describe('enlace profundo ?ar=', () => {
  const ids = ['tuna-roca-roll'];
  it('lee el id solo si tiene modelo', () => {
    expect(arDeBusqueda('?ar=tuna-roca-roll', ids)).toBe('tuna-roca-roll');
    expect(arDeBusqueda('?src=qr-mesa-4&ar=tuna-roca-roll', ids)).toBe('tuna-roca-roll');
    expect(arDeBusqueda('?ar=avocado-roll', ids)).toBeNull();
    expect(arDeBusqueda('?ar=<script>', ids)).toBeNull();
    expect(arDeBusqueda('', ids)).toBeNull();
  });
  it('quita ?ar y conserva lo demás', () => {
    expect(sinParametroAR('https://x.dev/en/?ar=tuna-roca-roll&utm_source=qr#rollos')).toBe('/en/?utm_source=qr#rollos');
    expect(sinParametroAR('https://x.dev/?ar=tuna-roca-roll')).toBe('/');
  });
  it('enlace del QR por idioma', () => {
    expect(enlaceAR('https://x.dev', 'tuna-roca-roll', 'es')).toBe('https://x.dev/?ar=tuna-roca-roll');
    expect(enlaceAR('https://x.dev/', 'tuna-roca-roll', 'en')).toBe('https://x.dev/en/?ar=tuna-roca-roll');
  });
});

describe('carga', () => {
  it('porcentaje acotado y entero', () => {
    expect(porcentaje(0.456)).toBe(46);
    expect(porcentaje(-1)).toBe(0);
    expect(porcentaje(3)).toBe(100);
    expect(porcentaje('x')).toBe(0);
    expect(porcentaje(Number.NaN)).toBe(0);
  });
  it('falla: sin conexión o archivo no disponible', () => {
    expect(fallaDeCarga(false)).toBe('sin-conexion');
    expect(fallaDeCarga(true)).toBe('no-disponible');
  });
});

describe('datos del menú', () => {
  const conAR = menu.categorias.flatMap((c) => c.platillos).filter((p) => p.ar);
  it('solo el Tuna Roca Roll tiene modelo, con la escala acordada (≈ 34 × 16 cm, aproximada)', () => {
    expect(conAR.map((p) => p.id)).toEqual(['tuna-roca-roll']);
    const ar = conAR[0]!.ar!;
    expect(ar.glb).toBe('/modelos/tuna-roca-roll.glb');
    expect(ar.usdz).toBe('/modelos/tuna-roca-roll.usdz');
    expect(ar.poster).toBe('/modelos/tuna-roca-roll-poster.webp');
    expect(ar.medidas.anchoCm).toBeGreaterThanOrEqual(31);
    expect(ar.medidas.anchoCm).toBeLessThanOrEqual(38);
    expect(ar.aproximado).toBe(true);
  });
  it('el esquema rechaza rutas fuera de /modelos/', () => {
    const base = { glb: '/modelos/a.glb', usdz: '/modelos/a.usdz', poster: '/modelos/a.webp', medidas: { anchoCm: 30, fondoCm: 14 } };
    expect(ModeloAR.safeParse(base).success).toBe(true);
    expect(ModeloAR.parse(base).aproximado).toBe(true);
    expect(ModeloAR.safeParse({ ...base, glb: 'https://otro.com/a.glb' }).success).toBe(false);
    expect(ModeloAR.safeParse({ ...base, medidas: { anchoCm: 300, fondoCm: 14 } }).success).toBe(false);
  });
});
