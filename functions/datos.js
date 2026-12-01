// Copia rápida de los datos de la portada.
// Cloudflare guarda la última respuesta de Google y la entrega al instante;
// si tiene más de 60 segundos, la entrega igual y le pide a Google una nueva por detrás.
const API = 'https://script.google.com/macros/s/AKfycbyfpDkoORz9lj8aJAyV-rmFfet4IAk2QEbwzZaVRWUeb_yp_FXwHaGR_H4gt-N7Qh4LRg/exec';
const FRESCO = 60 * 1000;          // hasta acá, se usa sin preguntar
const MAXIMO = 15 * 60 * 1000;     // más viejo que esto, se espera a Google

async function pedirAGoogle() {
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ fn: 'getDatosPublicos', args: [''] }),
    redirect: 'follow'
  });
  const j = await r.json();
  if (!j || !j.ok) throw new Error('Google no respondió bien');
  return j;
}

function responder(j, origen) {
  // La hora del servidor se pone al momento, así la cuenta regresiva no se atrasa
  try { if (j.r && j.r.inscripcion) j.r.inscripcion.ahora = Date.now(); } catch (e) { }
  return new Response(JSON.stringify(j), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Origen': origen }
  });
}

export async function onRequestGet(ctx) {
  const cache = caches.default;
  const clave = new Request(new URL('/__datos_cache', ctx.request.url).toString());
  const guardado = await cache.match(clave);
  let datos = null, edad = Infinity;
  if (guardado) {
    try {
      const t = Number(guardado.headers.get('X-Guardado')) || 0;
      edad = Date.now() - t;
      datos = await guardado.json();
    } catch (e) { datos = null; }
  }
  const guardar = async () => {
    const j = await pedirAGoogle();
    await cache.put(clave, new Response(JSON.stringify(j), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400', 'X-Guardado': String(Date.now()) }
    }));
    return j;
  };
  if (datos && edad < FRESCO) return responder(datos, 'copia');
  if (datos && edad < MAXIMO) { ctx.waitUntil(guardar().catch(() => { })); return responder(datos, 'copia-renovando'); }
  try { return responder(await guardar(), 'google'); }
  catch (e) {
    if (datos) return responder(datos, 'copia-vieja');
    return new Response(JSON.stringify({ ok: false, error: 'Sin datos' }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}
