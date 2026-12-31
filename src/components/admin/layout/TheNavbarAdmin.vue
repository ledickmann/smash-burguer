<template>
  <nav class="navbar-admin" aria-label="Ferramentas do painel">
    <div class="navbar-admin__left">
      <!-- Botão para alternar a sidebar -->
      <BaseButton
        ref="toggleRef"
        class="navbar-admin__toggle"
        variant="ghost"
        icon-only
        icon-start="bars"
        label="Alternar menu"
        aria-controls="admin-sidebar"
        :aria-expanded="String(sidebarOpen)"
        @click="handleToggleSidebar"
      />
      <!-- Recriada a cada página: o campo mostra a busca da página nova, e não o que sobrou da anterior -->
      <SearchBar
        :key="route.path"
        :label="SEARCH_LABEL"
        :model-value="searchQuery"
        @search="handleSearch"
        @submit="handleSearchSubmit"
      />
    </div>
    <div class="navbar-admin__right">
      <NotificationBar :notifications="notifications" />
      <BaseButton class="navbar-admin__loja" variant="secondary" size="sm" icon-start="store" to="/" aria-label="Voltar para a loja">
        <span class="navbar-admin__loja-curto">Loja</span>
        <span class="navbar-admin__loja-inteiro">Voltar para a loja</span>
      </BaseButton>
    </div>
  </nav>
</template>

<script setup>
import { ref, computed, inject } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAdminOrdersStore } from "@/stores/adminOrders";
import { OPEN_SCREENS } from "@/utils/painelDemo";
import { searchQueryOf } from "@/utils/search";
import BaseButton from "@/components/ui/BaseButton.vue";
import SearchBar from "@/components/admin/layout/navbar/SearchBar.vue";
import NotificationBar from "@/components/admin/layout/navbar/NotificationBar.vue";

defineProps({
  sidebarOpen: {
    type: Boolean,
    default: false,
  },
});

const route = useRoute();
const router = useRouter();
const toggleRef = ref(null);

// Contadores da barra: pedidos pendentes (notificações) e em preparo (tarefas). Cada um
// leva à tela Pedidos com o filtro do status
const ordersStore = useAdminOrdersStore();

const countLabel = (count, singular, plural) => {
  if (count === 0) return `nenhum ${singular}`;
  return `${count} ${count === 1 ? singular : plural}`;
};

const notifications = computed(() => {
  const pending = ordersStore.countByStatus("pending");
  const preparing = ordersStore.countByStatus("preparing");
  return [
    {
      type: "alerts",
      label: `Notificações, ${countLabel(pending, "pedido pendente", "pedidos pendentes")}`,
      icon: ["fas", "bell"],
      count: pending,
      to: { path: "/admin/orders", query: { status: "pending" } },
    },
    {
      type: "tasks",
      label: `Tarefas, ${countLabel(preparing, "pedido em preparo", "pedidos em preparo")}`,
      icon: ["fas", "tasks"],
      count: preparing,
      to: { path: "/admin/orders", query: { status: "preparing" } },
    },
  ];
});

// Injeção da função de toggle (fornecida pelo AdminLayout)
const toggleSidebar = inject("toggleSidebar", () => {
  console.warn("toggleSidebar não foi injetado");
});

const handleToggleSidebar = () => toggleSidebar(toggleRef.value);

// Busca (?q=): filtra a própria tela a cada digitação. Numa tela sem busca, só o Enter leva à primeira que busca: trocar
// de página a cada letra tiraria o foco do campo
const SEARCHABLE = OPEN_SCREENS.filter((screen) => screen.searchable);
const SEARCH_LABEL = `Buscar ${new Intl.ListFormat("pt-BR").format(SEARCHABLE.map(({ title }) => title.toLowerCase()))}`;
const isSearchable = () => SEARCHABLE.some((screen) => screen.path === route.matched.at(-1)?.path);

const searchQuery = computed(() => searchQueryOf(route.query.q));
const handleSearch = (text) => {
  if (!isSearchable()) return;
  router.replace({ query: { ...route.query, q: text.trim() || undefined } });
};
const handleSearchSubmit = (text) => {
  const q = text.trim();
  if (q && !isSearchable()) router.push({ path: SEARCHABLE[0].path, query: { q } });
};
</script>

<style scoped lang="scss">
@use "@/assets/styles/components/admin/_navbar-admin";
</style>
