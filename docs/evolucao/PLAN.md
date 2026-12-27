# Plano: back-end do Smash Burger no Supabase

Escrito em 27/12/2026 para uma sessão que não viu a conversa. Destino final: `docs/evolucao/PLAN.md`. As linhas citadas são da `develop` em `d844a26`; se o arquivo mudou, procure pelo nome.

## 1. Contexto

O Smash Burger é um delivery de demonstração em Vue 3, publicado no GitHub Pages, sem servidor: contas, carrinho, cardápio e pedidos vivem no `localStorage`. O pedido do cliente nunca chega ao painel, que mostra dois exemplos fixos, e o painel só abre no site publicado com um comando no console do navegador.

**Quem visita:** donos de negócio local, quase sempre no celular e sozinhos.

**A cena que o plano entrega:** a pessoa escolhe um hambúrguer e pede em poucos toques, quase sem digitar. Na confirmação, toca em "Ver como o dono recebe" e encontra o próprio pedido no painel. Muda o status para "Em preparo", volta para o lado do cliente e vê o andamento mudar. No fim, pensa: "é assim que eu receberia os pedidos do meu negócio".

**Critério de toda fase:** aproximar o site dessa cena, num celular só, com ida e volta de um toque.

## 2. O que foi decidido com o Lucas

| Tema | Decisão |
|---|---|
| Painel | Aberto a qualquer visitante, em modo demonstração. Cada um vê os exemplos e só os próprios pedidos. Sem login de dono nesta versão. |
| Ordem | Pedidos, cardápio, números; as contas saem no fim. |
| Conta | Sai do site. Primeiro somem os botões; o código só é apagado na fase 6, depois do teste do Lucas no celular. O login do painel, "Meu perfil" e "Sair" seguem o mesmo caminho. |
| Endereços antigos | `/login`, `/register` e `/profile` levam a "Meus pedidos". `/admin/login` leva ao painel. "Sair" vira "Voltar para a loja". |
| Identificação | Usuário anônimo do Supabase, sem e-mail nem senha, criado no primeiro pedido e guardado só naquele navegador. |
| Dados guardados | Nome opcional, itens, observação, forma de pagamento, total e andamento. Endereço de exemplo, que não vai ao servidor. Sem nome, o painel mostra "Seu pedido"; com nome, "Pedido de Ana". |
| Prazo | Tudo some em 7 dias, inclusive a identificação de quem não tem mais pedidos. Teste obrigatório dos dois lados do prazo. |
| Total | Quem calcula é o servidor, somando produtos e adicionais. Se for diferente do da tela, nada é criado: a pessoa confere e confirma de novo. |
| Preços iguais | Um teste compara os preços do site com os do servidor. O Lucas não altera preços no Supabase até a fase 4 ser publicada. |
| Pagamento | Simulado, com as formas atuais, sem dado de cartão e com aviso de que nada é cobrado. |
| Cardápio | O publicado só o Lucas altera, pelo painel do Supabase. No painel de demonstração, a mudança vira rascunho só daquele navegador. |
| Prévia do rascunho | A própria lista de Produtos, sem tela nova, com o aviso sempre visível: "Rascunho: só você vê estas mudanças. A loja continua com o cardápio publicado." |
| Biblioteca | `@supabase/supabase-js` autorizada, carregada só quando for preciso. A Home não pode ficar mais lenta. |
| Evoluções | "Quero um assim" e "Números". A de números pode ser cortada sem afetar as outras. |
| Publicação | 2a e 2b vão para a `develop`. Só se publica na `main` depois da 2b. |
| Sessões | Cada fase roda numa sessão nova. A memória fica em `docs/evolucao/PROGRESSO.md` (seção 5.0). |
| Fase 2a | Três etapas no mesmo PR: a prova no servidor, as telas e, por fim, limpeza, servidor fora e vigia. |

**Ideias futuras, fora desta versão:** aceitar ou recusar pedido; mandar o pedido pelo WhatsApp; pedir de novo; cópia do cardápio de cada visitante no servidor; "ver o próprio negócio ali".

## 3. Arquitetura

```
Site (GitHub Pages)
 ├─ Home, Cardápio, Carrinho      sem a biblioteca do Supabase
 │    └─ fase 4: fetch simples do cardápio, com a cópia local de reserva
 ├─ Pagamento, Meus pedidos, Painel > Pedidos
 │    └─ import() da @supabase/supabase-js, num arquivo separado do build
 ▼
Supabase (plano grátis, São Paulo)
 ├─ Auth: usuário anônimo
 ├─ products, additionals: leitura pública
 ├─ orders: cada visitante lê só os seus; ninguém insere direto
 ├─ place_order(): única porta de entrada de pedidos; calcula o total
 └─ pg_cron: limpeza de hora em hora
GitHub Actions (só na main): consulta diária contra a pausa
```

**Chaves:** no código entram só o endereço do projeto e a chave `sb_publishable_…`, que é pública por natureza. A `sb_secret_…`, a `service_role` e a senha do banco nunca entram no código, no repositório, no site nem na conversa. Não use as chaves antigas (`eyJ…`): o Supabase as aposenta em 2027.

**Situação do SQL:** nada do SQL deste plano foi executado no Supabase. Ele foi escrito a partir da documentação e revisado por leitura.

| Fixo | Pode mudar se um teste mostrar que está errado |
|---|---|
| O que a pessoa vê, os limites (10 pedidos em 24 horas, 10.000 no total, 20 linhas, 7 dias) e as regras de acesso da seção 3.2 | Nomes, números de linha e o SQL em si |

Toda mudança da segunda coluna vai para o `PROGRESSO.md`, com o motivo e o teste que a exigiu. Mudança de arquitetura continua exigindo a aprovação do Lucas.

**Migrações** (`supabase/migrations/`), em três arquivos: tabelas, regras e `place_order` (etapa a da fase 2a); limpeza (etapa c da fase 2a); mudança de status (fase 2b).

### 3.1 Tabelas

```sql
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

create table public.products (
  category    text    not null check (category in ('foods','drinks','desserts')),
  id          integer not null check (id > 0),
  name        text    not null check (char_length(btrim(name)) between 1 and 60),
  description text    not null default '' check (char_length(description) <= 160),
  price       numeric(6,2) not null check (price > 0),
  image       text    not null check (image ~ '^/images/(foods|drinks|desserts)/[a-z0-9-]+$'),
  ingredients text[]  not null default '{}',
  active      boolean not null default true,
  position    integer not null default 0,
  primary key (category, id)          -- os ids só são únicos dentro da categoria
);

create table public.additionals (
  category text    not null check (category in ('foods','desserts')),
  id       integer not null check (id > 0),
  name     text    not null check (char_length(btrim(name)) between 1 and 60),
  price    numeric(6,2) not null check (price >= 0),
  active   boolean not null default true,
  position integer not null default 0,
  primary key (category, id),
  unique (category, name)             -- o carrinho identifica o adicional pelo nome
);

create table public.orders (
  id             bigint generated always as identity (start with 1001) primary key,
  visitor_id     uuid not null references auth.users (id) on delete cascade,
  request_id     uuid not null,
  customer_name  text check (char_length(customer_name) between 1 and 40),
  payment_method text not null check (payment_method in ('credit','debit','pix','cash')),
  items          jsonb not null,      -- cópia dos itens com nome e preço da hora do pedido
  total          numeric(10,2) not null check (total > 0),
  status         text not null default 'pending'
                 check (status in ('pending','preparing','delivery','completed')),
  created_at     timestamptz not null default now(),
  unique (visitor_id, request_id)     -- o mesmo envio repetido não cria dois pedidos
);
create index orders_created_at_idx on public.orders (created_at);
```

**Itens do pedido:** cada item de `orders.items` tem o formato que o `OrderSummary.vue` e o `describeItem` já leem: `{ productId, category, name, unitPrice, quantity, removedIngredients, additionals: [{ name, price, quantity }], observation }`.

**Carga do cardápio:** na primeira migração, a partir de um JSON entre marcas `$cardapio$ … $cardapio$`, com `jsonb_to_recordset` e `coalesce(ingredients, '{}')`, porque as bebidas do `products.json` não têm ingredientes. O teste de preços extrai esse trecho e o compara com o `src/json/products.json`.

**Extensões:**
- na primeira migração, `drop extension if exists pg_graphql`, que o site não usa;
- na da limpeza, a criação do `pg_cron` ([instalação](https://supabase.com/docs/guides/cron/install)) e o agendamento da seção 3.4, num bloco `do` que só roda se `pg_cron` constar em `pg_available_extensions`. Assim o arquivo aplica no Postgres local. No projeto real, confira a tarefa em `cron.job`.

### 3.2 Regras de acesso

RLS ligada nas três tabelas. Antes de conceder, `revoke all on … from anon, authenticated`.

| Objeto | `anon` (sem identificação) | `authenticated` (inclui o anônimo) |
|---|---|---|
| `products`, `additionals` | lê, só `active = true` | lê, só `active = true` |
| `orders` | nada | lê os próprios com menos de 7 dias; na 2b, altera só a coluna `status` dos próprios |
| `place_order()` | nada | executa |
| esquema `private` | nada | nada |

```sql
create policy "visitante le os proprios pedidos" on public.orders
  for select to authenticated
  using (visitor_id = (select auth.uid()) and created_at > now() - interval '7 days');

-- migração da fase 2b
grant update (status) on public.orders to authenticated;
create policy "visitante muda o status dos proprios pedidos" on public.orders
  for update to authenticated
  using (visitor_id = (select auth.uid()) and created_at > now() - interval '7 days')
  with check (visitor_id = (select auth.uid()));
```

Ninguém recebe `insert` nem `delete` em `orders`. O usuário anônimo usa o papel `authenticated`: nenhuma regra pode supor que "autenticado" é pessoa de confiança.

### 3.3 `place_order`

`public.place_order(p_request_id uuid, p_items jsonb, p_payment_method text, p_customer_name text, p_expected_total numeric) returns jsonb`, com `security definer set search_path = ''` e `execute` só para `authenticated`. O verificador do Supabase vai apontar dois avisos esperados, que ficam documentados na migração: 0029 (função privilegiada que o usuário pode chamar) e 0012 (regras que valem para usuário anônimo, nas três tabelas). Não aplique a correção que o 0012 sugere, `is_anonymous is false`: ela bloquearia todos os visitantes.

Nesta ordem:
1. Sem `auth.uid()`, recusa. Trava por visitante com `pg_advisory_xact_lock`.
2. Se o visitante já tem pedido com o mesmo `request_id`, devolve esse pedido.
3. **Limites:** 10 pedidos por visitante em 24 horas, 10.000 pedidos guardados no total e 20 linhas por pedido. No pior caso, isso fica abaixo de 300 MB dos 500 MB do plano.
4. Confere cada item com as mesmas regras do `src/utils/cartItems.js:54-110`: produto ativo, quantidade de 1 a 10, ingredientes retirados que existem no produto e sem repetição, adicionais ativos da categoria e sem repetição, de 1 a 5 cada, observação de até 140 caracteres.
   Nome: `nullif(btrim(p_customer_name), '')`, porque o campo vazio chega como `""` e a tabela só aceita `null` ou de 1 a 40 caracteres. Nome longo demais ou forma de pagamento desconhecida devolvem `invalid`.
5. Recalcula preço unitário e total só com os preços do banco.
6. Compara com `round(p_expected_total, 2)` e grava, ou devolve o motivo sem gravar. O arredondamento é obrigatório: o total do site é soma em ponto flutuante (Cheese Bacon + Coca Cola Lata dá `30.979999999999997`).

| Retorno | O que a tela faz |
|---|---|
| `created` + pedido | Limpa o carrinho e vai para a confirmação |
| `total_changed` + itens e total novos | Mostra o valor novo no resumo e no botão e pede outra confirmação |
| `unavailable` + nomes | Diz quais itens saíram do cardápio e leva ao carrinho |
| `invalid` | "Um item do carrinho não pôde ser lido. Remova-o e adicione de novo." e leva ao carrinho |
| `limit` + `reason` | `visitor`: "Você já fez 10 pedidos hoje nesta demonstração." · `lines`: "Este pedido passa de 20 itens diferentes. Tire algum para continuar." · `total`: "A demonstração está cheia agora. Tente mais tarde." |

**Fora da função:** o erro 429 do login anônimo vira `busy` ("Muitos pedidos desta rede agora. Tente de novo em alguns minutos."), e não servidor fora do ar.

**Segunda confirmação:** os itens e o total devolvidos em `total_changed` ficam num estado próprio da tela de pagamento, fora do carrinho. O resumo e o botão passam a lê-los. A segunda confirmação pula a conferência local (`PaymentView.vue:112`) e envia o total do servidor; se ela rodasse, desfaria o valor novo e a pessoa nunca conseguiria pedir.

**`request_id`:** enquanto um envio não tem resposta, a store `orders` persiste o id, a forma de pagamento, o nome e uma assinatura curta (hash) das escolhas: produto, quantidade, retirados, adicionais, observação, forma e nome, **sem preço**. Ao recarregar, a tela preenche forma e nome com o envio pendente. O id só muda quando a assinatura muda, e tudo isso é apagado quando o pedido é criado. Assim, recarregar depois de um tempo esgotado não duplica o pedido, e mudar o carrinho não devolve o pedido velho.

### 3.4 Limpeza de 7 dias

`private.limpar_demonstracao()`, agendada com `cron.schedule('limpa-demonstracao', '17 * * * *', …)`:
1. apaga pedidos com `created_at` de 7 dias ou mais;
2. apaga de `auth.users` quem é `is_anonymous`, não tem nenhum pedido e foi criado há mais de 1 dia. A folga evita apagar quem está no meio do primeiro pedido. As sessões, que guardam IP e navegador, saem em cascata;
3. apaga o histórico do próprio agendamento (`cron.job_run_details`) com mais de 7 dias.

De hora em hora, o atraso máximo é de uma hora, e a regra de leitura já esconde o que venceu.

### 3.5 No site

| Arquivo novo | Papel |
|---|---|
| `src/config/supabase.js` | Endereço e chave pública. Sem dependências, para o script do GitHub Actions também importar. |
| `src/services/supabaseClient.js` | `getSupabase()`: `import('@supabase/supabase-js')` uma vez só. Opções: `persistSession: true`, `autoRefreshToken: true`, `storageKey: 'smash-burger:visitor'` e **`detectSessionInUrl: false`**, porque o roteador usa o `#` do endereço. |
| `src/services/ordersService.js` | Garante o visitante, envia, lista e (2b) muda o status. Traduz os retornos e os erros da seção 3.3, mais `offline`. Prazo de 10 s por chamada. |
| `src/stores/orders.js` | Pedidos do visitante, `lastOrderId` e o envio pendente (seção 3.3). Só os dois últimos persistem, em `smash-burger:orders`, com `afterHydrate`. |
| `src/utils/orderStatus.js` | Status, rótulos e tons, hoje em `src/stores/adminOrders.js:7-14` e `OrderManagement.vue:162`. O cliente vê `pending` como "Recebido"; o dono, como "Pendente". |
| `src/views/OrdersView.vue` | "Meus pedidos", em `/orders`. |

**Cuidados com o visitante:**
- a chamada que cria o visitante é única mesmo com dois cliques, guardando a mesma promise;
- erro de rede ao renovar a sessão é `offline`. Nunca crie outro visitante nesse caso: a pessoa perderia os pedidos;
- se a limpeza apagou o visitante e o navegador ainda tem a sessão, o `place_order` falha por chave estrangeira: encerre a sessão local, crie outra e tente **uma** vez;
- **sem visitante, a lista é vazia, e não erro:** antes de listar, confira a sessão. Sem sessão, ou com a renovação recusada (o visitante foi apagado pela limpeza), devolva lista vazia sem consultar o servidor; a consulta sem identificação voltaria como falta de permissão e pareceria servidor fora. Vale para "Meus pedidos", a confirmação e o painel;
- sem `smash-burger:visitor` no navegador, essas telas nem baixam a biblioteca.

**Sem tempo real:** num celular só, basta buscar ao abrir a tela, ao voltar para a aba (`visibilitychange`) e num botão "Atualizar".

**Servidor fora do ar:** cardápio e carrinho funcionam. Ao pedir: "Não conseguimos enviar o pedido agora. Seu carrinho está guardado. Tente de novo em instantes." Em "Meus pedidos" e no painel: aviso com "Tentar de novo"; os exemplos do painel continuam na tela.

### 3.6 Trava do projeto

A organização DevLuks tem outro projeto ativo. **Antes de cada migração ou comando no banco**, inclusive leitura e teste com `rollback`:
1. rode `list_projects` e confirme que o projeto se chama `smash-burger`;
2. confirme que o `id` é o mesmo do `src/config/supabase.js` e do `PROGRESSO.md` (na primeira vez, na etapa a da 2a, registre-o nos dois);
3. passe esse `id` na chamada. Se algo não bater, pare e avise.

Nunca leia, altere, pause ou apague outro projeto da organização.

## 4. O que o Lucas faz no Supabase

**Antes da fase 2a:**
1. Entre em supabase.com, na organização DevLuks, e clique em **New project**. Nome: `smash-burger`. Região: **South America (São Paulo)**. Plano: **Free**. Se pedir cartão, pare e avise.
2. Gere a senha do banco pelo botão da tela e guarde-a no seu gerenciador de senhas. Ela não é usada pelo site: não mande para ninguém nem cole na conversa.
3. Se a tela oferecer "Automatically expose new tables", deixe **desligado**.
4. **Authentication > Sign In / Providers:** mantenha "Allow new users to sign up" ligado, ligue **"Allow anonymous sign-ins"** e desligue o provedor **Email**.
5. **Authentication > Audit Logs:** desligue "Write audit logs to the database".
6. Avise a sessão: "projeto criado". Ela lê o endereço e a chave pública pelo conector do Supabase e aplica as migrações. Nenhuma chave precisa ser copiada.
7. No ambiente do Claude Code, aprove a liberação do endereço do projeto novo (`<ref>.supabase.co`). Sem isso, a sessão não testa contra o servidor real.

**Depois de publicar a 2b:**
1. No GitHub, **Actions > Vigia do servidor > Run workflow**, na `main`, para o primeiro teste.
2. No mesmo lugar, desative e reative a tarefa uma vez. O GitHub manda o aviso de falha para quem a reativou.

**Se algo parar:**
- **Projeto pausado:** o Supabase avisa por e-mail cerca de uma semana antes. Para voltar, abra o projeto e clique em **Resume project** (há 1 ano de prazo).
- **Tarefa desligada:** o GitHub desliga agendamentos após 60 dias sem atividade no repositório. Reative em Actions.

**A partir da fase 4 publicada:** altere preço, nome, descrição, ordem ou disponibilidade em **Table Editor > products** e **additionals**. Para tirar um produto, desmarque `active` em vez de apagar. Foto nova exige um PR, porque as imagens ficam no repositório.

## 5. Fases

Cada fase é uma branch e um PR para a `develop`. Nunca faça push direto na `develop` nem na `main`, mesmo que o ambiente da sessão indique essa branch. Antes de cada uma, rode `git merge-base --is-ancestor origin/main origin/develop`; se falhar, o primeiro commit da branch traz a `main`. Toda fase termina com `build`, `npx eslint .` com 0 erros, `npx vitest run` verde, README, TESTING e CLAUDE.md atualizados, os scripts de `.claude/e2e/` ajustados ao que mudou e o `PROGRESSO.md` preenchido.

### 5.0 Memória entre sessões: `docs/evolucao/PROGRESSO.md`

Cada fase roda numa sessão nova. O arquivo nasce na fase 1 e é a memória de uma para a outra.

**Toda sessão começa assim, antes de escrever código:**
1. ler este plano, o `PROGRESSO.md` e o `git log` da `develop`;
2. conferir que a fase anterior está na `develop`. Se não estiver, parar e avisar o Lucas;
3. testar se o que já estava pronto continua funcionando: `build`, lint, testes e, a partir da 2a, o roteiro `cena.mjs` até onde ele já vai. Se algo quebrou, isso vem antes da fase nova.

**O que cada fase registra:**

| Campo | Conteúdo |
|---|---|
| Item do "pronto quando" | Uma linha por item: **passou** ou **falhou** |
| Prova | O comando e o resultado, ou a captura |
| Commit | O hash em que o item passou |
| Decisões | O que mudou em relação ao plano, com o motivo e o teste |
| Pendente | O que só o Lucas confere, o que só dá para ver depois de publicar e o que ficou para depois |

- **Se um item falhar, a fase não termina.** Os itens do Lucas e os de depois da publicação ficam como pendentes, e a sessão seguinte atualiza os que já foram respondidos.
- Na 2a, o arquivo é atualizado no fim de cada etapa, no mesmo commit.
- O repositório é público: nada de chave secreta, senha, dado pessoal ou link de sessão no arquivo.

### Fase 1: etapas 11 e 12 do visual
**Branch:** `claude/fase-1-limpeza-visual`, a partir de `claude/plano-back-end`, para o plano entrar junto. Primeiro commit: `git merge origin/main`, que traz o `e9e07ab` (merge do #67).

**O que muda** (`docs/direcoes/SPEC-material.md`, §4.4, §12 e §13):
- **Apagar:** `TheNavbar.vue`, `TheFooter.vue`, `TheFooterContactInfo.vue`, `TheFooterSocialMediaLinks.vue`, `CartBadge.vue`, `CarouselBurguer.vue`, `BannerComponent.vue` e o teste, `ProductCard.vue`, `useTilt.js` e as folhas `_navbar`, `_footer`, `_footer-contact`, `_footer-social`, `_cart-badge`, `_carousel`, `_banner` e `_product-card`.
- **Tokens:** saem `--color-sheen`, `--glow-hero`, `--glow-accent`, `--underline-active`, `--dur-stagger`, `--gradient-scrim` e os apelidos de `base/_tokens.scss:205-294`. Fica o `--dur-spin` (linha 206), que gira os indicadores de carregamento. Dos apelidos, ficam só os seis que o índice do acervo lê (`--color-bg`, `--color-border-strong`, `--color-ink`, `--color-ink-muted`, `--font-display`, `--font-text`) e o `--radius-round`.
- **Trocar apelidos pelos papéis do M3** em: `BurgerStack.vue`, `_not-found`, `_a11y`, `_form-group`, `_base-dialog`, `_typography`, `_reset`, `_category-tabs`, `ingredients-list`, `_payment-method-picker`, `_utilities`, nos pares de `src/utils/contraste.js:139-155` e nos testes de estilo que os citam.
- **Pacotes:** saem `vue3-carousel` e `@fortawesome/free-brands-svg-icons`, que fica sem uso com o rodapé antigo. `package.json`, `yarn.lock` e `.yarn/cache` no mesmo commit.
- **Ícones:** confira no plugin os sem uso (`circle-plus`, `circle-minus`, `square-xmark`, `tent-arrow-turn-left`, `arrow-right`, `chevron-left`, `facebook-f`, `instagram`).
- **Buscas da §13.2:** três delas acusam código que fica. Corrija-as no SPEC, no mesmo PR: excluir `__tests__`; procurar `\bTheNavbar\b`, para não casar com `TheNavbarAdmin`; e deixar `Address` de fora até a fase 6, porque casa com o código do CEP. Comentários que citam arquivos apagados são reescritos.
- **Etapa 12:** a §13 inteira, com o `video-tour.mjs` atualizado. O acervo não muda, só é conferido.
- **Memória:** cria o `docs/evolucao/PROGRESSO.md`, no formato da seção 5.0, já com a fase 1 preenchida.

**Limite:** não ajuste cadastro, login e perfil. A etapa 12 só confirma que funcionam.

| | |
|---|---|
| **Pronto quando** | As buscas da §13.2, corrigidas, dão zero; axe com 0 violações em 1440 e 390; Home até 1,5 MB no celular; fluxo do pedido, teclado e acervo passam. |
| **A sessão testa** | Tudo da §13, com capturas em 1440, 1024 e 390. |
| **Só o Lucas confere** | As capturas no PR e se o visual está como ele aprovou. |
| **Só depois de publicar** | O site no ar igual ao preview. Esta fase pode ser publicada sozinha. |

### Fase 2a: pedir sem conta
**Branch:** `claude/fase-2a-pedido-sem-conta`. Um PR só, em três etapas, com commit e push no fim de cada uma. Depende dos passos do Lucas na seção 4.

#### Etapa a: a prova
Nenhuma tela muda. **Só passe para a etapa b com esta provada.**

- **Dependência:** `@supabase/supabase-js`, com `yarn.lock` e `.yarn/cache` no mesmo commit, mais `src/config/supabase.js`, `src/services/supabaseClient.js` e a parte de criar e listar do `ordersService.js`.
- **Banco:** a primeira migração (seções 3.1 a 3.3, com a carga do cardápio), aplicada pelo conector do Supabase com o mesmo conteúdo do arquivo do repositório, depois da trava da seção 3.6.
- **Avisos do Supabase:** rode `get_advisors` de segurança. São esperados o 0029 do `place_order` e o 0012 das três tabelas.
- **Testes do banco:** `supabase/tests/*.sql` com pgTAP, primeiro num Postgres 16 local com `auth` e `cron` simulados (o container tem o servidor; o pgTAP vem do apt), depois no projeto real dentro de `begin … rollback`. Eles provam:
  - o visitante A não lê, não altera e não apaga pedido do B; sem identificação, não lê nada;
  - ninguém insere direto em `orders`, nem altera `products` e `additionals`;
  - total calculado com adicionais; `30.979999999999997` e `74.69999999999999` são aceitos; total diferente não grava; `request_id` repetido devolve o mesmo pedido;
  - pedido sem nome é aceito e grava `null`; nome de 41 caracteres e forma desconhecida são recusados;
  - produto inativo, quantidade 0 ou 11, adicional de outra categoria, ingrediente inexistente e observação de 141 caracteres são recusados;
  - os três limites funcionam, cada um com o seu motivo.
- **Prova no servidor:** `supabase/tests/prova-visitantes.mjs`, só com a chave pública, cria dois visitantes de verdade. O A faz um pedido e o lê de volta; o B não o encontra, nem pelo número.
- **Preços:** `src/__tests__/precos-servidor.test.js` compara todos os produtos e adicionais da migração com o `products.json`.
- **Segredos:** `repo-config.test.js` reprova o formato das chaves nos arquivos versionados (`sb_secret_` seguido de 20 ou mais caracteres e tokens `eyJ…` completos), e não a simples menção, que este plano faz.

**Etapa a pronta quando:** o pedido real foi criado e lido no servidor com o total certo, os dois visitantes não se veem, e os testes do banco passam no local e no projeto real. Registre a prova no `PROGRESSO.md`.

#### Etapa b: as telas
- **CSP:** `index.html:10`, `connect-src` ganha o endereço do projeto. Atualize `src/__tests__/build-config.test.js:37`, lendo o endereço do `src/config/supabase.js`.
- **Rotas** (`src/router/index.js`): entra `/orders`, com o título "Meus pedidos". `/login`, `/register` e `/profile` (58-76) viram redirecionamentos para `/orders`, sem levar a query. O guard do pagamento (174-184) passa a exigir só carrinho com itens. O da confirmação (187-193) passa a exigir só o `lastOrderId`, porque a lista não persiste. As telas antigas ficam no código, sem rota.
- **Barra** (`src/composables/useLinksPrincipais.js:12-14`): o terceiro link vira "Pedidos", para `/orders`, com ícone próprio em `M3BarraFerramentas.vue` e no plugin.
- **Carrinho** (`src/views/CartView.vue:35-56`): um botão só, "Finalizar pedido".
- **Pagamento** (`src/views/PaymentView.vue`): endereço de exemplo no lugar do endereço do perfil; campo "Como podemos chamar você?", opcional, até 40 caracteres; `submit` (104-148) chama a store nova e trata os retornos da seção 3.3. A conferência local com o cardápio (112) continua só na primeira confirmação.
- **Aviso no pagamento:** "Esta loja é uma demonstração: nada será cobrado nem entregue. O pedido fica guardado por 7 dias e depois é apagado."
- **Confirmação** (`src/views/ConfirmationView.vue:33` e `48-50`): lê o pedido da store e aponta para `/orders`. Ao recarregar, busca no servidor. Hoje a tela só tem `v-if="order"` (linha 7) e ficaria em branco: ela ganha os estados carregando e não encontrado (leva a "Meus pedidos").
- **Meus pedidos:** reaproveita a lista de `ProfileView.vue:103-143` e o `OrderSummary`, com estilos em `pages/_orders.scss`. Pedidos antigos do `localStorage` não aparecem.
- **Testes:** serviço, store, rotas e cada retorno da seção 3.3, com o Supabase simulado; duas confirmações seguidas depois de `total_changed`; "Meus pedidos" sem nunca ter pedido. O build põe a biblioteca num arquivo próprio, e a Home, o Cardápio e o Carrinho não o baixam (rede do navegador).
- **Roteiro:** nasce o `.claude/e2e/cena.mjs` (seção 6).

**Etapa b pronta quando:** em 390 e 1440 px, do cardápio a "Meus pedidos" sem login, digitando no máximo o nome, com total igual ao da tela.

#### Etapa c: limpeza, servidor fora e vigia
- **Limpeza:** a segunda migração (seção 3.4), com a tarefa conferida em `cron.job`. Se o `get_advisors` citar `cron.job` ou `cron.job_run_details` no 0012, aceite e não mexa nelas: são da extensão. Os testes provam os dois lados do prazo:
  - pedido com 7 dias e 1 minuto some; com 6 dias e 23 horas fica;
  - identificação só com pedido vencido some; com um vencido e um novo, fica; sem pedido e criada agora, fica;
  - usuário que não é anônimo nunca é apagado.
- **Servidor fora do ar:** os avisos da seção 3.5 no pagamento, na confirmação e em "Meus pedidos", com "Tentar de novo".
- **Sair da tela durante o envio:** hoje isso cancela o pedido (`PaymentView.vue:108`); com o servidor, ele pode já ter chegado. Se a resposta `created` vier depois da saída, limpe o carrinho (se a assinatura ainda for a mesma), grave o `lastOrderId` e avise "Seu pedido foi recebido.", sem mudar de página.
- **Testes:** endereço do Supabase bloqueado, recarregar depois de um tempo esgotado sem duplicar o pedido, sair da tela durante o envio e abrir "Meus pedidos" com o visitante já apagado.
- **Vigia do servidor** (`.github/workflows/vigia-servidor.yml` + `scripts/vigia-servidor.mjs`):
  - `cron: '23 10 * * *'` (7h23 de Brasília, fora da hora cheia) e `workflow_dispatch`; o job só roda com `github.ref == 'refs/heads/main'`; `permissions: contents: read`; as mesmas actions fixadas por SHA do `deploy.yml`; Node puro, sem instalar dependências;
  - consulta `products` e `additionals` com a chave pública, quatro vezes com pausa curta. Até a fase 4, também compara nomes e preços com o `products.json` da `main`;
  - tenta três vezes antes de desistir. Sem resposta, com lista vazia ou com preço diferente, termina em erro, com `::error::` e um resumo em português;
  - selo do workflow no README, para a falha ficar visível sem depender de e-mail;
  - o `repo-config.test.js` confere SHA, permissão, `main` e minuto diferente de zero.

**Etapa c pronta quando:** a limpeza passa nos dois lados do prazo; com o Supabase bloqueado, a loja funciona e o carrinho não se perde; e o script do vigia, rodado à mão, passa com o servidor no ar e falha com o endereço errado.

| | |
|---|---|
| **Pronto quando** | As três etapas estão prontas e registradas no `PROGRESSO.md`. |
| **A sessão testa** | Os testes de cada etapa e o axe das telas novas em 390 e 1440. |
| **Só o Lucas confere** | Os passos da seção 4 e os textos do pagamento. |
| **Só depois de publicar** | Nada: esta fase **não vai para a `main`** sozinha. O vigia só roda na `main`, e até lá o projeto pode pausar; se pausar, é só retomar. |

### Fase 2b: o lado do dono
**Branch:** `claude/fase-2b-painel-demonstracao`, a partir da `develop` com a 2a.

**Banco:** terceira migração, com o `update (status)` da seção 3.2, depois da trava da seção 3.6.

**Site:**
- **Rotas:** sai o guard `requiresAdmin` (98-100 e 163-171). Só `/admin/orders` abre; `/admin`, `/admin/login`, `/admin/products`, `/admin/reports`, `/admin/profile` e `/admin/settings` levam a ela. A lista de telas abertas fica num lugar só, `src/utils/painelDemo.js`, usada pelo roteador, pela sidebar e pela busca.
- **Moldura do painel:** `SidebarAdmin.vue` mostra só as telas abertas, e "Sair" vira "Voltar para a loja". Em `TheNavbarAdmin.vue`, o menu do avatar dá lugar a um botão "Voltar para a loja", visível também em 390 sem abrir a gaveta.
- **Pedidos** (`src/views/admin/OrderManagement.vue`): os próprios primeiro, do mais novo ao mais antigo, depois os exemplos. Cada item mostra a personalização com o `describeItem` (`src/utils/formatters.js:65`), a observação e a forma de pagamento. Título "Pedido de Ana" ou "Seu pedido", com o número. Endereço de exemplo, sem telefone.
- **Store** (`src/stores/adminOrders.js`): junta os pedidos do servidor com os exemplos. Os exemplos passam ao formato dos itens reais, com nomes e preços do cardápio e pelo menos uma personalização. Só o status dos exemplos persiste, numa chave nova (`smash-burger:demo-status:v1`); a `smash-burger:admin-orders` antiga é removida, porque o formato mudou.
- **Mudar status:** para o próprio pedido, grava no servidor com `.eq('status', atual).select()`. Zero linhas não é erro para o Supabase, então trate como falha: recarregue o pedido e avise. Erro de rede volta o status na tela e avisa.
- **Ida e volta:** a confirmação e "Meus pedidos" ganham **"Ver como o dono recebe"**, que abre o painel no pedido. No painel, uma faixa diz "Você está no lado do dono. Esta é uma demonstração: só você vê os seus pedidos.", e cada pedido próprio tem **"Ver como cliente"**, que volta a ele em "Meus pedidos".

| | |
|---|---|
| **Pronto quando** | A cena da seção 1 roda inteira em 390 px e em 1440 px, com um toque em cada sentido. |
| **A sessão testa** | A cena no navegador contra o servidor real; dois visitantes que não se veem; o painel aberto direto, sem nunca ter pedido, mostrando só os exemplos e nenhum erro; tentativa de mudar total, dono ou status inválido; tentativa de mudar o status do pedido alheio; pedido já alterado em outra aba; teclado e axe. |
| **Só o Lucas confere** | Depois de publicar, a cena completa no próprio celular. É a condição da fase 6. |
| **Só depois de publicar** | A CSP no endereço real, o vigia do servidor e a limpeza após 7 dias. Confira o primeiro pedido real vencido no 8º dia. |

### Fase 3: "Quero um assim"
**Branch:** `claude/fase-3-quero-um-assim`.
- **Interruptor:** `src/config/convite.js`, com `SITE_NO_AR = false`, o endereço `https://dlk-systems.pages.dev/` e o deste repositório. Desligado: "Ver o projeto no GitHub", para `https://github.com/ledickmann/smash-burguer`. Ligado: "Quero um assim", para o site.
- **Convite:** `src/components/ConviteProjeto.vue`, no fluxo da página, sem cobrir nada. Aparece no painel quando algum pedido **próprio** já saiu de "Pendente", e em "Meus pedidos" quando há pelo menos um pedido. Nova aba, com o aviso acessível `NOVA_ABA`.
- **Contatos inventados:** em `src/utils/textosLoja.js:44-67`, WhatsApp, e-mail e endereço perdem os links. `src/utils/contatos.js` marca esses itens, e o `M3ItemSegmentado.vue` ganha o modo botão, que mostra: "Este contato é inventado: a loja é uma demonstração." Vale na Home (`M3SecaoOnde.vue`) e no rodapé (`M3Rodape.vue`). O acervo de `src/direcoes/` não muda.

| | |
|---|---|
| **Pronto quando** | O convite não aparece antes do pedido, e nenhum contato inventado abre aplicativo, e-mail ou mapa. |
| **A sessão testa** | O interruptor nas duas posições, a ausência de `wa.me`, `mailto:` e `google.com/maps` no `dist/`, teclado e axe. |
| **Só o Lucas confere** | O texto do convite e, quando o site dele estiver no ar, o pedido para ligar o interruptor. |
| **Só depois de publicar** | O link abrir no celular. |

### Fase 4: cardápio do servidor e rascunho
**Branch:** `claude/fase-4-cardapio-servidor`. Sem migração: as tabelas já existem.
- **Leitura:** `src/services/catalogService.js`, com `fetch` simples em `/rest/v1/products` e `/rest/v1/additionals`, cabeçalho `apikey` e prazo de 4 s. **Sem a biblioteca**, para a Home não ficar mais lenta. A busca começa depois da primeira pintura.
- **Reserva:** a tela abre com a última cópia boa (`smash-burger:menu:v1`) ou, sem ela, com o `products.json`. A resposta é conferida com `isCatalogProduct` (`src/utils/storedState.js:59`). Lista vazia ou inválida não substitui a cópia.
- **Separação das stores:** `src/stores/products.js` fica só com o publicado, mantendo os getters que a loja, o carrinho e o acervo usam. As edições (`addProduct`, `updateProduct`, `removeProduct`, `resetCatalog` e o limite de imagens) vão para `src/stores/catalogDraft.js`, com a chave atual `smash-burger:catalog`.
- **Base do rascunho:** parte da última cópia publicada e guarda o hash dela (o `versionOf` de `products.js`). Antes do hash, converta o `products.json` e a resposta do servidor para o mesmo formato (mesmos campos, mesma ordem, `ingredients ?? []`), senão cardápios iguais dão hashes diferentes. Quando o publicado muda de verdade, o rascunho é descartado e, se havia edição, aparece o aviso "O cardápio publicado mudou, e o seu rascunho recomeçou.", como já acontece hoje em silêncio.
- **Carrinho:** a conferência ao abrir usa a última cópia boa, para um produto que só existe no servidor não sair do carrinho antes da resposta. Depois da resposta, confere de novo.
- **Painel:** abrem Produtos e Configurações. `ProductManagement.vue:127`, `ModalProducts.vue:152` e `AdminSettings.vue:52` passam a usar o rascunho. O aviso de rascunho fica fixo no topo de Produtos. Em Configurações: "Descartar o rascunho" e "Restaurar os pedidos de exemplo".
- **Vigia:** deixa de comparar preços e só confere a resposta. O teste da migração contra o `products.json` continua.

| | |
|---|---|
| **Pronto quando** | Um preço alterado no Supabase aparece na loja sem publicar; editar no painel não muda a loja nem o pedido; com o servidor fora, a loja abre igual. |
| **A sessão testa** | As três situações, cardápio publicado que muda com rascunho aberto, `total_changed` com o cardápio antigo na tela, visitante que tenta gravar em `products` e `additionals` ou ler um produto inativo, produto inativo no carrinho, peso e LCP da Home iguais aos de antes e a biblioteca fora da Home. |
| **Só o Lucas confere** | Alterar um preço no Table Editor, ver na loja e voltar o valor. |
| **Só depois de publicar** | O mesmo teste no site no ar. Só então ele pode alterar preços. |

### Fase 5: números (pode ser cortada)
**Branch:** `claude/fase-5-numeros`. Nenhuma fase depende dela. Cortada, Painel e Relatórios continuam fechados.
- **Cálculo:** `src/utils/vendas.js`, puro: vendas, total de pedidos, ticket médio e mais vendidos, a partir da mesma lista da tela Pedidos. Sai o `src/utils/salesSample.js`.
- **Exemplos:** passam de 2 para cerca de 10 pedidos, para os números fazerem sentido, todos com preços do cardápio.
- **Telas:** `AdminDashboard.vue` e `SalesReports.vue` leem o cálculo. Sai o cartão "Gráfico indisponível" (`AdminDashboard.vue:14-21`). Aviso fixo: "Os números somam pedidos de exemplo e os seus." As duas telas entram na lista do `painelDemo.js`, e `/admin` passa a abrir o Painel.

| | |
|---|---|
| **Pronto quando** | Um pedido novo muda os quatro números, e a soma bate com a tela Pedidos. |
| **A sessão testa** | O cálculo com listas conhecidas, zero pedidos e servidor fora (só exemplos). |
| **Só o Lucas confere** | Se os números fazem sentido para um dono de negócio. |
| **Só depois de publicar** | Nada além do visual no celular. |

### Fase 6: remoção das contas
**Condição:** o Lucas testou a cena publicada no celular **e** pediu esta fase.
**Branch:** `claude/fase-6-remove-contas`.
- **Telas:** `src/views/auth/`, `LoginAdminView.vue`, `AdminProfile.vue`, `UserProfileBar.vue`, as folhas delas e a imagem `background-admin-login`.
- **Lógica:** `authServices.js`, `adminAuthServices.js`, `userStore.js`, `adminStore.js`, `authHandlers.js`, `password.js`, `useAdminLogout.js`, `useCepLookup.js`, `useManualAddress.js`, `validators.js`, a parte sem uso de `masks.js` e do `FormGroup.vue` e o `isOrder` e o `isAdminOrder` de `storedState.js`. O `useFormValidation.js` fica: o `ModalProducts.vue` o usa.
- **CSP:** saem `viacep.com.br` e `brasilapi.com.br`.
- **Navegadores antigos:** ao abrir, o site apaga `smash-burger:account`, `smash-burger:session`, `user`, `admin` e `smash-burger:admin-session`. Entra no lugar do `migrateLegacyAccount()` em `src/main.js:15`.
- **Acervo:** `src/direcoes/compartilhado/useLinksPrincipais.js` usa a `userStore`. Troque só isso pelo link fixo "Entrar", como nos desenhos. É a única mudança no acervo.
- Os redirecionamentos dos endereços antigos ficam.

| | |
|---|---|
| **Pronto quando** | Nenhuma referência ao código removido, `dist/` sem senha, CEP ou login, e a cena continua inteira. |
| **A sessão testa** | Buscas, testes, build, acervo no `yarn dev` e um navegador com dados antigos que sai limpo. |
| **Só o Lucas confere** | O pedido para começar. |
| **Só depois de publicar** | Os endereços antigos levando a "Meus pedidos". |

## 6. Verificação de ponta a ponta

```bash
export COREPACK_NPM_REGISTRY=https://registry.npmjs.org
corepack yarn@3.8.7 install --immutable
corepack yarn@3.8.7 build
npx vitest run
npx eslint .
corepack yarn@3.8.7 preview --port 4173 --strictPort
```

Com o preview no ar, rode os scripts de `.claude/e2e/` (modo de usar no README da pasta) e um roteiro novo, `.claude/e2e/cena.mjs`, criado na 2a (passos 1, 4 e 5) e completado na 2b:
1. Home, adicionar um lanche sem cebola e com bacon, carrinho, pagamento, confirmar.
2. "Ver como o dono recebe": o pedido aparece com a personalização e o total certos.
3. Avançar para "Em preparo", "Ver como cliente": o andamento mudou.
4. Outro navegador limpo não vê esse pedido.
5. Com o endereço do Supabase bloqueado: a loja abre, o carrinho fica e o aviso aparece.

Os pedidos de teste ficam no banco real e somem em 7 dias. Se uma mudança de dependência entrar, rode também `corepack yarn install --immutable --check-cache`.

## 7. Riscos

| Risco | O que o plano faz |
|---|---|
| O Supabase pausa por pouco uso | Vigia diário, aviso por e-mail do Supabase e loja que funciona sem servidor. Uma consulta diária deve bastar, mas o Supabase não promete um número. |
| Robô criando pedidos | Uma rede cria até 30 identificações por hora, ou 300 pedidos; encher os 10.000 levaria mais de um dia. Se acontecer, todos veem "demonstração cheia": apague os visitantes do robô, com o OK do Lucas, e proponha um captcha. |
| Muita gente na mesma rede | O limite por IP pode barrar visitantes novos num evento. Dá para aumentar em Authentication > Rate Limits. |
| Publicar a 2a sem a 2b | A `develop` não vai para a `main` entre as duas, nem por causa de um PR do Dependabot. |
| Preços diferentes | Teste no repositório, comparação diária do vigia, conferência na hora do pedido e o combinado de não alterar preços até a fase 4. |
| Biblioteca pesada no pagamento | Carregada à parte. Meça o tamanho na 2a e registre no PR. |
| O SQL do plano nunca rodou no Supabase | A etapa a da fase 2a prova tudo antes de qualquer tela. |
| Teste local em Postgres 16 e servidor em 17 | Os mesmos testes rodam no projeto real, com `rollback`. |
| Mexer no projeto errado da organização | A trava da seção 3.6 antes de cada comando. |
| Voltar atrás | Até a fase 6, desfazer é reverter o merge: as telas e os dados antigos ainda existem. |

## 8. Decisões tomadas sem perguntar

- Um pedido é uma linha só, com os itens em JSON: menos tabelas e regras.
- Os pedidos de exemplo ficam no site, e não no servidor.
- Os pedidos começam no número 1001 e são sequenciais para todos.
- A limpeza roda de hora em hora, com folga de 1 dia para identificação sem pedido.
- Limites de 10 pedidos por visitante em 24 horas, 10.000 no total e 20 linhas por pedido.
- Quando o cardápio publicado muda, o rascunho recomeça.
- O visitante pode levar o status dos próprios pedidos a qualquer etapa pelo servidor; a tela só avança.
- Configurações abre na fase 4, porque é onde se descarta o rascunho.
- O `@fortawesome/free-brands-svg-icons` sai junto com o `vue3-carousel`.
- O provedor de e-mail e o registro de auditoria no banco ficam desligados no Supabase.

## 9. Orquestração

- Você comanda, escreve o código na construção e responde pelo resultado. Use até 2 agentes ao mesmo tempo, ou 3 se precisar, só para conferir.
- Nesta sessão, um agente que não viu a nossa conversa critica o plano antes de eu ler, em no máximo duas rodadas.
- Na construção, um agente que não escreveu o código confere cada fase contra o plano e usa o site no navegador, em 390 e 1440 px. Outro testa as regras do banco, tentando ler e gravar o que não deveria.
- Quem confere não edita. Devolve só o que afeta o funcionamento, a segurança ou o combinado, com a prova, sem questão de estilo.
- Cada fase tem a sua própria branch e o seu PR para a develop.
- Para economizar uso: o agente que testa o banco só entra nas fases 2a, 2b e 4.

## 10. Limites

- O CLAUDE.md do projeto continua valendo: fluxo de Git, dependências, tokens e testes.
- O repositório é público: nada de senha, chave secreta, telefone ou dado pessoal no código, no plano ou em captura.
- Só serviço grátis e de código aberto. Se um passo pedir cartão ou puder gerar cobrança, pare e me avise.
- PR e merge são meus, porque o merge na main publica o site.
- Nunca ponha o link da sessão do Claude Code em commit, PR ou comentário.
- Fora do escopo: o Mãos de Tesoura e o meu site profissional.

## 11. Autonomia

Decida sozinho só o que é pequeno e fácil de desfazer. Pare e pergunte antes de mudar a arquitetura, trazer tecnologia nova além do Supabase, apagar, publicar ou sair do combinado. Depois de três tentativas sem passar na mesma verificação, pare e conte o que tentou. No fim, conte o que decidiu sem me perguntar.

**Como isso se aplica aqui:**
- Aplicar no projeto `smash-burger` as migrações descritas neste plano está combinado, sempre depois da trava da seção 3.6. Corrigir o SQL quando um teste mostrar que ele está errado também, com o motivo no `PROGRESSO.md`. Migração que apague tabela, coluna ou dados, ou qualquer mudança no banco depois da publicação que não esteja aqui, precisa do OK do Lucas.
- No fim de cada fase: `PROGRESSO.md` preenchido, push na branch da fase, título e descrição do PR prontos no texto da conversa, e parar. Na 2a, o push é feito também no fim de cada etapa.
- Perguntas ao Lucas: uma por mensagem, no texto, com 2 a 4 opções e a recomendada, sem caixa de opções.
