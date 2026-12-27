import { nextTick } from 'vue';
import { useAdminStore } from '@/stores/adminStore';
import { useCartStore } from '@/stores/cart';
import { useOrdersStore } from '@/stores/orders';
import { useToastStore } from '@/stores/toast';
import { createRouter, createWebHashHistory } from 'vue-router';
import { rotasDirecoes } from '@/direcoes/rotas';

// Layouts imports
import MainLayout from '@/layouts/MainLayout.vue';
import AdminLayout from '@/layouts/AdminLayout.vue';

const BRAND = 'Smash Burger';

// Sem a query e a âncora declaradas, o redirecionamento levaria as do endereço antigo
const TO_ORDERS = { path: '/orders', query: {}, hash: '' };

// Rotas do app
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    // Exploração de direções visuais (#/direcoes): só no servidor de desenvolvimento
    ...(import.meta.env.DEV ? rotasDirecoes : []),

    {
      path: '/',
      component: MainLayout,
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('../views/HomeView.vue'),
          meta: { title: 'Início' },
        },
        {
          path: 'menu',
          name: 'menu',
          component: () => import('../views/MenuView.vue'),
          meta: { title: 'Cardápio' },
        },
        {
          path: 'cart',
          name: 'cart',
          component: () => import('../views/CartView.vue'),
          meta: { title: 'Seu carrinho' },
        },
        {
          path: 'payment',
          name: 'payment',
          component: () => import('../views/PaymentView.vue'),
          meta: { title: 'Finalizar pedido' },
        },
        {
          path: 'confirmation',
          name: 'confirmation',
          component: () => import('../views/ConfirmationView.vue'),
          meta: { title: 'Pedido recebido' },
        },

        {
          path: 'orders',
          name: 'orders',
          component: () => import('../views/OrdersView.vue'),
          meta: { title: 'Meus pedidos' },
        },

        // Endereços de quando havia conta
        { path: 'login', redirect: TO_ORDERS },
        { path: 'register', redirect: TO_ORDERS },
        { path: 'profile', redirect: TO_ORDERS },

        // Rota 404 - Page Not Found - lazy loading, dentro do layout da loja
        {
          path: ':catchAll(.*)*',
          name: 'NotFound',
          component: () => import('../views/NotFound.vue'),
          meta: { title: 'Página não encontrada' },
        },
      ],
    },

    {
      path: '/admin/login',
      name: 'admin-login',
      component: () => import('../views/admin/LoginAdminView.vue'),
      meta: { title: 'Painel administrativo' },
    },

    // Rotas admin. O `meta` do registro pai vale para todas as filhas (o `to.meta` junta os
    // registros casados), então uma rota nova do painel já nasce protegida
    {
      path: '/admin',
      component: AdminLayout,
      meta: { requiresAdmin: true },
      children: [
        {
          path: '',
          name: 'admin-dashboard',
          component: () => import('../views/admin/AdminDashboard.vue'),
          meta: { title: 'Painel' },
        },
        {
          path: 'products',
          name: 'product-management',
          component: () => import('../views/admin/ProductManagement.vue'),
          meta: { title: 'Produtos' },
        },
        {
          path: 'orders',
          name: 'order-management',
          component: () => import('../views/admin/OrderManagement.vue'),
          meta: { title: 'Pedidos' },
        },
        {
          path: 'reports',
          name: 'sales-reports',
          component: () => import('../views/admin/SalesReports.vue'),
          meta: { title: 'Relatórios' },
        },
        // Itens do menu de perfil
        {
          path: 'profile',
          name: 'admin-profile',
          component: () => import('../views/admin/AdminProfile.vue'),
          meta: { title: 'Meu perfil' },
        },
        {
          path: 'settings',
          name: 'admin-settings',
          component: () => import('../views/admin/AdminSettings.vue'),
          meta: { title: 'Configurações' },
        },
      ],
    },
  ],

  // Topo em rota nova, posição salva no voltar/avançar, âncora quando houver. O window.scrollTo do
  // vue-router não aplica o scroll-padding-top do html: a âncora desconta o valor computado dele, para
  // a seção não parar debaixo do cabeçalho sticky (SPEC-material §10.1). Uma âncora que não existe na
  // página (link antigo, seção que saiu) vai ao topo: o vue-router não rolaria, e a página ficaria na
  // rolagem da rota anterior. A busca é a mesma do vue-router (getElementById do hash sem o "#")
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash && document.getElementById(to.hash.slice(1))) {
      const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
      return Number.isFinite(top) ? { el: to.hash, top } : { el: to.hash };
    }
    return { top: 0 };
  },
});

// Proteção de rotas
router.beforeEach((to, from, next) => {
  const adminStore = useAdminStore();

  // Verificar rotas admin
  if (to.meta.requiresAdmin) {
    if (!adminStore.isAuthenticated || !adminStore.isAdmin) {
      next('/admin/login');
      return;
    }
    next();
    return;
  }

  if (to.name === 'payment' && useCartStore().itemCount === 0) {
    useToastStore().show({ message: 'Seu carrinho está vazio.', variant: 'info' });
    next('/cart');
    return;
  }

  // Só o número: a lista não fica no navegador, e a tela busca o pedido
  if (to.name === 'confirmation' && useOrdersStore().lastOrderId === null) {
    next('/menu');
    return;
  }

  // Rota pública
  next();
});

// Título da aba e foco no conteúdo a cada troca de rota
router.afterEach((to, from, failure) => {
  if (failure) return;

  document.title = to.meta.title ? `${to.meta.title} · ${BRAND}` : `${BRAND} · Delivery`;

  // Na primeira carga o foco fica onde o navegador deixou. Na mesma página, com só a query
  // mudando (filtro de status, busca do painel), o foco fica onde a pessoa está digitando
  if (!from.matched.length || to.path === from.path) return;

  nextTick(() => {
    const main = document.getElementById('conteudo');
    // Uma tela que já pôs o foco num elemento próprio (ex.: o h1 da confirmação) é respeitada
    if (main && !main.contains(document.activeElement)) {
      main.focus({ preventScroll: true });
    }
  });
});

export default router;
