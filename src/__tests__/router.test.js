import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import router from '../router';
import { useCartStore } from '../stores/cart';
import { useOrdersStore } from '../stores/orders';
import { useToastStore } from '../stores/toast';

describe('guards do roteador', () => {
  beforeEach(async () => {
    // O scrollBehavior chama window.scrollTo, que o jsdom não implementa
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    localStorage.clear();
    setActivePinia(createPinia());
    await router.push('/');
  });

  afterEach(() => vi.restoreAllMocks());

  it.each(['/login', '/register', '/profile', '/login?redirect=/payment', '/profile#seus-pedidos'])(
    'o endereço antigo %s leva a "Meus pedidos", sem a query nem a âncora',
    async (antigo) => {
      await router.push(antigo);

      expect(router.currentRoute.value.fullPath).toBe('/orders');
      expect(document.title).toBe('Meus pedidos · Smash Burger');
    },
  );

  it('o pagamento exige só o carrinho com itens', async () => {
    await router.push('/payment');
    expect(router.currentRoute.value.path).toBe('/cart');
    expect(useToastStore().toasts.map(({ message }) => message)).toEqual(['Seu carrinho está vazio.']);

    useCartStore().addItem({ productId: 2, category: 'drinks', name: 'Coca Cola Lata', unitPrice: 4.99 });
    await router.push('/payment');
    expect(router.currentRoute.value.fullPath).toBe('/payment');
  });

  it('a confirmação exige só o número do último pedido, porque a lista não fica no navegador', async () => {
    await router.push('/confirmation');
    expect(router.currentRoute.value.path).toBe('/menu');

    useOrdersStore().lastOrderId = 1050;
    await router.push('/confirmation');
    expect(router.currentRoute.value.path).toBe('/confirmation');
  });

  it('o foco por rota age na troca de página, e não quando só a query muda', async () => {
    const main = document.createElement('main');
    main.id = 'conteudo';
    main.tabIndex = -1;
    const search = document.createElement('input');
    document.body.append(main, search);

    await router.push('/menu');
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(main);

    search.focus();
    await router.replace('/menu?q=coca');
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(search);

    main.remove();
    search.remove();
  });

  it('o painel inteiro exige admin pelo registro pai, e não pelo meta de cada filha', async () => {
    // O `meta` do pai vale para as filhas: uma rota nova do painel já nasce protegida
    const parent = router.getRoutes().find((route) => route.path === '/admin' && route.children.length);
    expect(parent.meta.requiresAdmin).toBe(true);

    const panel = parent.children.map((child) => router.resolve({ name: child.name }).path);
    expect(panel).toEqual(['/admin', '/admin/products', '/admin/orders', '/admin/reports', '/admin/profile', '/admin/settings']);

    // Sem sessão do painel, cada rota leva ao login do admin
    for (const path of panel) {
      expect(router.resolve(path).meta.requiresAdmin).toBe(true);
      await router.push(path);
      expect(router.currentRoute.value.path).toBe('/admin/login');
    }
  });

  it('a página de testes /playground não existe mais e cai no 404', async () => {
    expect(router.hasRoute('playground')).toBe(false);

    await router.push('/playground');
    expect(router.currentRoute.value.name).toBe('NotFound');
  });
});

// SPEC-material §10.1: o window.scrollTo do vue-router não aplica o scroll-padding-top do html, então a
// âncora desconta o valor computado dele (sem repetir no JS o calc dos tokens)
describe('scrollBehavior', () => {
  const rolar = (to, saved = null) => router.options.scrollBehavior(to, {}, saved);
  const paddingTop = (valor) =>
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      expect(el).toBe(document.documentElement);
      return { scrollPaddingTop: valor };
    });

  // A âncora existe na página (a Home tem os ids dos títulos das seções)
  let secao;
  beforeEach(() => {
    secao = document.createElement('h2');
    secao.id = 'lanches';
    document.body.append(secao);
  });

  afterEach(() => {
    secao.remove();
    vi.restoreAllMocks();
  });

  it('com âncora, para a seção abaixo do scroll-padding-top do html', () => {
    paddingTop('80px');
    expect(rolar({ hash: '#lanches' })).toEqual({ el: '#lanches', top: 80 });
  });

  it('com scroll-padding-top sem valor numérico, só a âncora', () => {
    paddingTop('auto');
    expect(rolar({ hash: '#lanches' })).toEqual({ el: '#lanches' });
  });

  it('com uma âncora que não existe na página, vai ao topo', () => {
    // Sem a guarda, o vue-router não acha o elemento e a página fica na rolagem da rota anterior
    paddingTop('80px');
    expect(rolar({ hash: '#mais-pedidos' })).toEqual({ top: 0 });
  });

  it('sem âncora, vai ao topo', () => {
    paddingTop('80px');
    expect(rolar({ hash: '' })).toEqual({ top: 0 });
  });

  it('no voltar e no avançar, a posição salva vence, com ou sem âncora', () => {
    paddingTop('80px');
    const salva = { left: 0, top: 420 };
    expect(rolar({ hash: '' }, salva)).toBe(salva);
    expect(rolar({ hash: '#lanches' }, salva)).toBe(salva);
  });
});
