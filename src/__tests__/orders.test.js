import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import piniaPersist from 'pinia-plugin-persistedstate';
import { createOrder, listOrders, setOrderStatus } from '@/services/ordersService';
import { useCartStore } from '@/stores/cart';
import { useOrdersStore } from '@/stores/orders';

vi.mock('@/services/ordersService', async (original) => ({
  ...(await original()),
  createOrder: vi.fn(),
  listOrders: vi.fn(),
  setOrderStatus: vi.fn(),
}));

const KEY = 'smash-burger:orders';
const saved = () => JSON.parse(localStorage.getItem(KEY));

const BURGER = {
  productId: 1,
  category: 'foods',
  name: 'Cheese Bacon',
  image: '/images/foods/cheese-bacon',
  unitPrice: 25.99 + 3.5,
  quantity: 2,
  removedIngredients: ['Tomate'],
  additionals: [{ name: 'Bacon', price: 3.5, quantity: 1 }],
  observation: '',
};
const pedido = (id, changes = {}) => ({
  id,
  date: '2026-12-27T12:00:00+00:00',
  status: 'pending',
  total: 58.98,
  paymentMethod: 'pix',
  customerName: 'Ana',
  items: [BURGER],
  ...changes,
});
const envio = (changes = {}) => ({
  items: [BURGER],
  total: 58.98,
  paymentMethod: 'pix',
  customerName: 'Ana',
  ...changes,
});
const idsEnviados = () => createOrder.mock.calls.map(([{ requestId }]) => requestId);

// Cada chamada é uma página recarregada: a Pinia nova lê o que ficou no navegador
const abrir = () => {
  const pinia = createPinia().use(piniaPersist);
  createApp({}).use(pinia);
  setActivePinia(pinia);
  return useOrdersStore();
};

beforeEach(() => {
  localStorage.clear();
  createOrder.mockResolvedValue({ result: 'offline' });
  listOrders.mockResolvedValue({ result: 'ok', orders: [] });
});

afterEach(() => vi.resetAllMocks());

describe('placeOrder', () => {
  it('manda o pedido com um id próprio e o total da tela', async () => {
    await abrir().placeOrder(envio({ customerName: '  Ana ' }));

    expect(createOrder).toHaveBeenCalledWith({
      requestId: expect.stringMatching(/^[0-9a-f]{32}$/),
      items: [BURGER],
      paymentMethod: 'pix',
      customerName: 'Ana',
      expectedTotal: 58.98,
    });
  });

  it('criado: guarda o pedido, esvazia o carrinho e apaga o envio pendente', async () => {
    const store = abrir();
    useCartStore().addItem(BURGER);
    createOrder.mockResolvedValue({ result: 'created', order: pedido(1050) });

    expect(await store.placeOrder(envio())).toEqual({ result: 'created', order: pedido(1050) });

    expect(store.lastOrder).toEqual(pedido(1050));
    expect(useCartStore().items).toEqual([]);
    await nextTick();
    expect(saved()).toEqual({ lastOrderId: 1050, pending: null });
  });

  it('o envio repetido que devolve um pedido já listado não o duplica', async () => {
    const store = abrir();
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1051), pedido(1050)] });
    await store.fetchOrders();
    createOrder.mockResolvedValue({ result: 'created', order: pedido(1050) });

    await store.placeOrder(envio());

    expect(store.orders.map(({ id }) => id)).toEqual([1050, 1051]);
  });

  it('o carrinho que mudou durante o envio não é esvaziado', async () => {
    const store = abrir();
    const cart = useCartStore();
    cart.addItem(BURGER);
    createOrder.mockImplementation(async () => {
      cart.addItem({ ...BURGER, productId: 2 });
      return { result: 'created', order: pedido(1050) };
    });

    await store.placeOrder(envio());

    expect(cart.items).toHaveLength(2);
  });

  it('o mesmo carrinho regravado durante o envio, com os campos em outra ordem, é esvaziado', async () => {
    const store = abrir();
    const cart = useCartStore();
    cart.addItem(BURGER);
    createOrder.mockImplementation(async () => {
      cart.items = cart.items.map((item) => Object.fromEntries(Object.entries(item).reverse()));
      return { result: 'created', order: pedido(1050) };
    });

    await store.placeOrder(envio());

    expect(cart.items).toEqual([]);
  });

  it.each(['total_changed', 'unavailable', 'invalid', 'limit', 'busy', 'offline'])(
    '%s: o carrinho e o envio pendente continuam',
    async (result) => {
      const store = abrir();
      useCartStore().addItem(BURGER);
      createOrder.mockResolvedValue({ result });

      await store.placeOrder(envio());

      expect(useCartStore().items).toHaveLength(1);
      expect(store.lastOrderId).toBeNull();
      expect(store.pending).not.toBeNull();
    },
  );
});

describe('dois envios ao mesmo tempo, com a rede lenta', () => {
  let respostas;
  beforeEach(() => {
    respostas = [];
    createOrder.mockImplementation(() => new Promise((resolve) => respostas.push(resolve)));
  });
  const criado = (id) => ({ result: 'created', order: pedido(id) });
  const MAIOR = envio({ items: [{ ...BURGER, quantity: 3 }] });

  it('a resposta do primeiro não apaga o envio pendente do segundo, que repetido usa o mesmo id', async () => {
    const store = abrir();
    const primeiro = store.placeOrder(envio());
    store.placeOrder(MAIOR);

    respostas[0](criado(1050));
    await primeiro;
    expect(store.lastOrderId).toBe(1050);
    abrir().placeOrder(MAIOR);

    expect(idsEnviados()[2]).toBe(idsEnviados()[1]);
    expect(idsEnviados()[1]).not.toBe(idsEnviados()[0]);
  });

  it('o primeiro, respondido por último, entra na lista sem tomar o lugar do último pedido', async () => {
    const store = abrir();
    const primeiro = store.placeOrder(envio());
    const segundo = store.placeOrder(MAIOR);

    respostas[1](criado(1051));
    await segundo;
    respostas[0](criado(1050));
    await primeiro;

    expect(store.lastOrderId).toBe(1051);
    expect(store.orders.map(({ id }) => id).sort()).toEqual([1050, 1051]);
  });

  it('o primeiro não esvazia o carrinho que a pessoa confirmou de novo com outra forma', async () => {
    const store = abrir();
    useCartStore().addItem(BURGER);
    const primeiro = store.placeOrder(envio());
    store.placeOrder(envio({ paymentMethod: 'cash' }));

    respostas[0](criado(1050));
    await primeiro;

    expect(useCartStore().items).toHaveLength(1);
  });
});

describe('envio pendente', () => {
  it('fica salvo antes da resposta, com a forma, o nome e a assinatura, sem itens nem preço', async () => {
    createOrder.mockReturnValue(new Promise(() => {}));
    abrir().placeOrder(envio());
    await nextTick();

    expect(saved()).toEqual({
      lastOrderId: null,
      pending: {
        requestId: idsEnviados()[0],
        paymentMethod: 'pix',
        customerName: 'Ana',
        signature: expect.stringMatching(/^[0-9a-z]{1,7}$/),
      },
    });
  });

  it('recarregar e repetir as mesmas escolhas usa o mesmo id, para não duplicar o pedido', async () => {
    await abrir().placeOrder(envio());
    await abrir().placeOrder(envio());

    expect(new Set(idsEnviados()).size).toBe(1);
  });

  it('o preço não entra na assinatura: a segunda confirmação, com os itens do servidor, usa o mesmo id', async () => {
    const store = abrir();
    await store.placeOrder(envio());
    // O servidor devolve as escolhas em outra ordem de campos, sem a imagem e com o preço dele
    const doServidor = {
      name: 'Cheese Bacon',
      category: 'foods',
      quantity: 2,
      unitPrice: 31.49,
      productId: 1,
      additionals: [{ quantity: 1, price: 5.5, name: 'Bacon' }],
      observation: '',
      removedIngredients: ['Tomate'],
    };
    await store.placeOrder(envio({ items: [doServidor], total: 62.98 }));

    expect(new Set(idsEnviados()).size).toBe(1);
  });

  it.each([
    ['o produto', { items: [{ ...BURGER, productId: 2 }] }],
    ['a categoria', { items: [{ ...BURGER, category: 'desserts' }] }],
    ['a quantidade', { items: [{ ...BURGER, quantity: 3 }] }],
    ['os ingredientes retirados', { items: [{ ...BURGER, removedIngredients: [] }] }],
    ['os adicionais', { items: [{ ...BURGER, additionals: [{ name: 'Bacon', price: 3.5, quantity: 2 }] }] }],
    ['a observação', { items: [{ ...BURGER, observation: 'bem passado' }] }],
    ['a forma de pagamento', { paymentMethod: 'cash' }],
    ['o nome', { customerName: 'Bia' }],
  ])('mudar %s troca o id', async (_, changes) => {
    const store = abrir();
    await store.placeOrder(envio());
    await store.placeOrder(envio(changes));

    expect(new Set(idsEnviados()).size).toBe(2);
  });

  it('depois de um pedido criado, o próximo igual é outro pedido', async () => {
    const store = abrir();
    createOrder.mockResolvedValue({ result: 'created', order: pedido(1050) });
    await store.placeOrder(envio());
    await store.placeOrder(envio());

    expect(new Set(idsEnviados()).size).toBe(2);
  });
});

describe('fetchOrders', () => {
  it('troca a lista pela do servidor e não a grava no navegador', async () => {
    const store = abrir();
    listOrders.mockResolvedValue({ result: 'ok', orders: [pedido(1051), pedido(1050)] });

    expect(await store.fetchOrders()).toBe('ok');
    expect(store.orders.map(({ id }) => id)).toEqual([1051, 1050]);
    await nextTick();
    expect(localStorage.getItem(KEY) ?? '').not.toContain('Cheese Bacon');
  });

  it('com o servidor fora, a lista que já estava na tela fica', async () => {
    const store = abrir();
    listOrders.mockResolvedValueOnce({ result: 'ok', orders: [pedido(1050)] });
    await store.fetchOrders();
    listOrders.mockResolvedValueOnce({ result: 'offline' });

    expect(await store.fetchOrders()).toBe('offline');
    expect(store.orders).toHaveLength(1);
  });

  describe('duas buscas ao mesmo tempo', () => {
    let respostas;
    let store;
    beforeEach(() => {
      respostas = [];
      store = abrir();
      listOrders.mockImplementation(() => new Promise((resolve) => respostas.push(resolve)));
    });
    const lista = (...ids) => ({ result: 'ok', orders: ids.map((id) => pedido(id)) });
    const buscarDuas = () => [store.fetchOrders(), store.fetchOrders()];

    it.each([
      ['a lista', lista(1050)],
      ['a falha', { result: 'offline' }],
    ])('%s da antiga, que chega depois, não vale mais', async (_, resposta) => {
      const [antiga, nova] = buscarDuas();
      respostas[1](lista(1051, 1050));
      expect(await nova).toBe('ok');
      respostas[0](resposta);

      expect(await antiga).toBe('ok');
      expect(store.orders.map(({ id }) => id)).toEqual([1051, 1050]);
    });

    it('se a nova falhou, a lista da antiga vale', async () => {
      const [antiga, nova] = buscarDuas();
      respostas[1]({ result: 'offline' });
      expect(await nova).toBe('offline');
      respostas[0](lista(1050));

      expect(await antiga).toBe('ok');
      expect(store.orders.map(({ id }) => id)).toEqual([1050]);
    });

    it('a antiga, ignorada, não esconde a falha de uma terceira', async () => {
      const [antiga, nova] = buscarDuas();
      respostas[1](lista(1050));
      await nova;
      const terceira = store.fetchOrders();
      respostas[2]({ result: 'offline' });
      expect(await terceira).toBe('offline');
      respostas[0](lista());

      expect(await antiga).toBe('offline');
      expect(store.orders.map(({ id }) => id)).toEqual([1050]);
    });
  });

  it('um pedido criado durante a busca não some com a resposta antiga', async () => {
    const store = abrir();
    let responder;
    listOrders.mockReturnValueOnce(new Promise((resolve) => (responder = resolve)));
    listOrders.mockResolvedValueOnce({ result: 'ok', orders: [pedido(1050)] });
    const busca = store.fetchOrders();
    createOrder.mockResolvedValue({ result: 'created', order: pedido(1050) });
    await store.placeOrder(envio());
    responder({ result: 'ok', orders: [] });

    expect(await busca).toBe('ok');
    expect(store.lastOrder).toEqual(pedido(1050));
  });
});

describe('changeStatus', () => {
  const lista = (...pedidos) => ({ result: 'ok', orders: pedidos });
  const status = (store) => store.orders.map((order) => order.status);
  let store;
  beforeEach(async () => {
    store = abrir();
    listOrders.mockResolvedValue(lista(pedido(1051), pedido(1050)));
    await store.fetchOrders();
  });

  it('manda o status da tela e o novo, e guarda o pedido que o servidor devolveu', async () => {
    setOrderStatus.mockResolvedValue({ result: 'updated', order: pedido(1050, { status: 'preparing' }) });

    expect(await store.changeStatus(1050, 'preparing')).toBe('updated');
    expect(setOrderStatus).toHaveBeenCalledWith({ id: 1050, from: 'pending', to: 'preparing' });
    expect(status(store)).toEqual(['pending', 'preparing']);
    expect(store.saving).toEqual({});
  });

  it('enquanto o servidor não responde, o status novo fica em saving, e um segundo toque não manda nada', async () => {
    let responder;
    setOrderStatus.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const mudanca = store.changeStatus(1050, 'preparing');

    expect(store.saving).toEqual({ 1050: 'preparing' });
    expect(status(store)).toEqual(['pending', 'pending']);
    expect(await store.changeStatus(1050, 'delivery')).toBeNull();
    expect(setOrderStatus).toHaveBeenCalledTimes(1);

    responder({ result: 'updated', order: pedido(1050, { status: 'preparing' }) });
    await mudanca;
    expect(store.saving).toEqual({});
  });

  it.each(['offline', 'busy'])('%s: o status continua o de antes', async (result) => {
    setOrderStatus.mockResolvedValue({ result });

    expect(await store.changeStatus(1050, 'preparing')).toBe('offline');
    expect(status(store)).toEqual(['pending', 'pending']);
    expect(store.saving).toEqual({});
  });

  it('nenhuma linha mudada: busca de novo e mostra o que o servidor tem', async () => {
    setOrderStatus.mockResolvedValue({ result: 'stale' });
    listOrders.mockResolvedValue(lista(pedido(1051), pedido(1050, { status: 'delivery' })));

    expect(await store.changeStatus(1050, 'preparing')).toBe('stale');
    expect(status(store)).toEqual(['pending', 'delivery']);
    expect(store.saving).toEqual({});
  });

  it('nenhuma linha mudada e a busca também falha: é offline', async () => {
    setOrderStatus.mockResolvedValue({ result: 'stale' });
    listOrders.mockResolvedValue({ result: 'offline' });

    expect(await store.changeStatus(1050, 'preparing')).toBe('offline');
    expect(store.saving).toEqual({});
  });

  it('a busca que começou antes da mudança e responde depois não traz o status velho de volta', async () => {
    let responder;
    listOrders.mockReturnValueOnce(new Promise((resolve) => (responder = resolve)));
    const busca = store.fetchOrders();
    setOrderStatus.mockResolvedValue({ result: 'updated', order: pedido(1050, { status: 'preparing' }) });
    await store.changeStatus(1050, 'preparing');
    listOrders.mockResolvedValue(lista(pedido(1051), pedido(1050, { status: 'preparing' })));
    responder(lista(pedido(1051), pedido(1050)));

    expect(await busca).toBe('ok');
    expect(status(store)).toEqual(['pending', 'preparing']);
  });

  it('o que está sendo gravado não vai para o navegador', async () => {
    setOrderStatus.mockReturnValue(new Promise(() => {}));
    store.changeStatus(1050, 'preparing');
    await nextTick();

    expect(localStorage.getItem(KEY) ?? '').not.toContain('preparing');
  });
});

describe('estado salvo', () => {
  const PENDENTE = { requestId: 'a'.repeat(32), paymentMethod: 'pix', customerName: 'Ana', signature: 'abc123' };
  const salvar = (state) => localStorage.setItem(KEY, JSON.stringify(state));

  it('volta inteiro ao recarregar', () => {
    salvar({ lastOrderId: 1050, pending: PENDENTE });
    const store = abrir();

    expect(store.lastOrderId).toBe(1050);
    expect(store.pending).toEqual(PENDENTE);
  });

  it.each([
    ['o id não é um uuid', { ...PENDENTE, requestId: 'x' }],
    ['a forma de pagamento não existe', { ...PENDENTE, paymentMethod: 'fiado' }],
    ['o nome não é texto', { ...PENDENTE, customerName: 5 }],
    ['o nome passa de 40 caracteres', { ...PENDENTE, customerName: 'a'.repeat(41) }],
    ['a assinatura falta', { ...PENDENTE, signature: undefined }],
    ['não é um objeto', 'pedido'],
  ])('o envio pendente sai quando %s, e a correção é regravada', (_, pending) => {
    salvar({ lastOrderId: 1050, pending });

    expect(abrir().pending).toBeNull();
    expect(saved()).toEqual({ lastOrderId: 1050, pending: null });
  });

  it('o número que não é inteiro sai', () => {
    salvar({ lastOrderId: '1050', pending: null });

    expect(abrir().lastOrderId).toBeNull();
  });
});
