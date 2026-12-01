// Blog automático: cada hora mira Nina Blog y, a los artículos recién publicados que no la tengan,
// les pone la portada (Magnific, solo con texto) y el audio de «Escuchar artículo» (ElevenLabs).
import { config } from '../config.js';
import { shopInfo } from '../shopify.js';
import * as sh from '../audioBlog/shopify.js';
import * as store from '../audioBlog/store.js';
import * as el from '../audioBlog/elevenlabs.js';
import { state as audioState, generate as generateAudio } from '../audioBlog/worker.js';
import * as magnific from '../fotosia/magnific.js';
import { settings, pending, prune, coverPrompt, coverAlt } from './rules.js';

export const state = { running: false, last: null, note: '' };
const LOG = 'auto_log';

export async function readLog() {
  try { return JSON.parse((await store.get(LOG)) || '[]'); } catch { return []; }
}
const entry = (a, tipo, ok, nota) => ({ id: a.id, titulo: String(a.title || '').slice(0, 120), tipo, ok, nota: String(nota || '').slice(0, 300), fecha: new Date().toISOString() });

async function voice() {
  return {
    voiceId: (await store.get('voz')) || process.env.ELEVENLABS_VOICE_ID || '',
    voiceName: (await store.get('voz_nombre')) || '',
    model: (await store.get('modelo')) || el.defaultModel(),
  };
}

/** Un repaso. `force` lo lanza aunque BLOG_AUTO no esté en true (botón «Revisar ahora» del panel). */
export async function tick({ force = false } = {}) {
  const cfg = settings();
  if (!cfg.on && !force) return { skipped: 'apagado' };
  if (state.running || audioState.running) return { skipped: 'ocupado' };
  state.running = true;
  state.note = 'Mirando Nina Blog…';
  const made = [];
  let warn = '';
  try {
    const shop = await shopInfo();
    if (!/ikwg4h-mk/.test(shop.myshopifyDomain)) throw new Error(`La tienda conectada es ${shop.myshopifyDomain}, no Nina Beauty. No se hace nada.`);
    let log = prune(await readLog());
    const todo = pending(await sh.listArticles(), log, cfg);
    if (config.dryRun) {
      state.note = `Modo prueba: haría ${todo.cover.length} portada(s) y ${todo.audio.length} audio(s). No se gasta nada.`;
      return { dryRun: true, cover: todo.cover.length, audio: todo.audio.length };
    }

    for (const a of todo.cover) {
      state.note = `Portada de «${a.title}» con Magnific…`;
      try {
        const img = await magnific.generateFromText(coverPrompt(a, cfg.template), '16:9');
        await sh.setCover(a.id, img.url, coverAlt(a));
        log.push(entry(a, 'portada', true, img.model));
        made.push(`portada de «${a.title}»`);
      } catch (e) {
        console.error('Blog automático (portada):', e.message);
        log.push(entry(a, 'portada', false, e.message));
        if (e.fatal) break; // sin clave o sin créditos: no insistir con los demás
      }
      await store.set(LOG, JSON.stringify(log));
    }

    if (todo.audio.length) {
      const v = await voice();
      if (!el.elevenKey() || !v.voiceId) {
        warn = 'Hay artículos sin audio, pero falta elegir la voz en «Escuchar artículo» (o la clave de ElevenLabs).';
      } else {
        for (const a of todo.audio) {
          state.note = `Audio de «${a.title}» con ElevenLabs…`;
          try {
            await generateAudio(a.id, v);
            log.push(entry(a, 'audio', true, v.voiceName || v.voiceId));
            made.push(`audio de «${a.title}»`);
          } catch (e) {
            console.error('Blog automático (audio):', e.message);
            log.push(entry(a, 'audio', false, e.message));
            if (/créditos/i.test(e.message)) break; // no quedan créditos este mes
          }
          await store.set(LOG, JSON.stringify(log));
        }
      }
    }
    state.note = [made.length ? `Hecho: ${made.join(', ')}.` : '', warn].filter(Boolean).join(' ') || 'Nada pendiente.';
    return { made };
  } catch (e) {
    console.error('Blog automático:', e.message);
    state.note = `Falló: ${e.message}`;
    return { error: e.message };
  } finally {
    state.running = false;
    state.last = new Date().toISOString();
  }
}
