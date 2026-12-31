<!-- Confirmação (desenho do Carrinho, §5.9): uma pilha de dois segmentos numa coluna central [66][8]. A
     faixa primary-container diz o estado (o check, o h1 e o número e a forma do pedido numa dl) e se
     cola ao resumo somente leitura. Sem prensa, disco nem foto: não repete o hero da Home. Nada se move.
     Os dados do pedido dentro da faixa são desvio registrado da SPEC-material §5.7. -->
<template>
  <div class="confirmation-page container">
    <div v-if="order" class="confirmation-page__coluna">
      <div class="confirmation-page__pilha">
        <div class="confirmation-page__status">
          <font-awesome-icon
            :icon="['fas', 'circle-check']"
            class="confirmation-page__icone"
            aria-hidden="true"
          />
          <h1 ref="titleRef" class="confirmation-page__title" tabindex="-1">Pedido recebido</h1>
          <dl class="confirmation-page__dados">
            <div>
              <dt>Pedido</dt>
              <dd class="tabular">#{{ order.id }}</dd>
            </div>
            <div>
              <dt>Forma de pagamento</dt>
              <dd>{{ paymentLabel(order.paymentMethod) }}</dd>
            </div>
          </dl>
        </div>

        <OrderSummary :items="order.items" variant="readonly" class="confirmation-page__resumo" />
      </div>

      <div class="confirmation-page__acoes">
        <BaseButton size="lg" :to="{ path: '/admin/orders', query: { order: order.id } }">
          Ver como o dono recebe
        </BaseButton>
        <BaseButton variant="secondary" size="lg" to="/orders">Ver meus pedidos</BaseButton>
        <BaseButton variant="ghost" size="lg" to="/menu">Voltar ao cardápio</BaseButton>
      </div>
    </div>

    <div v-else class="confirmation-page__coluna">
      <h1 ref="titleRef" class="confirmation-page__title" tabindex="-1">Seu pedido</h1>
      <div role="status" aria-atomic="true">
        <p v-if="!result" class="confirmation-page__buscando">Buscando seu pedido…</p>
        <EmptyState
          v-else
          :icon="result === 'ok' ? 'burger' : 'circle-exclamation'"
          :title="result === 'ok' ? 'Não encontramos esse pedido' : 'Não conseguimos carregar o pedido agora'"
          :text="result === 'ok' ? 'Cada pedido fica guardado por 7 dias.' : 'Tente de novo em instantes.'"
        >
          <template #action>
            <BaseButton v-if="result !== 'ok'" @click="load">Tentar de novo</BaseButton>
            <BaseButton :variant="result === 'ok' ? 'primary' : 'secondary'" to="/orders">Ver meus pedidos</BaseButton>
          </template>
        </EmptyState>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useOrdersStore } from "@/stores/orders";
import { paymentLabel } from "@/utils/paymentMethods";
import BaseButton from "@/components/ui/BaseButton.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import OrderSummary from "@/components/OrderSummary.vue";

const ordersStore = useOrdersStore();
const titleRef = ref(null);
const result = ref("");

const order = computed(() => ordersStore.lastOrder);

const focusTitle = () => titleRef.value.focus();
const load = async () => {
  focusTitle();
  result.value = "";
  if (!order.value) result.value = await ordersStore.fetchOrders();
};
onMounted(load);
// O pedido que chega troca o título focado por outro
watch(order, focusTitle, { flush: "post" });
</script>

<style scoped lang="scss">
@use "@/assets/styles/pages/confirmation";
</style>
