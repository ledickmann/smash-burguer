// M3BarraFerramentas (SPEC-material §4.1 e §5.1): a toolbar flutuante da loja, com a nav Principal
// numa pílula e o FAB do carrinho com o badge.
import { afterEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import M3BarraFerramentas from '@/components/layout/M3BarraFerramentas.vue';
import { useCartStore } from '@/stores/cart';

const Vazio = { render: () => null };
const ICONE = { props: ['icon'], template: '<svg class="fa-stub" :data-icon="icon.join(\' \')" />' };

let wrapper;

async function montar(rota = '/') {
  localStorage.clear();
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/menu', '/orders', '/cart'].map((path) => ({ path, component: Vazio })),
  });
  await router.push(rota);
  await router.isReady();
  wrapper = mount(M3BarraFerramentas, {
    props: { inicio: '/' },
    global: { plugins: [pinia, router], stubs: { 'font-awesome-icon': ICONE } },
  });
  await flushPromises();
  return wrapper;
}

const nav = () => wrapper.find('nav[aria-label="Principal"]');
const fab = () => wrapper.find('a.m3-fab');

afterEach(() => wrapper?.unmount());

describe('M3BarraFerramentas', () => {
  it('a nav tem Início, Cardápio e Pedidos, cada um com ícone por nome e rótulo', async () => {
    await montar('/');
    const links = nav().findAll('a');
    expect(links.map((a) => a.text())).toEqual(['Início', 'Cardápio', 'Pedidos']);
    expect(links.map((a) => a.attributes('href'))).toEqual(['/', '/menu', '/orders']);
    expect(links.map((a) => a.find('.fa-stub').attributes('data-icon'))).toEqual(['fas house', 'fas utensils', 'fas receipt']);
  });

  it('só o item da rota atual tem aria-current="page"', async () => {
    await montar('/menu');
    expect(nav().findAll('a[aria-current="page"]').map((a) => a.text())).toEqual(['Cardápio']);
    wrapper.unmount();
    await montar('/orders');
    expect(nav().findAll('a[aria-current="page"]').map((a) => a.text())).toEqual(['Pedidos']);
  });

  it('a ordem do Tab é a nav e depois o carrinho', async () => {
    await montar('/');
    expect(wrapper.findAll('a').map((a) => a.attributes('href'))).toEqual(['/', '/menu', '/orders', '/cart']);
  });

  it('o FAB se chama pelo contador, e o badge é aria-hidden', async () => {
    await montar('/');
    expect(fab().attributes('aria-label')).toBe('Carrinho, vazio');
    expect(fab().find('.m3-badge').exists()).toBe(false);

    useCartStore().$patch({ items: [{ id: 1, quantity: 2 }] });
    await flushPromises();
    expect(fab().attributes('aria-label')).toBe('Carrinho, 2 itens');
    const badge = fab().find('.m3-badge');
    expect(badge.attributes('aria-hidden')).toBe('true');
    expect(badge.text()).toBe('2');
  });

  it('o badge mostra "99+" a partir de 100 itens', async () => {
    await montar('/');
    useCartStore().$patch({ items: [{ id: 1, quantity: 100 }] });
    await flushPromises();
    expect(fab().find('.m3-badge').text()).toBe('99+');
    expect(fab().attributes('aria-label')).toBe('Carrinho, 100 itens');
  });
});
