// Confirmação no M3 (docs/direcoes/desenho/carrinho-pagamento.md, §5.9 e §9): uma pilha de dois
// segmentos (a faixa primary-container com o h1 e os dados do pedido numa dl, e o resumo somente
// leitura) e as três ações. O h1 recebe o foco ao montar. A linha antiga, com o número e a forma do pedido
// separados por "·", virou a dl "Pedido" / "Forma de pagamento" (troca confirmada pelo usuário em
// 22/11/2026).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import ConfirmationView from '@/views/ConfirmationView.vue';
import { listOrders } from '@/services/ordersService';
import { useOrdersStore } from '@/stores/orders';

vi.mock('@/services/ordersService', async (original) => ({ ...(await original()), listOrders: vi.fn() }));

const Blank = { template: '<div />' };

const PEDIDO = {
  id: 1001,
  date: '2026-11-22T12:00:00+00:00',
  status: 'pending',
  total: 34.48,
  paymentMethod: 'pix',
  customerName: null,
  items: [
    {
      productId: 1,
      category: 'foods',
      name: 'Cheese Bacon',
      unitPrice: 29.49,
      quantity: 1,
      removedIngredients: ['Tomate'],
      additionals: [{ name: 'Bacon', price: 3.5, quantity: 1 }],
      observation: '',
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
};

let wrapper;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.resetAllMocks();
});

async function montarConfirmacao({ orders = [PEDIDO] } = {}) {
  localStorage.clear();
  const pinia = createPinia();
  setActivePinia(pinia);
  const store = useOrdersStore();
  store.orders = orders;
  store.lastOrderId = PEDIDO.id;

  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/confirmation', '/menu', '/orders', '/admin/orders'].map((path) => ({ path, component: Blank })),
  });
  await router.push('/confirmation');

  wrapper = mount(ConfirmationView, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: { 'font-awesome-icon': { template: '<svg />' } },
    },
  });
  await flushPromises();
}

const dados = () =>
  wrapper.findAll('dl.confirmation-page__dados > div').map((par) => [par.find('dt').text(), par.find('dd').text()]);

describe('ConfirmationView (Confirmação do Material 3)', () => {
  it('o h1 "Pedido recebido" fica na faixa e recebe o foco ao montar', async () => {
    await montarConfirmacao();
    const titulo = wrapper.find('.confirmation-page__status h1');
    expect(titulo.text()).toBe('Pedido recebido');
    expect(wrapper.findAll('h1')).toHaveLength(1);
    expect(document.activeElement).toBe(titulo.element);
  });

  it('o número e a forma do pedido numa dl, sem "·"', async () => {
    await montarConfirmacao();
    expect(dados()).toEqual([
      ['Pedido', `#${PEDIDO.id}`],
      ['Forma de pagamento', 'PIX'],
    ]);
    expect(wrapper.find('.confirmation-page__status').text()).not.toContain('·');
    expect(wrapper.find('.confirmation-page__meta').exists()).toBe(false);
  });

  it('a pilha: a faixa e, colado a ela, o resumo somente leitura com as linhas do pedido', async () => {
    await montarConfirmacao();
    const pilha = wrapper.find('.confirmation-page__coluna > .confirmation-page__pilha');
    const segmentos = pilha.element.children;
    expect(segmentos).toHaveLength(2);
    expect(segmentos[0].classList.contains('confirmation-page__status')).toBe(true);
    expect(segmentos[1].classList.contains('order-summary--readonly')).toBe(true);
    expect(segmentos[1].classList.contains('confirmation-page__resumo')).toBe(true);

    const resumo = wrapper.find('.confirmation-page__resumo');
    expect(resumo.find('h2').text()).toBe('Resumo do pedido');
    expect(resumo.findAll('.order-summary__name').map((n) => n.text())).toEqual(['1× Cheese Bacon', '1× Coca Cola Lata']);
    expect(resumo.findAll('.order-summary__detail').map((d) => d.text())).toEqual(['Sem tomate', '+1 bacon']);
  });

  it('"Ver como o dono recebe" (filled), aberto neste pedido, "Ver meus pedidos" (tonal) e "Voltar ao cardápio" (texto), fora da pilha', async () => {
    await montarConfirmacao();
    const links = wrapper.findAll('.confirmation-page__acoes a');
    expect(links.map((link) => [link.text(), link.attributes('href')])).toEqual([
      ['Ver como o dono recebe', `/admin/orders?order=${PEDIDO.id}`],
      ['Ver meus pedidos', '/orders'],
      ['Voltar ao cardápio', '/menu'],
    ]);
    ['m3-botao--filled', 'm3-botao--tonal', 'm3-botao--texto'].forEach((variante, i) => {
      expect(links[i].classes()).toEqual(expect.arrayContaining([variante, 'btn--lg']));
    });
    expect(wrapper.find('.confirmation-page__pilha .confirmation-page__acoes').exists()).toBe(false);
  });

  it('com o pedido na store, não consulta o servidor', async () => {
    await montarConfirmacao();
    expect(listOrders).not.toHaveBeenCalled();
  });
});

// A lista não fica no navegador: ao recarregar, a tela abre só com o número do pedido
describe('ConfirmationView recarregada', () => {
  const regiao = () => wrapper.find('[role="status"]');

  it('busca no servidor e, quando ele responde, mostra o pedido e leva o foco ao título', async () => {
    let responder;
    listOrders.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    await montarConfirmacao({ orders: [] });
    expect(wrapper.findAll('h1').map((h) => h.text())).toEqual(['Seu pedido']);
    expect(regiao().text()).toBe('Buscando seu pedido…');
    expect(wrapper.find('a').exists()).toBe(false);

    responder({ result: 'ok', orders: [PEDIDO] });
    await flushPromises();
    expect(dados()).toEqual([
      ['Pedido', '#1001'],
      ['Forma de pagamento', 'PIX'],
    ]);
    expect(wrapper.findAll('h1').map((h) => h.text())).toEqual(['Pedido recebido']);
    expect(document.activeElement).toBe(wrapper.find('h1').element);
  });

  it.each([
    ['o pedido não está mais lá', { result: 'ok', orders: [] }, 'Não encontramos esse pedido', 'Cada pedido fica guardado por 7 dias.', []],
    ['o servidor não responde', { result: 'offline' }, 'Não conseguimos carregar o pedido agora', 'Tente de novo em instantes.', ['Tentar de novo']],
  ])('quando %s, diz isso e leva a "Meus pedidos"', async (_, resposta, titulo, texto, botoes) => {
    listOrders.mockResolvedValue(resposta);
    await montarConfirmacao({ orders: [] });

    expect(regiao().find('.empty-state__title').text()).toBe(titulo);
    expect(regiao().find('.empty-state__text').text()).toBe(texto);
    expect(regiao().findAll('button').map((botao) => botao.text())).toEqual(botoes);
    const link = regiao().find('a');
    expect([link.text(), link.attributes('href')]).toEqual(['Ver meus pedidos', '/orders']);
  });

  it('"Tentar de novo" busca outra vez, com o foco no título, até o pedido aparecer', async () => {
    listOrders.mockResolvedValue({ result: 'offline' });
    await montarConfirmacao({ orders: [] });
    const tentar = () => regiao().find('button').trigger('click');

    await tentar();
    expect(regiao().text()).toBe('Buscando seu pedido…');
    expect(document.activeElement).toBe(wrapper.find('h1').element);
    await flushPromises();
    expect(regiao().find('.empty-state__title').text()).toBe('Não conseguimos carregar o pedido agora');

    listOrders.mockResolvedValue({ result: 'ok', orders: [PEDIDO] });
    await tentar();
    await flushPromises();
    expect(dados()[0]).toEqual(['Pedido', '#1001']);
    expect(document.activeElement).toBe(wrapper.find('h1').element);
  });
});
