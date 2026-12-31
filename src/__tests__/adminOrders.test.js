import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import piniaPersist from 'pinia-plugin-persistedstate';
import { setOrderStatus } from '@/services/ordersService';
import { useAdminOrdersStore } from '@/stores/adminOrders';
import { useOrdersStore } from '@/stores/orders';
import { resolveCartItem } from '@/utils/cartItems';
import { EXAMPLE_ORDERS } from '@/utils/exampleOrders';
import { describeItem } from '@/utils/formatters';
import { ORDER_STATUSES } from '@/utils/orderStatus';
import { paymentLabel } from '@/utils/paymentMethods';
import { isOrderLine } from '@/utils/storedState';
import menu from '@/json/products.json';

vi.mock('@/services/ordersService', async (original) => ({ ...(await original()), setOrderStatus: vi.fn() }));

const KEY = 'smash-burger:demo-status:v1';
const saved = () => JSON.parse(localStorage.getItem(KEY));

const pedido = (id, changes = {}) => ({
  id,
  date: '2026-12-30T12:00:00+00:00',
  status: 'pending',
  total: 25.99,
  paymentMethod: 'pix',
  customerName: null,
  items: [{ productId: 1, category: 'foods', name: 'Cheese Bacon', unitPrice: 25.99, quantity: 1 }],
  ...changes,
});

// Cada chamada é uma página recarregada
const abrir = () => {
  const pinia = createPinia().use(piniaPersist);
  createApp({}).use(pinia);
  setActivePinia(pinia);
  return useAdminOrdersStore();
};
const status = (store) => store.orders.map((order) => order.status);

beforeEach(() => localStorage.clear());
afterEach(() => vi.resetAllMocks());

describe('pedidos de exemplo', () => {
  const catalogo = { ...menu.menuItems, foodAdditionals: menu.foodAdditionals, dessertAdditionals: menu.dessertAdditionals };
  const itens = EXAMPLE_ORDERS.flatMap((order) => order.items);

  it('cada item tem o nome, o preço e a personalização que o cardápio aceita, no formato dos pedidos reais', () => {
    for (const item of itens) {
      // eslint-disable-next-line no-unused-vars
      const { image, ...doCardapio } = resolveCartItem(item, catalogo);
      expect(item).toEqual(doCardapio);
      expect(isOrderLine(item)).toBe(true);
    }
  });

  it('o total é a soma dos itens, e a forma de pagamento existe', () => {
    for (const { items, total, paymentMethod } of EXAMPLE_ORDERS) {
      expect(total).toBeCloseTo(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0), 10);
      expect(paymentLabel(paymentMethod)).toBeTruthy();
    }
  });

  it('pelo menos um item é personalizado, e nenhum pedido leva telefone nem endereço', () => {
    expect(itens.some((item) => describeItem(item).length > 0)).toBe(true);
    for (const order of EXAMPLE_ORDERS) {
      expect(Object.keys(order).sort()).toEqual(['customerName', 'id', 'items', 'paymentMethod', 'status', 'total']);
    }
  });
});

describe('lista do painel', () => {
  it('sem pedidos do visitante, só os exemplos', () => {
    expect(abrir().orders.map(({ id, own }) => [id, own])).toEqual(EXAMPLE_ORDERS.map(({ id }) => [id, false]));
  });

  it('os do visitante vêm primeiro, na ordem do servidor, e depois os exemplos', () => {
    const store = abrir();
    useOrdersStore().orders = [pedido(1051), pedido(1050)];

    expect(store.orders.map(({ id, own }) => [id, own])).toEqual([
      [1051, true],
      [1050, true],
      ...EXAMPLE_ORDERS.map(({ id }) => [id, false]),
    ]);
  });

  it('conta por status os do visitante e os exemplos', () => {
    const store = abrir();
    useOrdersStore().orders = [pedido(1051), pedido(1050, { status: 'delivery' })];

    expect(ORDER_STATUSES.map(store.countByStatus)).toEqual([2, 1, 1, 0]);
  });
});

describe('advanceStatus', () => {
  it('leva o exemplo de Pendente a Concluído, sem o servidor, e para no último', async () => {
    const store = abrir();

    for (const esperado of ['preparing', 'delivery', 'completed']) {
      expect(await store.advanceStatus(1)).toEqual({ result: 'updated', status: esperado });
      expect(status(store)[0]).toBe(esperado);
    }
    expect(await store.advanceStatus(1)).toBeNull();
    expect(await store.advanceStatus(99)).toBeNull();
    expect(setOrderStatus).not.toHaveBeenCalled();
  });

  it('no pedido do visitante, mostra o status novo já no toque e grava no servidor', async () => {
    const store = abrir();
    useOrdersStore().orders = [pedido(1050)];
    let responder;
    setOrderStatus.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const mudanca = store.advanceStatus(1050);

    expect(store.orders[0]).toMatchObject({ status: 'preparing', saving: true });
    expect(setOrderStatus).toHaveBeenCalledWith({ id: 1050, from: 'pending', to: 'preparing' });

    responder({ result: 'updated', order: pedido(1050, { status: 'preparing' }) });
    expect(await mudanca).toEqual({ result: 'updated', status: 'preparing' });
    expect(store.orders[0]).toMatchObject({ status: 'preparing', saving: false });
  });

  it('se o servidor não responde, o status volta', async () => {
    const store = abrir();
    useOrdersStore().orders = [pedido(1050)];
    setOrderStatus.mockResolvedValue({ result: 'offline' });

    expect((await store.advanceStatus(1050)).result).toBe('offline');
    expect(store.orders[0]).toMatchObject({ status: 'pending', saving: false });
  });

  it('enquanto grava, um segundo toque não pula uma etapa', async () => {
    const store = abrir();
    useOrdersStore().orders = [pedido(1050)];
    setOrderStatus.mockReturnValue(new Promise(() => {}));
    store.advanceStatus(1050);

    expect(await store.advanceStatus(1050)).toBeNull();
    expect(setOrderStatus).toHaveBeenCalledTimes(1);
  });
});

describe('status dos exemplos no navegador', () => {
  it('volta ao recarregar, sem os pedidos junto, e "Restaurar" o desfaz', async () => {
    await abrir().advanceStatus(1);
    await nextTick();
    expect(saved()).toEqual({ exampleStatus: { 1: 'preparing' } });

    const store = abrir();
    expect(status(store)[0]).toBe('preparing');
    store.resetOrders();
    expect(status(store)[0]).toBe('pending');
  });

  it.each([
    ['um status que não existe', { 1: 'perdido' }, {}],
    ['um pedido que não é de exemplo', { 1050: 'completed', 2: 'delivery' }, { 2: 'delivery' }],
    ['uma lista', ['preparing'], {}],
    ['nada', null, {}],
    ['um texto', 'preparing', {}],
  ])('%s sai, e a correção é regravada', (_, exampleStatus, esperado) => {
    localStorage.setItem(KEY, JSON.stringify({ exampleStatus }));

    expect(abrir().exampleStatus).toEqual(esperado);
    expect(saved()).toEqual({ exampleStatus: esperado });
  });

  it('a chave antiga, com os pedidos em outro formato, sai do navegador', () => {
    localStorage.setItem('smash-burger:admin-orders', '{"orders":[]}');
    abrir();

    expect(localStorage.getItem('smash-burger:admin-orders')).toBeNull();
  });
});
