import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { useAnnouncer } from '@/composables/useAnnouncer';
import { listOrders } from '@/services/ordersService';
import { useOrdersStore } from '@/stores/orders';
import OrdersView from '@/views/OrdersView.vue';

vi.mock('@/services/ordersService', async (original) => ({ ...(await original()), listOrders: vi.fn() }));

const Blank = { template: '<div />' };
const ICONE = { props: ['icon'], template: '<svg :data-icon="[].concat(icon).join(\'-\')" />' };

const pedido = (id, changes = {}) => ({
  id,
  date: '2026-12-27T12:00:00+00:00',
  status: 'pending',
  total: 63.97,
  paymentMethod: 'pix',
  customerName: 'Ana',
  items: [
    {
      productId: 1,
      category: 'foods',
      name: 'Cheese Bacon',
      unitPrice: 29.49,
      quantity: 2,
      removedIngredients: ['Tomate'],
      additionals: [{ name: 'Bacon', price: 3.5, quantity: 1 }],
      observation: 'bem passado',
    },
    {
      productId: 2,
      category: 'drinks',
      name: 'Coca Cola Lata',
      unitPrice: 4.99,
      quantity: 1,
      removedIngredients: [],
      additionals: [],
      observation: '',
    },
  ],
  ...changes,
});

let wrapper;
let pinia;

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  listOrders.mockResolvedValue({ result: 'ok', orders: [] });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.resetAllMocks();
});

async function montar(endereco = '/orders') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/orders', '/menu', '/admin/orders'].map((path) => ({ path, component: Blank })),
  });
  await router.push(endereco);
  wrapper = mount(OrdersView, { attachTo: document.body, global: { plugins: [pinia, router], stubs: { 'font-awesome-icon': ICONE } } });
  await flushPromises();
}

const norm = (texto) => texto.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const regiao = () => wrapper.find('.orders-page [role="status"]');
const textos = (raiz) => raiz.findAll('p, a').map((el) => norm(el.text()));
const atualizar = () => wrapper.find('.orders-page__header button');
const itens = () => wrapper.findAll('ul.orders-page__lista > li');
const voltarParaAba = async (estado) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(estado);
  document.dispatchEvent(new Event('visibilitychange'));
  await flushPromises();
};

describe('OrdersView (Meus pedidos)', () => {
  it('quem nunca pediu vê a lista vazia, com o caminho para o cardápio, e não um erro', async () => {
    await montar();

    expect(wrapper.findAll('h1').map((h) => h.text())).toEqual(['Meus pedidos']);
    expect(textos(regiao())).toEqual([
      'Nenhum pedido por aqui',
      'Os pedidos feitos neste navegador aparecem aqui por 7 dias.',
      'Ver cardápio',
    ]);
    expect(regiao().find('a').attributes('href')).toBe('/menu');
    expect(itens()).toHaveLength(0);
  });

  it('cada pedido mostra o número, o total, a data, a contagem e o andamento, do mais novo ao mais antigo', async () => {
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1051), pedido(1050, { status: 'preparing' })] });
    await montar();

    expect(itens().map((li) => textos(li.find('.order-card__head')))).toEqual([
      ['Pedido #1051', 'R$ 63,97'],
      ['Pedido #1050', 'R$ 63,97'],
    ]);
    const meta = itens()[0].findAll('.order-card__meta > p');
    expect(norm(meta[0].text())).toMatch(/^27\/12\/2026, \d{2}:\d{2}$/);
    expect(meta[0].find('time').attributes('datetime')).toBe('2026-12-27T12:00:00+00:00');
    expect(meta[1].text()).toBe('3 itens');
    expect(itens().map((li) => li.find('.m3-status').text())).toEqual(['Recebido', 'Em preparo']);
    expect(regiao().text()).toBe('');
  });

  it('"Ver itens" abre o resumo com a personalização', async () => {
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1050)] });
    await montar();

    const detalhes = itens()[0].find('details');
    expect(detalhes.find('summary').text()).toBe('Ver itens');
    expect(detalhes.findAll('.order-summary__name').map((n) => norm(n.text()))).toEqual([
      '2× Cheese Bacon',
      '1× Coca Cola Lata',
    ]);
    expect(detalhes.findAll('.order-summary__detail').map((d) => d.text())).toEqual([
      'Sem tomate',
      '+1 bacon',
      'Obs.: bem passado',
    ]);
  });

  it('enquanto a primeira busca não volta, diz que está carregando, e não que a lista está vazia', async () => {
    listOrders.mockReturnValue(new Promise(() => {}));
    await montar();

    expect(regiao().text()).toBe('Carregando seus pedidos…');
  });

  it('com o servidor fora, avisa em vez de mostrar a lista vazia', async () => {
    listOrders.mockResolvedValue({ result: 'offline' });
    await montar();

    expect(textos(regiao())).toEqual([
      'Não conseguimos carregar seus pedidos agora',
      'Tente de novo em instantes.',
    ]);
    expect(regiao().findAll('button').map((botao) => botao.text())).toEqual(['Tentar de novo']);
    expect(atualizar().text()).toBe('Atualizar');
  });

  it('"Tentar de novo" busca outra vez, sem perder o foco quando o aviso sai', async () => {
    listOrders.mockResolvedValue({ result: 'offline' });
    await montar();
    let responder;
    listOrders.mockReturnValue(new Promise((resolve) => (responder = resolve)));

    await regiao().find('button').trigger('click');
    expect(atualizar().text()).toBe('Atualizando…');
    expect(document.activeElement).toBe(atualizar().element);

    responder({ result: 'ok', orders: [pedido(1050)] });
    await flushPromises();
    expect(regiao().text()).toBe('');
    expect(itens()).toHaveLength(1);
    expect(document.activeElement).toBe(atualizar().element);
  });

  it('com o foco em "Tentar de novo", a lista que chega ao voltar para a aba não o deixa cair', async () => {
    listOrders.mockResolvedValue({ result: 'offline' });
    await montar();
    regiao().find('button').element.focus();
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1050)] });

    await voltarParaAba('visible');

    expect(itens()).toHaveLength(1);
    expect(document.activeElement).toBe(atualizar().element);
  });

  it('se a nova tentativa também falha, isso é anunciado, porque a tela não muda', async () => {
    listOrders.mockResolvedValue({ result: 'offline' });
    await montar();

    await regiao().find('button').trigger('click');
    await flushPromises();

    expect(useAnnouncer().message.value).toBe('Não conseguimos carregar seus pedidos agora');
  });

  it('com a lista já na tela, a falha avisa e os pedidos continuam', async () => {
    listOrders.mockResolvedValueOnce({ result: 'ok', orders: [pedido(1050)] });
    await montar();
    listOrders.mockResolvedValue({ result: 'offline' });

    await atualizar().trigger('click');
    await flushPromises();

    expect(regiao().find('.empty-state__title').text()).toBe('Não conseguimos carregar seus pedidos agora');
    expect(itens()).toHaveLength(1);
  });

  it('a busca antiga que falha depois de a nova trazer a lista não põe o aviso por cima dela', async () => {
    let falhar;
    listOrders.mockReturnValueOnce(new Promise((resolve) => (falhar = resolve)));
    await montar();
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1050)] });
    await voltarParaAba('visible');
    expect(itens()).toHaveLength(1);

    falhar({ result: 'offline' });
    await flushPromises();

    expect(regiao().text()).toBe('');
    expect(itens()).toHaveLength(1);
  });

  it('a lista de uma busca demorada tira o aviso de outra, mais nova, que falhou', async () => {
    let responder;
    listOrders.mockReturnValueOnce(new Promise((resolve) => (responder = resolve)));
    await montar();
    listOrders.mockResolvedValue({ result: 'offline' });
    await voltarParaAba('visible');
    expect(regiao().text()).toContain('Não conseguimos carregar');

    responder({ result: 'ok', orders: [pedido(1050)] });
    await flushPromises();

    expect(regiao().text()).toBe('');
    expect(itens()).toHaveLength(1);
  });

  it('sem pedidos, voltar para a aba não tira o foco de "Ver cardápio"', async () => {
    await montar();
    const cardapio = regiao().find('a').element;
    cardapio.focus();

    await voltarParaAba('visible');

    expect(document.activeElement).toBe(cardapio);
  });

  it('"Atualizar" busca de novo e traz o andamento novo', async () => {
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1050)] });
    await montar();
    let responder;
    listOrders.mockReturnValue(new Promise((resolve) => (responder = resolve)));

    await atualizar().trigger('click');
    expect(atualizar().text()).toBe('Atualizando…');
    expect(itens()).toHaveLength(1);

    responder({ result: 'ok', orders: [pedido(1050, { status: 'delivery' })] });
    await flushPromises();
    expect(atualizar().text()).toBe('Atualizar');
    expect(itens()[0].find('.m3-status').text()).toBe('A caminho');
    expect(useAnnouncer().message.value).toBe('Pedidos atualizados.');
  });

  it('voltar para a aba busca de novo; sair dela, não', async () => {
    await montar();
    expect(listOrders).toHaveBeenCalledTimes(1);

    await voltarParaAba('hidden');
    expect(listOrders).toHaveBeenCalledTimes(1);
    await voltarParaAba('visible');
    expect(listOrders).toHaveBeenCalledTimes(2);

    wrapper.unmount();
    await voltarParaAba('visible');
    expect(listOrders).toHaveBeenCalledTimes(2);
  });

  it('o pedido recém-criado já aparece antes de a busca voltar', async () => {
    listOrders.mockReturnValue(new Promise(() => {}));
    useOrdersStore().orders = [pedido(1050)];
    await montar();

    expect(itens()).toHaveLength(1);
    expect(regiao().text()).toBe('');
  });

  it('cada pedido leva ao painel, aberto naquele pedido', async () => {
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1051), pedido(1050)] });
    await montar();

    const links = itens().map((li) => li.find('a'));
    expect(links.map((a) => a.text())).toEqual(['Ver como o dono recebe', 'Ver como o dono recebe']);
    expect(links.map((a) => a.attributes('href'))).toEqual(['/admin/orders?order=1051', '/admin/orders?order=1050']);
    // O mesmo texto em cada cartão: o nome diz de qual pedido é
    expect(links[1].attributes('aria-label')).toBe('Ver como o dono recebe o pedido #1050');
  });
});

describe('OrdersView aberta num pedido (?order=)', () => {
  const rolar = vi.fn();
  beforeEach(() => {
    Element.prototype.scrollIntoView = rolar;
  });
  afterEach(() => {
    delete Element.prototype.scrollIntoView;
  });
  const depoisDoRoteador = () => new Promise((resolve) => setTimeout(resolve));
  const numero = (i) => itens()[i].find('.order-card__number').element;

  it('leva o foco e a rolagem ao pedido, uma vez só', async () => {
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1051), pedido(1050)] });
    await montar('/orders?order=1050');
    await depoisDoRoteador();

    expect(document.activeElement).toBe(numero(1));
    expect(rolar.mock.contexts).toEqual([itens()[1].element]);
    expect(rolar).toHaveBeenCalledWith({ block: 'nearest' });

    document.activeElement.blur();
    await voltarParaAba('visible');
    await depoisDoRoteador();
    expect(document.activeElement).toBe(document.body);
    expect(rolar).toHaveBeenCalledTimes(1);
  });

  it('com a lista já na store, não espera a busca', async () => {
    listOrders.mockReturnValue(new Promise(() => {}));
    useOrdersStore().orders = [pedido(1050)];
    await montar('/orders?order=1050');
    await depoisDoRoteador();

    expect(document.activeElement).toBe(numero(0));
    expect(rolar).toHaveBeenCalledTimes(1);
  });

  it('não tira o foco de quem já está em outro lugar da página', async () => {
    let responder;
    listOrders.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    await montar('/orders?order=1050');
    atualizar().element.focus();

    responder({ result: 'ok', orders: [pedido(1050)] });
    await flushPromises();
    await depoisDoRoteador();

    expect(document.activeElement).toBe(atualizar().element);
    expect(rolar).not.toHaveBeenCalled();
  });

  it.each(['/orders', '/orders?order=9999', '/orders?order='])('em %s, o foco fica onde está', async (endereco) => {
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1050)] });
    await montar(endereco);
    await depoisDoRoteador();

    expect(document.activeElement).toBe(document.body);
    expect(rolar).not.toHaveBeenCalled();
  });
});
