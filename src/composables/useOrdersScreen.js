// O que "Meus pedidos" e a tela Pedidos do painel têm em comum: buscar ao abrir, ao voltar para a aba e nos botões
// "Atualizar" e "Tentar de novo", e abrir no pedido do endereço (?order=)
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useAnnouncer } from '@/composables/useAnnouncer';
import { useOrdersStore } from '@/stores/orders';

export const LOAD_FAILURE = 'Não conseguimos carregar seus pedidos agora';

export const orderAnchor = (id) => `pedido-${id}`;

export function useOrdersScreen() {
  const ordersStore = useOrdersStore();
  const route = useRoute();
  const { announce } = useAnnouncer();

  const loaded = ref(false);
  const failed = ref(false);
  const refreshing = ref(false);
  const refreshRef = ref(null);
  const noticeRef = ref(null);

  // Uma vez só, e nunca de quem já foi a outro lugar da página
  let revealed = false;
  const reveal = () => {
    const target = document.getElementById(orderAnchor(Number(route.query.order)));
    if (revealed || !target) return;
    revealed = true;
    if (![document.body, document.getElementById('conteudo')].includes(document.activeElement)) return;
    target.focus({ preventScroll: true });
    // Depois do roteador, que leva a página nova ao topo. O jsdom não tem scrollIntoView
    setTimeout(() => target.closest('li').scrollIntoView?.({ block: 'nearest' }));
  };

  const load = async () => {
    const ok = (await ordersStore.fetchOrders()) === 'ok';
    // O "Tentar de novo" sai com o aviso, e o foco iria junto: o "Atualizar" fica
    if (failed.value && ok && noticeRef.value?.contains(document.activeElement)) refreshRef.value.focus();
    failed.value = !ok;
    loaded.value = true;
    await nextTick();
    reveal();
  };

  const refresh = async () => {
    const alreadyFailed = failed.value;
    refreshing.value = true;
    await load();
    refreshing.value = false;
    if (!failed.value) announce('Pedidos atualizados.');
    // O aviso continua igual na tela, e o leitor não o repetiria
    else if (alreadyFailed) announce(LOAD_FAILURE);
  };

  const retry = () => {
    refreshRef.value.focus();
    refresh();
  };

  const loadWhenVisible = () => {
    if (document.visibilityState === 'visible') load();
  };

  onMounted(() => {
    reveal();
    load();
    document.addEventListener('visibilitychange', loadWhenVisible);
  });
  onBeforeUnmount(() => {
    // A busca que ainda não voltou acharia o mesmo pedido na tela seguinte
    revealed = true;
    document.removeEventListener('visibilitychange', loadWhenVisible);
  });

  return { loaded, failed, refreshing, refreshRef, noticeRef, refresh, retry };
}
