// Painel de demonstração: endereços, moldura, ida e volta e mudança de status, com o servidor simulado
// (docs/evolucao/PLAN.md, fase 2b; a coluna e a gaveta vêm do docs/direcoes/desenho/admin.md, §9).
import { chromium } from 'playwright';
import { pedido, simularSupabase, visitante } from './supabase-simulado.mjs';
const BASE = 'http://localhost:4173/smash-burguer/';
const LANCHE = { productId: 4, category: 'foods', quantity: 1, removedIngredients: ['Cebola'], additionals: [{ name: 'Bacon', quantity: 1 }], observation: 'Bem passado' };
const PEDIU = { ...visitante(), 'smash-burger:orders': { lastOrderId: 1002, pending: null } };
const DOIS = () => [pedido(1002, [LANCHE], { customer_name: 'Ana' }), pedido(1001, [LANCHE], { status: 'delivery' })];
const EXEMPLOS = ['Pedido de João da Silva #1', 'Pedido de Maria de Souza #2'];
let failures = 0;
const browser = await chromium.launch();

const conferir = async (w) => {
  const relato = [];
  const check = (c, l, x = '') => relato.push([c, l, x]);
  const abrir = async (hash, { dados = {}, pedidos = [] } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 } });
    await ctx.addInitScript((s) => { if (sessionStorage.getItem('s')) return; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem('s', '1'); }, dados);
    const servidor = await simularSupabase(ctx, { pedidos });
    const page = await ctx.newPage();
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) erros.push(m.text()); });
    await page.goto(BASE + hash);
    await page.locator('.orders-list, .order-management .empty-state, .orders-page').first().waitFor();
    await page.waitForTimeout(300);
    return { ctx, page, servidor, erros };
  };
  const titulos = (page) => page.locator('.orders-list h2').allTextContents();
  const status = (page) => page.locator('.orders-list .m3-status').allTextContents().then((t) => t.map((s) => s.trim()));
  const aviso = async (page, texto) => (await page.locator('.toast__message', { hasText: texto }).last().textContent({ timeout: 12000 }).catch(() => '')).trim();

  // Endereços: só Pedidos abre, sem login; os outros levam a ele, sem a query
  {
    const { ctx, page, servidor, erros } = await abrir('#/admin/orders');
    for (const antigo of ['#/admin', '#/admin/login', '#/admin/products?q=bacon', '#/admin/reports', '#/admin/profile', '#/admin/settings']) {
      await page.goto(BASE + '#/orders');
      await page.goto(BASE + antigo);
      await page.waitForTimeout(250);
      check(page.url().endsWith('#/admin/orders'), `${antigo} leva a #/admin/orders`, page.url().split('#')[1]);
    }
    check((await titulos(page)).join() === EXEMPLOS.join() && servidor.chamadas.length === 0, 'sem nunca ter pedido: só os exemplos, sem chamar o servidor', (await titulos(page)).join());
    const moldura = await page.evaluate(() => ({
      faixa: document.querySelector('.admin-faixa')?.textContent.trim(),
      itens: [...document.querySelectorAll('.admin-sidebar__item')].map((a) => `${a.textContent.trim()} ${a.getAttribute('href')}`),
      atuais: [...document.querySelectorAll('[aria-current="page"]')].map((a) => a.textContent.trim()),
      rolagem: document.documentElement.scrollWidth - innerWidth,
      busca: document.querySelector('label[for="busca-admin"]').textContent.trim(),
    }));
    check(moldura.faixa === 'Você está no lado do dono. Esta é uma demonstração: só você vê os seus pedidos.', 'a faixa diz de que lado a pessoa está', moldura.faixa);
    check(moldura.itens.join(' | ') === 'Pedidos #/admin/orders | Voltar para a loja #/', 'a navegação só tem a tela aberta e a volta para a loja', moldura.itens.join(' | '));
    check(moldura.atuais.join() === 'Pedidos' && moldura.busca === 'Buscar pedidos' && moldura.rolagem <= 0, 'um item atual só, a busca diz o que busca, e nada rola de lado', JSON.stringify(moldura));
    const sair = page.locator('.admin-header').getByRole('link', { name: 'Voltar para a loja' });
    check(await sair.isVisible(), '"Voltar para a loja" à vista no cabeçalho, sem abrir a gaveta', (await sair.innerText()).trim());
    await sair.click();
    await page.waitForTimeout(400);
    check(page.url().endsWith('#/') && await page.locator('.m3-ferramentas').isVisible(), 'e leva à Home da loja', page.url().split('#')[1]);
    check(erros.length === 0, 'sem erros de página nem de CSP', erros.join(' | '));
    await ctx.close();
  }

  // Ida e volta de um pedido que não é o último, com um toque em cada sentido
  {
    const { ctx, page, servidor, erros } = await abrir('#/orders', { dados: PEDIU, pedidos: DOIS() });
    await page.getByRole('link', { name: 'Ver como o dono recebe o pedido #1001' }).click();
    await page.locator('#pedido-1001').waitFor();
    await page.waitForTimeout(400);
    const onde = () => page.evaluate(() => { const el = document.activeElement; const r = el.closest('li')?.getBoundingClientRect(); return { id: el.id, naTela: !!r && r.top >= 0 && r.bottom <= innerHeight }; });
    let foco = await onde();
    check(foco.id === 'pedido-1001' && foco.naTela, 'de "Meus pedidos", o painel abre no pedido escolhido, inteiro na tela', JSON.stringify(foco));
    check((await titulos(page)).join() === ['Pedido de Ana #1002', 'Seu pedido #1001', ...EXEMPLOS].join(), 'os próprios, do mais novo ao mais antigo, e depois os exemplos', (await titulos(page)).join());
    await page.locator('#pedido-1001').getByRole('link', { name: 'Ver como cliente' }).click();
    await page.locator('.order-card').first().waitFor();
    await page.waitForTimeout(400);
    foco = await onde();
    check(foco.id === 'pedido-1001' && foco.naTela && page.url().endsWith('#/orders?order=1001'), '"Ver como cliente" volta ao mesmo pedido', JSON.stringify(foco));

    // Status: rede lenta, rede caída, outra aba e pedido vencido
    await page.goto(BASE + '#/admin/orders');
    await page.locator('#pedido-1002').waitFor();
    const avancar = page.locator('#pedido-1002 .order-actions button').first();
    servidor.atraso = 800;
    await avancar.dblclick();
    await page.waitForTimeout(150);
    check((await status(page))[0] === 'Em preparo' && (await avancar.innerText()).trim() === 'Atualizando…', 'com a rede lenta, o status muda no toque, e o botão diz que está gravando', (await status(page)).join());
    check(await aviso(page, '#1002') === 'Pedido #1002: Em preparo.' && servidor.pedidos[0].status === 'preparing', 'dois toques avançam uma etapa só, e o aviso sai depois de gravar', servidor.pedidos[0].status);
    servidor.atraso = 0;

    servidor.fora = true;
    await avancar.click();
    const falhou = await aviso(page, 'Não conseguimos');
    check(falhou === 'Não conseguimos mudar o status do pedido #1002 agora. Tente de novo em instantes.' && (await status(page))[0] === 'Em preparo', 'sem rede, o status volta e a tela avisa', falhou);
    servidor.fora = false;

    servidor.pedidos[0].status = 'completed';
    await avancar.click();
    const mudou = await aviso(page, 'já tinha mudado');
    check(mudou === 'O pedido #1002 já tinha mudado. Agora está em “Concluído”.' && await avancar.isDisabled(), 'mudado em outra aba, mostra o status de lá', mudou);
    // A saída do aviso é animada
    await page.waitForTimeout(500);
    check(await page.locator('.toast', { hasText: 'Não conseguimos' }).count() === 0, 'e o aviso da tentativa que falhou sai');

    servidor.pedidos.pop();
    await page.locator('#pedido-1001 .order-actions button').first().click();
    const venceu = await aviso(page, 'saiu da lista');
    check(venceu === 'O pedido #1001 saiu da lista: cada pedido fica guardado por 7 dias.' && !(await titulos(page)).some((t) => t.includes('#1001')), 'vencido com a tela aberta, sai da lista com o aviso', venceu);

    // O exemplo muda só neste navegador
    const antes = servidor.chamadas.length;
    await page.locator('#pedido-1 .order-actions button').first().click();
    await aviso(page, 'Pedido #1:');
    check(servidor.chamadas.length === antes, 'o status do exemplo não vai ao servidor');
    await page.reload();
    await page.locator('#pedido-1002').waitFor();
    check((await status(page))[1] === 'Em preparo', 'e continua depois de recarregar', (await status(page)).join());

    await page.selectOption('#statusFilter', 'delivery');
    await page.waitForTimeout(200);
    check(await page.locator('.order-management__vazio .empty-state').count() === 1 && page.url().endsWith('?status=delivery'), 'filtro sem resultado mostra o vazio', page.url().split('#')[1]);
    check(erros.length === 0, 'sem erros de página nem de CSP', erros.join(' | '));
    await ctx.close();
  }

  // Do toque em "Ver como o dono recebe" até "Concluído": o aviso não cobre os botões do pedido, e a página não pula
  {
    const { ctx, page } = await abrir('#/orders', { dados: PEDIU, pedidos: [pedido(1002, [LANCHE]), pedido(1001, [LANCHE])] });
    await page.getByRole('link', { name: 'Ver como o dono recebe o pedido #1001' }).click();
    await page.locator('#pedido-1001').waitFor();
    await page.waitForTimeout(400);
    const cobertos = () => page.locator('#pedido-1001').evaluate((card) => [...card.querySelectorAll('.order-actions a, .order-actions button')].filter((el) => {
      const r = el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }).map((el) => el.textContent.trim()));
    const rolagem = await page.evaluate(() => scrollY);
    for (const rotulo of ['Em preparo', 'A caminho', 'Concluído']) {
      const alvo = await page.locator('#pedido-1001').getByRole('button', { name: 'Atualizar status' }).boundingBox();
      await page.mouse.click(alvo.x + alvo.width / 2, alvo.y + alvo.height / 2);
      await aviso(page, `Pedido #1001: ${rotulo}.`);
      await page.waitForTimeout(500);
      const estado = { cobertos: await cobertos(), avisos: await page.locator('.toast').count(), rolagem: await page.evaluate(() => scrollY) };
      check((await status(page))[1] === rotulo && estado.cobertos.length === 0 && estado.avisos === 1 && estado.rolagem === rolagem, `"${rotulo}" com o toque: um aviso só, os botões do pedido livres e a página parada em ${rolagem}`, JSON.stringify(estado));
    }
    await ctx.close();
  }

  // Coluna e gaveta
  {
    const { ctx, page } = await abrir('#/admin/orders?status=pending', { dados: PEDIU, pedidos: DOIS() });
    const estado = () => page.evaluate(() => ({
      open: getComputedStyle(document.querySelector('.admin-sidebar')).display !== 'none',
      overlay: !!document.querySelector('.admin-overlay'),
      expanded: document.querySelector('[aria-label="Alternar menu"]')?.getAttribute('aria-expanded'),
      role: document.querySelector('#admin-sidebar')?.getAttribute('role'),
      modal: document.querySelector('#admin-sidebar')?.getAttribute('aria-modal'),
      nome: document.querySelector('#admin-sidebar')?.getAttribute('aria-label'),
      inert: ['main', '.admin-header', '.skip-link'].map((sel) => document.querySelector(sel)?.hasAttribute('inert') ?? null),
      foco: document.activeElement.getAttribute('aria-label') || document.activeElement.id || document.activeElement.textContent.trim() || document.activeElement.tagName,
    }));
    if (w === 390) {
      check(!(await estado()).open, 'em 390 a sidebar começa fechada');
      // A volta do foco nos três fechamentos, no Chromium (o jsdom não implementa o inert). Mutação: com
      // o focus() antes do nextTick, o foco fica no body.
      const fechamentos = [
        ['Esc', () => page.keyboard.press('Escape')],
        ['"Fechar"', () => page.locator('#admin-sidebar').getByRole('button', { name: 'Fechar' }).click()],
        ['o clique no fundo', () => page.locator('.admin-overlay').click({ position: { x: 370, y: 400 } })],
      ];
      for (const [como, fechar] of fechamentos) {
        await page.getByRole('button', { name: 'Alternar menu' }).click();
        await page.waitForTimeout(300);
        const aberta = await estado();
        check(aberta.open && aberta.overlay && aberta.expanded === 'true' && aberta.role === 'dialog' && aberta.modal === 'true' && aberta.nome === 'Menu do painel' && aberta.inert.every(Boolean) && aberta.foco === 'Pedidos',
          `gaveta aberta (antes de fechar por ${como}): diálogo modal sobre o fundo, página inert, foco em "Pedidos"`, JSON.stringify(aberta));
        await fechar();
        await page.waitForTimeout(250);
        const fechada = await estado();
        check(!fechada.open && fechada.inert.every((x) => !x) && fechada.foco === 'Alternar menu', `${como} fecha a gaveta, tira o inert e devolve o foco ao "Alternar menu"`, JSON.stringify(fechada));
      }
      await page.getByRole('button', { name: 'Alternar menu' }).click();
      await page.waitForTimeout(300);
      await page.locator('#admin-sidebar').getByRole('link', { name: 'Pedidos' }).press('Enter');
      await page.waitForTimeout(400);
      const depois = await estado();
      check(!depois.open && page.url().endsWith('#/admin/orders') && depois.foco === 'conteudo', 'a troca só de query (?status=pending → sem filtro) leva o foco ao main', JSON.stringify({ ...depois, url: page.url() }));
      await page.getByRole('button', { name: 'Alternar menu' }).click();
      await page.waitForTimeout(300);
      await page.locator('#admin-sidebar').getByRole('link', { name: 'Pedidos' }).click();
      await page.waitForTimeout(400);
      const mesma = await estado();
      check(!mesma.open && mesma.foco === 'conteudo', 'tocar em "Pedidos" já em Pedidos fecha a gaveta', JSON.stringify(mesma));
      if (mesma.open) await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Alternar menu' }).click();
      await page.waitForTimeout(300);
      await page.locator('#admin-sidebar').getByRole('link', { name: 'Voltar para a loja' }).click();
      await page.waitForTimeout(500);
      const loja = await page.evaluate(() => ({ foco: document.activeElement.id, travada: getComputedStyle(document.body).overflow === 'hidden' || getComputedStyle(document.documentElement).overflow === 'hidden' }));
      check(page.url().endsWith('#/') && loja.foco === 'conteudo' && !loja.travada, 'da gaveta, "Voltar para a loja" leva à Home, com a rolagem solta', JSON.stringify(loja));
    } else {
      const coluna = await page.evaluate(() => {
        const div = document.querySelector('#admin-sidebar');
        const nav = div?.querySelector('nav[aria-label="Seções do painel"]');
        return { tag: div?.tagName, role: div?.getAttribute('role'), nome: div?.getAttribute('aria-label'), marca: nav?.querySelector('.admin-sidebar__brand')?.textContent.trim(), inert: !!document.querySelector('[inert]') };
      });
      check((await estado()).open && !(await page.getByRole('button', { name: 'Alternar menu' }).isVisible()), 'a partir de lg a sidebar é fixa, sem botão para esconder');
      check(coluna.tag === 'DIV' && !coluna.role && !coluna.nome && coluna.marca === 'Smash Burger' && !coluna.inert, 'a coluna é um div sem papel nem nome, com a marca', JSON.stringify(coluna));
    }
    await ctx.close();
  }
  return [w, relato];
};

for (const [w, relato] of await Promise.all([1440, 390].map(conferir))) {
  console.log(`=== ${w}`);
  for (const [c, l, x] of relato) { if (!c) failures++; console.log(`${c ? '  ✓' : '  ✗'} ${l}${x ? ` — ${x}` : ''}`); }
}
await browser.close();
console.log(failures ? `FALHAS: ${failures}` : 'ADMIN OK');
