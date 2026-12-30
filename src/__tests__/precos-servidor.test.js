// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import productsData from '@/json/products.json';

const PASTA = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const cargas = (existsSync(PASTA) ? readdirSync(PASTA) : [])
  .map((arquivo) => readFileSync(`${PASTA}${arquivo}`, 'utf8'))
  .flatMap((sql) => [...sql.matchAll(/\$cardapio\$(.*?)\$cardapio\$/gs)])
  .map(([, json]) => JSON.parse(json));

const { foodAdditionals, dessertAdditionals, menuItems } = productsData;

// O servidor cobra pelos preços dele e recusa o pedido quando o total do site é outro
describe('cardápio carregado no servidor', () => {
  it('vem de uma carga só', () => {
    expect(cargas).toHaveLength(1);
  });

  it('tem os mesmos produtos do site, com o mesmo preço e na mesma ordem', () => {
    const esperados = Object.entries(menuItems).flatMap(([category, lista]) =>
      lista.map(({ id, name, description, price, image, ingredients }, position) => ({
        category,
        id,
        name,
        description,
        price,
        image,
        ...(ingredients && { ingredients }),
        position,
      })),
    );

    expect(esperados).not.toHaveLength(0);
    expect(cargas[0]?.products).toEqual(esperados);
  });

  it('tem os mesmos adicionais do site, com o mesmo preço e na mesma ordem', () => {
    const esperados = Object.entries({ foods: foodAdditionals, desserts: dessertAdditionals }).flatMap(
      ([category, lista]) => lista.map(({ id, name, price }, position) => ({ category, id, name, price, position })),
    );

    expect(esperados).not.toHaveLength(0);
    expect(cargas[0]?.additionals).toEqual(esperados);
  });
});
