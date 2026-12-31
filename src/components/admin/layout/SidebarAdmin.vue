<template>
  <!-- Abaixo de lg, o contêiner é o diálogo modal da gaveta (o resto da página fica inert no
       AdminLayout); a partir de lg, um div sem papel, e o landmark é a nav -->
  <div id="admin-sidebar" class="admin-sidebar" :class="{ 'is-drawer': closable }" v-bind="atributosDialogo">
    <!-- A nav envolve a coluna inteira: sem o aside, a marca e o "Voltar para a loja" ficariam fora de um landmark -->
    <nav ref="navRef" class="admin-sidebar__nav" aria-label="Seções do painel">
      <div class="admin-sidebar__head">
        <p class="admin-sidebar__brand">Smash Burger</p>
        <BaseButton
          v-if="closable"
          variant="ghost"
          icon-only
          icon-start="xmark"
          label="Fechar"
          @click="$emit('close')"
        />
      </div>

      <div class="admin-sidebar__lista">
        <!-- Correspondência exata: o RouterLink só marca aria-current na rota exata -->
        <RouterLink
          v-for="item in OPEN_SCREENS"
          :key="item.path"
          :to="item.path"
          class="admin-sidebar__item"
          @click="$emit('navigate')"
        >
          <font-awesome-icon :icon="item.icon" class="admin-sidebar__icon" aria-hidden="true" />
          <span>{{ item.title }}</span>
        </RouterLink>
      </div>

      <div class="admin-sidebar__footer">
        <RouterLink to="/" class="admin-sidebar__item">
          <font-awesome-icon :icon="['fas', 'store']" class="admin-sidebar__icon" aria-hidden="true" />
          <span>Voltar para a loja</span>
        </RouterLink>
      </div>
    </nav>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { OPEN_SCREENS } from "@/utils/painelDemo";
import BaseButton from "@/components/ui/BaseButton.vue";

const props = defineProps({
  // Abaixo de lg a sidebar é uma gaveta com botão de fechar
  closable: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["close", "navigate"]);

const navRef = ref(null);

// Papel, estado e nome do diálogo só na gaveta: um div sem papel não leva nome
const atributosDialogo = computed(() =>
  props.closable ? { role: "dialog", "aria-modal": "true", "aria-label": "Menu do painel" } : {}
);

defineExpose({
  // A marca é p e o "Fechar" é button: o primeiro link é o da primeira tela
  focusFirst: () => navRef.value?.querySelector("a")?.focus(),
});
</script>

<style scoped lang="scss">
@use "@/assets/styles/components/admin/sidebar-admin";
</style>
