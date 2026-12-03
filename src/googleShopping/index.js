// Google Shopping sin fotos provisionales. Google rechaza las fichas que tienen como foto un logo o un
// «sin imagen», y muchas fichas rechazadas bajan la confianza de la tienda en Merchant Center.
// Cada noche: los productos que solo tienen foto provisional (logo Nina, sin-foto*.png, no_image de BTS) se quitan
// del canal «Google & YouTube», y vuelven a ponerse en cuanto tienen una foto real (Fotos con IA, Icecat, BTS…).
// No toca la tienda online: siguen a la venta en ninabeauty.es. GOOGLE_SIN_FOTO=false lo apaga.
import cron from 'node-cron';
import { config } from '../config.js';
import { gql } from '../shopify.js';
import { needsPhoto } from '../fotosia/rules.js';

export const active = () => process.env.GOOGLE_SIN_FOTO !== 'false';
export const state = { at: null, running: false, checked: 0, removed: 0, added: 0, hidden: 0, note: 'Todavía no se ha revisado', errors: [] };

/** Qué hacer con un producto: 'quitar', 'poner' o null. Regla pura para poder probarla. */
export function decide(p, publishedOnGoogle) {
  const sinFoto = needsPhoto(p);
  if (sinFoto && publishedOnGoogle) return 'quitar';
  if (!sinFoto && !publishedOnGoogle) return 'poner';
  return null;
}

let googlePub = null;
export async function googlePublicationId() {
  if (googlePub) return googlePub;
  const d = await gql(`{ publications(first: 50) { nodes { id catalog { title } } } }`);
  const p = d.publications.nodes.find((n) => /google/i.test(n.catalog?.title || ''));
  if (!p) throw new Error('No encuentro el canal Google & YouTube');
  googlePub = p.id;
  return p.id;
}

const Q = `query($after: String, $pub: ID!) { products(first: 100, after: $after, query: "status:active") {
  pageInfo { hasNextPage endCursor }
  nodes { id title publishedOnPublication(publicationId: $pub)
    media(first: 10) { nodes { ... on MediaImage { image { url } } } } } } }`;

async function setPublished(id, pub, on) {
  const m = on ? 'publishablePublish' : 'publishableUnpublish';
  const d = await gql(`mutation($id: ID!, $input: [PublicationInput!]!) { ${m}(id: $id, input: $input) { userErrors { field message } } }`, { id, input: [{ publicationId: pub }] });
  const errs = d[m].userErrors;
  if (errs.length) throw new Error(`${m}: ${JSON.stringify(errs)}`);
}

export async function run({ dryRun = config.dryRun } = {}) {
  if (state.running) return state;
  Object.assign(state, { running: true, at: new Date(), checked: 0, removed: 0, added: 0, hidden: 0, errors: [], note: 'Revisando…' });
  try {
    if (!active()) { state.note = 'Apagado (GOOGLE_SIN_FOTO=false)'; return state; }
    const pub = await googlePublicationId();
    let after = null;
    do {
      const d = await gql(Q, { after, pub });
      for (const n of d.products.nodes) {
        state.checked++;
        const p = { media: n.media.nodes.map((m) => ({ url: m.image?.url || '' })) };
        const what = decide(p, n.publishedOnPublication);
        if (!what) { if (!n.publishedOnPublication) state.hidden++; continue; }
        try {
          if (!dryRun) await setPublished(n.id, pub, what === 'poner');
          if (what === 'poner') state.added++; else { state.removed++; state.hidden++; }
        } catch (e) {
          state.errors.push(`${n.title}: ${e.message}`);
        }
      }
      after = d.products.pageInfo.hasNextPage ? d.products.pageInfo.endCursor : null;
    } while (after);
    state.note = `${dryRun ? '(modo prueba) ' : ''}Quitados de Google: ${state.removed} · vueltos a Google: ${state.added} · fuera por falta de foto: ${state.hidden} de ${state.checked}`;
  } catch (e) {
    state.note = 'Error: ' + e.message;
    console.error('Google sin foto:', e.message);
  } finally {
    state.running = false;
  }
  return state;
}

export function mountGoogleShopping(app, auth) {
  cron.schedule(process.env.GOOGLE_SIN_FOTO_CRON || '50 4 * * *', () => run().catch((e) => console.error('Google sin foto:', e.message)), { timezone: config.timezone });
  app.get('/google-shopping', auth, (_req, res) => {
    const esc = (s) => String(s).replace(/[<>&]/g, '');
    res.send(`<!doctype html><meta charset="utf-8"><title>Google Shopping</title><body style="font-family:Montserrat,Arial,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#2B2B2B">
<h1 style="color:#C92F60">Google Shopping sin fotos provisionales</h1>
<p>Cada noche (04:50 hora de España) los productos que solo tienen el logo o «sin imagen» salen del canal Google &amp; YouTube, y vuelven en cuanto tienen foto real. En ninabeauty.es siguen a la venta.</p>
<p><b>Estado:</b> ${active() ? 'activo' : 'apagado'}${config.dryRun ? ' · modo prueba' : ''}<br><b>Última revisión:</b> ${state.at ? state.at.toLocaleString('es-ES', { timeZone: config.timezone }) : '—'}<br>${esc(state.note)}</p>
${state.errors.length ? `<p><b>Errores:</b><br>${state.errors.slice(0, 10).map(esc).join('<br>')}</p>` : ''}
<form method="post" action="/google-shopping"><button style="background:#C92F60;color:#fff;border:0;border-radius:999px;padding:12px 22px;font-weight:600">Revisar ahora</button></form></body>`);
  });
  app.post('/google-shopping', auth, (_req, res) => {
    run().catch((e) => console.error('Google sin foto:', e.message));
    setTimeout(() => res.redirect('/google-shopping'), 1500);
  });
}
