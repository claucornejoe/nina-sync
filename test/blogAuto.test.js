import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRecent, coverPrompt, coverAlt, pending, prune, GUARD, DEFAULT_PROMPT } from '../src/blogAuto/rules.js';
import { textBody, requestBody } from '../src/fotosia/magnific.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const hace = (dias) => new Date(NOW - dias * 86400_000).toISOString();
const art = (id, dias, extra = {}) => ({ id: `gid://shopify/Article/${id}`, title: `Artículo ${id}`, isPublished: true, publishedAt: hace(dias), image: '', audio: null, coverPrompt: '', ...extra });
const cfg = { audio: true, cover: true, days: 7, maxWeek: 2, maxTries: 3 };

test('solo cuentan los artículos publicados dentro de la ventana', () => {
  assert.equal(isRecent(art(1, 1), 7, NOW), true);
  assert.equal(isRecent(art(1, 8), 7, NOW), false);
  assert.equal(isRecent(art(1, 1, { isPublished: false }), 7, NOW), false);
  assert.equal(isRecent(art(1, -1), 7, NOW), false); // programado para mañana
  assert.equal(isRecent({ isPublished: true, publishedAt: null }, 7, NOW), false);
});

test('pendientes: lo reciente sin portada o sin audio; lo antiguo no se toca', () => {
  const p = pending([art(1, 1), art(2, 30), art(3, 2, { image: 'https://x/y.png', audio: { url: 'a' } }), art(4, 3, { image: 'https://x/z.png' })], [], cfg, NOW);
  assert.deepEqual(p.cover.map((a) => a.id), ['gid://shopify/Article/1']);
  assert.deepEqual(p.audio.map((a) => a.id), ['gid://shopify/Article/1', 'gid://shopify/Article/4']);
});

test('tope semanal por tipo', () => {
  const log = [
    { id: 'a', tipo: 'audio', ok: true, fecha: hace(1) },
    { id: 'b', tipo: 'audio', ok: true, fecha: hace(2) },
    { id: 'c', tipo: 'audio', ok: true, fecha: hace(20) }, // fuera de la semana: no cuenta
    { id: 'd', tipo: 'portada', ok: true, fecha: hace(1) },
  ];
  const p = pending([art(1, 1), art(2, 2), art(3, 3)], log, cfg, NOW);
  assert.equal(p.audio.length, 0);
  assert.equal(p.capReached.audio, true);
  assert.equal(p.cover.length, 1); // queda 1 de 2
  assert.equal(p.cover[0].id, 'gid://shopify/Article/1'); // primero el más reciente
});

test('un artículo que ya falló tres veces se deja para hacerlo a mano', () => {
  const id = 'gid://shopify/Article/1';
  const fallo = (d) => ({ id, tipo: 'portada', ok: false, fecha: hace(d) });
  assert.equal(pending([art(1, 1)], [fallo(0.1), fallo(0.2)], cfg, NOW).cover.length, 1);
  const p = pending([art(1, 1)], [fallo(0.1), fallo(0.2), fallo(0.3)], cfg, NOW);
  assert.equal(p.cover.length, 0);
  assert.equal(p.audio.length, 1); // el audio va aparte
});

test('se puede apagar solo la portada o solo el audio', () => {
  assert.equal(pending([art(1, 1)], [], { ...cfg, cover: false }, NOW).cover.length, 0);
  assert.equal(pending([art(1, 1)], [], { ...cfg, audio: false }, NOW).audio.length, 0);
});

test('prompt de portada: el del artículo o la plantilla, siempre con las reglas al final', () => {
  const a = coverPrompt({ title: 'Los «mejores» perfumes "árabes"' });
  assert.ok(a.startsWith('Editorial beauty still life'));
  assert.ok(a.includes('titled "Los mejores perfumes árabes"'));
  assert.ok(a.endsWith(GUARD));
  const b = coverPrompt({ title: 'X', coverPrompt: '  Amber perfume bottles on\n silk.  ' });
  assert.equal(b, `Amber perfume bottles on silk. ${GUARD}`);
  assert.equal(coverPrompt({ title: 'T' }, 'Foto de {titulo}'), `Foto de T. ${GUARD}`);
  assert.ok(DEFAULT_PROMPT.includes('{titulo}'));
  assert.equal(coverAlt({ title: ' Hola ' }), 'Hola · Nina Blog');
});

test('el registro olvida lo de hace más de 60 días', () => {
  assert.equal(prune([{ fecha: hace(61) }, { fecha: hace(59) }], NOW).length, 1);
});

test('Magnific: la portada va sin foto de referencia y en 16:9; las fotos de producto siguen igual', () => {
  assert.deepEqual(Object.keys(textBody('p')).sort(), ['aspect_ratio', 'prompt', 'resolution']);
  assert.equal(textBody('p').aspect_ratio, '16:9');
  const r = requestBody('https://x/a.png', 'image/png', 'p');
  assert.equal(r.aspect_ratio, '1:1');
  assert.equal(r.reference_images[0].image, 'https://x/a.png');
});
