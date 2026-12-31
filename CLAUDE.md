# Smash Burger — guia para o Claude

Converse com o usuário em português. Commits também em português, no formato `tipo(escopo): descrição`.

## Projeto

- Vue 3.5, Vite 6, Pinia 3 com `pinia-plugin-persistedstate`, vue-router 4 com hash history e base `/smash-burguer/`, SCSS (Sass) e Vitest 4.
- Publicado no GitHub Pages em `https://ledickmann.github.io/smash-burguer/`, o endereço que o job de deploy informa. O workflow `.github/workflows/deploy.yml` roda a cada push na `main`.
- Repaginação "Brasa" (out/2026, PRs #21 e #22):
  - `SPEC.md` é a especificação;
  - `AUDIT.md` traz os achados, com IDs como `[FLX-09]`.
- Material 3 Expressive (nov. e dez/2026): o visual atual da loja e do painel, com o SPEC em `docs/direcoes/SPEC-material.md`. A limpeza da Brasa (etapa 11) foi feita em 27/12/2026; a situação da verificação (etapa 12) está no `docs/evolucao/PROGRESSO.md`.
- Back-end no Supabase, em fases: o plano é o `docs/evolucao/PLAN.md`, e o `docs/evolucao/PROGRESSO.md` guarda o que cada fase provou, decidiu e deixou pendente. Leia os dois antes de começar uma fase.

## Comandos no ambiente cloud

O projeto usa Yarn 3.8.7, fixado com o hash sha512 em `packageManager` no `package.json`; o `yarn.lock` está no formato do Yarn 3 e o `.yarn/cache` é versionado. O `repo.yarnpkg.com` é bloqueado no container, então:

```bash
export COREPACK_NPM_REGISTRY=https://registry.npmjs.org
corepack yarn@3.8.7 install --immutable
corepack yarn@3.8.7 build
npx vitest run                             # 1164 testes
npx eslint .                               # deve dar 0 erros
corepack yarn@3.8.7 preview --port 4173 --strictPort   # http://localhost:4173/smash-burguer/ (em background)
```

- **Preview:** o servidor cai quando o container hiberna; suba de novo antes de testes no navegador.
- **Rede:** o container não acessa `*.github.io`. Para ver o deploy, use a API ou as ferramentas do GitHub (Actions).
- **Worktrees:** o Vitest e o ESLint ignoram `.claude/worktrees/`. Rode os testes de um worktree dentro da pasta dele, que usa a config e o alias `@` do próprio branch.

## Git e deploy

- **Fluxo:** branch de trabalho → PR para `develop` → PR `develop` → `main`.
- **Merge:** use sempre "Create a merge commit", sem squash nem rebase.
- **Regras das branches:** a `develop` exige PR (sem aprovação obrigatória) e não aceita force push nem exclusão; a `main` exige aprovação de code owner e está travada. Nas duas, o admin passa por cima.
- **`develop` em dia:** antes, confirme que a `develop` contém a `main` com `git merge-base --is-ancestor origin/main origin/develop`. Se não contiver, abra primeiro uma PR `main` → `develop`.
- **Deploy:** o merge na `main` publica o site. Se mudar dependências, commite o `yarn.lock` e o `.yarn/cache` juntos.
  - O CI instala com `corepack yarn install --immutable --check-cache` no Node 22. A versão fica fora da linha de comando para o Corepack conferir o hash do `packageManager`; com `yarn@3.8.7` explícito, ele não confere.
  - O `--check-cache` baixa de novo cada pacote e compara com o zip do `.yarn/cache`. É a única conferência dos binários de plataforma (`@esbuild/linux-x64` e outros), que não têm checksum no `yarn.lock`. Ao revisar uma PR que mexe no `.yarn/cache`, rode o mesmo install no container, que é Linux.
  - Com isso, o deploy depende do registro do npm. Se ele estiver fora do ar, rode o workflow de novo mais tarde; se uma versão do `yarn.lock` for retirada do registro, o deploy falha até a dependência ser atualizada.
  - Só o job `deploy` tem permissão de escrita (`pages: write` e `id-token: write`). O `build`, que roda código das dependências, só lê e não guarda o token no `.git/config`.
- **Merges e PRs:** só com pedido explícito do usuário.
- **Actions:** fixadas pelo SHA completo do commit, com a versão em comentário: `checkout` v7.0.1, `setup-node` v7.1.0, `configure-pages` v6.0.0, `upload-pages-artifact` v5.0.0 e `deploy-pages` v5.0.1, todas em Node 24.
  - O `vigia-servidor.yml` usa as mesmas do `deploy.yml`, com o mesmo SHA (`repo-config.test.js`).
  - O Dependabot (`.github/dependabot.yml`) abre uma PR por mês para a `develop`, trocando o SHA e o comentário juntos. Os commits dele saem em inglês (`ci(deps): bump …`): é a exceção à regra de commits em português.
  - O repositório só aceita actions de autoria do GitHub (`actions/*`). Uma action de terceiros precisa ser liberada nas configurações antes.
  - Para trocar à mão, pegue o SHA do commit com `gh api repos/actions/<nome>/commits/<versão> --jq .sha`, que resolve também tag anotada, e mude SHA e comentário juntos. Não volte a usar só a tag.

## Dependências

- **Não são "sem uso":**
  - `typescript` é peer do `@typescript-eslint/utils`, exigido pelo `@vitest/eslint-plugin`; sem ele, o `eslint .` quebra.
  - `vue-eslint-parser` é peer do `eslint-plugin-vue` 10.
  - `globals` fornece o `globals.browser` do `eslint.config.js`, que o `eslint-plugin-vue` deixou de declarar na v10.
- **No Windows:** o Node 26 não traz o Corepack, e um install comum trocaria os pacotes de Linux do `.yarn/cache` pelos do Windows. Instale com `YARN_ENABLE_GLOBAL_CACHE=true npx corepack yarn install --immutable`. Para mudar uma dependência, faça o install num contêiner `node:22`, sobre um clone, e traga de lá o `package.json`, o `yarn.lock` e o `.yarn/cache`.
- **Vitest:** `vitest` e `@vitest/coverage-v8` andam sempre na mesma versão.
- **`.yarnrc.yml`:** um `packageExtensions` declara o peer `vue` que falta no `vite-plugin-vue-devtools`.
- **Um Vite só:** o Vitest aceita os Vites 6, 7 e 8, e o `yarn.lock` aponta essa faixa para o Vite do `package.json`. Assim os testes rodam no mesmo Vite que gera o site, e não há um segundo com alertas próprios. O `repo-config.test.js` reprova se aparecer outro.
  - Para subir o Vite, mude a versão no `package.json`, rode o install e depois `corepack yarn@3.8.7 dedupe vite`.
  - Não use `up -R vite`: ele traz o Vite mais novo só para os testes. Se acontecer, `corepack yarn@3.8.7 set resolution "vite@npm:^6.0.0 || ^7.0.0 || ^8.0.0" npm:<versão do projeto>` desfaz.
- **`resolutions`:** só pisos dentro da faixa que os pacotes pedem (o `rollup`). Forçar um major **mais antigo**, como o `tar` 6 que existia, bloqueia as correções de segurança.
  - **Exceção (dez/2026):** o major corrigido, escopado no pai, para código que o projeto não executa: `js-beautify/glob` ^15 e `editorconfig/minimatch` ^11, os dois da CLI do `js-beautify`.
  - Cada exceção sai quando o pai aceitar o major. O `js-beautify` 2.1.0 já aceita os dois (pede o `glob` 15 e o `editorconfig` 4): a partir de 07/01/2027, quando ele passa de 7 dias, tire as duas do `package.json` e rode `corepack yarn@3.8.7 up -R js-beautify glob` e `corepack yarn@3.8.7 dedupe minimatch`.
    - Suba o `glob` junto: o 15.0.10 embute um `minimatch` com o GHSA-p9q2-3w37-w9wr, que a auditoria não vê. O 15.0.20 já vem corrigido.
    - Sem o `editorconfig` 3, o Dependabot volta a conseguir corrigir o `minimatch` dentro da 11.0.x.
- **Advisories (30/12/2026):** o `lockfile-audit.py` e o `npm audit` não acham nada.
- **Alertas do Dependabot:**
  - **O que ele não consegue:** ele corrige uma transitiva só quando a versão nova cabe na faixa de todos os pais.
    - Se um pai recusa, a execução falha com `security_update_not_possible`. Ele lê a faixa original do pai e ignora as `resolutions`.
    - Se há duas cópias do pacote, ele pode subir a errada, como o Vite na #62.
  - **PRs de segurança dele:** vão sempre para a `main`, e o merge publica. Não mergeie sem conferir se o alerta fecha.
  - **Quando o alerta fecha:** só depois que a correção chega à `main`. A PR de segurança aberta costuma fechar junto.
  - **Conferir:** rode `corepack yarn@3.8.7 npm audit --all --recursive` e também `python3 -I .claude/lockfile-audit.py`, porque o primeiro deixa passar versões fixadas por transitivas. No script, a marca "versão não identificada" indica um advisory que ele não ligou a nenhuma versão do lockfile (a faixa não casou ou está num formato que ele não entende, como `^`, `~` ou hífen): confira à mão.
  - **Corrigir uma transitiva**, numa branch a partir da `develop`:
    1. se a versão corrigida já está no lockfile, `corepack yarn@3.8.7 dedupe <pacote>`; senão, `corepack yarn@3.8.7 up -R <pacote>` (menos o Vite, acima);
    2. se o pai não aceita a versão corrigida, suba o pai, como o `jsdom` 26 → 31 por causa do `parse5`;
    3. não traga versão publicada há menos de 7 dias (`npm view <pacote> time --json`), salvo se a correção só existir nela: troque com `corepack yarn@3.8.7 set resolution "<pacote>@npm:<faixa>" npm:<versão>`.

## Supabase

- **Projeto:** `smash-burger`, id `angujojpwssxkjwxrehb` (o mesmo do `src/config/supabase.js`). A organização tem outro projeto ativo: antes de cada comando no banco, siga a trava da seção 3.6 do `PLAN.md`.
- **Chaves:** o repositório é público. No código entram só o endereço e a `sb_publishable_`; o `repo-config.test.js` reprova chave secreta e token.
- **Migrações:** em `supabase/migrations/`, aplicadas pelo conector com o mesmo conteúdo do arquivo, que leva no nome a versão registrada pelo servidor, depois de os testes passarem no Postgres local (TESTING.md, "Testes do banco"). Não edite uma migração já aplicada: crie outra.
- **Limpeza de 7 dias:** a tarefa `limpa-demonstracao` do `pg_cron` roda `private.limpar_demonstracao()` no minuto 17 de cada hora e apaga dados sozinha. Para mudar uma regra dela: teste no local com os dois lados do prazo, ensaie no real dentro de `begin … rollback` contando o que sairia, e só então crie a migração. O `for update skip locked` antes de cada `delete` fica: sem ele, quem pede no instante da limpeza perde o pedido novo, e um visitante que segure uma trava impede a limpeza de todos.
- **Vigia:** `scripts/vigia-servidor.mjs`, no workflow `vigia-servidor.yml` (diário, só na `main`). Até a fase 4, acusa nome ou preço diferente do `products.json`.
- **Testes do banco:** `supabase/tests/*.sql`, sempre dentro de `begin … rollback`. O `restart` da numeração no começo de cada um fica: sem ele, cada rodada gastaria números de pedidos de verdade.
- **Metadados do visitante:** um gatilho em `auth.users` esvazia o `raw_user_meta_data` dos anônimos, para ninguém encher o banco sem fazer pedido. Não guarde nada ali.
- **Visitantes:** cada rede cria cerca de 30 por hora, e cada visitante faz até 10 pedidos em 24 horas. O `prova-visitantes.mjs` reaproveita os dele; o `cena.mjs` cria dois visitantes e quatro pedidos por execução. Os outros roteiros de `.claude/e2e/` usam o `supabase-simulado.mjs`.
- **Biblioteca sob demanda:** o `@supabase/supabase-js` só entra por `import()`, em `src/services/supabaseClient.js`. A Home, o Cardápio e o Carrinho não o baixam (`build-config.test.js` e `perf.mjs`).
- **Sessão do visitante:** a biblioteca compara o vencimento com o relógio do aparelho e, depois de uma falha, repete a resposta guardada por 60 s. Por isso o `supabaseClient.js` tira das respostas a hora do servidor (`expires_at`), para ela calcular o vencimento pelo aparelho; sem isso, um relógio errado faz a pessoa perder os pedidos. E o `ordersService.js` renova a sessão num 401, descarta o cliente quando a chamada falha (`discardSupabase`), e a renovação em segundo plano fica desligada. Para encerrar um visitante, use o `forgetVisitor` com o token recusado, e não o `signOut`: uma renovação abandonada, ou outra aba, pode ter acabado de gravar uma sessão boa. Com uma sessão guardada que o servidor não recusou, a loja nunca cria outro visitante: responde `offline`.
- **Status do pedido:** o visitante só altera a coluna `status` dos próprios pedidos com menos de 7 dias. O `setOrderStatus` manda também o status que a tela mostra: zero linhas não é erro para o Supabase, e quer dizer que o pedido mudou em outra aba ou venceu. O que ainda não foi confirmado fica em `saving`, na store `orders`, e nunca na lista.
- **Painel de demonstração:** aberto a qualquer visitante, sem login. A `src/utils/painelDemo.js` é a lista única das telas abertas (roteador, sidebar e busca): para abrir outra, acrescente-a ali. A store `adminOrders` junta os pedidos do servidor com os de `src/utils/exampleOrders.js`, que seguem os nomes e os preços do `products.json` (`adminOrders.test.js`).
- **Pedidos na loja:** as telas falam só com a store `orders` (`src/stores/orders.js`), que guarda o envio pendente antes da resposta para o mesmo pedido não ser criado duas vezes. A lista vem do servidor e não é persistida.

## Convenções do código (SPEC)

- **Tokens:** cores, espaços, raios, sombras, z-index e durações saem só dos papéis do M3 em `src/assets/styles/base/_tokens.scss` (`--m3-*`). Dos nomes da Brasa ficam sete, só para o acervo (seis apelidos e o `--radius-round`): a produção não os lê nem os redefine (`estilos-base.test.js`). O anel de foco global lê `--focus-color`; quem pinta um fundo em que o secondary some redefine essa propriedade, como a prensa do hero. Exceções: as cores das camadas em `BurgerStack.vue`, a assinatura de autoria e os `_tokens.scss` das direções visuais (seções abaixo).
- **Breakpoints e mixins:** mobile-first, em `base/_breakpoints.scss` (`up()`, `below()`, `hover-capable`, `motion-ok`, `motion-reduced`). Os mixins do M3 (`tipo()`, `camada-de-estado` e outros) ficam em `base/_m3.scss`, fora do `main.scss`: a parcial faz `@use "@/assets/styles/base/m3" as *`.
- **Estilos:** cada componente faz `@use` da própria parcial dentro de `<style scoped>`. O `main.scss` importa só a base.
- **Animações:**
  - só `transform` e `opacity`;
  - `transform` e durações acima de `--dur-fast` ficam só dentro de `motion-ok`;
  - a regra global de movimento reduzido fica em `base/_motion.scss`.
- **CSP:** fica numa `<meta>` do `index.html`, porque o GitHub Pages não aceita cabeçalhos. Recurso novo de outra origem (script, `fetch`, imagem ou fonte) precisa entrar nela. O `'unsafe-inline'` de `style-src` fica: o Font Awesome e o servidor de desenvolvimento do Vite injetam `<style>`. No `yarn dev`, o Vite e o devtools põem scripts antes da `<meta>`; a ordem que vale é a do `dist/index.html`.
- **`console.log`:** o build descarta as chamadas cujo valor não é usado (`esbuild.pure` no `vite.config.js`). Numa arrow function de expressão, como `(x) => console.log(x)`, use chaves; o `eslint .` acusa esse caso (`no-restricted-syntax`).
- **Proibidos:** `!important`, `outline: none`, `transition: all`, hex ou rgba fora dos tokens, e `toFixed`. Preço sempre via `formatPrice`. As buscas da §13.2 do SPEC-material devem continuar com 0 resultados.
- **Componentes base:** ficam em `src/components/ui/` (`BaseButton`, `BaseDialog`, `QuantityStepper`, `CategoryTabs`, `AppToast`, `EmptyState`), com os primitivos do M3 copiados da Home (`M3Foto`, `M3BotaoDividido`, `M3FolhaIngredientes`, `M3ItemLista`, `M3ItemSegmentado`) e o `M3RotuloStatus` (rótulo de status do perfil e do painel, etapa 9). O `BaseButton` desenha o M3 (filled, tonal, texto e perigo, o botão de ícone pela `variant`, o carregando e o desabilitado); a prop `pressed` e o `.btn--legado` saíram na etapa 10. O `AppToast` é o snackbar do M3, no pé, e absorve a reserva do foco das páginas; com um diálogo aberto, a store dos avisos segura o tempo e os avisos novos (`segurar()` e `soltar()`, chamados pelo `BaseDialog`).
- **Assinatura de autoria:** `src/components/AssinaturaEncaixe.vue`, no `MainLayout`, logo depois do `<M3Rodape>`, com `tom="escuro"`.
  - É cópia exata de um bloco com sha256 `b5c90d483ffc2f16197a34dc0be1c4cad99dcf8fa336345a0b83bd7f4664cb37`: não edite nem formate o arquivo. Se o CSS do projeto vazar para a faixa, corrija a regra do projeto.
  - Fica fora das convenções acima (`<style>` global, cores em hex, `!important`, animação própria e link de 40 px de altura). A §1.1 e a §13.2 do SPEC e o `axe-scan.mjs` já a excluem.
- **Textos:** em português. A marca se escreve sempre "Smash Burger".
- **Chaves de localStorage:** `smash-burger:cart:v1`, `smash-burger:visitor` (identificação anônima no Supabase, escrita pela biblioteca e conferida pelo `hasVisitor`), `smash-burger:orders` (último pedido e envio pendente), `smash-burger:demo-status:v1` (status dos pedidos de exemplo do painel), `smash-burger:catalog` (cardápio editado no painel) e, das telas sem rota, `smash-burger:session`, `smash-burger:account`, `smash-burger:admin-session` e `admin`. Todo estado persistido é conferido ao carregar (`afterHydrate`, com as funções de `src/utils/storedState.js`): o que vem do localStorage é editável no navegador.
- **Senhas:** só por `hashPassword`/`verifyPassword` (`src/utils/password.js`, PBKDF2-SHA256 do WebCrypto). Não grave senha em texto, nem na sessão.
- **Dependências novas:** pergunte ao usuário antes de adicionar.

## Direções visuais (exploração, só no `yarn dev`)

- **Onde:** `#/direcoes` (índice com uma ficha por estilo) e `#/direcoes/<estilo>` (`material`, `esqueumorfismo`, `neumorfismo`; 3D, flat, minimalismo e dark mode saíram em 21/11/2026 e ficam no histórico do Git). A Brasa saiu da exploração na rodada 2 (`#/direcoes/brasa` cai no NotFound); a Home de produção continua em `#/`. Código em `src/direcoes/`; pesquisa em `docs/direcoes/PESQUISA.md` e `docs/direcoes/pesquisa/`; desenhos das Homes em `docs/direcoes/desenho/<estilo>.md` e `.json`.
- **Escolha e acervo (21/11/2026):** o Material 3 Expressive foi escolhido para o sistema inteiro, com o SPEC em `docs/direcoes/SPEC-material.md`. O esqueumorfismo e o neumorfismo ficam como mockups, no acervo de ideias de UI/UX: não os apague nem os leve à produção. O índice mostra a situação de cada um (campo `situacao` de `src/direcoes/direcoes.js`).
- **Cada estilo é dono da própria pasta** (`src/direcoes/estilos/<estilo>/`): `Home<Estilo>.vue` só compõe (até 100 linhas), as seções ficam em `secoes/` (raiz `<section data-secao aria-labelledby>`), as peças em `componentes/`, as parciais em `scss/`, e `ficha.js`, `contraste.js` e `textos.js` (microcopy marcada `// provisório`) são puros. `fichas.js` e `contraste.js` da raiz só agregam.
  - `compartilhado/` é só lógica, sem visual: `MolduraDirecao` (sem estilo próprio), `usePersonalizar`, `useCartaoProduto` (com `atributosAdicionar`), `useCardapio`, `dados.js` e os outros composables.
  - O teste `src/__tests__/direcoes-isolamento.test.js` garante as fronteiras; cada estilo tem o teste de contrato da Home na própria `__tests__/`.
  - A produção recebe cópias: o `src/__tests__/producao-isolamento.test.js` reprova qualquer import de `src/direcoes/` fora dela (inclusive `<style src>`), salvo o `@/direcoes/rotas` no `src/router/index.js`. Os textos da loja ficam em `src/utils/textosLoja.js`.
- **Fora do build:** as rotas ficam dentro do ramo `import.meta.env.DEV` de `src/direcoes/rotas.js`; com a lista fora do ramo, o build gerava os chunks. Depois de mexer nelas, rode o build e confira que o `dist/` não tem `direcoes` nem as fontes do acervo (Archivo, Bebas, Courier Prime e Nunito).
- **Tokens:** cada estilo redefine todos os tokens do projeto em `:root[data-direcao="<estilo>"]` (o modal Personalizar e o aviso continuam os reais) e tem os próprios, com prefixo (`--m3-*`, `--esq-*`, `--neu-*`).
  - O `body`, o anel de foco e o skip link vêm da base da produção, que só lê os papéis do M3. O bloco no fim de `src/direcoes/_tokens.scss` os devolve aos apelidos de cada estilo, só nas três Homes. É a única exceção ao "o acervo não muda", autorizada pelo usuário em 27/12/2026 (SPEC-material §11.4): não o tire, nem mude mais nada no acervo sem perguntar.
  - Os `_tokens.scss` são importados pelo `<script>`, não no `<style scoped>`, que reescreveria o `:root`.
  - São os únicos arquivos da exploração com hex, rgba e durações (exceção na §13.2 do SPEC).
- **Fontes:** a Roboto é `dependencies` e entra pelo `src/main.js` (SPEC-material, decisão b). Archivo, Bebas Neue, Courier Prime e Nunito são `devDependencies`, só do acervo, importadas onde ele as usa: a Archivo no `DirecoesIndice.vue` e no `SeletorDirecao.vue`, a Bebas no `HomeEsqueumorfismo.vue` e no índice, e a Courier Prime e a Nunito nas Homes delas e no índice.
- **Capturas:** `?captura=1` esconde o alternador. O botão do Vue DevTools aparece no `yarn dev`; remova-o antes de capturar.

## Verificação

Rode build, lint e testes. Para mudanças visuais ou de dependências, use também os scripts Playwright + axe de `.claude/e2e/`; o modo de usar está em `.claude/e2e/README.md`.

## Documentação

O `README.md` (instalação, scripts, estrutura, dados no navegador, deploy, limitações) e o `TESTING.md` descrevem o estado atual. Ao mudar dependências, scripts, testes, rotas ou o deploy, atualize os dois no mesmo PR.

## Problemas conhecidos (fora do escopo do redesign)

- **Telas de conta sem rota:** `src/views/auth/`, `userStore` e o que só elas usam ficam no código até a fase 6 do `PLAN.md`. `/login`, `/register` e `/profile` levam a `/orders`.
- **Login do painel sem rota:** `LoginAdminView.vue`, `AdminProfile.vue`, `UserProfileBar.vue`, a `adminStore` e o que só eles usam ficam no código até a fase 6, com o admin de teste do `devTestAdmin()`. O `build-config.test.js` confere que as credenciais dele não vão para o build; não o tire de trás do `DEV`.
- **Telas do painel fechadas:** Painel, Produtos, Relatórios e Configurações estão no código e nos testes unitários, mas nenhum roteiro de `.claude/e2e/` as abre. As conferências delas no navegador estão no histórico (`0faaa05`) e voltam com cada tela.
- **Regra da `main`:** exige aprovação de code owner e está travada (`lock_branch`); o usuário mergeia como admin. Não ligue "Do not allow bypassing".
- O `.prettierrc.json` (sem ponto e vírgula, aspas simples) não bate com 120 dos 132 arquivos de `src/`. Não rode `yarn format` misturado com outras mudanças.
