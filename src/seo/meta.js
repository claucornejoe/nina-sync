// Título SEO y meta descripción de cada producto (lo que enseña Google), sin IA.
// Clau, 2026-12-01: casi todo skin care y maquillaje no los tenía, los títulos de perfumes salían cortados a
// media palabra («… | Nina Beaut») y la meta decía «envío gratis en España», que no es verdad (es desde 49 €
// y solo a península y Baleares). Solo se rellena lo vacío y lo que venía de la plantilla antigua: lo escrito
// a mano no se toca, ni los productos con la etiqueta seo-manual.
import { config } from '../config.js';
import { seo } from './settings.js';

const TITLE_MAX = 65;
const DESC_MAX = 155;
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const text = (html) => clean(String(html || '').replace(/<(br|\/p|\/li|\/h\d|\/div)\s*\/?>/gi, '. ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+\./g, '.').replace(/\.{2,}/g, '.'));

/** Corta por palabra entera, sin dejar un «+» o una coma colgando. */
export function cutWords(s, max) {
  s = clean(s);
  if (s.length <= max) return s;
  const c = s.slice(0, max + 1);
  return c.slice(0, c.lastIndexOf(' ')).replace(/[\s+,;:·|-]+$/, '');
}

/** Título SEO: «Producto | Nina Beauty» si cabe; si no, el nombre solo, sin cortar palabras. */
export function seoTitle(title, shop = seo.shopName) {
  const t = clean(title);
  const full = `${t} | ${shop}`;
  return full.length <= TITLE_MAX ? full : cutWords(t, TITLE_MAX);
}

const shipping = () => `Envío gratis desde ${config.rules.freeShippingFrom} € a península y Baleares.`;

/** Primera frase de la descripción, si es una frase de verdad y cabe. */
export function firstSentence(html, max = 110) {
  const m = text(html).match(/^(.{40,}?[.!?])(\s|$)/);
  const s = m ? m[1] : '';
  // Las fichas con plantilla empiezan por «X es un perfume para…»: eso no dice nada del producto.
  if (!s || s.length > max || /100 % original|envío gratis|Marca:/i.test(s)) return '';
  return s;
}

/** Meta descripción: la primera frase de la ficha + el envío; sin frase útil, una frase con el nombre. */
export function seoDescription(p) {
  const title = clean(p.title);
  const lead = firstSentence(p.descriptionHtml);
  const options = [
    lead && `${lead} Original. ${shipping()}`,
    `Compra ${title} original al mejor precio en ${seo.shopName}. ${shipping()}`,
    `${title} original en ${seo.shopName}. ${shipping()}`,
    `${title} original. Envío gratis desde ${config.rules.freeShippingFrom} €.`,
  ].filter(Boolean);
  return options.find((o) => o.length <= DESC_MAX) || `${cutWords(title, 100)} original. Envío gratis desde ${config.rules.freeShippingFrom} €.`;
}

/** ¿El título SEO es el de la plantilla antigua, cortado a los 70 caracteres? */
export function isOldTitle(p, shop = seo.shopName) {
  const cur = String(p.seo?.title || '');
  const full = `${clean(p.title)} | ${shop}`;
  return !!cur && full.length > 70 && cur.trim() === full.slice(0, 70).trim();
}
export const isOldDescription = (p) => /^Compra .+ al mejor precio\. Perfume 100 % original con envío gratis en España\.?$/.test(String(p.seo?.description || '').trim());

/**
 * Lo que hay que cambiar: { title?, description? } o null si está bien.
 * Shopify guarda el título SEO vacío cuando coincide con el nombre del producto: eso cuenta como puesto.
 */
export function metaFix(p) {
  const out = {};
  const wantTitle = seoTitle(p.title);
  const curTitle = clean(p.seo?.title);
  if ((!curTitle && wantTitle !== clean(p.title)) || isOldTitle(p)) {
    if (wantTitle !== curTitle) out.title = wantTitle;
  }
  if (!clean(p.seo?.description) || isOldDescription(p)) out.description = seoDescription(p);
  return Object.keys(out).length ? out : null;
}
