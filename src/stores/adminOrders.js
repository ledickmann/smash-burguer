// Pedidos do painel de demonstração: os do visitante, que estão no servidor, e os de exemplo, que ficam no site
import { defineStore } from 'pinia';
import { useOrdersStore } from '@/stores/orders';
import { EXAMPLE_ORDERS } from '@/utils/exampleOrders';
import { ORDER_STATUSES } from '@/utils/orderStatus';

export const useAdminOrdersStore = defineStore('adminOrders', {
  state: () => ({
    exampleStatus: {},
  }),

  getters: {
    orders: (state) => {
      const { orders, saving } = useOrdersStore();
      return [
        ...orders.map((order) => ({
          ...order,
          status: saving[order.id] ?? order.status,
          saving: order.id in saving,
          own: true,
        })),
        ...EXAMPLE_ORDERS.map((order) => ({
          ...order,
          status: state.exampleStatus[order.id] ?? order.status,
          saving: false,
          own: false,
        })),
      ];
    },

    countByStatus() {
      return (status) => this.orders.filter((order) => order.status === status).length;
    },
  },

  actions: {
    // `null` se não há o que mudar: o pedido não existe, já foi concluído ou ainda está sendo gravado
    async advanceStatus(id) {
      const order = this.orders.find((entry) => entry.id === id);
      const status = order && ORDER_STATUSES[ORDER_STATUSES.indexOf(order.status) + 1];
      if (!status || order.saving) return null;

      if (!order.own) {
        this.exampleStatus[id] = status;
        return { result: 'updated', status };
      }
      return { result: await useOrdersStore().changeStatus(id, status), status };
    },

    resetOrders() {
      this.exampleStatus = {};
    },
  },

  persist: {
    key: 'smash-burger:demo-status:v1',
    // O que está salvo é editável no navegador: só fica status conhecido de pedido de exemplo
    afterHydrate: ({ store }) => {
      // Guardava os pedidos inteiros, em outro formato
      localStorage.removeItem('smash-burger:admin-orders');

      const known = EXAMPLE_ORDERS.map(({ id }) => [id, store.exampleStatus?.[id]]).filter(([, status]) =>
        ORDER_STATUSES.includes(status),
      );
      const saved = JSON.stringify(store.exampleStatus);
      store.exampleStatus = Object.fromEntries(known);
      if (JSON.stringify(store.exampleStatus) !== saved) store.$persist();
    },
  },
});
