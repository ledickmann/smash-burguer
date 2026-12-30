/* global process */
// A cena do docs/evolucao/PLAN.md (seções 1 e 6), no servidor real: passos 1, 4 e 5. O 2 e o 3 entram na fase 2b.
// Cada execução cria dois visitantes e quatro pedidos, e a rede tem limite de cerca de 30 visitantes novos por hora:
// para repetir muito, use o flow.mjs, que simula o servidor.
// uso: node cena.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'http://localhost:4173/smash-burguer/';
const OUT = process.env.CENA_OUT;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const norm = (s) => (s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
let failures = 0;
const check = (cond, label, extra = '') => {
  if (!cond) failures += 1;
  console.log(`${cond ? '  ✓' : '  ✗'} ${label}${extra ? ` — ${extra}` : ''}`);
};

const browser = await chromium.launch();

const abrir = async (w) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 } });
  const page = await ctx.newPage();
  const erros = [];
  const servidor = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('request', (r) => { if (r.url().includes('.supabase.co/')) servidor.push(new URL(r.url()).pathname); });
  return { page, erros, servidor };
};
const cartoes = (page) => page.evaluate(() => [...document.querySelectorAll('.order-card')].map((c) => ({
  numero: c.querySelector('.order-card__number').textContent.trim(),
  total: c.querySelector('.order-card__total').textContent,
  status: c.querySelector('.m3-status').textContent.trim(),
  detalhes: [...c.querySelectorAll('.order-summary__detail')].map((d) => d.textContent.trim()),
})));

// Passo 1. Em 390, com o nome; em 1440, sem digitar nada
const pedir = async (w, nome) => {
  const { page, erros, servidor } = await abrir(w);
  const foto = async (tela) => { if (OUT) await page.screenshot({ path: `${OUT}/cena-${tela}-${w}.png`, fullPage: true }); };
  const relato = [];
  const ok = (cond, label, extra) => relato.push([cond, `${w}: ${label}`, extra]);

  await page.goto(BASE + '#/');
  await page.getByRole('button', { name: 'Adicionar X-Salada', exact: true }).click();
  await page.locator('dialog[open] label', { hasText: 'Cebola' }).first().click();
  await page.getByRole('button', { name: 'Aumentar Bacon' }).click();
  await page.locator('dialog[open] .dialog__footer button').click();
  await page.locator('a.m3-fab').click();
  await page.locator('.cart-item').waitFor();
  const detalhes = await page.locator('.cart-item__detail').allTextContents();
  ok(detalhes.map(norm).join(' | ') === 'Sem cebola | +1 bacon', 'o lanche entra sem cebola e com bacon', detalhes.join(' | '));
  ok(servidor.length === 0, 'até o carrinho, nenhuma chamada ao Supabase', servidor.join(' '));

  await page.getByRole('link', { name: 'Finalizar pedido' }).click();
  await page.locator('label.payment-option', { hasText: 'PIX' }).click();
  if (nome) await page.getByLabel('Como podemos chamar você?').fill(nome);
  const cta = page.locator('.order-summary__cta button');
  const naTela = norm(await cta.textContent()).replace('Confirmar pedido · ', '');
  await foto('pagamento');
  const resposta = page.waitForResponse((r) => r.url().endsWith('/rpc/place_order') && r.request().method() === 'POST');
  await cta.dblclick();
  const { result, order } = await (await resposta).json();
  await page.waitForURL(/#\/confirmation$/, { timeout: 15000 }).catch(() => {});
  ok(result === 'created' && page.url().endsWith('#/confirmation'), `pedido criado sem conta, ${nome ? 'digitando só o nome' : 'sem digitar nada'}`, `${result} #${order?.id}`);
  const doServidor = norm(new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(order.total));
  ok(naTela === 'R$ 24,40' && doServidor === naTela, 'o total gravado é o da tela', `tela ${naTela}, servidor ${doServidor}`);
  ok(order.customer_name === (nome || null), 'o nome gravado é o digitado, ou nenhum', String(order.customer_name));

  const confirmacao = async () => {
    await page.locator('dl.confirmation-page__dados').waitFor({ timeout: 15000 }).catch(() => {});
    return norm(await page.locator('dl.confirmation-page__dados').textContent().catch(() => ''));
  };
  const antes = await confirmacao();
  await foto('confirmacao');
  await page.reload();
  const depois = await confirmacao();
  ok(antes.includes(`#${order.id}`) && antes.includes('PIX') && depois === antes, 'recarregar a confirmação mostra o mesmo pedido', depois);

  await page.getByRole('link', { name: 'Ver meus pedidos' }).click();
  await page.locator('.order-card').first().waitFor({ timeout: 15000 }).catch(() => {});
  const lista = await cartoes(page);
  ok(lista.length === 1 && lista[0].numero === `Pedido #${order.id}` && norm(lista[0].total) === naTela && lista[0].status === 'Recebido', '"Meus pedidos" tem só este pedido, mesmo com dois cliques em confirmar', JSON.stringify(lista));
  ok(lista[0]?.detalhes.join(' | ') === 'Sem cebola | +1 bacon', 'com a personalização', lista[0]?.detalhes.join(' | '));
  await foto('meus-pedidos');
  return { w, page, erros, ok, relato, id: order.id };
};

const visitantes = await Promise.all([pedir(390, 'Ana'), pedir(1440, '')]);

// Passo 4. Cada visitante só vê o seu, e um navegador limpo não vê nenhum, nem com o número na mão
await Promise.all(visitantes.map(async ({ page, ok, erros, w }, i) => {
  const alheio = visitantes[1 - i].id;
  await page.getByRole('button', { name: 'Atualizar' }).click();
  await page.locator('.orders-page__header button:not(.is-loading)').waitFor({ timeout: 15000 });
  const numeros = (await cartoes(page)).map((c) => c.numero);
  ok(numeros.length === 1 && !numeros.includes(`Pedido #${alheio}`), 'não vê o pedido do outro visitante', `${numeros} (o outro é #${alheio})`);

  const limpo = await abrir(w);
  await limpo.page.goto(BASE + '#/orders');
  const vazio = norm(await limpo.page.locator('.orders-page .empty-state__title').textContent({ timeout: 15000 }).catch(() => ''));
  ok(vazio === 'Nenhum pedido por aqui' && limpo.servidor.length === 0, 'outro navegador limpo vê a lista vazia, sem erro', vazio);
  await limpo.page.evaluate((id) => localStorage.setItem('smash-burger:orders', JSON.stringify({ lastOrderId: id, pending: null })), alheio);
  await limpo.page.goto(BASE + '#/confirmation');
  await limpo.page.reload();
  const sumiu = norm(await limpo.page.locator('.confirmation-page .empty-state__title').textContent({ timeout: 15000 }).catch(() => ''));
  ok(sumiu === 'Não encontramos esse pedido', 'nem com o número do pedido gravado à mão', sumiu);
  ok(erros.length === 0 && limpo.erros.length === 0, 'nenhum erro de página nem de CSP no console', [...erros, ...limpo.erros].join(' | '));
}));

// Passo 5. O mesmo visitante, com o endereço do Supabase bloqueado e depois liberado no meio do pedido
await Promise.all(visitantes.map(async ({ page, ok, erros, w, id }) => {
  const SUPABASE = 'https://*.supabase.co/**';
  const foto = async (tela) => { if (OUT) await page.screenshot({ path: `${OUT}/cena-${tela}-${w}.png` }); };
  const aviso = async () => {
    await page.locator('.toast').waitFor({ timeout: 15000 }).catch(() => {});
    return norm(await page.locator('.toast__message').textContent({ timeout: 1000 }).catch(() => ''));
  };
  const cta = page.locator('.order-summary__cta button');
  await page.route(SUPABASE, (rota) => rota.abort());

  await page.goto(BASE + '#/orders');
  await page.reload();
  const lista = norm(await page.locator('.orders-page .empty-state__title').textContent({ timeout: 15000 }).catch(() => ''));
  ok(lista === 'Não conseguimos carregar seus pedidos agora', 'sem servidor, "Meus pedidos" avisa em vez de dizer que não há pedidos', lista);
  await foto('sem-servidor-pedidos');

  await page.goto(BASE + '#/');
  await page.reload();
  await page.getByRole('button', { name: 'Adicionar X-Salada', exact: true }).click();
  await page.locator('dialog[open] .dialog__footer button').click();
  await page.locator('a.m3-fab').click();
  await page.getByRole('link', { name: 'Finalizar pedido' }).click();
  await page.locator('label.payment-option', { hasText: 'PIX' }).click();
  await cta.click();
  const texto = await aviso();
  ok(texto === 'Não conseguimos enviar o pedido agora. Seu carrinho está guardado. Tente de novo em instantes.', 'sem servidor, a loja abre e o pagamento avisa', texto);
  await foto('sem-servidor-pagamento');
  await page.reload();
  const depois = norm(await cta.textContent());
  ok(depois === 'Confirmar pedido · R$ 20,90', 'o carrinho continua lá depois de recarregar', depois);

  await cta.click();
  await aviso();
  await page.unroute(SUPABASE);
  const resposta = page.waitForResponse((r) => r.url().endsWith('/rpc/place_order') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  const { result, order } = await (await resposta).json();
  await page.locator('dl.confirmation-page__dados').waitFor({ timeout: 15000 }).catch(() => {});
  ok(result === 'created' && page.url().endsWith('#/confirmation'), 'com o servidor de volta, "Tentar de novo" faz o pedido', `${result} #${order?.id}`);
  await page.getByRole('link', { name: 'Ver meus pedidos' }).click();
  await page.locator('.order-card').nth(1).waitFor({ timeout: 15000 }).catch(() => {});
  const numeros = (await cartoes(page)).map((c) => c.numero).join();
  ok(numeros === `Pedido #${order?.id},Pedido #${id}`, 'e "Meus pedidos" tem só os dois, sem pedido em dobro', numeros);
  // A chamada bloqueada sai no console; a CSP, não pode
  const csp = erros.filter((erro) => erro.includes('Content Security Policy'));
  ok(csp.length === 0, 'nenhum erro de CSP no console', csp.join(' | '));
}));

for (const { w, relato } of visitantes) {
  console.log(`=== ${w}px`);
  for (const conferencia of relato) check(...conferencia);
}
await browser.close();
console.log(failures === 0 ? 'CENA OK' : `FALHAS: ${failures}`);
process.exit(failures ? 1 : 0);
