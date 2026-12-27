/* global process */
// Varredura §13.3: axe (WCAG 2.x A/AA), rolagem horizontal, alvos de toque, fontes, peso do h1 e violações da CSP.
// uso: node axe-scan.mjs <grupo: loja|admin|todos> [viewports] [reduce]
// SCAN_PARTE=2/3 roda só a segunda de três partes das telas, para dividir a varredura em processos.
import { chromium } from 'playwright';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pedido, simularSupabase, visitante } from './supabase-simulado.mjs';
const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const BASE = 'http://localhost:4173/smash-burguer/';
const GROUP = process.argv[2] || 'loja';
const VPS = (process.argv[3] || '1440,390').split(',').map(Number);
const REDUCE = process.argv[4] === 'reduce';
const OUT = process.env.SCAN_OUT;
const [PARTE, PARTES] = (process.env.SCAN_PARTE || '1/1').split('/').map(Number);
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const LANCHE = { productId: 1, category: 'foods', quantity: 1, removedIngredients: ['Tomate'], additionals: [{ name: 'Bacon', quantity: 1 }] };
// O carrinho guarda a imagem, que o servidor não devolve
const linhas = (...escolhas) => pedido(1, escolhas).items.map((item) => ({ ...item, image: { foods: '/images/foods/cheese-bacon', drinks: '/images/drinks/coca-cola-lata', desserts: '/images/desserts/sorvete-pote' }[item.category] }));
const CART = { 'smash-burger:cart:v1': { items: linhas(LANCHE) } };
const CART3 = { 'smash-burger:cart:v1': { items: linhas(LANCHE, { productId: 2, category: 'drinks', quantity: 1 }, { productId: 1, category: 'desserts', quantity: 1 }) } };
// Quem já pediu: três pedidos, um em cada tom do rótulo de status
const PEDIU = { ...visitante(), 'smash-burger:orders': { lastOrderId: 1003, pending: null } };
const TRES = () => ({ pedidos: [pedido(1003, [LANCHE]), pedido(1002, [LANCHE], { status: 'delivery' }), pedido(1001, [LANCHE], { status: 'completed' })] });
const ADMIN = { firstName: 'Admin', lastName: 'User', email: 'admin@example.com', password: 'Demo1234', role: 'admin' };

// Cardápio (desenho do Cardápio, §9): as categorias são rádios nativos escondidos sob o rótulo (o force
// clica no label e confere que o rádio ficou marcado), e cada estado confere o seletor estável dele antes
// do axe, para não medir a tela errada
const marcar = async (p, nome) => { await p.getByRole('radio', { name: nome, exact: true }).check({ force: true }); await p.waitForTimeout(200); };
const exigir = async (p, seletor, estado) => { if (!(await p.locator(seletor).count())) throw new Error(`${estado}: o estado não abriu (${seletor})`); };
const marcarPix = async (p) => { await p.locator('input[name="payment-method"][value="pix"]').check({ force: true }); await p.waitForTimeout(300); };
const confirmar = async (p) => { await marcarPix(p); await p.getByRole('button', { name: /Confirmar pedido/ }).click(); };
const comAviso = async (p, texto, estado) => { await p.locator('.toast', { hasText: texto }).waitFor({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); await exigir(p, `.toast:has-text("${texto}")`, estado); };
const ADMIN_SESSAO = { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } };
const abrirModal = async (p, nome) => { await p.getByRole('button', { name: `Adicionar ${nome}`, exact: true }).click(); await p.waitForTimeout(600); };
const SCENARIOS = {
  loja: [
    { name: 'home', hash: '#/' },
    // SPEC-material §13.3: a Home com a folha de ingredientes aberta e com o cardápio esvaziado no
    // painel (a store de produtos vazia, salva no navegador como o painel salva, e a página recarregada)
    { name: 'home-folha', hash: '#/', act: async (p) => { await p.getByRole('button', { name: 'Ingredientes de Smash Burger', exact: true }).click(); await p.waitForTimeout(600); } },
    {
      name: 'home-vazio', hash: '#/', full: true, act: async (p) => {
        await p.evaluate(() => { const s = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('products'); s.menuItems = { foods: [], drinks: [], desserts: [] }; s.loadedCategories = ['foods', 'drinks', 'desserts']; });
        await p.waitForTimeout(300);
        await p.reload();
        await p.waitForLoadState('networkidle').catch(() => {});
        await p.waitForTimeout(300);
        // Sem esta conferência, uma mudança na persistência do catálogo faria o axe medir a Home cheia
        const vazio = await p.evaluate(() => ({ produtos: document.querySelectorAll('[data-secao] article, [data-secao] .m3-item').length, avisos: [...document.querySelectorAll('[data-secao]')].filter((s) => s.textContent.includes('Nada nesta categoria por enquanto')).length }));
        if (vazio.produtos > 0 || vazio.avisos !== 2) throw new Error(`home-vazio: o cardápio não ficou vazio depois de recarregar (${JSON.stringify(vazio)})`);
      },
    },
    { name: 'menu', hash: '#/menu' },
    { name: 'menu-bebidas', hash: '#/menu', full: true, act: async (p) => { await marcar(p, 'Bebidas'); await exigir(p, '.category-tabs input[value="drinks"]:checked', 'menu-bebidas'); } },
    {
      name: 'menu-vazio', hash: '#/menu', full: true, act: async (p) => {
        // Sobremesas esvaziadas na store (salva no navegador, como o painel salva) e a página recarregada
        await p.evaluate(() => { const s = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('products'); s.menuItems = { foods: [...s.foods], drinks: [...s.drinks], desserts: [] }; s.loadedCategories = ['foods', 'drinks', 'desserts']; });
        await p.waitForTimeout(300);
        await p.reload();
        await p.waitForLoadState('networkidle').catch(() => {});
        await p.waitForTimeout(300);
        await marcar(p, 'Sobremesas');
        await exigir(p, '.menu-page [role="status"] .empty-state', 'menu-vazio');
      },
    },
    { name: 'menu-folha', hash: '#/menu', act: async (p) => { await p.getByRole('button', { name: 'Ingredientes de Cheese Bacon', exact: true }).click(); await p.waitForTimeout(600); await exigir(p, '#m3-ingredientes-1:visible', 'menu-folha'); } },
    { name: 'modal-burger', hash: '#/menu', act: async (p) => { await abrirModal(p, 'Cheese Bacon'); await exigir(p, 'dialog[open] .burger-stack', 'modal-burger'); } },
    { name: 'modal-bebida', hash: '#/menu', act: async (p) => { await marcar(p, 'Bebidas'); await abrirModal(p, 'Copo de Refrigerante'); await exigir(p, 'dialog[open] #quantidade-titulo', 'modal-bebida'); } },
    {
      name: 'modal-sobremesa', hash: '#/menu', act: async (p) => {
        await marcar(p, 'Sobremesas');
        await abrirModal(p, 'Sorvete de Pote');
        await exigir(p, 'dialog[open] .additionals-list', 'modal-sobremesa');
        if (await p.locator('dialog[open] .burger-stack').count()) throw new Error('modal-sobremesa: o montador apareceu na sobremesa');
      },
    },
    { name: 'modal-ingrediente-removido', hash: '#/menu', act: async (p) => { await abrirModal(p, 'Cheese Bacon'); await p.locator('dialog[open] .ingredients-list__label', { hasText: 'Tomate' }).click(); await p.waitForTimeout(300); await exigir(p, 'dialog[open] .ingredients-list__label.is-removed', 'modal-ingrediente-removido'); } },
    { name: 'modal-adicional', hash: '#/menu', act: async (p) => { await abrirModal(p, 'Cheese Bacon'); await p.getByRole('button', { name: 'Aumentar Bacon' }).click(); await p.waitForTimeout(400); const bacon = await p.locator('dialog[open] .additionals-list .stepper__value').first().textContent(); if (bacon.trim() !== '1') throw new Error(`modal-adicional: o Bacon ficou em "${bacon.trim()}"`); } },
    // Carrinho, pagamento e confirmação (desenho do Carrinho, §9): cada estado confere o seletor dele
    { name: 'cart-vazio', hash: '#/cart', full: true, act: async (p) => { await exigir(p, '.cart-page .empty-state', 'cart-vazio'); } },
    { name: 'cart-itens', hash: '#/cart', storage: CART, full: true, act: async (p) => { await exigir(p, '.cart-page__resumo a:has-text("Finalizar pedido")', 'cart-itens'); } },
    { name: 'cart-desfazer', hash: '#/cart', storage: CART, act: async (p) => { await p.getByRole('button', { name: 'Remover Cheese Bacon' }).click(); await p.waitForTimeout(300); await exigir(p, '.toast button:has-text("Desfazer")', 'cart-desfazer'); } },
    { name: 'payment', hash: '#/payment', storage: CART, full: true, act: async (p) => { await exigir(p, '.payment-page__aviso', 'payment'); await exigir(p, '.payment-page address', 'payment'); } },
    { name: 'payment-sem-forma', hash: '#/payment', storage: CART, act: async (p) => { await exigir(p, '.order-summary__cta .btn[aria-disabled="true"]', 'payment-sem-forma'); } },
    { name: 'cart-seletor-minimo', hash: '#/cart', storage: CART, act: async (p) => { await exigir(p, '.stepper button[aria-disabled="true"]', 'cart-seletor-minimo'); } },
    {
      name: 'cart-tres-avisos', hash: '#/cart', storage: CART3, act: async (p) => {
        for (const nome of ['Cheese Bacon', 'Coca Cola Lata', 'Sorvete de Pote']) {
          await p.getByRole('button', { name: `Remover ${nome}` }).click();
          await p.waitForTimeout(250);
        }
        // O último aviso termina a entrada em escala: no meio dela, os botões de 44 px medem 43,9
        await p.waitForTimeout(500);
        await exigir(p, '.toast-region .toast + .toast + .toast', 'cart-tres-avisos');
      },
    },
    {
      name: 'modal-bebida-maximo', hash: '#/menu', act: async (p) => {
        await marcar(p, 'Bebidas');
        await abrirModal(p, 'Copo de Refrigerante');
        for (let i = 0; i < 9; i++) await p.locator('dialog[open]').getByRole('button', { name: 'Aumentar Copo de Refrigerante' }).click();
        await p.waitForTimeout(200);
        await exigir(p, 'dialog[open] .stepper button[aria-disabled="true"]', 'modal-bebida-maximo');
      },
    },
    { name: 'payment-marcada', hash: '#/payment', storage: CART, act: async (p) => { await marcarPix(p); await exigir(p, '.payment-option.is-checked', 'payment-marcada'); } },
    // Recarregado depois de um envio sem resposta: a forma e o nome voltam preenchidos
    {
      name: 'payment-pendente', hash: '#/payment', full: true,
      storage: { ...CART, 'smash-burger:orders': { lastOrderId: null, pending: { requestId: 'a'.repeat(32), paymentMethod: 'cash', customerName: 'Ana', signature: 'x' } } },
      act: async (p) => { await exigir(p, '.payment-option.is-checked:has-text("Dinheiro")', 'payment-pendente'); if ((await p.locator('#customerName').inputValue()) !== 'Ana') throw new Error('payment-pendente: o nome não voltou'); },
    },
    { name: 'payment-enviando', hash: '#/payment', storage: CART, act: async (p, servidor) => { servidor.atraso = 60000; await confirmar(p); await p.waitForTimeout(300); await exigir(p, '.order-summary__cta .btn.is-loading', 'payment-enviando'); } },
    { name: 'payment-total-novo', hash: '#/payment', storage: CART, act: async (p, servidor) => { servidor.resposta = { result: 'total_changed', items: pedido(1, [{ ...LANCHE, quantity: 2 }]).items, total: 58.98 }; await confirmar(p); await comAviso(p, 'O total mudou para', 'payment-total-novo'); } },
    { name: 'payment-sem-resposta', hash: '#/payment', storage: CART, act: async (p, servidor) => { servidor.fora = true; await confirmar(p); await comAviso(p, 'Seu carrinho está guardado.', 'payment-sem-resposta'); await exigir(p, '.toast button:has-text("Tentar de novo")', 'payment-sem-resposta'); } },
    { name: 'home-pedido-recebido', hash: '#/payment', storage: { ...CART, ...visitante() }, act: async (p, servidor) => { servidor.atraso = 1500; await confirmar(p); await p.locator('.m3-ferramentas a', { hasText: 'Início' }).click(); await p.locator('[data-secao]').first().waitFor(); await comAviso(p, 'Seu pedido foi recebido.', 'home-pedido-recebido'); } },
    { name: 'payment-recebido', hash: '#/payment', storage: CART, act: async (p) => { await p.route('**/ConfirmationView-*.js', (r) => r.abort()); await confirmar(p); await comAviso(p, 'Seu pedido foi recebido', 'payment-recebido'); await exigir(p, '.order-summary__cta button:has-text("Ver pedido")', 'payment-recebido'); } },
    { name: 'cart-fora-do-cardapio', hash: '#/payment', storage: CART, act: async (p, servidor) => { servidor.resposta = { result: 'unavailable', names: ['Cheese Bacon'] }; await confirmar(p); await comAviso(p, 'saiu do cardápio', 'cart-fora-do-cardapio'); await exigir(p, '.cart-page .cart-item', 'cart-fora-do-cardapio'); } },
    { name: 'confirmation', hash: '#/confirmation', storage: PEDIU, servidor: TRES, full: true, act: async (p) => { await exigir(p, '.confirmation-page__status h1', 'confirmation'); } },
    { name: 'confirmation-buscando', hash: '#/confirmation', storage: PEDIU, servidor: () => ({ atraso: 60000 }), preso: true, act: async (p) => { await exigir(p, '.confirmation-page__buscando', 'confirmation-buscando'); } },
    { name: 'confirmation-sumiu', hash: '#/confirmation', storage: PEDIU, full: true, act: async (p) => { await exigir(p, '.confirmation-page .empty-state:has-text("Não encontramos")', 'confirmation-sumiu'); } },
    { name: 'confirmation-sem-resposta', hash: '#/confirmation', storage: PEDIU, servidor: () => ({ fora: true }), full: true, act: async (p) => { await p.locator('.confirmation-page .empty-state').waitFor({ timeout: 12000 }).catch(() => {}); await exigir(p, '.confirmation-page .empty-state:has-text("Não conseguimos") button:has-text("Tentar de novo")', 'confirmation-sem-resposta'); } },
    { name: 'orders', hash: '#/orders', storage: PEDIU, servidor: TRES, full: true, act: async (p) => { await exigir(p, '.order-card .m3-status--sucesso', 'orders'); } },
    { name: 'orders-itens', hash: '#/orders', storage: PEDIU, servidor: TRES, act: async (p) => { await p.getByText('Ver itens').first().click(); await p.waitForTimeout(300); await exigir(p, '.order-card__details[open]', 'orders-itens'); } },
    { name: 'orders-vazio', hash: '#/orders', full: true, act: async (p) => { await exigir(p, '.orders-page .empty-state:has-text("Nenhum pedido")', 'orders-vazio'); } },
    { name: 'orders-carregando', hash: '#/orders', storage: PEDIU, servidor: () => ({ atraso: 60000 }), preso: true, act: async (p) => { await exigir(p, '.orders-page__carregando', 'orders-carregando'); } },
    { name: 'orders-atualizando', hash: '#/orders', storage: PEDIU, servidor: TRES, act: async (p, servidor) => { servidor.atraso = 60000; await p.getByRole('button', { name: 'Atualizar' }).click(); await p.waitForTimeout(300); await exigir(p, '.orders-page__header .btn.is-loading', 'orders-atualizando'); } },
    { name: 'orders-sem-resposta', hash: '#/orders', storage: PEDIU, servidor: () => ({ fora: true }), full: true, act: async (p) => { await p.locator('.orders-page .empty-state').waitFor({ timeout: 12000 }).catch(() => {}); await exigir(p, '.orders-page .empty-state:has-text("Não conseguimos") button:has-text("Tentar de novo")', 'orders-sem-resposta'); } },
    // A lista que já estava na tela continua debaixo do aviso, com a nova tentativa em andamento
    { name: 'orders-tentando', hash: '#/orders', storage: PEDIU, servidor: TRES, act: async (p, servidor) => { servidor.fora = true; await p.getByRole('button', { name: 'Atualizar' }).click(); await p.locator('.orders-page .empty-state').waitFor({ timeout: 12000 }).catch(() => {}); servidor.fora = false; servidor.atraso = 60000; await p.getByRole('button', { name: 'Tentar de novo' }).click(); await p.waitForTimeout(300); await exigir(p, '.empty-state .btn.is-loading', 'orders-tentando'); await exigir(p, '.order-card', 'orders-tentando'); } },
    // A observação do modal Personalizar, com texto (o FormGroup novo no diálogo)
    { name: 'modal-observacao', hash: '#/menu', act: async (p) => { await abrirModal(p, 'Cheese Bacon'); await p.fill('dialog[open] #observacao', 'Bem passado, sem sal'); await exigir(p, 'dialog[open] #observacao', 'modal-observacao'); } },
    { name: '404', hash: '#/rota-inexistente' },
  ],
  // Painel (desenho do admin, §9): cada estado confere o seletor estável dele antes do axe
  admin: [
    { name: 'admin-login', hash: '#/admin/login', act: async (p) => { await exigir(p, '.admin-login .auth-panel', 'admin-login'); } },
    {
      name: 'admin-login-erro', hash: '#/admin/login', storage: { admin: ADMIN }, act: async (p) => {
        await p.fill('#email', ADMIN.email);
        await p.fill('#password', 'errada1');
        await p.getByRole('button', { name: 'Entrar', exact: true }).click();
        await p.locator('.admin-login .auth-form__anuncio .auth-alert').waitFor({ timeout: 3000 }).catch(() => {});
        await exigir(p, '.admin-login .auth-form__anuncio .auth-alert', 'admin-login-erro');
      },
    },
    { name: 'admin', hash: '#/admin', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await exigir(p, '.dashboard__kpis .admin-card--kpi', 'admin'); } },
    { name: 'admin-produtos', hash: '#/admin/products', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await exigir(p, '.products-list .m3-cartao-produto', 'admin-produtos'); } },
    { name: 'admin-produtos-busca-vazia', hash: '#/admin/products?q=zzz', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await exigir(p, '.product-management .empty-state', 'admin-produtos-busca-vazia'); } },
    { name: 'admin-modal', hash: '#/admin/products', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await p.getByRole('button', { name: 'Novo produto' }).click(); await p.waitForTimeout(500); await exigir(p, 'dialog[open] #produto-titulo', 'admin-modal'); } },
    {
      name: 'admin-modal-erro', hash: '#/admin/products', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => {
        await p.getByRole('button', { name: 'Novo produto' }).click();
        await p.waitForTimeout(500);
        await p.locator('dialog[open]').getByRole('button', { name: 'Salvar', exact: true }).click();
        await p.waitForTimeout(300);
        await exigir(p, '#name[aria-invalid="true"]', 'admin-modal-erro');
        await exigir(p, '#image-erro', 'admin-modal-erro');
      },
    },
    { name: 'admin-excluir', hash: '#/admin/products', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await p.getByRole('button', { name: 'Excluir', exact: true }).first().click(); await p.waitForTimeout(500); await exigir(p, 'dialog[open][role="alertdialog"] #excluir-produto-titulo', 'admin-excluir'); } },
    { name: 'admin-pedidos', hash: '#/admin/orders', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, full: true, act: async (p) => { await exigir(p, '.orders-list .m3-status', 'admin-pedidos'); } },
    { name: 'admin-pedidos-filtro', hash: '#/admin/orders?status=pending', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { if ((await p.locator('#statusFilter').inputValue()) !== 'pending') throw new Error('admin-pedidos-filtro: o filtro não ficou em pending'); } },
    { name: 'admin-detalhes', hash: '#/admin/orders', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await p.getByRole('button', { name: 'Detalhes', exact: true }).first().click(); await p.waitForTimeout(500); await exigir(p, 'dialog[open] #pedido-detalhes-titulo', 'admin-detalhes'); } },
    { name: 'admin-relatorios', hash: '#/admin/reports', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await exigir(p, '.top-products', 'admin-relatorios'); } },
    { name: 'admin-perfil', hash: '#/admin/profile', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await exigir(p, '.admin-profile__info', 'admin-perfil'); } },
    { name: 'admin-configuracoes', hash: '#/admin/settings', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await p.getByRole('button', { name: 'Restaurar cardápio original' }).click(); await p.waitForTimeout(500); await exigir(p, 'dialog[open][role="alertdialog"] #restaurar-titulo', 'admin-configuracoes'); } },
    { name: 'admin-aviso', hash: '#/admin/orders', storage: ADMIN_SESSAO, act: async (p) => { await p.getByRole('button', { name: 'Atualizar status' }).first().click(); await p.locator('.toast-region .toast', { hasText: 'Pedido #1' }).waitFor({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); await exigir(p, '.toast-region .toast:has-text("Pedido #1")', 'admin-aviso'); } },
    { name: 'admin-pedidos-vazio', hash: '#/admin/orders?status=completed', storage: ADMIN_SESSAO, act: async (p) => { await exigir(p, '.order-management [role="status"] .empty-state', 'admin-pedidos-vazio'); } },
    { name: 'admin-pedidos-busca-vazia', hash: '#/admin/orders?q=zzz', storage: ADMIN_SESSAO, act: async (p) => { await exigir(p, '.order-management .empty-state', 'admin-pedidos-busca-vazia'); } },
    { name: 'admin-grafico', hash: '#/admin', storage: ADMIN_SESSAO, act: async (p) => { await exigir(p, '.empty-state', 'admin-grafico'); } },
    {
      name: 'admin-status-desabilitado', hash: '#/admin/orders', storage: ADMIN_SESSAO, act: async (p) => {
        for (let i = 0; i < 3; i++) { await p.getByRole('button', { name: 'Atualizar status' }).first().click(); await p.waitForTimeout(150); }
        await p.waitForTimeout(500);
        await exigir(p, '.orders-list button:disabled', 'admin-status-desabilitado');
      },
    },
    {
      name: 'admin-gaveta', hash: '#/admin/orders', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => {
        // Só abaixo de lg: em 1440 a coluna é fixa, e o estado mede a moldura de novo
        if ((p.viewportSize()?.width ?? 1440) >= 1024) return;
        await p.getByRole('button', { name: 'Alternar menu' }).click();
        await p.waitForTimeout(400);
        await exigir(p, '#admin-sidebar[role="dialog"]:visible', 'admin-gaveta');
        await exigir(p, 'main[inert]', 'admin-gaveta');
      },
    },
    { name: 'admin-menu-perfil', hash: '#/admin/orders', storage: { 'smash-burger:admin-session': { admin: ADMIN, isAuthenticated: true } }, act: async (p) => { await p.locator('.navbar-profile__avatar').click(); await p.waitForTimeout(400); await exigir(p, '#menu-perfil-admin:visible', 'admin-menu-perfil'); } },
  ],
};
const list = (GROUP === 'todos' ? [...SCENARIOS.loja, ...SCENARIOS.admin] : SCENARIOS[GROUP]).filter((_, i) => i % PARTES === PARTE - 1);

// SPEC-material §2.3: o texto da loja e do painel é a Roboto Variable
const FONTE_BODY = '"Roboto Variable"';
// SPEC-material §13.3, item 5: o h1 em Medium (peso 500); a caixa alta não é conferida aqui
const PESO_H1 = '500';

const browser = await chromium.launch();
let total = 0;
let cspTotal = 0;
let fonteTotal = 0;
let pesoTotal = 0;
for (const w of VPS) {
  for (const sc of list) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, reducedMotion: REDUCE ? 'reduce' : 'no-preference' });
    const { fora = false, ...opcoes } = sc.servidor?.() ?? {};
    const servidor = await simularSupabase(ctx, opcoes);
    servidor.fora = fora;
    const storage = Object.fromEntries(Object.entries(sc.storage || {}).map(([k, v]) => [k, JSON.stringify(v)]));
    await ctx.addInitScript((s) => { if (sessionStorage.getItem('__s')) return; localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('__s', '1'); }, storage);
    const page = await ctx.newPage();
    // Violações da Content-Security-Policy do index.html: o Chromium as escreve no console
    const csp = [];
    page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) csp.push(m.text()); });
    await page.goto(BASE + sc.hash);
    // Com a resposta do servidor presa, a rede nunca fica parada
    if (sc.preso) await page.waitForTimeout(700);
    else await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(300);
    if (sc.act) await sc.act(page, servidor);
    if (OUT) {
      const tag = `${sc.name}-${w}${REDUCE ? '-reduce' : ''}`;
      await page.screenshot({ path: `${OUT}/${tag}-viewport.png` });
      if (!sc.act || sc.full) {
        // Página inteira: rola até o fim e volta, para carregar o lazy
        await page.evaluate(async () => { window.scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 400)); window.scrollTo(0, 0); document.activeElement?.blur?.(); });
        await page.waitForLoadState('networkidle').catch(() => {});
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
      }
    }
    // Por evaluate, e não por <script> inline, que a CSP bloqueia
    await page.evaluate(AXE);
    const res = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
      const vw = innerWidth;
      // Alvos de toque (§1.1 critério 3)
      const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('[aria-hidden="true"], [inert]') && !el.closest('.visually-hidden'); };
      const small = [];
      for (const el of document.querySelectorAll('a[href], button, [tabindex]:not([tabindex="-1"]), input[type="checkbox"], input[type="radio"]')) {
        if (!visible(el) && !(el.matches('input') && el.closest('label'))) continue;
        let box = el.getBoundingClientRect();
        const label = el.closest('label');
        if (el.matches('input[type="radio"], input[type="checkbox"]')) {
          const lr = label?.getBoundingClientRect();
          const ok = el.classList.contains('visually-hidden') ? (lr && lr.height >= 44) : (box.width >= 24 && box.height >= 24 && lr && lr.height >= 44);
          if (!ok) small.push(`${el.tagName}[${el.type}] ${Math.round(box.width)}x${Math.round(box.height)} label=${lr ? Math.round(lr.height) : '-'}`);
          continue;
        }
        const extra = el.classList.contains('btn--sm') ? 4 : 0; // ::after estende o sm a 44
        const inline = el.matches('.link-inline, .prose a') && box.height >= 24;
        const assinatura = el.matches('.ldk-encaixe__l') && box.height >= 24; // §1.1: faixa fixa de 40 px
        if (inline || assinatura) continue;
        if (box.width < 44 || box.height + extra < 44) small.push(`${el.tagName}.${[...el.classList].slice(0, 2).join('.')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
      const h1 = [...document.querySelectorAll('h1')].map((h) => h.textContent.trim());
      const pesoH1 = [...document.querySelectorAll('h1')].map((h) => getComputedStyle(h).fontWeight);
      return {
        violations: r.violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`),
        overflow: document.documentElement.scrollWidth !== vw ? document.documentElement.scrollWidth : 0,
        small: [...new Set(small)].slice(0, 8),
        h1,
        font: getComputedStyle(document.body).fontFamily.split(',')[0],
        pesoH1: [...new Set(pesoH1)],
        title: document.title,
      };
    });
    total += res.violations.length;
    cspTotal += csp.length;
    const fonteErrada = res.font !== FONTE_BODY;
    if (fonteErrada) fonteTotal += 1;
    const pesoErrado = res.pesoH1.some((p) => p !== PESO_H1);
    if (pesoErrado) pesoTotal += 1;
    const flag = res.violations.length || res.overflow || res.small.length || csp.length || fonteErrada || pesoErrado ? '✗' : '✓';
    console.log(`${flag} ${w} ${sc.name.padEnd(15)} axe=${res.violations.length} csp=${csp.length} overflow=${res.overflow} h1=${JSON.stringify(res.h1)} font=${res.font} h1W=${res.pesoH1} title="${res.title}"`);
    res.violations.forEach((v) => console.log('    axe:', v));
    res.small.forEach((v) => console.log('    alvo:', v));
    csp.forEach((v) => console.log('    csp:', v));
    if (fonteErrada) console.log(`    fonte: o body usa ${res.font}, e não ${FONTE_BODY}`);
    if (pesoErrado) console.log(`    peso: o h1 usa ${res.pesoH1}, e não ${PESO_H1}`);
    await ctx.close();
  }
}
console.log('TOTAL violações axe:', total);
console.log('TOTAL violações CSP:', cspTotal);
console.log('TOTAL telas com o body fora da Roboto:', fonteTotal);
console.log('TOTAL telas com o h1 fora do peso 500:', pesoTotal);
await browser.close();
