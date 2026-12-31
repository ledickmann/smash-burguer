// Prova no servidor real, só com a chave pública: node supabase/tests/prova-visitantes.mjs
// Cada execução deixa um pedido no banco; o visitante A chega ao limite na 11ª em 24 horas.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../../src/config/supabase.js';

// Fora do repositório, porque guarda sessões. Os visitantes são reaproveitados: cada rede só cria cerca de 30 por hora
const SESSOES = join(tmpdir(), 'smash-burger-prova-visitantes.json');
const cardapio = JSON.parse(readFileSync(new URL('../../src/json/products.json', import.meta.url), 'utf8'));

const lerSessoes = () => (existsSync(SESSOES) ? JSON.parse(readFileSync(SESSOES, 'utf8')) : {});
const storage = {
  getItem: (chave) => lerSessoes()[chave] ?? null,
  setItem: (chave, valor) => writeFileSync(SESSOES, JSON.stringify({ ...lerSessoes(), [chave]: valor }), { mode: 0o600 }),
  removeItem: (chave) => writeFileSync(SESSOES, JSON.stringify({ ...lerSessoes(), [chave]: undefined }), { mode: 0o600 }),
};

const cliente = (auth) =>
  createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, ...auth },
  });

const visitante = async (nome) => {
  const supabase = cliente({ persistSession: true, storage, storageKey: nome });
  const { data } = await supabase.auth.getSession();
  if (data.session) return { supabase, id: data.session.user.id };
  const { data: novo, error } = await supabase.auth.signInAnonymously();
  if (error) throw new Error(`login anônimo do visitante ${nome}: ${error.status} ${error.code ?? error.message}`);
  return { supabase, id: novo.user.id };
};

let falhas = 0;
const confere = (descricao, obtido, esperado) => {
  const ok = isDeepStrictEqual(obtido, esperado);
  if (!ok) falhas += 1;
  console.log(`${ok ? '✓' : '✗'} ${descricao}${ok ? '' : `\n    esperado: ${JSON.stringify(esperado)}\n    obtido:   ${JSON.stringify(obtido)}`}`);
};
const ids = async (supabase) => {
  const { data, error } = await supabase.from('orders').select('id').order('id');
  if (error) throw new Error(`ler pedidos: ${error.code} ${error.message}`);
  return data.map(({ id }) => id);
};

const semConta = cliente({ persistSession: false });
const a = await visitante('A');
const b = await visitante('B');
confere('A e B são dois visitantes', a.id !== b.id, true);

// (25,99 + 2 × 3,50 + 2,50) × 2 + 4,99
const TOTAL = 75.97;
const itens = [
  {
    productId: 1,
    category: 'foods',
    quantity: 2,
    removedIngredients: ['Tomate'],
    additionals: [{ name: 'Bacon', quantity: 2 }, { name: 'Ovo', quantity: 1 }],
    observation: 'prova da fase 2a',
  },
  { productId: 2, category: 'drinks', quantity: 1 },
];
const pedir = ({ supabase }, muda = {}) =>
  supabase.rpc('place_order', {
    p_request_id: randomUUID(),
    p_items: itens,
    p_payment_method: 'pix',
    p_customer_name: '',
    p_expected_total: TOTAL,
    ...muda,
  });

const antes = await ids(a.supabase);
const p_request_id = randomUUID();
const envios = await Promise.all([pedir(a, { p_request_id }), pedir(a, { p_request_id })]);
if (envios[0].data?.result === 'limit') throw new Error(`o visitante A chegou ao limite: ${JSON.stringify(envios[0].data)}`);
const feito = envios[0].data?.order;
confere('A faz um pedido, com o total do servidor', [envios[0].data?.result, feito?.total], ['created', TOTAL]);
confere('dois envios iguais ao mesmo tempo devolvem o mesmo pedido', envios[1].data, envios[0].data);
confere('e um terceiro, depois, também', (await pedir(a, { p_request_id })).data, envios[0].data);
confere('A ganhou um pedido só', await ids(a.supabase), [...antes, feito?.id]);

const { data: lido } = await a.supabase.from('orders').select('total, status, customer_name, items').eq('id', feito?.id).single();
confere('A lê o pedido de volta, com os adicionais e os preços do servidor', lido, {
  total: TOTAL,
  status: 'pending',
  customer_name: null,
  items: [
    {
      ...itens[0],
      name: 'Cheese Bacon',
      unitPrice: 35.49,
      additionals: [{ name: 'Bacon', price: 3.5, quantity: 2 }, { name: 'Ovo', price: 2.5, quantity: 1 }],
    },
    { ...itens[1], name: 'Coca Cola Lata', unitPrice: 4.99, removedIngredients: [], additionals: [], observation: '' },
  ],
});

const outroTotal = await pedir(a, { p_expected_total: 0.01 });
confere('com outro total, o servidor devolve o certo', [outroTotal.data?.result, outroTotal.data?.total], ['total_changed', TOTAL]);
confere('e não grava', await ids(a.supabase), [...antes, feito?.id]);

confere('B não encontra o pedido do A pelo número', (await b.supabase.from('orders').select('id').eq('id', feito?.id)).data, []);
confere('nem na lista', (await ids(b.supabase)).includes(feito?.id), false);

const recusa = async (descricao, chamada) => confere(descricao, (await chamada).error?.code, '42501');
await recusa('quem não tem identificação não lê pedidos', semConta.from('orders').select('id'));
await recusa('nem faz pedido', pedir({ supabase: semConta }));
await recusa('B não muda o pedido do A', b.supabase.from('orders').update({ total: 0.01 }).eq('id', feito?.id));
await recusa('nem apaga', b.supabase.from('orders').delete().eq('id', feito?.id));
await recusa('B não insere direto na tabela', b.supabase.from('orders').insert({
  visitor_id: b.id, request_id: randomUUID(), payment_method: 'pix', items: [], total: 0.01,
}));
await recusa('B não muda preço', b.supabase.from('products').update({ price: 0.01 }).eq('id', 1));

// O status, como o painel o muda: só se o pedido ainda estiver no que a tela mostra
const mudar = ({ supabase }, mudanca, atual) =>
  supabase.from('orders').update(mudanca).eq('id', feito?.id).eq('status', atual).select('id, status');
confere('A leva o pedido a "Em preparo"', (await mudar(a, { status: 'preparing' }, 'pending')).data, [{ id: feito?.id, status: 'preparing' }]);
const repetida = await mudar(a, { status: 'preparing' }, 'pending');
confere('de outra aba, que ainda mostra "Pendente", nenhuma linha muda, sem erro', [repetida.data, repetida.error], [[], null]);
confere('B não muda o status do pedido do A', (await mudar(b, { status: 'completed' }, 'preparing')).data, []);
await recusa('nem quem não tem identificação', mudar({ supabase: semConta }, { status: 'completed' }, 'preparing'));
confere('A não inventa um status', (await mudar(a, { status: 'cancelled' }, 'preparing')).error?.code, '23514');
await recusa('A não muda o total do próprio pedido', mudar(a, { total: 0.01 }, 'preparing'));
await recusa('nem junto com o status', mudar(a, { status: 'completed', total: 0.01 }, 'preparing'));
await recusa('nem o dono', mudar(a, { visitor_id: b.id }, 'preparing'));
confere('depois das tentativas, só o status mudou', (await a.supabase.from('orders').select('status, total').eq('id', feito?.id)).data,
  [{ status: 'preparing', total: TOTAL }]);

const { data: produtos } = await semConta.from('products').select('category, id, name, price').order('category').order('id');
confere('os preços do servidor são os do site', produtos,
  Object.values(cardapio.menuItems).flat()
    .map(({ category, id, name, price }) => ({ category, id, name, price }))
    .sort((x, y) => x.category.localeCompare(y.category) || x.id - y.id));
const { data: adicionais } = await semConta.from('additionals').select('category, id, name, price').order('category').order('id');
confere('e os dos adicionais também', adicionais,
  Object.entries({ desserts: cardapio.dessertAdditionals, foods: cardapio.foodAdditionals })
    .flatMap(([category, lista]) => lista.map(({ id, name, price }) => ({ category, id, name, price }))));

console.log(falhas ? `FALHAS: ${falhas}` : `OK (pedido ${feito.id})`);
process.exitCode = falhas ? 1 : 0;
