// Blog automático: qué artículos de Nina Blog reciben solos la portada (Magnific) y el audio (ElevenLabs).
// Reglas puras, sin red, para poder probarlas. Decisión de Clau (2026-11-30): el artículo semanal se publica
// solo y, al publicarse, Nina Sync le pone la portada y el audio sin tener que pulsar nada en el panel.
const num = (name, def) => (process.env[name] ? Number(process.env[name]) : def);
const DAY = 86400_000;

export const settings = () => ({
  on: process.env.BLOG_AUTO === 'true', // apagado por defecto: gasta créditos sin preguntar
  audio: process.env.BLOG_AUTO_AUDIO !== 'false',
  cover: process.env.BLOG_AUTO_PORTADA !== 'false',
  days: num('BLOG_AUTO_DIAS', 7), // solo artículos publicados en los últimos N días (no los antiguos)
  maxWeek: num('BLOG_AUTO_MAX_SEMANA', 2), // tope de audios y de portadas en 7 días
  maxTries: num('BLOG_AUTO_INTENTOS', 3), // tras estos fallos, ese artículo se deja para hacerlo a mano
  template: process.env.BLOG_PORTADA_PROMPT || DEFAULT_PROMPT,
});

export const DEFAULT_PROMPT =
  'Editorial beauty still life photograph for a blog article titled "{titulo}". Soft natural daylight, elegant minimal composition, pastel pink and cream palette, shallow depth of field, magazine quality.';
// Va siempre al final, venga el prompt de donde venga: la portada no debe parecer la foto de un producto real.
export const GUARD =
  'No text, no letters, no watermark, no logos, no brand names, no recognizable people or faces. Only generic unbranded bottles and jars. Wide horizontal 16:9 composition.';

/** Publicado y dentro de la ventana de días. */
export function isRecent(a, days, now = Date.now()) {
  if (!a?.isPublished || !a.publishedAt) return false;
  const t = new Date(a.publishedAt).getTime();
  return Number.isFinite(t) && t <= now && now - t <= days * DAY;
}

/** Prompt de la portada: el del metacampo nina.portada_prompt si lo hay; si no, la plantilla con el título. */
export function coverPrompt(a, template = DEFAULT_PROMPT) {
  const own = String(a.coverPrompt || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
  const title = String(a.title || '').replace(/["«»]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const base = own || template.replaceAll('{titulo}', title);
  return `${base.replace(/[.\s]+$/, '')}. ${GUARD}`;
}

export const coverAlt = (a) => `${String(a.title || '').trim().slice(0, 200)} · Nina Blog`;

/** Quita del registro lo de hace más de 60 días. */
export const prune = (log, now = Date.now()) => (log || []).filter((x) => now - new Date(x.fecha).getTime() <= 60 * DAY);

/**
 * Qué toca hacer ahora. `log` = [{ id, tipo: 'audio'|'portada', ok, fecha, nota }].
 * Respeta el tope semanal (cuenta lo hecho en 7 días) y no repite un artículo que ya falló `maxTries` veces.
 */
export function pending(articles, log, cfg, now = Date.now()) {
  const week = (log || []).filter((x) => now - new Date(x.fecha).getTime() <= 7 * DAY);
  const done = (tipo) => week.filter((x) => x.tipo === tipo && x.ok).length;
  const fails = (id, tipo) => (log || []).filter((x) => x.id === id && x.tipo === tipo && !x.ok).length;
  const recent = articles
    .filter((a) => isRecent(a, cfg.days, now))
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const pick = (tipo, want) => {
    const left = Math.max(0, cfg.maxWeek - done(tipo));
    return recent.filter(want).filter((a) => fails(a.id, tipo) < cfg.maxTries).slice(0, left);
  };
  return {
    cover: cfg.cover ? pick('portada', (a) => !a.image) : [],
    audio: cfg.audio ? pick('audio', (a) => !a.audio) : [],
    capReached: {
      cover: cfg.cover && done('portada') >= cfg.maxWeek,
      audio: cfg.audio && done('audio') >= cfg.maxWeek,
    },
  };
}
