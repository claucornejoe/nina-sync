import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seoTitle, seoDescription, firstSentence, cutWords, isOldTitle, isOldDescription, metaFix } from '../src/seo/meta.js';

const OLD_DESC = (t, m) => `Compra ${t} de ${m} al mejor precio. Perfume 100 % original con envío gratis en España.`;

test('título SEO: con la tienda si cabe; si no, el nombre sin cortar palabras', () => {
  assert.equal(seoTitle('Dior Sauvage Elixir'), 'Dior Sauvage Elixir | Nina Beauty');
  const largo = 'Paco Rabanne Invictus Estuche Eau de Toilette 100ml + Desodorante 150ml';
  assert.equal(seoTitle(largo), 'Paco Rabanne Invictus Estuche Eau de Toilette 100ml + Desodorante');
  assert.ok(seoTitle(largo).length <= 65);
  assert.equal(cutWords('uno dos + tres', 9), 'uno dos');
});

test('meta descripción: primera frase de la ficha si sirve; nunca «envío gratis en España»', () => {
  const p = { title: 'Laneige Water Sleeping Mask', descriptionHtml: '<p>Mascarilla de noche que hidrata la piel mientras duermes y la deja jugosa.</p><ul><li>Marca: Laneige</li></ul>' };
  const d = seoDescription(p);
  assert.equal(d, 'Mascarilla de noche que hidrata la piel mientras duermes y la deja jugosa. Original. Envío gratis desde 49 € a península y Baleares.');
  assert.ok(d.length <= 155);
  const sin = seoDescription({ title: 'Catrice Lápiz de Ojos', descriptionHtml: '' });
  assert.equal(sin, 'Compra Catrice Lápiz de Ojos original al mejor precio en Nina Beauty. Envío gratis desde 49 € a península y Baleares.');
  assert.ok(!/gratis en España/.test(d + sin));
});

test('la frase de la plantilla o una demasiado larga no se usan', () => {
  assert.equal(firstSentence('<p>X es un perfume para hombre de Clarins, 100 % original.</p>'), '');
  assert.equal(firstSentence(`<p>${'palabra '.repeat(30)}fin.</p>`), '');
  assert.equal(firstSentence('<p>Corta.</p>'), '');
  const muyLargo = { title: 'Jean Paul Gaultier Scandal For Him Estuche Eau de Toilette 100ml + Desodorante 150ml + Miniatura 10ml', descriptionHtml: '' };
  assert.ok(seoDescription(muyLargo).length <= 155);
});

test('detecta la plantilla antigua (título cortado a 70 y meta con «envío gratis en España»)', () => {
  const title = 'French Avenue Vulcan Feu Eau de Parfum 100 Unisex Novedad';
  const p = { title, seo: { title: `${title} | Nina Beauty`.slice(0, 70), description: OLD_DESC(title, 'French Avenue') } };
  assert.equal(p.seo.title, 'French Avenue Vulcan Feu Eau de Parfum 100 Unisex Novedad | Nina Beaut');
  assert.equal(isOldTitle(p), true);
  assert.equal(isOldDescription(p), true);
  const fix = metaFix(p);
  assert.equal(fix.title, title);
  assert.ok(fix.description.startsWith('Compra French Avenue'));
  assert.equal(isOldTitle({ title: 'Dior Sauvage', seo: { title: 'Dior Sauvage | Nina Beauty' } }), false);
});

test('lo escrito a mano no se toca; lo vacío se rellena', () => {
  assert.equal(metaFix({ title: 'Dior Sauvage', seo: { title: 'Sauvage de Dior, el clásico', description: 'Texto mío.' } }), null);
  const vacio = metaFix({ title: 'Nyx Butter Gloss', descriptionHtml: '', seo: { title: '', description: '' } });
  assert.equal(vacio.title, 'Nyx Butter Gloss | Nina Beauty');
  assert.ok(vacio.description.includes('desde 49 €'));
  // Solo falta la meta: el título puesto a mano se queda.
  assert.deepEqual(Object.keys(metaFix({ title: 'A B C', seo: { title: 'Mi título', description: '' } })), ['description']);
});

test('título largo: Shopify lo guarda vacío cuando coincide con el nombre, y eso no se repite cada hora', () => {
  const title = 'Al Haramain Amber Oud Private Edition Eau de Parfum 60ml Unisex'; // 63 caracteres: no cabe la tienda
  assert.equal(seoTitle(title), title);
  assert.equal(metaFix({ title, seo: { title: '', description: 'Ya puesta.' } }), null);
});
