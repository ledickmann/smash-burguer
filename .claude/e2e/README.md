# Verificação no navegador (Playwright + axe)

Estes scripts fazem a verificação ponta a ponta do visual (SPEC-material §13; nasceram com a repaginação "Brasa"). Eles rodam contra o preview em `http://localhost:4173/smash-burguer/` e ficam fora das dependências do projeto.

## Preparar (uma vez por container)

O Chromium já vem em `/opt/pw-browsers`, com o Playwright da mesma versão instalado no Node global; não rode `playwright install` nem instale outra versão, que não acha esse navegador. Os scripts são módulos ES, que não leem o `NODE_PATH`: por isso o link.

```bash
export COREPACK_NPM_REGISTRY=https://registry.npmjs.org
cd /home/user/smash-burguer && corepack yarn@3.8.7 build
nohup corepack yarn@3.8.7 preview --port 4173 --strictPort > /tmp/preview.log 2>&1 &

E2E=/tmp/e2e   # ou uma pasta no scratchpad da sessão
export REPO=/home/user/smash-burguer   # o tokens-contrast.mjs lê o repositório daqui
mkdir -p $E2E/shots/final $E2E/shots/lacunas $E2E/video
cp /home/user/smash-burguer/.claude/e2e/*.mjs $E2E/ && cd $E2E
npm init -y >/dev/null && npm i axe-core@4.10.3
ln -s "$(npm root -g)/playwright" node_modules/playwright
```

Para rodar mais rápido, ponha de 4 a 6 scripts em paralelo: cada um abre contextos próprios no mesmo preview. Os dois mais longos se dividem em processos: `SCAN_PARTE=1/3`, `2/3` e `3/3` no `axe-scan.mjs`, e `KB_PARTE=1/4` a `4/4` no `keyboard.mjs`. A soma das partes é o roteiro inteiro.

## Preparar numa máquina Windows (sem Corepack)

O Node 26 não traz o Corepack, e o Yarn não fica no PATH. O Vite roda direto do `node_modules`, e o Playwright usa o Chromium que já estiver em `%LOCALAPPDATA%\ms-playwright` (a versão 1.65.0 usa o `chromium-1254`).

```bash
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js preview --port 4173 --strictPort   # em segundo plano

E2E=<pasta no scratchpad da sessão>
export REPO="$PWD"   # a raiz do repositório, para o tokens-contrast.mjs
mkdir -p $E2E/shots/final $E2E/shots/lacunas $E2E/shots/fase6 $E2E/video
cp .claude/e2e/*.mjs $E2E/ && cd $E2E
npm init -y >/dev/null && npm i --ignore-scripts playwright@1.65.0 axe-core@4.10.3
```

- **Vitest no Node 26:** o `vitest.config.js` já passa `--no-experimental-webstorage` aos workers (`execArgv`), então os testes com `localStorage` não precisam mais do `NODE_OPTIONS`.
- **Porta 5173 ocupada** (servidor de desenvolvimento de outra sessão): para conferir algo no `yarn dev`, suba o Vite com `--port <outra> --strictPort`.

## Dados que os scripts semeiam

- **Loja:** `smash-burger:cart:v1`, `smash-burger:visitor` (quem já pediu) e `smash-burger:orders` (`{ lastOrderId, pending }`).
- **Servidor:** o `supabase-simulado.mjs` responde no lugar do Supabase, por `page.route`. `simularSupabase(contexto, { pedidos, atraso })` devolve um objeto que muda no meio do roteiro: `resposta` (o próximo retorno do `place_order`), `atraso`, `fora` (sem rede), `semRenovacao` (só a renovação da sessão falha), `vencida` (só a sessão renovada é aceita), `apagado` (a limpeza levou o visitante), `pedidos` e `chamadas`. Só o `cena.mjs` usa o servidor real.
- **Painel:** a sessão fica em `smash-burger:admin-session` (`{ admin, isAuthenticated }`); o cadastro do admin, para o login pela tela, fica em `admin`.

## Scripts

| Script | O que verifica |
|---|---|
| `axe-scan.mjs <loja\|admin\|todos> [1440,390] [reduce]` | axe WCAG 2.2 AA, rolagem horizontal, alvos de toque, fontes (reprova o `body` fora da Roboto Variable e o `h1` fora do peso 500), título e violações da CSP em 41 telas e estados da loja (a Home também com a folha de ingredientes aberta e com o cardápio vazio; o Cardápio em Bebidas, com a categoria vazia e com a folha aberta; o modal de hambúrguer, de bebida e de sobremesa, com um ingrediente desmarcado e com um adicional somado; o carrinho com itens, vazio, com o aviso "Desfazer" e com o de item fora do cardápio; o pagamento sem forma, com a forma marcada, enviando, com o total novo, sem resposta, com o pedido recebido sem a confirmação abrir e recarregado com o envio pendente; a confirmação, também buscando, sem o pedido e sem resposta; "Meus pedidos" com a lista, os itens abertos, vazio, carregando, atualizando, sem resposta e tentando de novo; a Home com "Seu pedido foi recebido."; o seletor no mínimo e no máximo; três avisos no carrinho; e a observação do modal; cada estado conferido antes do axe). As categorias são rádios escondidos sob o rótulo: os scripts as marcam com `getByRole('radio', { name }).check({ force: true })`. Com `SCAN_OUT=pasta`, salva screenshots. No grupo `admin` (desenho do admin, §9), 21 estados, cada um conferido antes do axe: o login, o login com a senha errada, o Painel, Produtos, Produtos com a busca sem resultado, o `ModalProducts` novo e com os erros, a exclusão, Pedidos, Pedidos com o filtro, os Detalhes, Relatórios, Meu perfil, Configurações com o diálogo, a gaveta aberta (em 390), o menu do perfil e, desde a etapa 10, o aviso, Pedidos sem resultado (filtro e busca), o gráfico do Painel e o "Atualizar status" desabilitado. O carregando é conferido pela classe `is-loading` (o `aria-busy` saiu na etapa 10). |
| `flow.mjs` | Fluxo de pedido completo, sem conta, pela pílula da toolbar e pelo FAB do carrinho, até "Meus pedidos", guards e restauração de rolagem (§13.4). O Cheese Bacon entra primeiro pelo Cardápio, com o foco de volta à frente do split do card de origem e o anúncio, e o carrinho volta a zero. O lanche e a bebida entram pela Home: folha de ingredientes pelo split e retorno "Adicionado" (SPEC-material §13.4). Na confirmação, o número e a forma do pedido na `dl` da faixa, sem "·"; no carrinho, o "Desfazer" devolve o foco ao "Remover" do item. O carregando é conferido pela classe `is-loading` e o CTA do pagamento por `aria-disabled` (etapa 10). No pagamento, duas confirmações seguidas depois de `total_changed` e dois cliques com um envio só; depois, a confirmação recarregada, "Atualizar" com o andamento novo, os três endereços antigos de conta, a lista vazia de quem nunca pediu, a confirmação que não abre (o arquivo dela com 404) e a resposta que chega com o pagamento reaberto. No fim, o servidor fora, lento e de volta: "Tentar de novo" nas três telas, a resposta perdida, a saída durante o envio, o visitante apagado e o relógio do aparelho atrasado e adiantado. A linha do pedido não tem "·". |
| `cena.mjs` | Os passos 1, 4 e 5 (servidor bloqueado e de volta) da cena do plano (`docs/evolucao/PLAN.md`, seção 6), no **servidor real**, em 390 e 1440. Cada execução cria dois visitantes e quatro pedidos, e a rede tem limite de cerca de 30 visitantes novos por hora. `CENA_OUT=pasta` salva as capturas. |
| `keyboard.mjs` | Teclado: skip link, ordem do Tab no topo, anel de foco de 3 px (o link da assinatura tem o próprio, de 2 px), a cor do anel no hero (on-primary dentro do disco, secondary no celular), foco preso no modal, Enter, Espaço e Esc no split da Home, o grupo de categorias do Cardápio (uma parada no Tab, setas que marcam e trocam a grade, volta do último ao primeiro), setas no pagamento e menus do painel (§13.5). No Cardápio, em 1440, 390 e 360 px, o foco que volta pela grade com Shift+Tab não fica sob o grupo grudado nem sob o cabeçalho; em 360 px, o grupo cabe numa linha. Em 390 px, em todas as rotas da loja, o foco (com o anel, e o card no lugar do rádio escondido) não fica coberto pela toolbar flutuante nem encosta nela (SPEC-material §13.3, item 6). A altura dessas telas vem de `KB_ALTURA` (padrão 844). No carrinho e no pagamento (desenho do Carrinho, §9), em 390 px com a mesma altura: as setas do pagamento até o Dinheiro e de volta ao primeiro, sem a opção focada cruzar a toolbar; o Shift+Tab sem forma marcada (o script descobre qual rádio o navegador escolhe e põe essa opção em parte sob a toolbar antes); o carrinho com três itens e o pagamento preenchido; e o "Remover" vizinho depois de uma remoção, fora do aviso e da toolbar, perto do pé em 390, 1024 e 1440 (o aviso fica no pé em todas as larguras desde a etapa 10); pelo mouse, o foco vai ao vizinho sem rolar a página. No pagamento: a ordem do Tab e, com o aviso de um envio que falhou, o "Confirmar pedido" focado pelo Tab fora do aviso (com mutação: o `scrollIntoView` desligado reprova). Em "Meus pedidos": o foco e o anúncio do "Atualizar", e o anel interno do "Ver itens". "Tentar de novo" pelo teclado no pagamento, na confirmação e em "Meus pedidos". Rode com `KB_ALTURA=844`, `830` e `800`. No painel (desenho do admin, §4.5, §4.6 e §9): em 1440 e 390, nas seis rotas, o Tab e o Shift+Tab sem foco inteiro sob o cabeçalho grudado; em 390, a gaveta aberta pelo teclado com o foco em "Painel", o Shift+Tab ao "Fechar", o Tab a partir do "Sair" sem cair no cabeçalho nem no `main` (`inert`) e o Esc de volta ao "Alternar menu"; o "Atualizar status" do último card, chegado pelo Tab perto do pé, fora do aviso depois do Enter (mutação: sem o `scrollIntoView`, o aviso o cobre), e pelo mouse sem pulo; o "Novo produto" depois de criar, em 1024 × 768 e 1440 × 900, e o "Editar" perto do pé em 390, fora do aviso. Nos componentes base (desenho da etapa 10, §9): em 1440 e 390, "Excluir produto?" como `alertdialog`, com o foco inicial no "Cancelar", a ordem "Cancelar" → ação → "Fechar" → "Cancelar", 12 Tabs e 12 Shift+Tabs sem sair do diálogo e o Esc de volta ao botão de origem; nos "Detalhes", o foco no título, o Shift+Tab a partir dele no último focável e Tabs alternados sem sair; o seletor no limite com o foco no mesmo botão (`aria-disabled`) e o Enter sem efeito; o "Fechar aviso" pelo teclado com o foco fora do `body`; o "Desfazer" ainda na tela depois de 6 s, e o primeiro saindo cerca de 10 s depois de uma segunda remoção; três avisos em 390 e 900 sem cobrir o "Remover" focado; e o CTA grudado do pagamento, com o aviso da conferência na tela (o preço muda pela store depois de abrir a página), sem cruzar o aviso em 1024 × 768 e 1440 × 900. |
| `micro-final.mjs` | Na Home: prensa, troca de forma, chevron, folha e retorno "Adicionado" (SPEC-material §13.6). No Cardápio: o card sem tilt, o check do checkbox dos ingredientes (escala só com movimento), o montador do burger, o retorno "Adicionado" no card de origem e o badge do FAB. Com movimento normal e reduzido. |
| `check-admin.mjs` | Login admin (o banner na região `role="alert"`), um só item atual por rota e nenhum em Meu perfil e Configurações, a coluna e a gaveta modal (§13.8; desenho do admin, §9): em 390, a volta do foco ao "Alternar menu" no Esc, no "Fechar" e no clique no fundo, só no Chromium (o jsdom não implementa o `inert`; a mutação com o `focus()` antes do `nextTick` reprova os três), e o foco no `main` na troca de rota, também só de query; menu de perfil e telas. |
| `lacunas.mjs` | Correções da revisão contra o SPEC: movimento reduzido, modal (as durações lidas do `:root`: sheet em `--dur-slow`, fundo em `--dur-base`, os dois em `--dur-fast` com movimento reduzido), spinner, rotas sem conta e admin. |
| `perf.mjs` | Peso da Home em 390 px (até 1,5 MB, com a Roboto), a foto do hero como LCP, imagens WebP e com `width` e `height` (§13.7). A Home, o Cardápio e o Carrinho sem a biblioteca do Supabase; "Meus pedidos" de quem já pediu é o controle. |
| `tokens-contrast.mjs` | Contraste dos pares de `src/utils/contraste.js` sobre `src/assets/styles/base/_tokens.scss` (não precisa do navegador). A linha informativa mede o rótulo do botão desabilitado composto (`--m3-desabilitado-conteudo` sobre `--m3-desabilitado-container` sobre a `surface`). A raiz do repositório vem de `REPO=<pasta>`; sem ela, o script usa a pasta atual. |
| `video-tour.mjs <celular\|desktop>` | Grava um passeio pelo site em MP4, para mostrar ao usuário (usa `ffmpeg`). A navegação é pela pílula da barra e o carrinho, pelo FAB; as categorias do Cardápio são tocadas pelo rótulo do rádio, e o card é o `.m3-cartao`. |

Todos imprimem `✓`/`✗` por checagem e terminam com `OK` ou `FALHAS: n`.

Ao terminar, mande o MP4 para o usuário com `SendUserFile`.
