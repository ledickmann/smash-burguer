import { mount, flushPromises } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import PaymentView from '../views/PaymentView.vue';
import { useCartStore } from '../stores/cart';
import { useOrdersStore } from '../stores/orders';
import { useToastStore } from '../stores/toast';
import { useProductsStore } from '../stores/products';
import { unitPriceOf } from '../utils/cartItems';
import { formatPrice } from '../utils/formatters';
import { createOrder } from '../services/ordersService';

vi.mock('../services/ordersService', async (original) => ({ ...(await original()), createOrder: vi.fn() }));

const Blank = { template: '<div />' };

let pinia;

// Cheese Bacon com 1 bacon, montado como o modal de personalização monta
const burger = () => {
  const additionals = useProductsStore().foodAdditionals.map(({ name, price }) => ({
    name,
    price,
    quantity: name === 'Bacon' ? 1 : 0,
  }));
  return {
    productId: 1,
    category: 'foods',
    name: 'Cheese Bacon',
    image: '/images/foods/cheese-bacon',
    unitPrice: unitPriceOf(25.99, additionals),
    quantity: 2,
    removedIngredients: [],
    additionals: additionals.filter((additional) => additional.quantity > 0),
    observation: '',
  };
};

const novoRouter = (telas = {}) =>
  createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/cart', '/payment', '/confirmation'].map((path) => ({
      path,
      component: telas[path] ?? Blank,
    })),
  });

const mountPayment = async (items, { method = 'pix', attachTo, telas, router = novoRouter(telas) } = {}) => {
  const cart = useCartStore();
  items.forEach((item) => cart.addItem(item));
  await router.push('/payment');

  const wrapper = mount(PaymentView, {
    attachTo,
    global: {
      plugins: [pinia, router],
      stubs: { 'font-awesome-icon': { props: ['icon'], template: '<svg :data-icon="[].concat(icon).join(\'-\')" />' } },
    },
  });
  if (method) await wrapper.find(`input[type="radio"][value="${method}"]`).setValue();
  return { wrapper, router };
};

const ctaOf = (wrapper) => wrapper.find('.payment-page__resumo .order-summary__cta button');

const confirm = async (wrapper) => {
  await ctaOf(wrapper).trigger('click');
  await flushPromises();
};

const norm = (text) => text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const avisos = () => useToastStore().toasts.map(({ message, variant }) => [norm(message), variant]);
const enviado = (chamada = 0) => createOrder.mock.calls[chamada][0];

// O servidor que aceita: devolve o pedido com os itens e o total que recebeu
const aceitar = async ({ items, paymentMethod, customerName, expectedTotal }) => ({
  result: 'created',
  order: { id: 1050, date: '2026-12-27T12:00:00+00:00', status: 'pending', total: expectedTotal, paymentMethod, customerName, items },
});

const EDITADO = { unitPrice: -500, additionals: [{ name: 'Bacon', price: 0, quantity: 1 }] };
const AVISO_CARDAPIO = 'O carrinho foi atualizado com o cardápio. Confira o pedido antes de confirmar.';

describe('PaymentView', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    pinia = createPinia();
    setActivePinia(pinia);
    createOrder.mockImplementation(aceitar);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('um carrinho que bate com o cardápio vira pedido na primeira confirmação, sem conta nem nome', async () => {
    const { wrapper, router } = await mountPayment([burger()]);

    await confirm(wrapper);

    expect(enviado()).toMatchObject({ items: [burger()], paymentMethod: 'pix', customerName: '' });
    expect(enviado().expectedTotal).toBeCloseTo(2 * 29.49);
    expect(useCartStore().items).toEqual([]);
    expect(useOrdersStore().lastOrderId).toBe(1050);
    expect(router.currentRoute.value.path).toBe('/confirmation');
  });

  it('manda o nome que a pessoa digitou', async () => {
    const { wrapper } = await mountPayment([burger()]);
    await wrapper.find('#customerName').setValue('Ana');

    await confirm(wrapper);

    expect(enviado().customerName).toBe('Ana');
  });

  it('dois cliques em confirmar mandam um envio só', async () => {
    let responder;
    createOrder.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const { wrapper, router } = await mountPayment([burger()]);

    ctaOf(wrapper).element.click();
    ctaOf(wrapper).element.click();
    await flushPromises();
    await ctaOf(wrapper).trigger('click');
    responder(await aceitar(enviado()));
    await flushPromises();

    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.path).toBe('/confirmation');
  });

  it('com o preço editado no carrinho, o pedido sai com o total do cardápio, depois de um aviso', async () => {
    const { wrapper, router } = await mountPayment([{ ...burger(), ...EDITADO }]);
    expect(wrapper.text()).toContain(`Confirmar pedido · ${formatPrice(-1000)}`);

    await confirm(wrapper);

    // Nada é enviado: o carrinho volta ao preço do cardápio e a pessoa confere
    expect(createOrder).not.toHaveBeenCalled();
    expect(useCartStore().items).toEqual([burger()]);
    expect(avisos()).toEqual([[AVISO_CARDAPIO, 'info']]);
    expect(wrapper.text()).toContain(`Confirmar pedido · ${formatPrice(58.98)}`);
    expect(router.currentRoute.value.path).toBe('/payment');

    await confirm(wrapper);

    expect(enviado().expectedTotal).toBeCloseTo(2 * 29.49);
    expect(enviado().items[0].additionals).toEqual([{ name: 'Bacon', price: 3.5, quantity: 1 }]);
    expect(router.currentRoute.value.path).toBe('/confirmation');
  });

  // Confirma, sai para a Home com o envio no ar e devolve quem responde por ele
  const sairDuranteOEnvio = async (itens = [burger()], opcoes) => {
    let responder;
    createOrder.mockReturnValueOnce(new Promise((resolve) => (responder = resolve)));
    const { wrapper, router } = await mountPayment(itens, opcoes);
    await ctaOf(wrapper).trigger('click');
    await router.push('/');
    wrapper.unmount();
    return {
      router,
      responder: async (resposta) => {
        responder(resposta ?? (await aceitar(enviado())));
        await flushPromises();
      },
    };
  };

  it('quem sai da tela durante o envio recebe o aviso, sem mudar de página', async () => {
    const { router, responder } = await sairDuranteOEnvio();
    expect(avisos()).toEqual([]);

    await responder();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(avisos()).toEqual([['Seu pedido foi recebido.', 'success']]);
    expect(router.currentRoute.value.path).toBe('/');
    // O pedido existe no servidor: repetir a confirmação criaria outro
    expect(useOrdersStore().lastOrderId).toBe(1050);
    expect(useCartStore().items).toEqual([]);
  });

  it('quem saiu e mudou o carrinho recebe o aviso, e o carrinho novo fica', async () => {
    const { responder } = await sairDuranteOEnvio();
    useCartStore().addItem(burger());

    await responder();

    expect(avisos()).toEqual([['Seu pedido foi recebido.', 'success']]);
    expect(useCartStore().items).toHaveLength(2);
  });

  it('quem saiu e voltou ao pagamento vai para a confirmação, sem o aviso repetido', async () => {
    const { router, responder } = await sairDuranteOEnvio();
    await mountPayment([], { router, method: null });

    await responder();

    expect(router.currentRoute.value.path).toBe('/confirmation');
    expect(avisos()).toEqual([]);
  });

  it('quem saiu, voltou e já está na confirmação deste pedido não recebe o aviso', async () => {
    const { router, responder } = await sairDuranteOEnvio();
    const { wrapper } = await mountPayment([], { router });
    await confirm(wrapper);
    expect(router.currentRoute.value.path).toBe('/confirmation');

    await responder();

    expect(avisos()).toEqual([]);
  });

  it('quem saiu, voltou, confirmou de novo e saiu recebe um aviso só, porque o pedido é um só', async () => {
    const { router, responder } = await sairDuranteOEnvio();
    const { responder: responderDeNovo } = await sairDuranteOEnvio([], { router });
    const resposta = await aceitar(enviado());

    await responder(resposta);
    await responderDeNovo(resposta);

    expect(avisos()).toEqual([['Seu pedido foi recebido.', 'success']]);
  });

  it('quem saiu e já está na confirmação de outro pedido recebe o aviso do primeiro', async () => {
    const { router, responder } = await sairDuranteOEnvio();
    const primeiro = await aceitar(enviado());
    const { wrapper } = await mountPayment([burger()], { router });
    createOrder.mockResolvedValueOnce({ ...primeiro, order: { ...primeiro.order, id: 1051 } });
    await confirm(wrapper);
    expect(router.currentRoute.value.path).toBe('/confirmation');

    await responder(primeiro);

    expect(avisos()).toEqual([['Seu pedido foi recebido.', 'success']]);
    expect(useOrdersStore().lastOrderId).toBe(1051);
  });

  it('se o envio de quem saiu falha, nada aparece, e o carrinho e o envio pendente ficam', async () => {
    const { responder } = await sairDuranteOEnvio();

    await responder({ result: 'offline' });

    expect(avisos()).toEqual([]);
    expect(useCartStore().items).toHaveLength(1);
    expect(useOrdersStore().pending.requestId).toBe(enviado().requestId);
  });

  it('se nenhuma linha bate com o cardápio, o pedido não sai e a tela volta ao carrinho', async () => {
    const { wrapper, router } = await mountPayment([{ ...burger(), productId: 99 }]);

    await confirm(wrapper);

    expect(createOrder).not.toHaveBeenCalled();
    expect(useCartStore().items).toEqual([]);
    expect(router.currentRoute.value.path).toBe('/cart');
  });

  it('com a tela continuando, o aviso da conferência não expira (duration: 0)', async () => {
    const { wrapper } = await mountPayment([{ ...burger(), ...EDITADO }]);

    await confirm(wrapper);
    await vi.advanceTimersByTimeAsync(60000);
    expect(avisos()).toEqual([[AVISO_CARDAPIO, 'info']]);
  });

  it('com o carrinho esvaziado pela conferência, o aviso sobrevive à ida ao /cart e sai em 4 s', async () => {
    const { wrapper, router } = await mountPayment([{ ...burger(), productId: 99 }]);

    await confirm(wrapper);
    expect(router.currentRoute.value.path).toBe('/cart');
    expect(useToastStore().toasts).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(3999);
    expect(useToastStore().toasts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(useToastStore().toasts).toHaveLength(0);
  });
});

describe('PaymentView (o pedido existe, e a tela precisa dizer isso)', () => {
  // Rede caída, ou site republicado com a aba aberta: o arquivo da tela não vem
  const semArquivo = () => Promise.reject(new Error('Failed to fetch dynamically imported module'));

  beforeEach(() => {
    localStorage.clear();
    pinia = createPinia();
    setActivePinia(pinia);
    createOrder.mockImplementation(aceitar);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    createOrder.mockReset();
    history.replaceState(null, '', '/');
  });

  it('se a confirmação não abre, avisa que o pedido foi recebido e troca o botão por "Ver pedido"', async () => {
    const { wrapper } = await mountPayment([burger()], { telas: { '/confirmation': semArquivo } });

    await confirm(wrapper);

    expect(avisos()).toEqual([['Seu pedido foi recebido, mas a confirmação não abriu agora.', 'info']]);
    expect(norm(ctaOf(wrapper).text())).toBe('Ver pedido');
    expect(ctaOf(wrapper).classes()).not.toContain('is-loading');
    // Recarregar por conta própria também abre a confirmação, e não o carrinho vazio
    expect(location.pathname).toBe('/confirmation');
  });

  it('"Ver pedido" recarrega a página, sem mandar outro pedido', async () => {
    const { wrapper } = await mountPayment([burger()], { telas: { '/confirmation': semArquivo } });
    await confirm(wrapper);
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });

    await confirm(wrapper);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it('se o carrinho não abre, a resposta do servidor aparece no próprio pagamento', async () => {
    createOrder.mockResolvedValue({ result: 'unavailable', names: ['Cheese Bacon'] });
    const { wrapper } = await mountPayment([burger()], { telas: { '/cart': semArquivo } });

    await confirm(wrapper);

    expect(avisos()).toEqual([['“Cheese Bacon” saiu do cardápio. Remova o item do carrinho para continuar.', 'error']]);
  });

  it('a resposta que chega com o pagamento reaberto leva à confirmação, e não a um total zerado', async () => {
    let responder;
    createOrder.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const { wrapper, router } = await mountPayment([burger()]);
    // O envio é da tela que a pessoa fechou
    useOrdersStore().placeOrder({ items: [burger()], total: 58.98, paymentMethod: 'pix', customerName: '' });

    responder(await aceitar(enviado()));
    await flushPromises();

    expect(norm(ctaOf(wrapper).text())).not.toContain('R$ 0,00');
    expect(router.currentRoute.value.path).toBe('/confirmation');
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['abre', {}, '/confirmation', []],
    ['não abre', { '/confirmation': semArquivo }, '/payment', [['Seu pedido foi recebido, mas a confirmação não abriu agora.', 'info']]],
  ])('confirmado de novo, vale a primeira resposta, e não a falha da segunda (a confirmação %s)', async (_, telas, path, mensagens) => {
    const respostas = [];
    createOrder.mockImplementation(() => new Promise((resolve) => respostas.push(resolve)));
    const { wrapper, router } = await mountPayment([burger()], { telas });
    useOrdersStore().placeOrder({ items: [burger()], total: 58.98, paymentMethod: 'pix', customerName: '' });
    await confirm(wrapper);
    expect(enviado(1).requestId).toBe(enviado(0).requestId);

    respostas[0](await aceitar(enviado()));
    await flushPromises();
    expect(router.currentRoute.value.path).toBe(path);
    respostas[1]({ result: 'offline' });
    await flushPromises();

    expect(avisos()).toEqual(mensagens);
    expect(router.currentRoute.value.path).toBe(path);
  });
});

// Cada retorno do place_order, com o texto combinado no plano
describe('PaymentView (respostas do servidor)', () => {
  beforeEach(() => {
    localStorage.clear();
    pinia = createPinia();
    setActivePinia(pinia);
  });

  afterEach(() => vi.resetAllMocks());

  const totalNovo = (unitPrice) => ({
    result: 'total_changed',
    // Como o servidor devolve: sem a imagem e com o preço dele
    items: [{ ...burger(), image: undefined, unitPrice }],
    total: unitPrice * 2,
  });

  it('total_changed: o resumo e o botão mostram o valor do servidor, e o carrinho não muda', async () => {
    createOrder.mockResolvedValueOnce(totalNovo(31.49));
    const { wrapper, router } = await mountPayment([burger()]);

    await confirm(wrapper);

    expect(norm(ctaOf(wrapper).text())).toBe('Confirmar pedido · R$ 62,98');
    expect(norm(wrapper.find('.order-summary__line-total').text())).toBe('R$ 62,98');
    expect(norm(wrapper.find('.order-summary__value').text())).toBe('R$ 62,98');
    expect(avisos()).toEqual([['O total mudou para R$ 62,98. Confira e confirme de novo.', 'info']]);
    expect(useCartStore().items).toEqual([burger()]);
    expect(router.currentRoute.value.path).toBe('/payment');
  });

  it('duas confirmações seguidas depois de total_changed: cada uma manda o total do servidor, sem refazer a conta local', async () => {
    createOrder
      .mockResolvedValueOnce(totalNovo(31.49))
      .mockResolvedValueOnce(totalNovo(32.49))
      .mockImplementationOnce(aceitar);
    const { wrapper, router } = await mountPayment([burger()]);
    const conferencia = vi.spyOn(useCartStore(), 'syncWithCatalog');

    await confirm(wrapper);
    await confirm(wrapper);
    expect(norm(ctaOf(wrapper).text())).toBe('Confirmar pedido · R$ 64,98');
    expect(avisos()).toEqual([['O total mudou para R$ 64,98. Confira e confirme de novo.', 'info']]);
    await confirm(wrapper);

    [58.98, 62.98, 64.98].forEach((total, i) => expect(createOrder.mock.calls[i][0].expectedTotal).toBeCloseTo(total, 2));
    expect(createOrder).toHaveBeenCalledTimes(3);
    expect(new Set(createOrder.mock.calls.map(([{ requestId }]) => requestId)).size).toBe(1);
    expect(conferencia).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.path).toBe('/confirmation');
    expect(useCartStore().items).toEqual([]);
  });

  it.each([
    [['Batata Frita'], '“Batata Frita” saiu do cardápio. Remova o item do carrinho para continuar.'],
    [
      ['Batata Frita', 'Bacon', 'Ovo'],
      '“Batata Frita”, “Bacon” e “Ovo” saíram do cardápio. Remova esses itens do carrinho para continuar.',
    ],
  ])('unavailable: diz o que saiu do cardápio (%s) e leva ao carrinho', async (names, mensagem) => {
    createOrder.mockResolvedValue({ result: 'unavailable', names });
    const { wrapper, router } = await mountPayment([burger()]);

    await confirm(wrapper);

    expect(router.currentRoute.value.path).toBe('/cart');
    expect(avisos()).toEqual([[mensagem, 'error']]);
    expect(useCartStore().items).toHaveLength(1);
  });

  it('invalid: pede para refazer o item e leva ao carrinho', async () => {
    createOrder.mockResolvedValue({ result: 'invalid' });
    const { wrapper, router } = await mountPayment([burger()]);

    await confirm(wrapper);

    expect(router.currentRoute.value.path).toBe('/cart');
    expect(avisos()).toEqual([['Um item do carrinho não pôde ser lido. Remova-o e adicione de novo.', 'error']]);
  });

  it.each([
    [{ result: 'limit', reason: 'visitor' }, 'Você já fez 10 pedidos hoje nesta demonstração.'],
    [{ result: 'limit', reason: 'lines' }, 'Este pedido passa de 20 itens diferentes. Tire algum para continuar.'],
    [{ result: 'limit', reason: 'total' }, 'A demonstração está cheia agora. Tente mais tarde.'],
    [{ result: 'busy' }, 'Muitos pedidos desta rede agora. Tente de novo em alguns minutos.'],
    [
      { result: 'offline' },
      'Não conseguimos enviar o pedido agora. Seu carrinho está guardado. Tente de novo em instantes.',
    ],
  ])('$result $reason: avisa, a tela continua e o carrinho fica', async (resposta, mensagem) => {
    createOrder.mockResolvedValue(resposta);
    const { wrapper, router } = await mountPayment([burger()]);

    await confirm(wrapper);

    expect(avisos()).toEqual([[mensagem, 'error']]);
    expect(router.currentRoute.value.path).toBe('/payment');
    expect(useCartStore().items).toHaveLength(1);
    expect(ctaOf(wrapper).classes()).not.toContain('is-loading');
  });

  it('sem resposta do servidor, "Tentar de novo" repete o mesmo envio, com o foco no botão do pedido', async () => {
    createOrder.mockResolvedValueOnce({ result: 'offline' });
    const { wrapper, router } = await mountPayment([burger()], { attachTo: document.body });
    await confirm(wrapper);
    const [aviso] = useToastStore().toasts;
    expect(aviso.action.label).toBe('Tentar de novo');
    let responder;
    createOrder.mockReturnValueOnce(new Promise((resolve) => (responder = resolve)));

    useToastStore().runAction(aviso.id);
    await flushPromises();
    expect(avisos()).toEqual([]);
    expect(ctaOf(wrapper).text()).toBe('Enviando pedido…');
    expect(document.activeElement).toBe(ctaOf(wrapper).element);

    responder(await aceitar(enviado(1)));
    await flushPromises();
    expect(enviado(1)).toEqual(enviado(0));
    expect(router.currentRoute.value.path).toBe('/confirmation');
    wrapper.unmount();
  });

  it.each([{ result: 'busy' }, { result: 'limit', reason: 'visitor' }, { result: 'total_changed', items: [], total: 31.49 }])(
    '$result: tentar na hora não resolve, e o aviso não oferece',
    async (resposta) => {
      createOrder.mockResolvedValue(resposta);
      const { wrapper } = await mountPayment([burger()]);

      await confirm(wrapper);

      expect(useToastStore().toasts.map(({ action }) => action)).toEqual([null]);
    },
  );

  it('uma nova tentativa tira o aviso da anterior', async () => {
    createOrder.mockResolvedValueOnce({ result: 'offline' });
    const { wrapper } = await mountPayment([burger()]);
    await confirm(wrapper);
    createOrder.mockReturnValue(new Promise(() => {}));

    await confirm(wrapper);

    expect(avisos()).toEqual([]);
  });

  it('recarregada depois de um envio sem resposta, volta com a forma e o nome, e repete o mesmo id', async () => {
    createOrder.mockResolvedValueOnce({ result: 'offline' });
    const antes = await mountPayment([burger()], { method: 'cash' });
    await antes.wrapper.find('#customerName').setValue('Ana');
    await confirm(antes.wrapper);
    const { pending } = useOrdersStore();
    antes.wrapper.unmount();

    pinia = createPinia();
    setActivePinia(pinia);
    useOrdersStore().pending = pending;
    createOrder.mockImplementation(aceitar);
    const { wrapper } = await mountPayment([burger()], { method: null });
    expect(wrapper.find('input[type="radio"]:checked').element.value).toBe('cash');
    expect(wrapper.find('#customerName').element.value).toBe('Ana');
    await confirm(wrapper);

    expect(enviado(1).requestId).toBe(enviado(0).requestId);
  });
});

// Pagamento no M3 (docs/direcoes/desenho/carrinho-pagamento.md, §5.6 a §5.8 e §9). As setas do grupo
// de rádios são do navegador [92][96] e não andam no jsdom: ficam no keyboard.mjs.
describe('PaymentView (Pagamento do Material 3)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    pinia = createPinia();
    setActivePinia(pinia);
    createOrder.mockImplementation(aceitar);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('"Entrega" e "Forma de pagamento" em seções com h2; só a Entrega vira região nomeada', async () => {
    const { wrapper } = await mountPayment([burger()], { method: null });
    const secoes = wrapper.findAll('section.payment-page__secao');
    expect(secoes.map((secao) => secao.find('h2').text())).toEqual(['Entrega', 'Forma de pagamento']);
    expect(secoes[0].attributes('aria-labelledby')).toBe('entrega-titulo');
    expect(secoes[0].find('h2').attributes('id')).toBe('entrega-titulo');
    expect(secoes[1].attributes('aria-labelledby')).toBeUndefined();
    expect(secoes[1].find('h2').classes()).not.toContain('visually-hidden');
  });

  it('um fieldset com a legend escondida e quatro rádios no mesmo name, nenhum marcado ao abrir', async () => {
    const { wrapper } = await mountPayment([burger()], { method: null });
    const grupo = wrapper.find('section.payment-page__secao fieldset.payment-picker');
    const legenda = grupo.find('legend');
    expect(legenda.text()).toBe('Forma de pagamento');
    expect(legenda.classes()).toContain('visually-hidden');

    const radios = grupo.findAll('input[type="radio"]');
    expect(radios.map((radio) => radio.element.value)).toEqual(['credit', 'debit', 'pix', 'cash']);
    expect(new Set(radios.map((radio) => radio.attributes('name')))).toEqual(new Set(['payment-method']));
    expect(radios.some((radio) => radio.element.checked)).toBe(false);
    expect(radios.every((radio) => radio.classes().includes('payment-option__input'))).toBe(true);
  });

  it('cada opção tem o controle com o check no início e o ícone da forma no fim; a marcada fica is-checked', async () => {
    const { wrapper } = await mountPayment([burger()]);
    const opcoes = wrapper.findAll('label.payment-option');
    expect(opcoes).toHaveLength(4);
    for (const opcao of opcoes) {
      const filhos = [...opcao.element.children].map((el) => el.getAttribute('class'));
      expect(filhos[0]).toContain('payment-option__input');
      expect(filhos[1]).toContain('payment-option__controle');
      expect(filhos.at(-1)).toContain('payment-option__icon');
      const controle = opcao.find('.payment-option__controle');
      expect(controle.attributes('aria-hidden')).toBe('true');
      expect(controle.find('.payment-option__check').attributes('data-icon')).toBe('fas-check');
    }
    expect(opcoes.map((opcao) => opcao.classes().includes('is-checked'))).toEqual([false, false, true, false]);
    expect(wrapper.find('[data-icon="fas-circle-check"]').exists()).toBe(false);
  });

  it('o aviso de demonstração vem antes de tudo', async () => {
    const { wrapper } = await mountPayment([burger()], { method: null });
    const aviso = wrapper.find('h1 + .payment-page__aviso');
    expect(aviso.text()).toBe(
      'Esta loja é uma demonstração: nada será cobrado nem entregue. O pedido fica guardado por 7 dias e depois é apagado.',
    );
    expect(aviso.find('[aria-hidden="true"] svg').attributes('data-icon')).toBe('fas-circle-info');
  });

  it('a Entrega tem um endereço de exemplo, sem link para o perfil', async () => {
    const { wrapper } = await mountPayment([burger()], { method: null });
    const entrega = wrapper.find('section[aria-labelledby="entrega-titulo"]');
    expect(entrega.findAll('address span').map((linha) => linha.text())).toEqual([
      'Rua do Exemplo, 123',
      'Centro',
      'Navegantes/SC',
    ]);
    expect(entrega.find('.payment-page__apoio').text()).toBe('Endereço de exemplo: você não precisa informar o seu.');
    expect(wrapper.find('a').exists()).toBe(false);
  });

  it('o nome é opcional, com até 40 caracteres', async () => {
    const { wrapper } = await mountPayment([burger()], { method: null });
    const campo = wrapper.find('#customerName');
    expect(wrapper.find('label[for="customerName"]').text()).toBe('Como podemos chamar você?');
    expect(campo.attributes('maxlength')).toBe('40');
    expect(campo.attributes('required')).toBeUndefined();
    expect(campo.attributes('autocomplete')).toBe('given-name');
    expect(wrapper.find('#customerName-ajuda').text()).toBe('Opcional, até 40 caracteres.');
  });

  it('o CTA fica com aria-disabled (e não disabled) até marcar uma forma; o clique não envia; marcar habilita e tira a ajuda', async () => {
    const { wrapper } = await mountPayment([burger()], { method: null });
    const cta = ctaOf(wrapper);
    expect(cta.classes()).toEqual(expect.arrayContaining(['payment-page__cta', 'm3-botao--filled', 'btn--lg', 'btn--block']));
    expect(cta.attributes('aria-disabled')).toBe('true');
    expect(cta.attributes('disabled')).toBeUndefined();
    expect(cta.attributes('aria-describedby')).toBe('pagamento-ajuda');
    expect(wrapper.find('#pagamento-ajuda').text()).toBe('Escolha uma forma de pagamento');

    await cta.trigger('click');
    expect(ctaOf(wrapper).classes()).not.toContain('is-loading');
    expect(createOrder).not.toHaveBeenCalled();

    await wrapper.find('input[type="radio"][value="cash"]').setValue();
    expect(ctaOf(wrapper).attributes('aria-disabled')).toBeUndefined();
    expect(ctaOf(wrapper).attributes('aria-describedby')).toBeUndefined();
    expect(wrapper.find('#pagamento-ajuda').exists()).toBe(false);
    expect(ctaOf(wrapper).text()).toBe(`Confirmar pedido · ${formatPrice(2 * 29.49)}`);
  });

  it('"Enviando pedido…" em is-loading, sem aria-busy, até o servidor responder', async () => {
    let responder;
    createOrder.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const { wrapper } = await mountPayment([burger()]);
    await ctaOf(wrapper).trigger('click');

    expect(ctaOf(wrapper).text()).toBe('Enviando pedido…');
    expect(ctaOf(wrapper).classes()).toContain('is-loading');
    expect(ctaOf(wrapper).attributes('aria-busy')).toBeUndefined();

    responder({ result: 'offline' });
    await flushPromises();
    expect(ctaOf(wrapper).classes()).not.toContain('is-loading');
  });

  it('depois do aviso da conferência, o elemento focado rola para a vista (block: nearest)', async () => {
    const rolar = vi.fn();
    HTMLElement.prototype.scrollIntoView = rolar;
    try {
      const { wrapper } = await mountPayment(
        [{ ...burger(), ...EDITADO }],
        { attachTo: document.body }
      );
      ctaOf(wrapper).element.focus();
      await confirm(wrapper);

      expect(useToastStore().toasts).toHaveLength(1);
      expect(rolar).toHaveBeenCalledWith({ block: 'nearest' });
      expect(rolar.mock.contexts.at(-1)).toBe(document.activeElement);
      wrapper.unmount();
    } finally {
      delete HTMLElement.prototype.scrollIntoView;
    }
  });
});
