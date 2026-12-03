import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../src/googleShopping/index.js';

const logo = { media: [{ url: 'https://cdn.shopify.com/s/files/1/x/files/NinaBeauty_rrss_rosa.png?v=1' }] };
const sinFoto = { media: [{ url: 'https://cdn.shopify.com/s/files/1/x/files/sin-foto-123.png' }] };
const real = { media: [{ url: 'https://cdn.shopify.com/s/files/1/x/files/lattafa-khamrah-100ml.webp' }] };

test('quita de Google las fichas con solo foto provisional', () => {
  assert.equal(decide(logo, true), 'quitar');
  assert.equal(decide(sinFoto, true), 'quitar');
  assert.equal(decide({ media: [] }, true), 'quitar');
});
test('vuelve a poner en Google las que ya tienen foto real', () => {
  assert.equal(decide(real, false), 'poner');
  assert.equal(decide({ media: [...logo.media, ...real.media] }, false), 'poner');
});
test('no toca lo que ya está bien', () => {
  assert.equal(decide(real, true), null);
  assert.equal(decide(logo, false), null);
});
