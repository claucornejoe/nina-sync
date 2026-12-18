import test from 'node:test';
import assert from 'node:assert/strict';
import { consultar, pagina, DESTINOS, CESTAS } from '../src/envioPaises/index.js';

test('consulta cada destino y cesta y pinta la tabla', async () => {
  const llamadas = [];
  const fake = async (fn, params) => {
    llamadas.push([fn, params]);
    if (params[0][1] === 'IT') throw new Error('BTS getShippingPrices respondió 400');
    return [{ id: 1, company_name: 'GLS', shipping_cost: '9.50', free_shipping: null, delivery_time: 4 }];
  };
  const d = await consultar(fake);
  assert.equal(llamadas.length, DESTINOS.length * CESTAS.length);
  assert.ok(llamadas.every(([fn]) => fn === 'getShippingPrices'));
  const de = d.filas.find((f) => f.cc === 'DE');
  assert.equal(de.tarifas[0].coste, 9.5);
  assert.equal(de.tarifas[0].gratisDesde, null);
  const html = pagina(d);
  assert.match(html, /Alemania \(Berlín\)/);
  assert.match(html, /9,50/);
  assert.match(html, /respondió 400/);
});
