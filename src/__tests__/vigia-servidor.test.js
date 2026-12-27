// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/config/supabase';
import products from '@/json/products.json';
import { relatar, vigiar } from '../../scripts/vigia-servidor.mjs';

const linhas = (lista) => lista.map(({ category, id, name, price }) => ({ category, id, name, price }));
const doSite = () => ({
  products: linhas(Object.values(products.menuItems).flat()),
  additionals: [
    ...products.foodAdditionals.map((item) => ({ ...item, category: 'foods' })),
    ...products.dessertAdditionals.map((item) => ({ ...item, category: 'desserts' })),
  ].map(({ category, id, name, price }) => ({ category, id, name, price })),
});

let servidor;
const tabelaDe = (url) => new URL(url).pathname.replace('/rest/v1/', '');
const chamadas = (tabela) => fetch.mock.calls.filter(([url]) => tabelaDe(url) === tabela);
const conferir = () => vigiar({ pausa: 0 });

beforeEach(() => {
  servidor = doSite();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => new Response(JSON.stringify(servidor[tabelaDe(url)]))),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('vigia do servidor', () => {
  it('com o servidor no ar e os preços iguais, passa, com quatro consultas a cada tabela e só a chave pública', async () => {
    expect(await conferir()).toEqual({ erros: [], produtos: 11, adicionais: 12 });

    expect(chamadas('products')).toHaveLength(4);
    expect(chamadas('additionals')).toHaveLength(4);
    for (const [url, { headers }] of fetch.mock.calls) {
      expect(url.startsWith(`${SUPABASE_URL}/rest/v1/`)).toBe(true);
      expect(headers).toEqual({ apikey: SUPABASE_PUBLISHABLE_KEY });
    }
  });

  it('uma falha passageira não reprova', async () => {
    fetch.mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(new Response('', { status: 503 }));

    expect((await conferir()).erros).toEqual([]);
  });

  it.each([
    ['não responde', async () => { throw new TypeError('fetch failed'); }, 'fetch failed'],
    ['responde com erro', async () => new Response('{}', { status: 540 }), 'resposta 540'],
    ['devolve a lista vazia', async () => new Response('[]'), 'lista vazia'],
    ['devolve o que não é uma lista', async () => new Response('{}'), 'lista vazia'],
  ])('quando o servidor %s, reprova depois de três tentativas', async (_, falha, motivo) => {
    fetch.mockImplementation(falha);

    expect((await conferir()).erros).toEqual([
      `Sem os produtos depois de 3 tentativas: ${motivo}.`,
      `Sem os adicionais depois de 3 tentativas: ${motivo}.`,
    ]);
    expect(chamadas('products')).toHaveLength(3);
  });

  it('acusa cada preço e nome diferentes, o que falta e o que sobra', async () => {
    servidor.products.find(({ name }) => name === 'X-Salada').price = 21.9;
    servidor.products.find(({ name }) => name === 'Batata Frita').name = 'Batata';
    servidor.products = servidor.products.filter(({ name }) => name !== 'Coca Cola Lata');
    servidor.additionals.push({ category: 'foods', id: 99, name: 'Picles', price: 1 });

    const { erros } = await conferir();

    expect(erros.map((erro) => erro.replace(/\u00a0/g, ' '))).toEqual([
      'X-Salada: R$ 20,90 no site e R$ 21,90 no servidor.',
      'Batata Frita: no servidor, o nome é “Batata”.',
      'Coca Cola Lata: não está no servidor.',
      'Picles: está no servidor, e não no site.',
    ]);
  });
});

describe('relato do vigia', () => {
  it('sem erro, diz o que conferiu e termina bem', () => {
    const { codigo, linhas, resumo } = relatar({ erros: [], produtos: 11, adicionais: 12 });

    expect(codigo).toBe(0);
    expect(linhas).toEqual(['Servidor no ar: 11 produtos e 12 adicionais, com os nomes e os preços do site.']);
    expect(resumo).toContain(linhas[0]);
  });

  it('com erro, marca cada um para o GitHub, sem deixar o texto virar outro comando, e reprova', () => {
    const { codigo, linhas, resumo } = relatar({ erros: ['Um: 100%.', 'Dois\n::warning::x'] });

    expect(codigo).toBe(1);
    expect(linhas).toEqual(['::error::Um: 100%25.', '::error::Dois%0A::warning::x']);
    expect(resumo).toContain('- Um: 100%.');
    expect(resumo).toContain('Se algo parar');
  });
});
