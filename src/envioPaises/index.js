// «Envío a otros países»: consulta a BTS (getShippingPrices) cuánto cuesta y cuánto tarda
// enviar a Alemania, Italia, Francia y Portugal (y España para comparar).
// Solo lectura: no crea pedidos ni cambia nada en Shopify ni en BTS.
import { get } from '../bts.js';
import { shell, esc, fmtDate } from '../views.js';

// Códigos postales de capital y, donde BTS podría cobrar distinto, de islas.
export const DESTINOS = [
  { cc: 'ES', zona: 'España (Madrid)', cp: '28001' },
  { cc: 'PT', zona: 'Portugal (Lisboa)', cp: '1100-148' },
  { cc: 'PT', zona: 'Portugal (Madeira)', cp: '9000-018' },
  { cc: 'FR', zona: 'Francia (París)', cp: '75001' },
  { cc: 'FR', zona: 'Francia (Córcega)', cp: '20000' },
  { cc: 'DE', zona: 'Alemania (Berlín)', cp: '10115' },
  { cc: 'IT', zona: 'Italia (Roma)', cp: '00184' },
  { cc: 'IT', zona: 'Italia (Sicilia)', cp: '90121' },
];

// Cestas de ejemplo (EAN de BTS con mucho stock).
export const CESTAS = [
  { nombre: '1 perfume 100 ml', items: [['8052464895403', 1]] },
  { nombre: '3 perfumes 100 ml', items: [['8052464895403', 3]] },
  { nombre: '1 estuche de minis', items: [['8411061139622', 1]] },
];

export const listaTarifas = (r) =>
  (Array.isArray(r) ? r : r?.shipping_prices || r?.data || []).map((t) => ({
    id: t.id,
    empresa: t.company_name || t.shipping_company || '',
    coste: Number(t.shipping_cost),
    gratisDesde: t.free_shipping != null && t.free_shipping !== '' ? Number(t.free_shipping) : null,
    dias: t.delivery_time ?? null,
  }));

export async function consultar(getFn = get) {
  const filas = [];
  for (const d of DESTINOS) {
    for (const c of CESTAS) {
      const params = [['address[country_code]', d.cc], ['address[postal_code]', d.cp]];
      c.items.forEach(([sku, q], i) => params.push([`products[${i}][sku]`, sku], [`products[${i}][quantity]`, String(q)]));
      let tarifas = [];
      let error = null;
      let raw = null;
      try {
        raw = await getFn('getShippingPrices', params);
        tarifas = listaTarifas(raw);
      } catch (e) {
        error = String(e.message || e).slice(0, 300);
      }
      filas.push({ ...d, cesta: c.nombre, tarifas, error, raw });
    }
  }
  return { fecha: new Date(), filas };
}

let ultimo = null;
let ocupado = false;

async function refrescar() {
  if (ocupado) return;
  ocupado = true;
  try {
    ultimo = await consultar();
    // Una línea por destino en los registros de Railway, para revisarlo sin abrir el panel.
    for (const f of ultimo.filas) console.log('ENVIO-PAISES ' + JSON.stringify({ cc: f.cc, zona: f.zona, cp: f.cp, cesta: f.cesta, error: f.error, raw: f.raw }));
  } catch (e) {
    console.error('Envío a otros países:', e.message);
  } finally {
    ocupado = false;
  }
}

const eur = (n) => (Number.isFinite(n) ? n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }) : '—');

export function pagina(datos = ultimo) {
  const body = !datos
    ? `<h1>Envío a otros países</h1><p>Consultando a BTS… recarga en un minuto.</p>`
    : `<h1>Envío a otros países</h1>
<p>Precios y plazos que BTS da para enviar a cada país (consulta del ${esc(fmtDate(datos.fecha))}). Solo consulta: no crea pedidos.</p>
<form method="post" action="/envio-paises" style="margin:16px 0"><button class="btn ghost">Volver a consultar</button></form>
<div class="tablecard"><div class="tablewrap"><table><thead><tr><th>Destino</th><th>CP</th><th>Cesta</th><th>Empresa</th><th>Coste</th><th>Gratis desde</th><th>Plazo</th></tr></thead><tbody>
${datos.filas
  .flatMap((f) =>
    f.error || !f.tarifas.length
      ? [`<tr><td>${esc(f.zona)}</td><td>${esc(f.cp)}</td><td>${esc(f.cesta)}</td><td colspan="4">${esc(f.error || 'BTS no ofrece envío')}</td></tr>`]
      : f.tarifas.map((t) => `<tr><td>${esc(f.zona)}</td><td>${esc(f.cp)}</td><td>${esc(f.cesta)}</td><td>${esc(t.empresa)}</td><td>${eur(t.coste)}</td><td>${t.gratisDesde ? eur(t.gratisDesde) : '—'}</td><td>${t.dias != null ? esc(String(t.dias)) + ' días' : '—'}</td></tr>`),
  )
  .join('\n')}
</tbody></table></div></div>`;
  return shell('Envío a otros países', 'envio', body);
}

export function mountEnvioPaises(app, auth) {
  app.get('/envio-paises', auth, (_req, res) => res.send(pagina()));
  app.post('/envio-paises', auth, async (_req, res) => {
    await refrescar();
    res.redirect('/envio-paises');
  });
  setTimeout(refrescar, 60_000); // una consulta al arrancar
}
