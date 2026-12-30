<template>
  <section class="order-management">
    <header class="admin-page__header">
      <h1 ref="titleRef" class="admin-page__title" tabindex="-1">Pedidos</h1>
      <BaseButton ref="refreshRef" variant="ghost" :loading="refreshing" @click="refresh">
        {{ refreshing ? "Atualizando…" : "Atualizar" }}
      </BaseButton>
    </header>

    <!-- A região existe antes da mensagem, para o leitor de tela a anunciar. Os exemplos não dependem do servidor -->
    <div ref="noticeRef" class="order-management__aviso" role="status" aria-atomic="true">
      <EmptyState
        v-if="failed"
        icon="circle-exclamation"
        :title="LOAD_FAILURE"
        text="Tente de novo em instantes."
      >
        <template #action>
          <BaseButton :loading="refreshing" @click="retry">Tentar de novo</BaseButton>
        </template>
      </EmptyState>
      <p v-else-if="!loaded" class="order-management__carregando">Carregando seus pedidos…</p>
    </div>

    <FormGroup
      id="statusFilter"
      v-model="statusFilter"
      class="admin-page__filter"
      label="Status"
      type="select"
      :options="STATUS_FILTERS"
    />

    <!-- Busca da barra do painel (?q=): a região existe antes da mensagem (vazia sem busca), para o
         leitor de tela anunciar o resultado; o "Limpar busca" fica fora dela -->
    <div class="admin-page__busca">
      <p class="admin-page__search-result" role="status" aria-atomic="true">{{ query ? searchSummary : "" }}</p>
      <BaseButton v-if="query" variant="ghost" size="sm" @click="clearSearch">Limpar busca</BaseButton>
    </div>

    <ul v-if="filteredOrders.length" class="orders-list" role="list">
      <li v-for="order in filteredOrders" :key="order.id">
        <AdminCard :id="orderAnchor(order.id)" :title="titleOf(order)" tabindex="-1">
          <template #header-actions>
            <M3RotuloStatus :tom="OWNER_STATUS[order.status].tone">
              {{ OWNER_STATUS[order.status].label }}
            </M3RotuloStatus>
          </template>

          <div class="order-info">
            <p v-if="!order.own" class="order-info__muted">Pedido de exemplo</p>

            <div class="order-info__block">
              <h3 class="order-info__title">Itens</h3>
              <ul class="order-info__items" role="list">
                <li v-for="(item, index) in order.items" :key="index">
                  <div class="order-info__item">
                    <span class="order-info__item-name"><span class="tabular">{{ item.quantity }}×</span> {{ item.name }}</span>
                    <!-- O unitário, com "cada", como no diálogo: o card não calcula o total da linha -->
                    <span class="order-info__item-price tabular">{{ formatPrice(item.unitPrice) }} cada</span>
                  </div>
                  <p v-for="detail in describeItem(item)" :key="detail" class="order-info__detalhe">{{ detail }}</p>
                </li>
              </ul>
            </div>

            <div class="order-info__block">
              <h3 class="order-info__title">Pagamento</h3>
              <p class="order-info__muted">{{ paymentLabel(order.paymentMethod) }}</p>
            </div>

            <div class="order-info__block">
              <h3 class="order-info__title">Entrega</h3>
              <p class="order-info__muted">{{ ADDRESS }}</p>
            </div>

            <p class="order-info__total">
              <span class="order-info__total-label">Total</span>
              <span class="order-info__total-value tabular">{{ formatPrice(order.total) }}</span>
            </p>
          </div>

          <template #footer>
            <div class="order-actions">
              <BaseButton
                variant="secondary"
                size="sm"
                :loading="order.saving"
                :disabled="order.status === LAST_STATUS && !order.saving"
                @click="updateStatus(order, $event)"
              >
                {{ order.saving ? "Atualizando…" : "Atualizar status" }}
              </BaseButton>
              <BaseButton v-if="order.own" variant="ghost" size="sm" :to="{ path: '/orders', query: { order: order.id } }">
                Ver como cliente
              </BaseButton>
              <BaseButton variant="ghost" size="sm" @click="detailsId = order.id">Detalhes</BaseButton>
            </div>
          </template>
        </AdminCard>
      </li>
    </ul>

    <!-- Com busca, o vazio fica fora da região: a linha da busca já diz "0 pedidos para …". Sem busca,
         ele fica numa região que existe sempre, para ser anunciado depois da escolha do status
         (desenho dos componentes base, §5.3) -->
    <EmptyState
      v-if="query && !filteredOrders.length"
      icon="shopping-cart"
      title="Nenhum pedido encontrado"
      text="Confira o texto da busca ou escolha outro status."
    />
    <div class="order-management__vazio" role="status" aria-atomic="true">
      <EmptyState
        v-if="!query && !filteredOrders.length"
        icon="shopping-cart"
        title="Nenhum pedido com esse status"
        text="Escolha outro status no filtro."
      />
    </div>

    <BaseDialog
      :open="Boolean(detailsOrder)"
      :title="detailsOrder ? titleOf(detailsOrder) : ''"
      title-id="pedido-detalhes-titulo"
      max-width="520px"
      @close="detailsId = null"
    >
      <div v-if="detailsOrder" class="order-details">
        <dl class="order-details__info">
          <div>
            <dt>Status</dt>
            <dd>
              <M3RotuloStatus :tom="OWNER_STATUS[detailsOrder.status].tone">
                {{ OWNER_STATUS[detailsOrder.status].label }}
              </M3RotuloStatus>
            </dd>
          </div>
          <div v-if="detailsOrder.customerName">
            <dt>Cliente</dt>
            <dd>{{ detailsOrder.customerName }}</dd>
          </div>
          <div>
            <dt>Pagamento</dt>
            <dd>{{ paymentLabel(detailsOrder.paymentMethod) }}</dd>
          </div>
          <div>
            <dt>Endereço</dt>
            <dd>{{ ADDRESS }}</dd>
          </div>
        </dl>

        <h3 class="order-info__title">Itens</h3>
        <ul class="order-details__items" role="list">
          <li v-for="(item, index) in detailsOrder.items" :key="index">
            <div class="order-details__item">
              <span class="order-details__name"><span class="tabular">{{ item.quantity }}×</span> {{ item.name }}</span>
              <span class="order-details__unit tabular">{{ formatPrice(item.unitPrice) }} cada</span>
              <span class="order-details__line tabular">{{ formatPrice(item.unitPrice * item.quantity) }}</span>
            </div>
            <p v-for="detail in describeItem(item)" :key="detail" class="order-info__detalhe">{{ detail }}</p>
          </li>
        </ul>

        <p class="order-info__total">
          <span class="order-info__total-label">Total</span>
          <span class="order-info__total-value tabular">{{ formatPrice(detailsOrder.total) }}</span>
        </p>
      </div>
      <template #footer>
        <div class="order-details__actions">
          <BaseButton variant="secondary" @click="detailsId = null">Fechar</BaseButton>
        </div>
      </template>
    </BaseDialog>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { LOAD_FAILURE, orderAnchor, useOrdersScreen } from "@/composables/useOrdersScreen";
import { useAdminOrdersStore } from "@/stores/adminOrders";
import { useToastStore } from "@/stores/toast";
import { describeItem, formatPrice } from "@/utils/formatters";
import { ORDER_STATUSES, OWNER_STATUS } from "@/utils/orderStatus";
import { paymentLabel } from "@/utils/paymentMethods";
import { matchesSearch, searchQueryOf } from "@/utils/search";
import { ENDERECO_EXEMPLO } from "@/utils/textosLoja";
import AdminCard from "@/components/admin/AdminCard.vue";
import BaseButton from "@/components/ui/BaseButton.vue";
import BaseDialog from "@/components/ui/BaseDialog.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import FormGroup from "@/components/FormGroup.vue";
import M3RotuloStatus from "@/components/ui/M3RotuloStatus.vue";

const LAST_STATUS = ORDER_STATUSES.at(-1);
const ADDRESS = ENDERECO_EXEMPLO.join(", ");

const STATUS_FILTERS = [
  { value: "", label: "Todos" },
  ...ORDER_STATUSES.map((value) => ({ value, label: OWNER_STATUS[value].label })),
];

const ordersStore = useAdminOrdersStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();
const { loaded, failed, refreshing, refreshRef, noticeRef, refresh, retry } = useOrdersScreen();
const titleRef = ref(null);

const titleOf = ({ customerName, id }) => `${customerName ? `Pedido de ${customerName}` : "Seu pedido"} #${id}`;

// O filtro fica no endereço (?status=pending), para os contadores da barra abrirem a
// tela já filtrada. Valor fora da lista vale como "Todos". A busca da barra (?q=) continua
const statusFilter = computed({
  get: () => (ORDER_STATUSES.includes(route.query.status) ? route.query.status : ""),
  set: (status) => router.replace({ query: { ...route.query, status: status || undefined } }),
});

// Busca pelo título, que tem o cliente e o número, e pelos itens
const query = computed(() => searchQueryOf(route.query.q));

const filteredOrders = computed(() =>
  ordersStore.orders.filter(
    (order) =>
      (!statusFilter.value || order.status === statusFilter.value) &&
      matchesSearch(
        query.value,
        titleOf(order),
        ...order.items.map((item) => item.name)
      )
  )
);

const searchSummary = computed(() => {
  const count = filteredOrders.value.length;
  const found = count === 1 ? "1 pedido" : `${count} pedidos`;
  return `${found} para “${query.value}”.`;
});

const clearSearch = () => {
  router.replace({ query: { ...route.query, q: undefined } });
};

// O aviso fica no pé e a reserva dele no scroll-padding, mas o foco que não se move não rola: o botão
// focado pelo teclado (que vê o anel) rola para cima do aviso. Quem toca ou clica não vê o anel, e a
// página pularia: a última entrada decide (como no CartView e no ProfileView)
let ultimaPorPonteiro = false;
const marcarPonteiro = () => {
  ultimaPorPonteiro = true;
};
const marcarTeclado = () => {
  ultimaPorPonteiro = false;
};
onMounted(() => {
  document.addEventListener("pointerdown", marcarPonteiro, true);
  document.addEventListener("keydown", marcarTeclado, true);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", marcarPonteiro, true);
  document.removeEventListener("keydown", marcarTeclado, true);
});

// O botão que saiu da lista filtrada, ou ficou desabilitado em "Concluído", deixaria o foco cair
const keepFocus = async (button) => {
  await nextTick();
  const lost = !button.isConnected || button.disabled;
  if (lost && [document.body, button].includes(document.activeElement)) titleRef.value?.focus();
};

const outcomeOf = (id, { result, status }) => {
  if (result === "updated") return { message: `Pedido #${id}: ${OWNER_STATUS[status].label}.` };
  if (result === "offline") {
    return {
      message: `Não conseguimos mudar o status do pedido #${id} agora. Tente de novo em instantes.`,
      variant: "error",
    };
  }
  const current = ordersStore.orders.find((order) => order.id === id);
  return {
    message: current
      ? `O pedido #${id} já tinha mudado. Agora está em “${OWNER_STATUS[current.status].label}”.`
      : `O pedido #${id} saiu da lista: cada pedido fica guardado por 7 dias.`,
    variant: "info",
  };
};

// O aviso de erro não expira: a tentativa seguinte o tira
const failureNotices = {};

const updateStatus = async (order, event) => {
  const button = event.currentTarget;
  toast.dismiss(failureNotices[order.id]);
  const change = ordersStore.advanceStatus(order.id);
  await keepFocus(button);
  const outcome = await change;
  if (!outcome) return;

  const notice = toast.show(outcomeOf(order.id, outcome));
  if (outcome.result === "offline") failureNotices[order.id] = notice;
  await keepFocus(button);
  // O aviso cobriria o botão focado. O jsdom não tem scrollIntoView
  if (!ultimaPorPonteiro) document.activeElement?.scrollIntoView?.({ block: "nearest" });
};

// Só o número: aberto, o diálogo acompanha o andamento
const detailsId = ref(null);
const detailsOrder = computed(() => ordersStore.orders.find((order) => order.id === detailsId.value));
</script>

<style scoped lang="scss">
@use '@/assets/styles/pages/admin/order-management';
</style>
