import { mount, flushPromises } from '@vue/test-utils';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import { listOrders, setOrderStatus } from '@/services/ordersService';
import OrderManagement from '../views/admin/OrderManagement.vue';
import TheNavbarAdmin from '../components/admin/layout/TheNavbarAdmin.vue';
import { useAdminOrdersStore } from '../stores/adminOrders';
import { useOrdersStore } from '../stores/orders';
import { useToastStore } from '../stores/toast';
import { useAnnouncer } from '../composables/useAnnouncer';
import { ENDERECO_EXEMPLO } from '../utils/textosLoja';

vi.mock('@/services/ordersService', async (original) => ({
  ...(await original()),
  listOrders: vi.fn(),
  setOrderStatus: vi.fn(),
}));

const Blank = { template: '<div />' };
const norm = (texto) => texto.replace(/\s+/g, ' ').trim();

const pedido = (id, changes = {}) => ({
  id,
  date: '2026-12-30T12:00:00+00:00',
  status: 'pending',
  total: 63.97,
  paymentMethod: 'cash',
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
    { productId: 2, category: 'drinks', name: 'Coca Cola Lata', unitPrice: 4.99, quantity: 1, removedIngredients: [], additionals: [], observation: '' },
  ],
  ...changes,
});
const lista = (...orders) => ({ result: 'ok', orders });

const mountWithRouter = async (component, path = '/admin/orders', { orders = [] } = {}) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  useOrdersStore().orders = orders;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/orders', '/admin', '/admin/orders'].map((p) => ({ path: p, component: Blank })),
  });
  await router.push(path);
  const wrapper = mount(component, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: {
        'font-awesome-icon': { template: '<svg />' },
        // O <dialog> nativo não existe no jsdom: o stub só mostra o conteúdo quando aberto
        BaseDialog: {
          props: ['open', 'title'],
          template: '<div v-if="open" class="dialog-stub"><h2>{{ title }}</h2><slot /><slot name="footer" /></div>',
        },
      },
    },
  });
  await flushPromises();
  return { wrapper, router, store: useAdminOrdersStore(), toast: useToastStore() };
};

// O servidor devolve os pedidos do visitante; sem eles, a tela mostra só os exemplos
const mountPage = (path, ...orders) => {
  if (orders.length) listOrders.mockResolvedValue(lista(...orders));
  return mountWithRouter(OrderManagement, path);
};

const cards = (wrapper) => wrapper.findAll('.orders-list > li');
const titulos = (wrapper) => cards(wrapper).map((card) => card.find('h2').text());
const chips = (wrapper) => wrapper.findAll('.orders-list .m3-status').map((chip) => chip.text());
// O tom do rótulo de status (M3RotuloStatus): a classe m3-status--{tom}
const tom = (rotulo) => rotulo.classes().find((c) => c.startsWith('m3-status--'))?.replace('m3-status--', '');
const rotulos = (wrapper) =>
  wrapper.findAll('.orders-list .m3-status').map((rotulo) => [rotulo.text(), tom(rotulo)]);
const updateButtons = (wrapper) => wrapper.findAll('.order-actions button:first-child');
const botao = (raiz, texto) => raiz.findAll('button').find((b) => b.text() === texto);
const avisoDeFalha = (wrapper) => wrapper.find('.order-management__aviso');
const clicar = async (alvo) => {
  await alvo.trigger('click');
  await flushPromises();
};

beforeEach(() => {
  localStorage.clear();
  listOrders.mockResolvedValue(lista());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  delete Element.prototype.scrollIntoView;
  document.body.innerHTML = '';
});

describe('OrderManagement: o que o dono vê', () => {
  it('quem nunca pediu vê só os exemplos, sem erro nem "Ver como cliente"', async () => {
    const { wrapper } = await mountPage();

    expect(titulos(wrapper)).toEqual(['Pedido de João da Silva #1', 'Pedido de Maria de Souza #2']);
    expect(avisoDeFalha(wrapper).text()).toBe('');
    expect(wrapper.text()).not.toContain('Ver como cliente');
  });

  it('os pedidos do visitante vêm antes dos exemplos, com o nome ou, sem ele, "Seu pedido"', async () => {
    const { wrapper } = await mountPage('/admin/orders', pedido(1051, { customerName: null }), pedido(1050));

    expect(titulos(wrapper)).toEqual([
      'Seu pedido #1051',
      'Pedido de Ana #1050',
      'Pedido de João da Silva #1',
      'Pedido de Maria de Souza #2',
    ]);
  });

  it('só os exemplos dizem que são de exemplo, e só os do visitante levam ao lado do cliente', async () => {
    const { wrapper } = await mountPage('/admin/orders', pedido(1050));

    expect(cards(wrapper).map((card) => card.text().includes('Pedido de exemplo'))).toEqual([false, true, true]);
    const links = cards(wrapper).map((card) => card.find('a'));
    expect(links.map((a) => a.exists())).toEqual([true, false, false]);
    expect([links[0].text(), links[0].attributes('href')]).toEqual(['Ver como cliente', '/orders?order=1050']);
  });

  it('cada item mostra a personalização e a observação; o card, a forma de pagamento, o endereço de exemplo e o total', async () => {
    const { wrapper } = await mountPage('/admin/orders', pedido(1050));
    const card = cards(wrapper)[0];

    const [lanche, bebida] = card.findAll('.order-info__items > li');
    expect(lanche.findAll('.order-info__item > span').map((span) => norm(span.text()))).toEqual(['2× Cheese Bacon', 'R$ 29,49 cada']);
    expect(lanche.findAll('.order-info__detalhe').map((p) => p.text())).toEqual(['Sem tomate', '+1 bacon', 'Obs.: bem passado']);
    expect(bebida.findAll('.order-info__detalhe')).toHaveLength(0);

    expect(card.findAll('h3').map((h) => h.text())).toEqual(['Itens', 'Pagamento', 'Entrega']);
    const blocos = card.findAll('.order-info__block').map((bloco) => norm(bloco.text()));
    expect(blocos.slice(1)).toEqual(['PagamentoDinheiro', `Entrega${ENDERECO_EXEMPLO.join(', ')}`]);
    expect(norm(card.find('.order-info__total').text())).toBe('TotalR$ 63,97');
    expect(card.text()).not.toMatch(/telefone|\(\d{2}\)/i);
  });

  it('"Detalhes" traz o total de cada linha, e o cliente só quando há nome', async () => {
    const { wrapper } = await mountPage('/admin/orders', pedido(1051, { customerName: null }), pedido(1050));
    const dialogo = () => wrapper.find('.dialog-stub');

    await clicar(botao(cards(wrapper)[1], 'Detalhes'));
    expect(dialogo().find('h2').text()).toBe('Pedido de Ana #1050');
    expect(dialogo().findAll('dt').map((dt) => dt.text())).toEqual(['Status', 'Cliente', 'Pagamento', 'Endereço']);
    expect(dialogo().findAll('dd').map((dd) => dd.text())).toEqual(['Pendente', 'Ana', 'Dinheiro', ENDERECO_EXEMPLO.join(', ')]);
    expect(dialogo().findAll('.order-details__line').map((l) => norm(l.text()))).toEqual(['R$ 58,98', 'R$ 4,99']);
    expect(dialogo().findAll('.order-info__detalhe').map((p) => p.text())).toEqual(['Sem tomate', '+1 bacon', 'Obs.: bem passado']);
    expect(dialogo().findAll('h3').map((h) => h.text())).toEqual(['Itens']);
    await clicar(botao(dialogo(), 'Fechar'));
    expect(dialogo().exists()).toBe(false);

    await clicar(botao(cards(wrapper)[0], 'Detalhes'));
    expect(dialogo().findAll('dt').map((dt) => dt.text())).toEqual(['Status', 'Pagamento', 'Endereço']);
  });

  it('o status é o M3RotuloStatus, um p sem papel no cabeçalho do card, com o tom de cada status', async () => {
    const { wrapper } = await mountPage();
    expect(rotulos(wrapper)).toEqual([
      ['Pendente', 'aviso'],
      ['Em preparo', 'info'],
    ]);
    const primeiro = wrapper.find('.orders-list .m3-status');
    expect(primeiro.element.tagName).toBe('P');
    expect(primeiro.attributes('role')).toBeUndefined();
    expect(primeiro.element.closest('.admin-card__header')).not.toBeNull();
  });
});

describe('OrderManagement: busca no servidor', () => {
  it('enquanto a primeira busca não volta, diz que está carregando, com os exemplos na tela', async () => {
    listOrders.mockReturnValue(new Promise(() => {}));
    const { wrapper } = await mountPage();

    expect(avisoDeFalha(wrapper).text()).toBe('Carregando seus pedidos…');
    expect(cards(wrapper)).toHaveLength(2);
  });

  it('com o servidor fora, avisa, e os exemplos continuam; "Tentar de novo" traz os pedidos', async () => {
    listOrders.mockResolvedValue({ result: 'offline' });
    const { wrapper } = await mountPage();
    expect(avisoDeFalha(wrapper).attributes('role')).toBe('status');
    expect(avisoDeFalha(wrapper).find('.empty-state__title').text()).toBe('Não conseguimos carregar seus pedidos agora');
    expect(cards(wrapper)).toHaveLength(2);

    listOrders.mockResolvedValue(lista(pedido(1050)));
    await clicar(botao(avisoDeFalha(wrapper), 'Tentar de novo'));
    expect(avisoDeFalha(wrapper).text()).toBe('');
    expect(titulos(wrapper)[0]).toBe('Pedido de Ana #1050');
    expect(document.activeElement).toBe(botao(wrapper, 'Atualizar').element);
  });

  it('"Atualizar" busca de novo e anuncia', async () => {
    const { wrapper } = await mountPage();
    listOrders.mockResolvedValue(lista(pedido(1050)));

    await clicar(botao(wrapper, 'Atualizar'));

    expect(cards(wrapper)).toHaveLength(3);
    expect(useAnnouncer().message.value).toBe('Pedidos atualizados.');
  });

  it('voltar para a aba traz o que mudou em outra', async () => {
    const { wrapper } = await mountPage('/admin/orders', pedido(1050));
    listOrders.mockResolvedValue(lista(pedido(1050, { status: 'delivery' })));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();

    expect(chips(wrapper)[0]).toBe('A caminho');
  });

  it('com ?order=, abre no pedido: o foco vai ao card, que rola para a vista', async () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    const { wrapper } = await mountPage('/admin/orders?order=1050', pedido(1051), pedido(1050));
    await new Promise((resolve) => setTimeout(resolve));

    const card = cards(wrapper)[1];
    expect(document.activeElement).toBe(card.find('article').element);
    expect(rolar.mock.contexts).toEqual([card.element]);
  });

  it('com ?order= que não é número, não procura elemento nenhum da página', async () => {
    const outro = document.createElement('h2');
    outro.id = 'pedido-detalhes-titulo';
    outro.tabIndex = -1;
    document.body.append(outro);
    await mountPage('/admin/orders?order=detalhes-titulo', pedido(1050));

    expect(document.activeElement).toBe(document.body);
  });
});

describe('OrderManagement: mudar o status', () => {
  it('leva o exemplo de Pendente a Concluído, sem o servidor, e para no último', async () => {
    const { wrapper, toast } = await mountPage();

    for (const [label, tomEsperado] of [['Em preparo', 'info'], ['A caminho', 'info'], ['Concluído', 'sucesso']]) {
      await clicar(updateButtons(wrapper)[0]);
      expect(rotulos(wrapper)[0]).toEqual([label, tomEsperado]);
      expect(toast.toasts.at(-1).message).toBe(`Pedido #1: ${label}.`);
    }

    const [first, second] = updateButtons(wrapper);
    expect(first.attributes('disabled')).toBeDefined();
    expect(second.attributes('disabled')).toBeUndefined();
    expect(setOrderStatus).not.toHaveBeenCalled();
  });

  it('no pedido do visitante, o status muda no toque, e o aviso só sai quando o servidor confirma', async () => {
    const { wrapper, toast } = await mountPage('/admin/orders', pedido(1050));
    let responder;
    setOrderStatus.mockReturnValue(new Promise((resolve) => (responder = resolve)));

    await clicar(updateButtons(wrapper)[0]);
    expect(chips(wrapper)[0]).toBe('Em preparo');
    expect(updateButtons(wrapper)[0].text()).toBe('Atualizando…');
    expect(updateButtons(wrapper)[0].classes()).toContain('is-loading');
    expect(toast.toasts).toEqual([]);

    responder({ result: 'updated', order: pedido(1050, { status: 'preparing' }) });
    await flushPromises();
    expect(updateButtons(wrapper)[0].text()).toBe('Atualizar status');
    expect(toast.toasts.map(({ message }) => message)).toEqual(['Pedido #1050: Em preparo.']);
  });

  it('com erro de rede, o status volta e a tela avisa', async () => {
    const { wrapper, toast } = await mountPage('/admin/orders', pedido(1050));
    setOrderStatus.mockResolvedValue({ result: 'offline' });

    await clicar(updateButtons(wrapper)[0]);

    expect(chips(wrapper)[0]).toBe('Pendente');
    expect(toast.toasts.map(({ message, variant }) => [message, variant])).toEqual([
      ['Não conseguimos mudar o status do pedido #1050 agora. Tente de novo em instantes.', 'error'],
    ]);
  });

  it('a nova tentativa tira o aviso da falha daquele pedido, e só dele', async () => {
    const { wrapper, toast } = await mountPage('/admin/orders', pedido(1051), pedido(1050));
    setOrderStatus.mockResolvedValue({ result: 'offline' });
    await clicar(updateButtons(wrapper)[0]);
    await clicar(updateButtons(wrapper)[1]);
    setOrderStatus.mockResolvedValue({ result: 'updated', order: pedido(1051, { status: 'preparing' }) });

    await clicar(updateButtons(wrapper)[0]);

    expect(toast.toasts.map(({ message }) => message)).toEqual([
      'Não conseguimos mudar o status do pedido #1050 agora. Tente de novo em instantes.',
      'Pedido #1051: Em preparo.',
    ]);
  });

  it('avanços seguidos do mesmo pedido deixam um aviso só, que não cobre os botões dele', async () => {
    const { wrapper, toast } = await mountPage();
    await clicar(updateButtons(wrapper)[0]);
    await clicar(updateButtons(wrapper)[1]);
    await clicar(updateButtons(wrapper)[0]);

    expect(toast.toasts.map(({ message }) => message)).toEqual(['Pedido #2: A caminho.', 'Pedido #1: A caminho.']);
  });

  it('pedido já alterado em outra aba: mostra o status de lá e avisa', async () => {
    const { wrapper, toast } = await mountPage('/admin/orders', pedido(1050));
    setOrderStatus.mockResolvedValue({ result: 'stale' });
    listOrders.mockResolvedValue(lista(pedido(1050, { status: 'delivery' })));

    await clicar(updateButtons(wrapper)[0]);

    expect(chips(wrapper)[0]).toBe('A caminho');
    expect(toast.toasts.map(({ message }) => message)).toEqual(['O pedido #1050 já tinha mudado. Agora está em “A caminho”.']);
  });

  it('pedido que venceu com a tela aberta: sai da lista e avisa, com o foco no título', async () => {
    const { wrapper, toast } = await mountPage('/admin/orders', pedido(1050));
    setOrderStatus.mockResolvedValue({ result: 'stale' });
    listOrders.mockResolvedValue(lista());
    updateButtons(wrapper)[0].element.focus();

    await clicar(updateButtons(wrapper)[0]);

    expect(cards(wrapper)).toHaveLength(2);
    expect(toast.toasts.map(({ message }) => message)).toEqual(['O pedido #1050 saiu da lista: cada pedido fica guardado por 7 dias.']);
    expect(document.activeElement).toBe(wrapper.find('h1').element);
  });

  it('com o filtro, o pedido sai no toque com o foco no título, e volta se o servidor falhar', async () => {
    const { wrapper } = await mountPage('/admin/orders?status=pending', pedido(1050));
    let responder;
    setOrderStatus.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    updateButtons(wrapper)[0].element.focus();

    await clicar(updateButtons(wrapper)[0]);
    expect(titulos(wrapper)).toEqual(['Pedido de João da Silva #1']);
    expect(document.activeElement).toBe(wrapper.find('h1').element);

    responder({ result: 'offline' });
    await flushPromises();
    expect(titulos(wrapper)).toEqual(['Pedido de Ana #1050', 'Pedido de João da Silva #1']);
  });

  it('a resposta que demora não tira o foco de onde a pessoa já está', async () => {
    const { wrapper } = await mountPage('/admin/orders?status=pending', pedido(1050));
    let responder;
    setOrderStatus.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    updateButtons(wrapper)[0].element.focus();
    await clicar(updateButtons(wrapper)[0]);
    const atualizar = botao(wrapper, 'Atualizar').element;
    atualizar.focus();

    responder({ result: 'updated', order: pedido(1050, { status: 'preparing' }) });
    await flushPromises();

    expect(document.activeElement).toBe(atualizar);
  });

  it('quando o botão fica desabilitado, em "Concluído", o foco vai para o título', async () => {
    const { wrapper } = await mountPage('/admin/orders', pedido(1050, { status: 'delivery' }));
    setOrderStatus.mockResolvedValue({ result: 'updated', order: pedido(1050, { status: 'completed' }) });
    updateButtons(wrapper)[0].element.focus();

    await clicar(updateButtons(wrapper)[0]);

    expect(updateButtons(wrapper)[0].attributes('disabled')).toBeDefined();
    expect(document.activeElement).toBe(wrapper.find('h1').element);
  });

  it('ao concluir pelo ponteiro, o foco vai ao título sem levar a página ao topo; pelo teclado, leva', async () => {
    const { wrapper } = await mountPage('/admin/orders', pedido(1051, { status: 'delivery' }), pedido(1050, { status: 'delivery' }));
    setOrderStatus.mockImplementation(async ({ id }) => ({ result: 'updated', order: pedido(id, { status: 'completed' }) }));
    const focar = vi.spyOn(wrapper.find('h1').element, 'focus');

    updateButtons(wrapper)[0].element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    updateButtons(wrapper)[0].element.focus();
    await clicar(updateButtons(wrapper)[0]);
    expect(document.activeElement).toBe(wrapper.find('h1').element);
    expect(focar).toHaveBeenLastCalledWith({ preventScroll: true });

    updateButtons(wrapper)[1].element.focus();
    updateButtons(wrapper)[1].element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await clicar(updateButtons(wrapper)[1]);
    expect(focar).toHaveBeenLastCalledWith({ preventScroll: false });
  });

  it('os Detalhes abertos acompanham o pedido', async () => {
    const { wrapper, store } = await mountPage();
    await clicar(botao(cards(wrapper)[0], 'Detalhes'));
    await store.advanceStatus(1);
    await flushPromises();

    expect(wrapper.find('.dialog-stub dd').text()).toBe('Em preparo');
  });

  it('pelo teclado, depois do aviso, o "Atualizar status" focado rola para a vista; pelo ponteiro, não', async () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    const { wrapper, toast } = await mountPage();

    // Enter no botão do pedido #2 ("Em preparo" → "A caminho"): ele continua na lista e habilitado
    const segundo = updateButtons(wrapper)[1];
    segundo.element.focus();
    segundo.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await clicar(segundo);
    expect(toast.toasts.at(-1).message).toBe('Pedido #2: A caminho.');
    expect(document.activeElement).toBe(segundo.element);
    expect(rolar.mock.contexts).toEqual([segundo.element]);
    expect(rolar).toHaveBeenCalledWith({ block: 'nearest' });

    // Pelo ponteiro, a página não pula
    rolar.mockClear();
    const primeiro = updateButtons(wrapper)[0];
    primeiro.element.focus();
    primeiro.element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await clicar(primeiro);
    expect(toast.toasts.at(-1).message).toBe('Pedido #1: Em preparo.');
    expect(rolar).not.toHaveBeenCalled();
  });

  it('ao sair da tela, a view tira os ouvintes da última entrada do document', async () => {
    const tirar = vi.spyOn(document, 'removeEventListener');
    const { wrapper } = await mountPage();
    wrapper.unmount();
    const tipos = tirar.mock.calls.filter(([, , captura]) => captura === true).map(([tipo]) => tipo);
    expect(tipos).toEqual(expect.arrayContaining(['pointerdown', 'keydown']));
  });
});

describe('OrderManagement: filtro e busca', () => {
  it('o filtro fica no endereço, e o pedido atualizado segue o filtro', async () => {
    const { wrapper, router } = await mountPage();
    await wrapper.find('select#statusFilter').setValue('preparing');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ status: 'preparing' });
    expect(chips(wrapper)).toEqual(['Em preparo']);

    await clicar(updateButtons(wrapper)[0]);
    expect(wrapper.find('.empty-state').exists()).toBe(true);

    await wrapper.find('select#statusFilter').setValue('');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({});
    expect(chips(wrapper)).toEqual(['Pendente', 'A caminho']);
  });

  it('abre já filtrado pelo status do endereço; status desconhecido vale como "Todos"', async () => {
    const pending = await mountPage('/admin/orders?status=pending');
    expect(pending.wrapper.find('select#statusFilter').element.value).toBe('pending');
    expect(chips(pending.wrapper)).toEqual(['Pendente']);

    const unknown = await mountPage('/admin/orders?status=xyz');
    expect(unknown.wrapper.find('select#statusFilter').element.value).toBe('');
    expect(chips(unknown.wrapper)).toEqual(['Pendente', 'Em preparo']);
  });

  it.each([
    ['o nome do cliente', 'maria', ['Pedido de Maria de Souza #2']],
    ['o número, com #', '%231050', ['Seu pedido #1050']],
    ['o item, sem acento', 'cheese', ['Seu pedido #1050']],
    ['o título de quem não deu o nome', 'seu pedido', ['Seu pedido #1050']],
  ])('a busca acha %s', async (_, texto, esperado) => {
    const { wrapper } = await mountPage(`/admin/orders?q=${texto}`, pedido(1050, { customerName: null }));

    expect(titulos(wrapper)).toEqual(esperado);
  });

  it('o vazio sem busca fica numa região de status sempre no DOM; com busca, fica fora dela', async () => {
    const vazio = (wrapper) => wrapper.find('.order-management__vazio');
    const comItens = await mountPage('/admin/orders');
    expect(vazio(comItens.wrapper).attributes('role')).toBe('status');
    expect(vazio(comItens.wrapper).attributes('aria-atomic')).toBe('true');
    expect(vazio(comItens.wrapper).text()).toBe('');

    // Os pedidos de exemplo estão em "pending" e "preparing": nenhum concluído
    const { wrapper } = await mountPage('/admin/orders?status=completed');
    expect(vazio(wrapper).text()).toContain('Nenhum pedido com esse status');

    const busca = await mountPage('/admin/orders?q=zzz');
    expect(vazio(busca.wrapper).text()).toBe('');
    expect(busca.wrapper.find('.empty-state').text()).toContain('Nenhum pedido encontrado');
  });

  it('a região da busca fica sempre no DOM, com aria-atomic, e o "Limpar busca" fica fora dela', async () => {
    const semBusca = await mountPage();
    const vazia = semBusca.wrapper.find('.admin-page__busca > p.admin-page__search-result');
    expect(vazia.attributes('role')).toBe('status');
    expect(vazia.attributes('aria-atomic')).toBe('true');
    expect(vazia.text()).toBe('');
    expect(botao(semBusca.wrapper, 'Limpar busca')).toBeUndefined();

    const { wrapper, router } = await mountPage('/admin/orders?q=maria');
    const regiao = wrapper.find('.admin-page__busca > [role="status"]');
    expect(regiao.text()).toBe('1 pedido para “maria”.');
    expect(regiao.find('button').exists()).toBe(false);
    const limpar = wrapper.find('.admin-page__busca > button');
    expect(limpar.text()).toBe('Limpar busca');
    expect(limpar.classes()).toEqual(expect.arrayContaining(['btn--ghost', 'btn--sm', 'm3-botao--texto']));

    await clicar(limpar);
    expect(router.currentRoute.value.query).toEqual({});
    expect(wrapper.find('.admin-page__busca > [role="status"]').text()).toBe('');
  });
});

describe('contadores da barra do painel', () => {
  const shortcuts = (wrapper) =>
    wrapper.findAll('.navbar-notifications__item').map((item) => ({
      label: item.find('a').attributes('aria-label'),
      href: item.find('a').attributes('href'),
      count: item.find('.navbar-notifications__count').exists()
        ? item.find('.navbar-notifications__count').text()
        : null,
    }));

  it('contam os pedidos do visitante e os exemplos, e levam à tela Pedidos filtrada', async () => {
    const { wrapper } = await mountWithRouter(TheNavbarAdmin, '/admin/orders', { orders: [pedido(1050)] });

    expect(shortcuts(wrapper)).toEqual([
      { label: 'Notificações, 2 pedidos pendentes', href: '/admin/orders?status=pending', count: '2' },
      { label: 'Tarefas, 1 pedido em preparo', href: '/admin/orders?status=preparing', count: '1' },
    ]);
  });

  it('acompanham o "Atualizar status": sem pendentes, o selo some', async () => {
    const { wrapper, store } = await mountWithRouter(TheNavbarAdmin, '/admin/orders');

    await store.advanceStatus(1);
    await wrapper.vm.$nextTick();

    const [alerts, tasks] = shortcuts(wrapper);
    expect(alerts).toMatchObject({ label: 'Notificações, nenhum pedido pendente', count: null });
    expect(tasks).toMatchObject({ label: 'Tarefas, 2 pedidos em preparo', count: '2' });
  });
});
