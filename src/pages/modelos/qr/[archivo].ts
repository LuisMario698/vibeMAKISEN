import type { APIRoute, GetStaticPaths } from 'astro';
import QRCode from 'qrcode';
import { menu } from '../../../data/schema';
import { enlaceAR } from '../../../lib/ar-enlace';

// QR de «Ver en tu mesa» (computadora → teléfono), uno por platillo con modelo y por idioma:
// /modelos/qr/<id>-es.svg y -en.svg. Se generan al compilar como archivos estáticos para no
// cargar el HTML inicial: el visor los pide (<img loading="lazy">) solo cuando se ven, en computadora.
export const getStaticPaths = (() => menu.categorias
  .flatMap((c) => c.platillos)
  .filter((p) => p.ar)
  .flatMap((p) => (['es', 'en'] as const).map((idioma) => ({ params: { archivo: `${p.id}-${idioma}.svg` }, props: { id: p.id, idioma } })))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props, site }) => {
  const { id, idioma } = props as { id: string; idioma: 'es' | 'en' };
  const sitio = site?.href ?? 'https://vibemakisen.luismario698g.workers.dev/';
  const svg = await QRCode.toString(enlaceAR(sitio, id, idioma), {
    type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#0a0a0a', light: '#f4f1ea' },
  });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
};
