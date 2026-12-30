// Pedidos do visitante no servidor. No navegador ficam só o número do último pedido e o envio sem resposta
import { defineStore } from 'pinia';
import { createOrder, listOrders, setOrderStatus, toChoice } from '@/services/ordersService';
import { useCartStore } from '@/stores/cart';
import { shortHash } from '@/utils/hash';
import { isPendingOrder } from '@/utils/storedState';

// O crypto.randomUUID não existe por HTTP num IP da rede; o Postgres aceita o uuid sem hífens
const newRequestId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

// Sem preço: a confirmação de um total novo é o mesmo envio
const signatureOf = ({ items, paymentMethod, customerName }) =>
  shortHash(JSON.stringify([items.map(toChoice), paymentMethod, customerName]));
const choicesOf = (items) => JSON.stringify(items.map(toChoice));

let lastSearch = 0;
let lastListed = 0;
let lastResult = null;
let statusChanges = 0;

export const useOrdersStore = defineStore('orders', {
  state: () => ({
    orders: [],
    lastOrderId: null,
    pending: null,
    // Dois envios do mesmo pedido, de telas já fechadas, dariam dois avisos
    noticedIds: [],
    // Status que o servidor ainda não confirmou, por pedido
    saving: {},
  }),

  getters: {
    lastOrder: (state) => state.orders.find((order) => order.id === state.lastOrderId),
  },

  actions: {
    async placeOrder({ items, total, paymentMethod, customerName }) {
      const name = customerName.trim();
      const signature = signatureOf({ items, paymentMethod, customerName: name });
      if (this.pending?.signature !== signature) {
        this.pending = { requestId: newRequestId(), paymentMethod, customerName: name, signature };
      }

      const { requestId } = this.pending;
      const cart = useCartStore();
      const sentCart = choicesOf(cart.items);
      const response = await createOrder({
        requestId,
        items,
        paymentMethod,
        customerName: name,
        expectedTotal: total,
      });

      if (response.result === 'created') {
        this.orders = [response.order, ...this.orders.filter((order) => order.id !== response.order.id)];
        // Sem envio pendente, outro mais novo já foi respondido: o último pedido é o dele
        if (this.pending) this.lastOrderId = response.order.id;
        // Quem saiu da tela pode ter feito outro envio: sem o id dele, repeti-lo criaria um segundo pedido
        if (this.pending?.requestId === requestId) {
          this.pending = null;
          if (choicesOf(cart.items) === sentCart) cart.clearCart();
        }
      }
      return response;
    },

    // `false` se a pessoa já foi avisada deste pedido
    markNoticed(id) {
      if (this.noticedIds.includes(id)) return false;
      this.noticedIds.push(id);
      return true;
    },

    // `null` se o pedido não existe ou ainda está sendo gravado
    async changeStatus(id, to) {
      const order = this.orders.find((entry) => entry.id === id);
      if (!order || this.saving[id]) return null;

      this.saving[id] = to;
      const response = await setOrderStatus({ id, from: order.status, to });
      let { result } = response;
      if (result === 'updated') {
        statusChanges += 1;
        this.orders = this.orders.map((entry) => (entry.id === id ? response.order : entry));
      } else if (result !== 'stale' || (await this.fetchOrders()) !== 'ok') {
        result = 'offline';
      }
      delete this.saving[id];
      return result;
    },

    async fetchOrders() {
      const search = (lastSearch += 1);
      const { lastOrderId } = this;
      const changes = statusChanges;
      const response = await listOrders();
      // O pedido criado, ou o status mudado, durante a busca não está na resposta
      if (this.lastOrderId !== lastOrderId || statusChanges !== changes) return this.fetchOrders();
      // Uma busca presa pode responder depois de outra, mais nova, já ter trazido a lista
      if (search < lastListed) return lastResult;
      if (response.result === 'ok') {
        this.orders = response.orders;
        lastListed = search;
      }
      lastResult = response.result;
      return lastResult;
    },
  },

  persist: {
    key: 'smash-burger:orders',
    pick: ['lastOrderId', 'pending'],
    afterHydrate: ({ store }) => {
      const saved = JSON.stringify([store.lastOrderId, store.pending]);
      if (!Number.isSafeInteger(store.lastOrderId)) store.lastOrderId = null;
      if (!isPendingOrder(store.pending)) store.pending = null;
      if (JSON.stringify([store.lastOrderId, store.pending]) !== saved) store.$persist();
    },
  },
});
