<template>
  <div class="orders-page container">
    <header class="orders-page__header">
      <h1 class="orders-page__title">Meus pedidos</h1>
      <BaseButton ref="refreshRef" variant="ghost" :loading="refreshing" @click="refresh">
        {{ refreshing ? "Atualizando…" : "Atualizar" }}
      </BaseButton>
    </header>

    <!-- A região existe antes da mensagem, para o leitor de tela anunciar o resultado da busca -->
    <div ref="noticeRef" role="status" aria-atomic="true">
      <EmptyState
        v-if="failed"
        icon="circle-exclamation"
        :title="FAILURE"
        text="Tente de novo em instantes."
      >
        <template #action>
          <BaseButton :loading="refreshing" @click="retry">Tentar de novo</BaseButton>
        </template>
      </EmptyState>
      <template v-else-if="!orders.length">
        <p v-if="!loaded" class="orders-page__carregando">Carregando seus pedidos…</p>
        <EmptyState
          v-else
          title="Nenhum pedido por aqui"
          text="Os pedidos feitos neste navegador aparecem aqui por 7 dias."
        >
          <template #action>
            <BaseButton to="/menu">Ver cardápio</BaseButton>
          </template>
        </EmptyState>
      </template>
    </div>

    <ul v-if="orders.length" class="orders-page__lista" role="list">
      <li v-for="order in orders" :key="order.id" class="order-card">
        <div class="order-card__head">
          <p class="order-card__number">Pedido <span class="tabular">#{{ order.id }}</span></p>
          <p class="order-card__total tabular">{{ formatPrice(order.total) }}</p>
        </div>
        <div class="order-card__meta">
          <p><time :datetime="order.date" class="tabular">{{ formatDate(order.date) }}</time></p>
          <p>{{ formatItemCount(countItems(order)) }}</p>
          <M3RotuloStatus class="order-card__status" :tom="CUSTOMER_STATUS[order.status].tone">
            {{ CUSTOMER_STATUS[order.status].label }}
          </M3RotuloStatus>
        </div>
        <details class="order-card__details">
          <summary class="order-card__summary">
            <font-awesome-icon
              :icon="['fas', 'chevron-right']"
              class="order-card__chevron order-card__chevron--fechado"
              aria-hidden="true"
            />
            <font-awesome-icon
              :icon="['fas', 'chevron-down']"
              class="order-card__chevron order-card__chevron--aberto"
              aria-hidden="true"
            />
            Ver itens
          </summary>
          <OrderSummary :items="order.items" variant="readonly" :show-title="false" />
        </details>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useAnnouncer } from "@/composables/useAnnouncer";
import { useOrdersStore } from "@/stores/orders";
import { formatItemCount, formatPrice } from "@/utils/formatters";
import { CUSTOMER_STATUS } from "@/utils/orderStatus";
import BaseButton from "@/components/ui/BaseButton.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import M3RotuloStatus from "@/components/ui/M3RotuloStatus.vue";
import OrderSummary from "@/components/OrderSummary.vue";

const FAILURE = "Não conseguimos carregar seus pedidos agora";

const ordersStore = useOrdersStore();
const { announce } = useAnnouncer();

const orders = computed(() => ordersStore.orders);
const loaded = ref(false);
const failed = ref(false);
const refreshing = ref(false);
const refreshRef = ref(null);
const noticeRef = ref(null);

let lastStarted = 0;
let lastAnswered = 0;
const load = async () => {
  const started = (lastStarted += 1);
  const result = await ordersStore.fetchOrders();
  // Uma busca presa pode falhar depois de outra, mais nova, já ter trazido a lista
  if (started < lastAnswered) return;
  lastAnswered = started;
  // O "Tentar de novo" sai com o aviso, e o foco iria junto: o "Atualizar" fica
  if (result === "ok" && noticeRef.value?.contains(document.activeElement)) refreshRef.value.focus();
  failed.value = result !== "ok";
  loaded.value = true;
};

const refresh = async () => {
  const alreadyFailed = failed.value;
  refreshing.value = true;
  await load();
  refreshing.value = false;
  if (!failed.value) announce("Pedidos atualizados.");
  // O aviso continua igual na tela, e o leitor não o repetiria
  else if (alreadyFailed) announce(FAILURE);
};

const retry = () => {
  refreshRef.value.focus();
  refresh();
};

const loadWhenVisible = () => {
  if (document.visibilityState === "visible") load();
};

onMounted(() => {
  load();
  document.addEventListener("visibilitychange", loadWhenVisible);
});
onBeforeUnmount(() => document.removeEventListener("visibilitychange", loadWhenVisible));

const countItems = (order) => order.items.reduce((total, item) => total + item.quantity, 0);

const formatDate = (date) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(date));
</script>

<style scoped lang="scss">
@use "@/assets/styles/pages/orders";
</style>
