<!-- Pagamento (desenho do Carrinho, §3 e §5.6 a §5.8): "Entrega" e "Forma de pagamento" em contêineres
     surface-container-low, cada uma com o seu h2, e o resumo compacto com o CTA. A seção da forma de
     pagamento não vira região: o grupo já é nomeado pela legend, e o nome seria lido três vezes. -->
<template>
  <div class="payment-page container">
    <h1 class="payment-page__title">Finalizar pedido</h1>

    <p class="payment-page__aviso">
      <span class="payment-page__aviso-icone" aria-hidden="true">
        <font-awesome-icon :icon="['fas', 'circle-info']" />
      </span>
      {{ AVISO_DEMONSTRACAO }}
    </p>

    <div class="payment-page__layout">
      <div class="payment-page__sections">
        <section class="payment-page__secao" aria-labelledby="entrega-titulo">
          <h2 id="entrega-titulo">Entrega</h2>

          <address class="payment-page__address">
            <span v-for="line in ENDERECO_EXEMPLO" :key="line">{{ line }}</span>
          </address>
          <p class="payment-page__apoio">Endereço de exemplo: você não precisa informar o seu.</p>

          <FormGroup
            id="customerName"
            class="payment-page__nome"
            v-model="customerName"
            label="Como podemos chamar você?"
            helper="Opcional, até 40 caracteres."
            maxlength="40"
            autocomplete="given-name"
          />
        </section>

        <section class="payment-page__secao">
          <h2>Forma de pagamento</h2>
          <PaymentMethodPicker v-model="paymentMethod" />
        </section>
      </div>

      <OrderSummary :items="items" variant="compact" class="payment-page__resumo">
        <template #cta>
          <BaseButton
            ref="ctaRef"
            class="payment-page__cta"
            size="lg"
            block
            :aria-disabled="canSubmit ? undefined : 'true'"
            :loading="submitting"
            :aria-describedby="canSubmit ? undefined : 'pagamento-ajuda'"
            @click="submit"
          >
            <template v-if="submitting">Enviando pedido…</template>
            <template v-else-if="received">Ver pedido</template>
            <template v-else>
              Confirmar pedido · <span class="tabular">{{ formatPrice(total) }}</span>
            </template>
          </BaseButton>
          <p v-if="!canSubmit" id="pagamento-ajuda" class="payment-page__help">Escolha uma forma de pagamento</p>
        </template>
      </OrderSummary>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useCartStore } from "@/stores/cart";
import { useOrdersStore } from "@/stores/orders";
import { useToastStore } from "@/stores/toast";
import { formatPrice } from "@/utils/formatters";
import { AVISO_DEMONSTRACAO, ENDERECO_EXEMPLO } from "@/utils/textosLoja";
import BaseButton from "@/components/ui/BaseButton.vue";
import FormGroup from "@/components/FormGroup.vue";
import OrderSummary from "@/components/OrderSummary.vue";
import PaymentMethodPicker from "@/components/PaymentMethodPicker.vue";

// Por retorno do servidor ou, no `limit`, pelo motivo
const MESSAGES = {
  invalid: "Um item do carrinho não pôde ser lido. Remova-o e adicione de novo.",
  visitor: "Você já fez 10 pedidos hoje nesta demonstração.",
  lines: "Este pedido passa de 20 itens diferentes. Tire algum para continuar.",
  total: "A demonstração está cheia agora. Tente mais tarde.",
  busy: "Muitos pedidos desta rede agora. Tente de novo em alguns minutos.",
  offline: "Não conseguimos enviar o pedido agora. Seu carrinho está guardado. Tente de novo em instantes.",
};

const unavailableMessage = (names) => {
  const list = new Intl.ListFormat("pt-BR").format(names.map((name) => `“${name}”`));
  return names.length === 1
    ? `${list} saiu do cardápio. Remova o item do carrinho para continuar.`
    : `${list} saíram do cardápio. Remova esses itens do carrinho para continuar.`;
};

const router = useRouter();
const cartStore = useCartStore();
const ordersStore = useOrdersStore();
const toastStore = useToastStore();

// Um envio sem resposta volta como estava: com outra forma ou outro nome, seria um segundo pedido
const paymentMethod = ref(ordersStore.pending?.paymentMethod ?? "");
const customerName = ref(ordersStore.pending?.customerName ?? "");
const ctaRef = ref(null);
const submitting = ref(false);
const received = ref(false);

// Itens e total do servidor, quando os dele são outros. Ficam fora do carrinho, que voltaria aos do site
const quote = ref(null);
const items = computed(() => quote.value?.items ?? cartStore.items);
const total = computed(() => quote.value?.total ?? cartStore.subtotal);

const canSubmit = computed(() => Boolean(paymentMethod.value));

let left = false;
onBeforeUnmount(() => {
  left = true;
});

let noticeId = null;
// Sem prazo: a instrução só está no aviso
const notify = (message, { variant = "error", action } = {}) => {
  noticeId = toastStore.show({ message, variant, action, duration: 0 });
};
// O CTA focado sobe para fora de baixo do aviso, pela reserva do AppToast. O jsdom não tem scrollIntoView
const revealFocus = async () => {
  await nextTick();
  document.activeElement?.scrollIntoView?.({ block: "nearest" });
};

let confirmed = false;
const openConfirmation = async () => {
  if (confirmed) return;
  confirmed = true;
  // O carrinho já esvaziou: até a confirmação abrir, a tela segue com o pedido e o botão ocupado
  quote.value = ordersStore.lastOrder;
  submitting.value = true;
  try {
    await router.push("/confirmation");
  } catch {
    // Sem rede, ou com o site republicado, o arquivo da tela não vem: só recarregar a página o traz
    window.history.replaceState(window.history.state, "", router.resolve("/confirmation").href);
    received.value = true;
    submitting.value = false;
    notify("Seu pedido foi recebido, mas a confirmação não abriu agora.", { variant: "info" });
    await revealFocus();
  }
};

// A resposta pode ser de um envio feito antes de a pessoa sair e voltar, e chegar antes da do envio desta tela
watch(
  () => ordersStore.lastOrderId,
  () => {
    if (!cartStore.items.length) openConfirmation();
  },
);

// O aviso sai com o clique: o foco no CTA guarda o lugar de quem usa o teclado e, no celular, traz o botão para a tela
const RETRY = {
  label: "Tentar de novo",
  onClick: () => {
    ctaRef.value.focus();
    submit();
  },
};

const isOnScreen = ({ id }) => {
  const { path } = router.currentRoute.value;
  // Com o carrinho vazio, o pagamento reaberto está a caminho da confirmação
  const showsLastOrder = path === "/confirmation" || (path === "/payment" && !cartStore.items.length);
  return showsLastOrder && ordersStore.lastOrderId === id;
};

const submit = async () => {
  if (received.value) {
    window.location.reload();
    return;
  }
  if (!canSubmit.value || submitting.value) return;
  toastStore.dismiss(noticeId);

  // Refeita depois do total do servidor, a conferência com o cardápio do site desfaria o valor novo
  if (!quote.value && cartStore.syncWithCatalog()) {
    const message = "O carrinho foi atualizado com o cardápio. Confira o pedido antes de confirmar.";
    if (!cartStore.items.length) {
      // Com prazo, porque um aviso sem prazo sai na troca de rota
      toastStore.show({ message, variant: "info" });
      router.push("/cart");
      return;
    }
    notify(message, { variant: "info" });
    await revealFocus();
    return;
  }

  submitting.value = true;
  const response = await ordersStore.placeOrder({
    items: items.value,
    total: total.value,
    paymentMethod: paymentMethod.value,
    customerName: customerName.value,
  });
  if (left) {
    if (response.result === "created" && !isOnScreen(response.order) && ordersStore.markNoticed(response.order.id)) {
      notify("Seu pedido foi recebido.", { variant: "success" });
    }
    return;
  }
  if (confirmed) return;

  if (response.result === "created") {
    await openConfirmation();
    return;
  }

  submitting.value = false;
  if (response.result === "unavailable" || response.result === "invalid") {
    // Depois da troca de rota, que tira os avisos sem prazo
    await router.push("/cart").catch(() => {});
    notify(response.names ? unavailableMessage(response.names) : MESSAGES.invalid);
    return;
  }
  if (response.result === "total_changed") {
    quote.value = response;
    notify(`O total mudou para ${formatPrice(response.total)}. Confira e confirme de novo.`, { variant: "info" });
  } else {
    notify(MESSAGES[response.reason ?? response.result], { action: response.result === "offline" ? RETRY : null });
  }
  await revealFocus();
};
</script>

<style scoped lang="scss">
@use "@/assets/styles/pages/payment";
</style>
