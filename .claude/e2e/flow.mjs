/* global process */
// Fluxo do pedido de ponta a ponta, sem conta (SPEC §13.4 e SPEC-material §13.4), com o Supabase simulado e
// localStorage limpo. A navegação é pela pílula (Início, Cardápio, Pedidos) e o carrinho, pelo FAB.
// O lanche e a bebida entram pela Home: a folha de ingredientes pelo split, o modal e o retorno
// "Adicionado" no split e no botão tonal da lista (SPEC-material §13.4 e §7.6). Antes, o Cheese Bacon
// entra também pelo Cardápio, com o foco de volta ao split do card de origem (desenho do Cardápio,
// §5.5.6), e o carrinho volta a zero.
// uso: node flow.mjs [largura]   (padrão: 390 e depois 1440)
import { chromium } from 'playwright';
import fs from 'node:fs';
import { pedido, simularSupabase, visitante } from './supabase-simulado.mjs';

const BASE = 'http://localhost:4173/smash-burguer/';
const OUT = process.env.FLOW_OUT;
const widths = process.argv[2] ? [Number(process.argv[2])] : [390, 1440];
const norm = (s) => (s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
let failures = 0;
// Toolbar do M3: a nav Principal na pílula e o FAB do carrinho, com o badge (SPEC-material §4.1)
const pill = (page, name) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name, exact: true });
const fab = (page) => page.locator('a.m3-fab');
const fabState = (page) => page.evaluate(() => { const f = document.querySelector('a.m3-fab'); return { badge: f.querySelector('.m3-badge')?.textContent.trim(), label: f.getAttribute('aria-label') }; });
const check = (cond, label, extra = '') => {
  if (!cond) failures += 1;
  console.log(`${cond ? '  ✓' : '  ✗'} ${label}${extra ? ` — ${extra}` : ''}`);
};

const browser = await chromium.launch();
for (const w of widths) {
  console.log(`\n=== ${w}px ===`);
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 } });
  const servidor = await simularSupabase(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const snap = async (name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: `${OUT}/flow-${name}-${w}.png` }); } };
  await page.goto(BASE + '#/');
  await page.evaluate(() => localStorage.clear());

  // Pedido como visitante
  console.log('Pedido como visitante');
  await page.goto(BASE + '#/');
  await page.waitForLoadState('networkidle');
  await pill(page, 'Cardápio').click();
  await page.waitForURL(/#\/menu$/, { timeout: 3000 }).catch(() => {});
  await page.waitForLoadState('networkidle');
  check(page.url().endsWith('#/menu'), 'a pílula leva ao Cardápio', page.url().split('#')[1]);
  check(await pill(page, 'Cardápio').getAttribute('aria-current') === 'page', 'o item atual da pílula tem aria-current="page"');
  if (w < 1024) {
    // Abaixo de lg, a toolbar flutua: depois de rolar até o fim, a pílula e o FAB seguem na tela
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
    const bar = await page.evaluate(() => { const r = document.querySelector('.m3-ferramentas').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, pos: getComputedStyle(document.querySelector('.m3-ferramentas')).position }; });
    check(bar.pos === 'fixed' && bar.top >= 0 && bar.bottom <= bar.vh, 'rolado até o fim, a pílula e o FAB continuam à vista', JSON.stringify(bar));
    await page.evaluate(() => window.scrollTo(0, 0));
  }

  // Adicionar pelo Cardápio (desenho do Cardápio, §5.5.6): o modal real, o foco de volta à frente do
  // split do card de origem, com "Adicionado", e o anúncio. O carrinho volta a zero para o resto do fluxo
  await page.getByRole('button', { name: 'Adicionar Cheese Bacon', exact: true }).click();
  await page.waitForTimeout(500);
  const menuModal = await page.evaluate(() => ({ modal: document.querySelector('dialog').matches(':modal'), prato: !!document.querySelector('dialog[open] .customize__prato .burger-stack') }));
  check(menuModal.modal && menuModal.prato, 'Cardápio: "Adicionar Cheese Bacon" abre o modal, com o montador no prato', JSON.stringify(menuModal));
  await page.locator('dialog[open] .dialog__footer button').click();
  await page.waitForTimeout(400);
  const menuDepois = await page.evaluate(() => {
    const b = document.activeElement;
    return { open: document.querySelector('dialog').open, focus: b.getAttribute('aria-label'), frente: b.classList.contains('m3-dividido__frente'), noCardapio: !!b.closest('.menu-page__grade'), adicionado: b.dataset.adicionado, live: document.querySelector('[data-announcer]').textContent };
  });
  check(!menuDepois.open && menuDepois.focus === 'Adicionar Cheese Bacon' && menuDepois.frente && menuDepois.noCardapio && menuDepois.adicionado === 'true', 'Cardápio: o foco volta à frente do split do card de origem, com data-adicionado="true"', JSON.stringify(menuDepois));
  check(norm(menuDepois.live) === 'Cheese Bacon adicionado ao carrinho. 1 item no carrinho.', 'Cardápio: a região viva anuncia a adição', norm(menuDepois.live));
  await snap('cardapio-adicionado');
  await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('cart').clearCart());
  await page.waitForTimeout(1500);

  // Adicionar pela Home (SPEC-material §13.4): a folha de ingredientes pela metade de trás do split
  await pill(page, 'Início').click();
  await page.waitForURL(/#\/$/, { timeout: 3000 }).catch(() => {});
  await page.waitForLoadState('networkidle');
  check(await pill(page, 'Início').getAttribute('aria-current') === 'page', 'a pílula volta à Home, com Início atual');
  const tras = page.getByRole('button', { name: 'Ingredientes de Cheese Bacon', exact: true });
  await tras.click();
  await page.waitForTimeout(400);
  const folha = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button[aria-controls]')].find((x) => x.getAttribute('aria-label') === 'Ingredientes de Cheese Bacon');
    const f = document.getElementById(b.getAttribute('aria-controls'));
    return { expanded: b.getAttribute('aria-expanded'), visivel: !!f && getComputedStyle(f).display !== 'none', itens: [...(f?.querySelectorAll('li') ?? [])].map((li) => li.textContent.trim()) };
  });
  check(folha.expanded === 'true' && folha.visivel && folha.itens.includes('Bacon') && folha.itens.includes('Tomate'), 'a metade de trás abre a folha com os ingredientes reais (aria-expanded="true")', JSON.stringify(folha));
  await snap('folha');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const fechou = await page.evaluate(() => { const a = document.activeElement; return { label: a.getAttribute('aria-label'), expanded: a.getAttribute('aria-expanded') }; });
  check(fechou.label === 'Ingredientes de Cheese Bacon' && fechou.expanded === 'false', 'Esc fecha a folha e devolve o foco à metade de trás', JSON.stringify(fechou));

  await page.getByRole('button', { name: 'Adicionar Cheese Bacon', exact: true }).click();
  await page.waitForTimeout(500);
  check(await page.evaluate(() => document.querySelector('dialog').matches(':modal')), 'diálogo abre com :modal === true');
  const redBefore = await page.evaluate(() => !!document.querySelector('.burger-stack__layer[data-ingredient="Tomate"]'));
  await page.locator('dialog[open] label', { hasText: 'Tomate' }).click();
  await page.getByRole('button', { name: 'Aumentar Bacon' }).click();
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => ({ red: !!document.querySelector('.burger-stack__layer[data-ingredient="Tomate"]'), legend: document.querySelector('.burger-stack__legend').textContent, cta: document.querySelector('dialog .dialog__footer button').textContent }));
  check(redBefore && !m.red, 'a camada vermelha (tomate) some da pilha');
  check(norm(m.legend) === 'Sem tomate · +1 bacon', 'legenda "Sem tomate · +1 bacon"', norm(m.legend));
  check(norm(m.cta) === 'Adicionar · R$ 29,49', 'CTA "Adicionar · R$ 29,49"', norm(m.cta));
  await snap('modal');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const esc = await page.evaluate(() => ({ open: document.querySelector('dialog').open, focus: document.activeElement.getAttribute('aria-label') }));
  check(!esc.open && esc.focus === 'Adicionar Cheese Bacon', 'Esc fecha e o foco volta ao botão', JSON.stringify(esc));
  await page.getByRole('button', { name: 'Adicionar Cheese Bacon', exact: true }).click();
  await page.waitForTimeout(500);
  await page.locator('dialog[open] label', { hasText: 'Tomate' }).click();
  await page.getByRole('button', { name: 'Aumentar Bacon' }).click();
  await page.locator('dialog[open] .dialog__footer button').click();
  await page.waitForTimeout(400);
  // Retorno "Adicionado" (SPEC-material §7.6): o foco na frente do split, com data-adicionado e a face
  // "Adicionado" à vista; o nome acessível não muda
  const after = await page.evaluate(() => {
    const btn = document.activeElement;
    const verso = btn.querySelector?.('.m3-dividido__face--verso');
    return { open: document.querySelector('dialog').open, focus: btn.getAttribute('aria-label'), frente: btn.classList.contains('m3-dividido__frente'), adicionado: btn.dataset.adicionado, verso: verso && { texto: verso.textContent.trim(), opacidade: getComputedStyle(verso).opacity } };
  });
  check(!after.open && after.focus === 'Adicionar Cheese Bacon' && after.frente, 'diálogo fecha e o foco está na frente do split do card', JSON.stringify(after));
  check(after.adicionado === 'true' && after.verso?.texto === 'Adicionado' && after.verso.opacidade === '1', 'a frente tem data-adicionado="true" e a face "Adicionado"', JSON.stringify(after.verso));
  const live = await page.evaluate(() => ({ badge: document.querySelector('.m3-fab .m3-badge')?.textContent.trim(), label: document.querySelector('a.m3-fab').getAttribute('aria-label'), live: document.querySelector('[data-announcer]').textContent }));
  check(live.badge === '1' && live.label === 'Carrinho, 1 item', 'badge do FAB mostra "1" e o FAB se chama "Carrinho, 1 item"', JSON.stringify({ badge: live.badge, label: live.label }));
  check(norm(live.live).includes('Cheese Bacon adicionado ao carrinho'), 'região viva anuncia a adição', norm(live.live));
  await page.waitForTimeout(1500);
  const fim = await page.evaluate(() => [...document.querySelectorAll('[data-adicionado]')].length);
  check(fim === 0, 'o data-adicionado some depois do retorno (~1,45 s)', `${fim} botão(ões)`);
  await page.getByRole('button', { name: 'Adicionar Smash Burger', exact: true }).click();
  await page.waitForTimeout(500);
  const smash = await page.evaluate(() => ({ zeros: [...document.querySelectorAll('dialog .additionals-list .stepper__value')].every((o) => o.textContent.trim() === '0'), cta: document.querySelector('dialog .dialog__footer button').textContent }));
  check(smash.zeros, 'Smash Burger abre sem nenhum adicional marcado');
  check(norm(smash.cta).endsWith('R$ 22,50'), 'preço do Smash Burger R$ 22,50', norm(smash.cta));
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForLoadState('networkidle');
  const persisted = (await fabState(page)).label;
  check(persisted === 'Carrinho, 1 item', 'depois de recarregar o carrinho mantém 1 item', persisted);

  // Carrinho
  console.log('Carrinho');
  await fab(page).click();
  await page.waitForURL(/#\/cart$/, { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(500);
  check(page.url().endsWith('#/cart'), 'o FAB leva ao carrinho', page.url().split('#')[1]);
  const cart = await page.evaluate(() => ({ details: [...document.querySelectorAll('.cart-item__detail')].map((d) => d.textContent.trim()), total: document.querySelector('.order-summary__value').textContent, cta: [...document.querySelectorAll('.order-summary__cta a, .order-summary__cta button')].map((b) => b.textContent.trim()) }));
  check(cart.details.includes('Sem tomate') && cart.details.includes('+1 bacon'), 'item mostra "Sem tomate" e "+1 bacon"', cart.details.join(' | '));
  check(norm(cart.total) === 'R$ 29,49', 'total R$ 29,49', norm(cart.total));
  check(cart.cta.join() === 'Finalizar pedido', 'o resumo tem um botão só, "Finalizar pedido"', cart.cta.join(' | '));
  await snap('cart');
  check(servidor.chamadas.length === 0, 'até o carrinho, nenhuma chamada ao servidor', servidor.chamadas.join(' '));
  await page.getByRole('link', { name: 'Finalizar pedido' }).click();
  await page.waitForURL(/#\/payment$/, { timeout: 3000 }).catch(() => {});
  check(page.url().endsWith('#/payment'), '"Finalizar pedido" leva direto ao pagamento, sem conta', page.url().split('#')[1]);

  // Pagamento
  console.log('Pagamento');
  await page.waitForTimeout(400);
  const pay = await page.evaluate(() => ({ items: [...document.querySelectorAll('.order-summary__name')].map((n) => n.textContent.replace(/\s+/g, ' ').trim()), total: document.querySelector('.order-summary__value').textContent, disabled: [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Confirmar pedido'))?.getAttribute('aria-disabled'), describedby: [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Confirmar pedido'))?.getAttribute('aria-describedby') }));
  check(pay.items.some((i) => i.includes('Cheese Bacon')) && norm(pay.total) === 'R$ 29,49', 'resumo mostra o item e o total', `${pay.items} ${norm(pay.total)}`);
  check(pay.disabled === 'true' && pay.describedby === 'pagamento-ajuda', 'CTA com aria-disabled (no Tab) até escolher a forma de pagamento');
  const exemplo = await page.evaluate(() => ({ aviso: document.querySelector('.payment-page__aviso')?.textContent.trim(), endereco: [...document.querySelectorAll('.payment-page__address span')].map((l) => l.textContent).join(', ') }));
  check(exemplo.aviso === 'Esta loja é uma demonstração: nada será cobrado nem entregue. O pedido fica guardado por 7 dias e depois é apagado.', 'o aviso de demonstração', exemplo.aviso);
  check(exemplo.endereco === 'Rua do Exemplo, 123, Centro, Navegantes/SC', 'o endereço é de exemplo', exemplo.endereco);
  await page.getByLabel('Como podemos chamar você?').fill('Ana');
  await page.locator('label.payment-option', { hasText: 'PIX' }).click();
  const enabled = await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Confirmar pedido')).getAttribute('aria-disabled') === null);
  check(enabled, 'CTA habilita depois de escolher PIX');
  await snap('payment');
  // Duas confirmações seguidas depois de total_changed: o primeiro total é inventado aqui, e a resposta à
  // segunda, com o total de verdade, é a conferência do próprio simulador
  const cta = page.locator('.order-summary__cta button');
  const items = [{ productId: 1, category: 'foods', name: 'Cheese Bacon', unitPrice: 31.49, quantity: 1, removedIngredients: ['Tomate'], additionals: [{ name: 'Bacon', price: 5.5, quantity: 1 }], observation: '' }];
  servidor.resposta = { result: 'total_changed', items, total: 31.49 };
  for (const total of ['R$ 31,49', 'R$ 29,49']) {
    await cta.click();
    await page.locator('.toast', { hasText: 'O total mudou para' }).filter({ hasText: total }).waitFor({ timeout: 3000 }).catch(() => {});
    // O aviso anterior ainda está na tela durante a animação de saída
    await page.waitForTimeout(400);
    const novo = await page.evaluate(() => ({ cta: document.querySelector('.order-summary__cta button').textContent, resumo: document.querySelector('.order-summary__value').textContent, avisos: [...document.querySelectorAll('.toast__message')].map((t) => t.textContent) }));
    check(norm(novo.cta) === `Confirmar pedido · ${total}` && norm(novo.resumo) === total && novo.avisos.length === 1 && norm(novo.avisos[0]) === `O total mudou para ${total}. Confira e confirme de novo.`, `total_changed: o resumo e o botão mostram ${total}, com um aviso só`, JSON.stringify(novo));
  }
  servidor.atraso = 500;
  await cta.dblclick();
  const loading = await page.evaluate(() => { const b = document.querySelector('.order-summary__cta button'); return { busy: b?.classList.contains('is-loading'), ariaBusy: b?.getAttribute('aria-busy'), text: b?.textContent.trim() }; });
  check(loading.busy === true && loading.ariaBusy === null && loading.text === 'Enviando pedido…', 'CTA em loading "Enviando pedido…"', JSON.stringify(loading));
  await page.waitForURL(/#\/confirmation/, { timeout: 5000 }).catch(() => {});
  servidor.atraso = 0;
  await page.waitForTimeout(400);
  const envios = servidor.chamadas.filter((c) => c.endsWith('/place_order')).length;
  check(envios === 3 && servidor.pedidos.length === 1, 'dois cliques em confirmar mandam um envio só', `${envios} envios, ${servidor.pedidos.length} pedido(s)`);
  check(servidor.pedidos[0]?.customer_name === 'Ana', 'o nome digitado vai no pedido', servidor.pedidos[0]?.customer_name);

  // Confirmação
  console.log('Confirmação');
  // O número e a forma do pedido numa dl dentro da faixa, sem o "·" (desenho do Carrinho, §5.9)
  const conf = await page.evaluate(() => ({ focus: document.activeElement.tagName + ':' + document.activeElement.textContent.trim(), dados: [...document.querySelectorAll('dl.confirmation-page__dados > div')].map((par) => `${par.querySelector('dt').textContent.trim()}=${par.querySelector('dd').textContent.trim()}`).join(' | '), faixa: document.querySelector('.confirmation-page__status')?.textContent ?? '', badge: !!document.querySelector('.m3-fab .m3-badge') }));
  check(conf.focus === 'H1:Pedido recebido', 'o foco está no h1 "Pedido recebido"', conf.focus);
  check(conf.dados === 'Pedido=#1001 | Forma de pagamento=PIX' && !conf.faixa.includes('·'), 'a faixa mostra "Pedido" #1001 e "Forma de pagamento" PIX, sem "·"', conf.dados);
  check(!conf.badge, 'o badge some (carrinho esvaziado)');
  await snap('confirmation');

  await page.reload();
  await page.locator('dl.confirmation-page__dados').waitFor({ timeout: 5000 }).catch(() => {});
  const recarregada = await page.evaluate(() => ({ hash: location.hash, pedido: document.querySelector('dl.confirmation-page__dados dd')?.textContent.trim(), total: document.querySelector('.order-summary__value')?.textContent }));
  check(recarregada.hash === '#/confirmation' && recarregada.pedido === '#1001' && norm(recarregada.total) === 'R$ 29,49', 'recarregar a confirmação mostra o mesmo pedido', JSON.stringify(recarregada));

  console.log('Meus pedidos');
  await page.getByRole('link', { name: 'Ver meus pedidos' }).click();
  await page.waitForURL(/#\/orders$/, { timeout: 3000 }).catch(() => {});
  await page.locator('.order-card').first().waitFor({ timeout: 3000 }).catch(() => {});
  check(page.url().endsWith('#/orders') && await pill(page, 'Pedidos').getAttribute('aria-current') === 'page', '"Ver meus pedidos" leva a #/orders, com Pedidos atual na pílula', page.url().split('#')[1]);
  // O total na linha do número; data, contagem e status em parágrafos, sem "·" (desenho da Conta, §5.8)
  const lista = () => page.evaluate(() => ({
    orders: [...document.querySelectorAll('.order-card__number')].map((n) => n.textContent.trim()),
    total: document.querySelector('.order-card__total')?.textContent,
    meta: [...document.querySelectorAll('.order-card__meta > p')].map((p) => p.textContent.trim()),
  }));
  const meus = await lista();
  check(meus.orders.join() === 'Pedido #1001' && norm(meus.total) === 'R$ 29,49', '"Meus pedidos" lista só o #1001, com o total certo', `${meus.orders} ${norm(meus.total)}`);
  check(meus.meta.length === 3 && meus.meta[1] === '1 item' && meus.meta[2] === 'Recebido' && !meus.meta.join('').includes('·'), 'a linha do pedido: data, "1 item" e "Recebido", sem "·"', meus.meta.join(' | '));
  await snap('meus-pedidos');
  servidor.pedidos[0].status = 'preparing';
  await page.getByRole('button', { name: 'Atualizar' }).click();
  await page.locator('.m3-status', { hasText: 'Em preparo' }).waitFor({ timeout: 3000 }).catch(() => {});
  check((await lista()).meta[2] === 'Em preparo', '"Atualizar" traz o andamento novo');
  for (const antigo of ['#/login', '#/register?redirect=/payment', '#/profile#seus-pedidos']) {
    await page.goto(BASE + '#/menu');
    await page.locator('.menu-page').waitFor({ timeout: 3000 }).catch(() => {});
    await page.goto(BASE + antigo);
    await page.locator('.orders-page').waitFor({ timeout: 3000 }).catch(() => {});
    check(page.url().endsWith('#/orders') && (await lista()).orders.length === 1, `o endereço antigo ${antigo} leva a "Meus pedidos"`, page.url().split('#').slice(1).join('#'));
  }

  // Quantidade e remoção: a bebida entra pela lista segmentada da Home (SPEC-material §13.4)
  console.log('Quantidade e remoção');
  await pill(page, 'Início').click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Adicionar Coca Cola Lata', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Aumentar Coca Cola Lata' }).click();
  await page.getByRole('button', { name: 'Aumentar Coca Cola Lata' }).click();
  await page.locator('dialog[open] .dialog__footer button').click();
  await page.waitForTimeout(400);
  // Retorno do BaseButton tonal da lista (o M3ItemLista): a mesma face "Adicionado" do split
  const retorno = await page.evaluate(() => {
    const btn = document.activeElement;
    const verso = btn.querySelector?.('.btn__face--verso');
    return { focus: btn.getAttribute('aria-label'), item: !!btn.closest('.m3-item'), adicionado: btn.dataset.adicionado, verso: verso && { texto: verso.textContent.trim(), opacidade: getComputedStyle(verso).opacity } };
  });
  check(retorno.focus === 'Adicionar Coca Cola Lata' && retorno.item && retorno.adicionado === 'true' && retorno.verso?.texto === 'Adicionado' && retorno.verso.opacidade === '1', 'na lista da Home, o foco volta ao "Adicionar" com o retorno "Adicionado"', JSON.stringify(retorno));
  const three = await fabState(page);
  check(three.badge === '3' && three.label === 'Carrinho, 3 itens', 'bebida com quantidade 3: badge "3" e "Carrinho, 3 itens"', JSON.stringify(three));
  await fab(page).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Diminuir Coca Cola Lata' }).click();
  await page.waitForTimeout(200);
  const lineTotal = norm(await page.locator('.cart-item__total').first().textContent());
  check(lineTotal === 'R$ 9,98', 'quantidade 2 recalcula o total da linha', lineTotal);
  await page.getByRole('button', { name: 'Remover Coca Cola Lata' }).click();
  await page.waitForTimeout(250);
  const undoToast = norm(await page.locator('.toast').last().textContent());
  check(undoToast.includes('Coca Cola Lata removido.') && undoToast.includes('Desfazer'), 'toast com "Desfazer"', undoToast);
  await snap('remover');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.waitForTimeout(250);
  const restored = await page.evaluate(() => ({ itens: document.querySelectorAll('.cart-item').length, foco: document.activeElement?.getAttribute('aria-label') }));
  check(restored.itens === 1, 'desfazer devolve o item', `${restored.itens} item(ns)`);
  // O "Desfazer" some com o aviso: o foco vai ao "Remover" do item devolvido, e não ao body (§5.2)
  check(restored.foco === 'Remover Coca Cola Lata', 'depois do "Desfazer", o foco fica no "Remover" do item devolvido', restored.foco);

  // Rotas
  console.log('Rotas');
  const ctx2 = await browser.newContext({ viewport: { width: w, height: 900 } });
  const p2 = await ctx2.newPage();
  const vazio = await simularSupabase(ctx2);
  await p2.goto(BASE + '#/payment');
  await p2.waitForTimeout(500);
  check(p2.url().endsWith('#/cart') && norm(await p2.locator('.toast').first().textContent().catch(() => '')).includes('Seu carrinho está vazio.'), '#/payment com o carrinho vazio leva a #/cart, com o aviso', p2.url().split('#')[1]);
  await p2.goto(BASE + '#/orders');
  await p2.locator('.orders-page .empty-state').waitFor({ timeout: 3000 }).catch(() => {});
  const nunca = norm(await p2.locator('.orders-page .empty-state__title').textContent().catch(() => ''));
  check(nunca === 'Nenhum pedido por aqui' && vazio.chamadas.length === 0, 'quem nunca pediu vê a lista vazia, sem chamar o servidor', `${nunca} ${vazio.chamadas.join(' ')}`);
  await p2.goto(BASE + '#/confirmation');
  await p2.waitForTimeout(500);
  check(p2.url().endsWith('#/menu'), '#/confirmation sem pedido leva a #/menu', p2.url().split('#')[1]);
  await p2.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await p2.waitForTimeout(200);
  const yMenu = await p2.evaluate(() => scrollY);
  await p2.evaluate(() => { location.hash = '#/cart'; });
  await p2.locator('h1', { hasText: 'Seu carrinho' }).waitFor({ timeout: 10000 });
  await p2.waitForTimeout(200);
  const yCart = await p2.evaluate(() => scrollY);
  check(yMenu > 0 && yCart === 0, 'de #/menu rolado até o fim para #/cart abre com scrollY === 0', `menu=${yMenu} cart=${yCart}`);
  await ctx2.close();

  console.log('O pedido existe, e a tela ainda não mostrou');
  // As duas começam com um lanche no carrinho, posto pela Home
  const noPagamento = async ({ guardado = {}, opcoes, horasDeAtraso = 0 } = {}) => {
    const c = await browser.newContext({ viewport: { width: w, height: 844 } });
    const s = await simularSupabase(c, opcoes);
    if (horasDeAtraso) {
      await c.addInitScript((ms) => {
        const Certo = Date;
        globalThis.Date = class extends Certo {
          constructor(...partes) { if (partes.length) super(...partes); else super(Certo.now() - ms); }
          static now() { return Certo.now() - ms; }
        };
      }, horasDeAtraso * 3600e3);
    }
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && m.text().includes('Content Security Policy')) errors.push(m.text()); });
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + '#/');
    await p.evaluate((dados) => { for (const [chave, valor] of Object.entries(dados)) localStorage.setItem(chave, JSON.stringify(valor)); }, guardado);
    await p.getByRole('button', { name: 'Adicionar X-Salada', exact: true }).click();
    await p.locator('dialog[open] .dialog__footer button').click();
    await p.locator('a.m3-fab').click();
    await p.getByRole('link', { name: 'Finalizar pedido' }).click();
    await p.locator('label.payment-option', { hasText: 'PIX' }).click();
    return { c, s, p, botao: p.locator('.order-summary__cta button') };
  };
  const confirmacaoDe = async (p) => {
    await p.locator('dl.confirmation-page__dados').waitFor({ timeout: 5000 }).catch(() => {});
    return p.evaluate(() => `${location.hash} ${document.querySelector('dl.confirmation-page__dados dd')?.textContent.trim()}`);
  };
  {
    // Como no site republicado com a aba aberta: o arquivo com o nome antigo não existe mais
    const { c, s, p, botao } = await noPagamento();
    await p.route('**/ConfirmationView-*.js', (r) => r.fulfill({ status: 404, body: '' }));
    await botao.click();
    await p.locator('.toast', { hasText: 'Seu pedido foi recebido' }).waitFor({ timeout: 5000 }).catch(() => {});
    const texto = norm(await botao.textContent());
    await p.unroute('**/ConfirmationView-*.js');
    await botao.click();
    const aberta = await confirmacaoDe(p);
    check(texto === 'Ver pedido' && aberta === '#/confirmation #1001' && s.pedidos.length === 1, 'se a confirmação não abre, o aviso diz que o pedido foi recebido, e "Ver pedido" a abre sem criar outro', `${texto} → ${aberta}, ${s.pedidos.length} pedido(s)`);
    await c.close();
  }
  for (const deNovo of [false, true]) {
    const { c, s, p, botao } = await noPagamento();
    s.atraso = 2500;
    await botao.click();
    // O atraso é lido quando o envio chega, depois de criado o visitante
    while (!s.chamadas.some((chamada) => chamada.endsWith('/place_order'))) await p.waitForTimeout(50);
    await p.locator('a.m3-fab').click();
    await p.getByRole('link', { name: 'Finalizar pedido' }).click();
    if (deNovo) {
      // A resposta do segundo envio não vem
      s.atraso = 60000;
      await botao.click();
    }
    const aberta = await confirmacaoDe(p);
    check(aberta === '#/confirmation #1001' && s.pedidos.length === 1, `a resposta que chega com o pagamento reaberto${deNovo ? ' e confirmado de novo' : ''} leva à confirmação`, `${aberta}, ${s.pedidos.length} pedido(s)`);
    await c.close();
  }

  console.log('Servidor fora, lento e de volta');
  const SEM_RESPOSTA = 'Não conseguimos enviar o pedido agora. Seu carrinho está guardado. Tente de novo em instantes.';
  const JA_PEDIU = () => ({ ...visitante(), 'smash-burger:orders': { lastOrderId: 1001, pending: null } });
  const vencida = () => { const guardado = JA_PEDIU(); guardado['smash-burger:visitor'].expires_at -= 7200; return guardado; };
  const LANCHE = { productId: 4, category: 'foods', quantity: 1 };
  const aviso = async (p, texto, timeout = 5000) => {
    await p.locator('.toast', { hasText: texto }).waitFor({ timeout }).catch(() => {});
    return p.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => [t.querySelector('.toast__message').textContent, ...[...t.querySelectorAll('.toast__action')].map((b) => b.textContent.trim())].join(' | ')).join(' || '));
  };
  const carrinho = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('smash-burger:cart:v1')).items.length);
  const tentarDeNovo = (p) => p.getByRole('button', { name: 'Tentar de novo' });
  const cenas = [
    async () => {
      const { c, s, p, botao } = await noPagamento();
      s.fora = true;
      await botao.click();
      const texto = await aviso(p, 'Seu carrinho está guardado');
      await p.goto(BASE + '#/menu');
      const cardapio = await p.locator('.menu-page article').first().waitFor({ timeout: 3000 }).then(() => true, () => false);
      await p.goto(BASE + '#/payment');
      await p.reload();
      const guardado = await carrinho(p);
      await botao.click();
      await aviso(p, 'Seu carrinho está guardado');
      s.fora = false;
      await tentarDeNovo(p).click();
      const aberta = await confirmacaoDe(p);
      return [texto === `${SEM_RESPOSTA} | Tentar de novo` && cardapio && guardado === 1 && aberta === '#/confirmation #1001' && s.pedidos.length === 1, 'servidor fora: avisa, o cardápio abre, o carrinho fica ao recarregar, e "Tentar de novo" pede quando ele volta', `${guardado} item, ${aberta}, ${s.pedidos.length} pedido(s)`, c];
    },
    async () => {
      // O servidor grava o pedido, mas a resposta passa do prazo: 10 s, contados depois de baixar a biblioteca
      const { c, s, p, botao } = await noPagamento({ guardado: visitante() });
      s.atraso = 10500;
      const inicio = Date.now();
      await botao.click();
      const texto = await aviso(p, 'Seu carrinho está guardado', 15000);
      const segundos = Math.round((Date.now() - inicio) / 1000);
      while (!s.pedidos.length) await p.waitForTimeout(100);
      s.atraso = 0;
      await p.reload();
      const preenchido = await p.locator('.payment-option.is-checked').textContent();
      await botao.click();
      const aberta = await confirmacaoDe(p);
      return [texto.startsWith(SEM_RESPOSTA) && segundos >= 10 && segundos <= 12 && preenchido.includes('PIX') && aberta === '#/confirmation #1001' && s.pedidos.length === 1, 'servidor lento demais: avisa em 10 s; recarregar traz a forma marcada, e confirmar mostra o pedido que já existia', `${segundos} s, ${aberta}, ${s.pedidos.length} pedido(s)`, c];
    },
    async () => {
      const { c, s, p, botao } = await noPagamento({ guardado: visitante() });
      s.atraso = 2000;
      await botao.click();
      await p.locator('.m3-ferramentas a', { hasText: 'Início' }).click();
      await p.locator('.home-page, [data-secao]').first().waitFor();
      const texto = await aviso(p, 'Seu pedido foi recebido.');
      const onde = p.url().split('#')[1];
      const vazio = await carrinho(p);
      await p.waitForTimeout(4500);
      const fica = await p.locator('.toast').count();
      s.atraso = 0;
      await p.locator('.m3-ferramentas a', { hasText: 'Pedidos' }).click();
      await p.locator('.order-card').first().waitFor({ timeout: 5000 }).catch(() => {});
      return [texto === 'Seu pedido foi recebido.' && onde === '/' && vazio === 0 && fica === 1 && s.pedidos.length === 1 && await p.locator('.order-card').count() === 1, 'quem sai durante o envio recebe o aviso, sem mudar de página e sem pedido em dobro', `${texto} em ${onde}, ${s.pedidos.length} pedido(s)`, c];
    },
    async () => {
      const { c, s, p } = await noPagamento({ guardado: JA_PEDIU(), opcoes: { pedidos: [pedido(1001, [LANCHE])] } });
      s.fora = true;
      await p.goto(BASE + '#/confirmation');
      await p.reload();
      await p.locator('.confirmation-page .empty-state').waitFor({ timeout: 12000 }).catch(() => {});
      await tentarDeNovo(p).click();
      await p.locator('.confirmation-page .empty-state').waitFor({ timeout: 12000 }).catch(() => {});
      const titulo = await p.locator('.confirmation-page .empty-state__title').textContent().catch(() => '');
      s.fora = false;
      await tentarDeNovo(p).click();
      const aberta = await confirmacaoDe(p);
      const foco = await p.evaluate(() => document.activeElement.textContent.trim());
      return [titulo === 'Não conseguimos carregar o pedido agora' && aberta === '#/confirmation #1001' && foco === 'Pedido recebido', 'na confirmação, "Tentar de novo" mostra o pedido quando o servidor volta, com o foco no título', `${titulo} → ${aberta}, foco em ${foco}`, c];
    },
    async () => {
      const { c, s, p } = await noPagamento({ guardado: vencida(), opcoes: { pedidos: [pedido(1001, [LANCHE])] } });
      s.fora = true;
      await p.goto(BASE + '#/orders');
      await p.reload();
      await p.locator('.orders-page .empty-state').waitFor({ timeout: 15000 }).catch(() => {});
      const titulo = await p.locator('.orders-page .empty-state__title').textContent().catch(() => '');
      s.fora = false;
      const volta = Date.now();
      await tentarDeNovo(p).click();
      await p.locator('.order-card').first().waitFor({ timeout: 15000 }).catch(() => {});
      const ms = Date.now() - volta;
      const foco = await p.evaluate(() => document.activeElement.textContent.trim());
      return [titulo === 'Não conseguimos carregar seus pedidos agora' && await p.locator('.order-card').count() === 1 && ms < 2000 && /^Atualiza/.test(foco), 'em "Meus pedidos", com a sessão vencida durante a queda, "Tentar de novo" traz a lista no primeiro toque', `${ms} ms, foco em ${foco}`, c];
    },
    async () => {
      const { c, s, p, botao } = await noPagamento({ guardado: vencida() });
      s.apagado = true;
      await p.goto(BASE + '#/orders');
      await p.locator('.orders-page .empty-state').waitFor({ timeout: 5000 }).catch(() => {});
      const titulo = await p.locator('.orders-page .empty-state__title').textContent().catch(() => '');
      await p.evaluate((dados) => localStorage.setItem('smash-burger:visitor', JSON.stringify(dados)), visitante()['smash-burger:visitor']);
      await p.goto(BASE + '#/payment');
      await p.reload();
      await p.locator('label.payment-option', { hasText: 'PIX' }).click();
      await botao.click();
      const aberta = await confirmacaoDe(p);
      return [titulo === 'Nenhum pedido por aqui' && aberta === '#/confirmation #1001' && s.pedidos.length === 1, 'visitante apagado pela limpeza: a lista abre vazia, sem erro, e o próximo pedido sai com outro', `${titulo}, ${aberta}`, c];
    },
    async () => {
      const { c, s, p, botao } = await noPagamento({ guardado: visitante(), horasDeAtraso: 3 });
      s.vencida = true;
      await botao.click();
      const aberta = await confirmacaoDe(p);
      return [aberta === '#/confirmation #1001' && !s.chamadas.some((chamada) => chamada.endsWith('/signup')), 'com o relógio atrasado 3 h depois de a sessão começar, a vencida é renovada e o pedido sai com o mesmo visitante', aberta, c];
    },
    async () => {
      const { c, s, p, botao } = await noPagamento({ guardado: {}, horasDeAtraso: -2 });
      await botao.click();
      const aberta = await confirmacaoDe(p);
      await p.goto(BASE + '#/orders');
      await p.reload();
      await p.locator('.order-card').first().waitFor({ timeout: 5000 }).catch(() => {});
      const logins = s.chamadas.filter((chamada) => chamada.startsWith('/auth/')).join(', ');
      return [aberta === '#/confirmation #1001' && await p.locator('.order-card').count() === 1 && logins === '/auth/v1/signup', 'com o relógio do aparelho 2 h adiantado, a sessão nova não parece vencida, e "Meus pedidos" a usa', `${aberta}, ${logins}`, c];
    },
    async () => {
      // A biblioteca ainda repete a renovação da primeira tentativa quando a segunda já gravou a sessão nova
      const { c, s, p, botao } = await noPagamento({ guardado: visitante(), horasDeAtraso: 3 });
      s.vencida = true;
      s.semRenovacao = true;
      await botao.click();
      await aviso(p, 'Seu carrinho está guardado', 15000);
      s.semRenovacao = false;
      await tentarDeNovo(p).click();
      const aberta = await confirmacaoDe(p);
      const renovacoes = () => s.chamadas.filter((chamada) => chamada.endsWith('/token')).length;
      const antes = renovacoes();
      for (let i = 0; i < 80 && renovacoes() === antes; i += 1) await p.waitForTimeout(100);
      await p.waitForTimeout(500);
      const guardada = await p.evaluate(() => JSON.parse(localStorage.getItem('smash-burger:visitor'))?.refresh_token);
      return [aberta === '#/confirmation #1001' && renovacoes() > antes && guardada === 'renova-renovado', 'com o relógio atrasado, a renovação que ficou da tentativa anterior não apaga a sessão nova', `${aberta}, ${renovacoes() - antes} renovação atrasada, sessão ${guardada}`, c];
    },
  ];
  const resultados = await Promise.all(cenas.map((cena) => cena().catch((erro) => [false, 'a cena parou', erro.message.split('\n')[0]])));
  for (const [ok, rotulo, extra, c] of resultados) {
    check(ok, rotulo, extra);
    await c?.close();
  }

  check(errors.length === 0, 'nenhum erro de página nem de CSP no console', errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log(`\n${failures === 0 ? 'FLUXO OK' : `FALHAS: ${failures}`}`);
process.exit(failures ? 1 : 0);
