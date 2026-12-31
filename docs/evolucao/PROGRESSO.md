# Progresso do plano de evolução

A memória de uma sessão para a outra. O plano é o [PLAN.md](./PLAN.md); o formato deste arquivo está na seção 5.0 dele. O repositório é público: nada de senha, chave secreta, dado pessoal ou link de sessão aqui.

| Fase | Situação | Branch |
|---|---|---|
| 1. Etapas 11 e 12 do visual | **pronta** e publicada em 27/12/2026 (PRs #68 e #69), junto com as correções de dependências (#70 e #71) | `claude/fase-1-limpeza-visual` |
| 2a. Pedir sem conta | **pronta**, na `develop` desde 30/12/2026 (PR #73). Só vai para a `main` junto com a 2b | `claude/fase-2a-pedido-sem-conta` |
| 2b. O lado do dono | **pronta** em 30/12/2026, à espera do PR para a `develop`. Vai para a `main` junto com a 2a | `claude/fase-2b-painel-demonstracao` |
| 3 em diante | não começou | — |

## Fase 1: etapas 11 e 12 do visual (27/12/2026)

### Pronto quando

| Item | Resultado | Prova | Commit |
|---|---|---|---|
| Buscas da §13.2, corrigidas, dão zero | **passou** | As 14 buscas do bloco da §13.2 do `SPEC-material.md`, rodadas como estão escritas lá: 0 linhas em cada uma | `9d9d5f7` |
| axe com 0 violações em 1440 e 390 | **passou** | `axe-scan.mjs todos 1440,390,1024`, com e sem movimento reduzido: 63 telas e estados × 3 larguras × 2 = 378 medições, 0 violações, 0 erros de CSP, sem rolagem horizontal | `9d9d5f7` |
| Home até 1,5 MB no celular | **passou** | `perf.mjs`: 0,81 MB em 390 (densidade 3), com a Roboto; a foto do hero é a LCP | `9d9d5f7` |
| Fluxo do pedido | **passou** | `flow.mjs`: 56 conferências em 390 e 55 em 1440, 0 falhas | `9d9d5f7` |
| Teclado | **passou** | `keyboard.mjs` com `KB_ALTURA` 844, 830 e 800: 198 conferências em cada, 0 falhas | `9d9d5f7` |
| Acervo | **passou** | As três Homes e o índice, em 1440 e 390, contra o servidor de antes da fase: 0 pixel de diferença, nenhuma diferença de cor, fonte, tamanho, borda ou sombra em cada elemento e o mesmo anel nas 153 paradas do Tab medidas por largura. Na primeira medição, em `5279d13`, tinha falhado (ver Decisões) | `80d2e08` |

### A sessão testou (§13)

| Item | Resultado |
|---|---|
| Build, lint e testes | build sem avisos; `npx eslint .` com 0 erros; 897 testes em 80 arquivos, todos verdes |
| Dependências | `corepack yarn install --immutable --check-cache` terminou bem no Linux |
| `dist/` | nenhuma menção a `direcoes`, `data-direcao`, "provisório", `--esq-`, `--neu-` ou às fontes do acervo; JS de 354 para 351 kB, CSS de 161 para 159 kB |
| Visual igual ao de antes | 246 capturas (loja e painel, 1440, 1024 e 390) comparadas pixel a pixel com o build anterior: só a tela 404 em 390 px mudou, 1 px na altura |
| Anel de foco | 466 paradas do Tab em 16 rotas, 1440 e 390: cor, largura e recuo iguais aos de antes |
| Micro-interações, painel, lacunas e contraste | `micro-final.mjs` 35, `check-admin.mjs` 53, `lacunas.mjs` 17 e `tokens-contrast.mjs` 103 pares, 0 falhas |
| Passeio em vídeo | `video-tour.mjs celular` (75 s) e `desktop` (59 s) vão até o fim |
| Acervo e loja na mesma sessão | 32 conferências indo e voltando entre as Homes, o índice e a loja, em 1440 e 390: nada do acervo fica na loja, e o contrário também não |

### Decisões

O que mudou em relação ao plano, com o motivo. O Lucas aprovou todas em 27/12/2026.

- **Exceção ao "o acervo não muda", autorizada pelo Lucas só para isto:** um bloco no fim de `src/direcoes/_tokens.scss`. O plano pedia para trocar os apelidos do `body`, do anel e do skip link e, ao mesmo tempo, que o acervo não mudasse; as Homes dele pintam a página redefinindo esses apelidos. Sem o bloco, o neumorfismo perdia o kraft e a Nunito, o esqueumorfismo perdia a Courier em parte dos textos, e o anel do "Ver cardápio" do Material caía para 1,00:1. Vale só para as três Homes e só no `yarn dev`: o `dist/` é idêntico com e sem ele. O teste de isolamento não mudou. Registrada na §11.4 do `SPEC-material.md` e no `CLAUDE.md`; teste: `src/direcoes/__tests__/pagina.test.js`.
- **`--focus-color`:** a regra global do anel lê esta propriedade, e não o papel direto. A prensa do hero redefinia o `--color-focus` para o anel ficar branco sobre o disco verde; com `--m3-secondary` direto na regra, o anel do "Ver cardápio" sumiria. Testes: `estilos-base.test.js` e a conferência nova do `keyboard.mjs`.
- **`--m3-titulo-pagina` e `--m3-titulo-pagina-linha`:** o tamanho fluido do `h1` (o antigo `--text-page`) não tem papel no M3. O valor é o mesmo; mudou o nome.
- **Buscas da §13.2:** além das três correções previstas, duas estavam quebradas. O `--` antes do padrão fazia o `rg` ler os `--glob` como pastas. Com o `-e`, apareceu um caso legítimo, que virou exceção nomeada: o painel zera a `--m3-barra-reserva`, porque não tem a barra flutuante.
- **Contraste:** de 106 para 103 pares. Saíram os três do campo com fundo (`--color-input`), que não existe desde a etapa 8; só não eram reprovados pelo `conta-estilo.test.js` porque usavam o apelido.
- **Movimento reduzido:** saíram do `_motion.scss` as classes dos componentes apagados (`.add-btn__*`, `.odo__digit`, `.product-card`).
- **Teste novo dos ícones:** o `fontawesome.test.js` reprova ícone registrado sem uso e ícone pedido sem registro.
- **Scripts de e2e:** o README deles passou a usar o Playwright já instalado no container (a versão fixada lá não achava o navegador), e o `axe-scan.mjs` espera o aviso parar antes de medir os botões de 44 px.

### Conferência independente

Um agente que não escreveu o código conferiu a fase contra o plano e usou o site em 390 e 1440, por clique e por teclado. Loja e painel passaram: o CSS dos dois builds, com os tokens resolvidos, difere em 4 de 3472 declarações, todas esperadas; os arquivos apagados são só os autorizados; nada sensível no diff nem nos commits. Achou o mesmo problema do acervo e mais nenhum defeito.

Depois da correção (`80d2e08`), o mesmo agente reconferiu o acervo: 0 diferenças de estilo, de posição e de anel nas quatro páginas, em 1440 e 390; o bloco não vaza ao navegar na mesma aba; o `dist/` não tem nada dele; e os dois testes de isolamento estão iguais aos de antes da fase. Sem achados.

### Pendente

- **Só o Lucas confere:** as capturas no PR e se o visual está como ele aprovou.
- **Só depois de publicar:** o site no ar igual ao preview. Esta fase pode ser publicada sozinha.
- **Não testado aqui:** a consulta real de CEP. A rede do container bloqueia o ViaCEP, então os roteiros usam uma resposta simulada. A fase não mexeu nesse código.
- **Ficou para depois:**
  - `--dur-instant`: sem uso na produção, mas o acervo o usa e o plano não manda apagar. Ficou.
  - `PARES_TELAS_BRASA`, em `src/utils/contraste.js`: ainda mede um par do botão antigo, que já saiu. Não atrapalha.
  - A classe `.divider`, em `base/_utilities.scss`: só o rodapé antigo a usava. O plano manda trocar o token, não apagar.
  - `Address` volta às buscas da §13.2 na fase 6.
  - Para a sessão da fase 6: a troca do link em `useLinksPrincipais.js` deixa de ser a única mudança no acervo, por causa do bloco acima.

## Fase 2a: pedir sem conta

**Projeto no Supabase:** `smash-burger`, id `angujojpwssxkjwxrehb`, São Paulo, Postgres 17. É o mesmo id do `src/config/supabase.js` (trava da seção 3.6).

### Etapa a: a prova (27/12/2026)

#### Pronto quando

| Item | Resultado | Prova | Commit |
|---|---|---|---|
| Um pedido real foi criado e lido no servidor, com o total certo, incluindo adicionais | **passou** | `node supabase/tests/prova-visitantes.mjs`: 18 de 18, `OK (pedido 1029)`. (25,99 + 2 × 3,50 + 2,50) × 2 + 4,99 = 75,97. O `ordersService.js`, usado num Chromium contra o servidor real, criou e leu o pedido 1030: a tela tinha `30.979999999999997` e o servidor gravou 30,98 | `b7bf421` |
| O visitante B não encontra o pedido do A, nem pelo número; quem não tem identificação não lê nenhum | **passou** | Mesma prova: B recebe lista vazia pelo número e na lista; sem identificação, `42501` para ler e para pedir | `b7bf421` |
| Total diferente não grava, e o mesmo envio repetido não cria dois pedidos | **passou** | Mesma prova: `total_changed` com 75,97 e a lista igual; dois envios simultâneos e um terceiro depois devolvem o mesmo pedido | `b7bf421` |
| Os testes do banco passam no projeto real e no local | **passou** | `supabase/tests/*.sql`: 130 de 130 (50, 66 e 14) no Postgres 16.16, no 17.12 e no projeto real, dentro de `begin … rollback`. Depois deles, no real, 0 pedidos a mais e a numeração intacta | `b7bf421` |
| Os avisos de segurança do Supabase são só os previstos no plano | **passou, com um aviso a mais aceito pelo Lucas** | `get_advisors`: 0029 no `place_order` e 0012 em `orders`, previstos, e "Leaked Password Protection Disabled", que o plano não previa. Ver "Decisões" | `b7bf421` |
| Build, lint e a suíte inteira passam, e o site continua igual | **passou** | `vite build` sem avisos; `npx eslint .` com 0 erros; 945 testes em 83 arquivos; `diff -rq` entre o `dist/` de antes da etapa e o atual: nenhuma diferença | `b7bf421` |

#### A sessão testou

| Item | Resultado |
|---|---|
| Migrações no servidor | as três têm o mesmo md5 do arquivo do repositório (`4ac457dc…`, `63635f4c…` e `8d6a9b38…`), e o nome do arquivo usa a versão que o servidor registrou |
| Os testes pegam defeito? | 26 defeitos plantados na primeira migração e 11 no serviço, um de cada vez: todos pegos. Um do serviço passou na primeira rodada, e o teste foi apertado |
| Teto de 10.000 com 40 visitantes simultâneos | antes da correção, 10.023 e 10.039 pedidos; depois, 10.000 nos dois Postgres (1 criado, 39 recusados) |
| Login anônimo com o gatilho em `auth.users` | login, renovação da sessão e pedido (1018) funcionam no servidor real; o que o visitante manda guardar vira `{}` |
| Dependência | `@supabase/supabase-js` 2.120.1, publicada havia 11,9 dias (a 2.121.0 tinha 5,9). Entraram 8 zips; nenhum saiu, e os 6 de Linux continuam. `corepack yarn install --immutable --check-cache` terminou bem num contêiner `node:22`. `lockfile-audit.py` e `yarn npm audit`: nada |
| Peso | a biblioteca fica num arquivo próprio, sob demanda: 233,6 kB, 61,2 kB com gzip. Nenhuma tela a carrega ainda |

#### Decisões

O que mudou em relação ao plano, com o motivo.

- **Postgres local em Docker, no 16 e no 17:** esta sessão rodou no Windows. O 17 entrou por ser a versão do servidor. O local imita também o papel `postgres` sem superusuário (`supabase/local/auth-simulado.sql`).
- **Três migrações nesta etapa, e não uma:** a segunda corrige o que o teste de segurança achou depois de a primeira estar aplicada, e a terceira corrige um defeito da segunda. A limpeza e a mudança de status passam a ser a quarta e a quinta.
- **Sequência dos pedidos:** a migração também tira de `anon` e `authenticated` o acesso padrão às sequências. Sem isso, num projeto com as permissões antigas do Supabase, um visitante poderia pular a numeração. Teste: `01_acesso.sql`, item 2.
- **Teto de 10.000:** a contagem foi para logo antes de gravar e, a partir de 9.900 pedidos, usa uma trava comum a todos. Com a trava só por visitante, envios simultâneos passavam do teto. A trava comum não vale sempre porque só solta no fim da transação, e quem pede consegue esticá-la com um filtro lento na URL: na segunda migração, um visitante sozinho atrasava os pedidos de todos em segundos. Acima de 9.900 esse atraso ainda é possível, mas ali a demonstração já está quase cheia. Testes: `03_limites.sql`, itens 6 e 10.
- **Pedido vencido:** o `place_order` apaga o pedido do próprio visitante com 7 dias ou mais quando o mesmo envio se repete, e cria outro. Antes, ele voltava inteiro por esse caminho, contra a regra dos 7 dias. Testes: `02_place_order.sql`, itens 62 a 64.
- **Gatilho em `auth.users`, aprovado pelo Lucas em 27/12/2026:** o Supabase deixa o visitante gravar texto livre no próprio cadastro, e 1 MB foi aceito no servidor real. Daria para encher os 500 MB, que são da organização inteira, sem fazer pedido. O gatilho esvazia o campo dos anônimos. Testes: `01_acesso.sql`, itens 48 a 50.
- **Produto que não existe é `invalid`, e não `unavailable`:** sem linha no banco, não há nome para mostrar. O plano manda desmarcar `active` em vez de apagar.
- **Renovação da sessão:** só o 400, que é a recusa do serviço de login, encerra o visitante. A biblioteca também o apagaria com 429 (rede congestionada), 540 (projeto pausado) ou 401 e 403 vindos da rede, e a pessoa perderia os pedidos (seção 3.5).
- **Terceiro aviso do Supabase, aceito pelo Lucas em 27/12/2026:** "Leaked Password Protection Disabled" pede para recusar senhas vazadas. O projeto não tem senha: só o login anônimo está ligado, e nenhum usuário tem e-mail ou senha. A proteção só existe no plano pago. Se um login com senha for ligado um dia, o aceite deixa de valer.
- **Prazo de 10 s em dois lugares:** cancela cada chamada e também a etapa inteira, porque sem rede a biblioteca insiste na renovação por até 30 s.
- **Testes do banco numa saída só:** cada arquivo junta as linhas do pgTAP e as mostra no fim, porque o conector só devolve o último resultado. O `restart` da numeração no começo é desfeito pelo `rollback`; sem ele, cada rodada gastaria números de pedidos.

#### Conferência independente

Dois agentes que não escreveram o código.

- **Contra o plano e no site:** 10 telas em 390 e 1440 px, comparadas com o build de antes da etapa: captura, HTML e rede iguais, 0 erros no console, 0 violações de CSP e nenhuma chamada ao Supabase. `flow.mjs`, `check-admin.mjs` e `lacunas.mjs` sem falhas. Achou dois defeitos no `ordersService.js`, corrigidos em `d22a15b`. Na reconferência, os dois passaram, e uma ponta que sobrou foi corrigida em `e1bbd0f`.
- **Ataque só com a chave pública:** não conseguiu ler, alterar nem apagar pedido alheio, mudar preço ou total, inserir direto, forjar token ou criar conta. Achou quatro pontos; três foram corrigidos em `786da16`, e o quarto está em "Pendente". Na reconferência, as três correções seguraram, mas a do teto tinha aberto o atraso descrito em "Decisões", corrigido em `b7bf421`. Na última rodada, no servidor real, o pedido de quem esperava caiu de 3.078 ms para 115 ms, e as corridas locais pararam em 10.000 exatos.

#### Pendente

- **Só o Lucas confere, opcional:** o Realtime aceita mensagens de quem tem a chave pública. Não expõe dados, e o site não o usa; dá para desligar o acesso público nas configurações do Realtime.
- **Dados de teste no servidor:** os pedidos e visitantes desta etapa saem pela limpeza, a partir de 03/01/2027.
- **Não provado no servidor real:** o visitante apagado com a sessão ainda no navegador. Provado na etapa c, com a limpeza.
- **Para a etapa b (feito):** o rótulo da forma de pagamento e a chave `smash-burger:visitor` nas listas do README e do `CLAUDE.md`.
- **Para a etapa c (feito):** depois de uma falha ao renovar a sessão, a biblioteca repete a falha guardada por até 60 s. O "Tentar de novo" pode demorar esse tempo para funcionar.
- **Para a fase 4:** o retorno `unavailable` traz o nome do produto inativo, como o plano pede. Quem testar números descobre o nome de um produto escondido; o preço, não. Hoje não há produto inativo.

### Etapa b: as telas (27/12/2026)

#### Pronto quando

Todas as provas são do build do commit `f504908`.

| Item | Resultado | Prova |
|---|---|---|
| Em 390 e 1440 px, um visitante novo vai do cardápio a "Meus pedidos" sem login, digitando no máximo o nome, num pedido real com total igual ao da tela | **passou** | `node cena.mjs`, no servidor real: 24 de 24, `CENA OK`. Em 390, só o nome ("Ana"), pedido 1039; em 1440, sem digitar nada, pedido 1038. Tela R$ 24,40 e servidor R$ 24,40 nos dois |
| Cada retorno da seção 3.3 mostra a mensagem do plano, e duas confirmações seguidas depois de `total_changed` funcionam | **passou** | `npx vitest run src/__tests__/PaymentView.test.js`: 35 de 35, um caso por retorno. `flow.mjs`: R$ 31,49, depois R$ 29,49, e o pedido sai. O agente independente provocou cada retorno no navegador e comparou os textos com o plano |
| Recarregar a confirmação mostra o pedido, e clicar duas vezes em confirmar não cria dois | **passou** | `cena.mjs`, no servidor real: dois cliques, um pedido só na lista, e o mesmo pedido depois de recarregar. `flow.mjs`: dois cliques, um envio |
| `/login`, `/register` e `/profile` levam a `/orders`, e "Meus pedidos" de quem nunca pediu mostra a lista vazia, sem erro | **passou** | `flow.mjs` e `router.test.js`, também com query e âncora. Lista vazia com 0 chamadas ao servidor |
| Outro navegador limpo não vê o pedido | **passou** | `cena.mjs`, no servidor real: lista vazia, e "Não encontramos esse pedido" mesmo com o número gravado à mão. Os visitantes de 390 e de 1440 também não se veem |
| A Home, o Cardápio e o Carrinho não baixam a biblioteca do Supabase | **passou** | `perf.mjs`: 0 arquivos e 0 chamadas nas três. "Meus pedidos" de quem já pediu, como controle: 1 arquivo e 1 chamada |
| O axe dá 0 violações nas telas novas e alteradas, sem erro de CSP no console | **passou** | `axe-scan.mjs todos 1440,390`, com e sem movimento reduzido: 60 telas e estados (39 da loja, 21 do painel), 0 violações e 0 erros de CSP |
| Build, lint, a suíte inteira e os roteiros de `.claude/e2e` passam | **passou** | `vite build` sem avisos; `npx eslint .` com 0 erros; 1018 testes em 86 arquivos. `flow` 63 em 390 e 62 em 1440; `keyboard` 184 em cada altura (844, 830 e 800); `lacunas` 17; `micro-final` 35; `check-admin` 53; `perf` 15; `tokens-contrast` 99 pares; `video-tour` até o fim nos dois formatos. 0 falhas |

Também: as 14 buscas da §13.2 do `SPEC-material.md` dão 0, e o `dist/` não tem nada das direções visuais.

#### Conferências que saíram dos roteiros

Saíram porque a tela não tem mais rota, e não porque falharam.

| Roteiro | Saíram | No lugar |
|---|---|---|
| `flow.mjs` | 15: cadastro com CEP, login com senha errada e certa, "Entrar e finalizar", sair e entrar de novo, pedidos no perfil | 22: carrinho com um botão, aviso e endereço de exemplo, `total_changed` duas vezes, dois cliques, nome no pedido, confirmação recarregada, "Meus pedidos", "Atualizar", os endereços antigos, a lista vazia, a confirmação que não abre e o pagamento reaberto |
| `keyboard.mjs` | 46: varredura do foco no perfil, no login, no cadastro, no carrinho do visitante e no pagamento sem endereço; Tab no cadastro; aviso no perfil; "Excluir conta?" | 32: a mesma varredura em "Meus pedidos" (com e sem pedido), na confirmação sem o pedido, no carrinho com três itens e no pagamento preenchido; Tab no pagamento; aviso de falha sobre o "Confirmar pedido", com a mutação; "Atualizar" e "Ver itens" |
| `lacunas.mjs` | 4: dois guards com `redirect` e o carregando do login | 4: o redirecionamento, o pagamento sem conta e o carregando do pagamento |
| `axe-scan.mjs` | 17 telas de conta | 14 telas de pagamento, confirmação e "Meus pedidos" |

**Sem equivalente no caminho novo:** a ordem do Tab e o banner de erro do cadastro, "salvar pelo mouse não rola" do perfil e o "Excluir conta?". O mesmo diálogo continua conferido no "Excluir produto?", e o banner, no login do painel. Os testes unitários das telas de conta continuam.

#### Decisões

O que mudou em relação ao plano ou não estava nele.

- **Resposta que chega com o pagamento reaberto:** vai para a confirmação, mesmo se a pessoa já confirmou de novo. O plano, na etapa c, manda avisar "sem mudar de página" quem saiu da tela; quem voltou ao pagamento ficaria num total de R$ 0,00.
- **Confirmação que não abre** (rede caída, ou site republicado com a aba aberta): a tela diz que o pedido foi recebido, o endereço passa a ser o da confirmação e o botão vira "Ver pedido", que recarrega a página.
- **Dois envios ao mesmo tempo:** a resposta de um só apaga o envio pendente e esvazia o carrinho se o pendente ainda for o dele. Respondido depois do seguinte, ele não vira o último pedido.
- **Carrinho de quem sai durante o envio:** a store já o esvazia quando o pedido é criado, se as escolhas não mudaram. Só o aviso "Seu pedido foi recebido." ficou para a etapa c.
- **Servidor fora:** o pagamento já usa o texto da seção 3.5; "Meus pedidos" e a confirmação dizem que não conseguiram carregar. O "Tentar de novo" é da etapa c.
- **"Atualizar" e a volta para a aba** buscam de novo já nesta etapa (seção 3.5).
- **Id do envio:** 32 caracteres, sem hífens, pelo `crypto.getRandomValues`. O `crypto.randomUUID` não existe por HTTP num IP da rede, como no celular durante o `yarn dev --host`.
- **"Continuar comprando" saiu do carrinho:** o plano pede um botão só.
- **Endereço de exemplo:** Rua do Exemplo, 123, Centro, Navegantes/SC. Não vai ao servidor.
- **Código em comum:** `versionOf`, do `src/stores/products.js`, virou `shortHash` em `src/utils/hash.js`, porque a assinatura do envio usa o mesmo cálculo. As formas de pagamento foram para `src/utils/paymentMethods.js`.
- **Contraste:** de 103 para 99 pares. Saíram os quatro do botão "Adicionar endereço", que não existe mais.
- **Roteiros com o servidor simulado** (`supabase-simulado.mjs`), para não gastar o limite do real. O `axe-scan.mjs` e o `keyboard.mjs` agora se dividem em processos (`SCAN_PARTE` e `KB_PARTE`).

#### Conferência independente

Um agente que não escreveu o código comparou a etapa com o plano e usou o site em Chromium e WebKit, em 390 e 1440 px, com roteiros próprios. Fez 3 pedidos no servidor real (1033 a 1035); o resto foi simulado.

- **Primeira rodada:** o caminho combinado passou, sem defeito de segurança. Achou três defeitos com rede lenta ou com o site republicado, corrigidos em `4d7250c`:
  1. a resposta de um envio antigo apagava o envio pendente do seguinte, que, repetido, criava um segundo pedido;
  2. se o arquivo da confirmação não baixava, a tela ficava em "Enviando pedido…" para sempre, com o pedido já criado;
  3. a resposta que chegava com o pagamento reaberto deixava a tela em R$ 0,00.
- **Reconferência:** os dois primeiros resolvidos. Do terceiro sobrou uma variante: a pessoa confirma de novo, a primeira resposta chega e a segunda se perde. A tela dizia "Seu carrinho está guardado" com o pedido já criado. Corrigida em `f504908`.
- **Depois da última correção,** quem rodou foi a sessão que escreveu o código, com o roteiro do agente sem mudança: 0 falhas em Chromium e WebKit, em 390 e 1440.

Cada correção tem teste que falhou antes dela, em `orders.test.js` e `PaymentView.test.js`, e uma conferência no `flow.mjs`.

#### Pendente

- **Textos:** o Lucas aprovou todos como estão, em 27/12/2026. Não mude nenhum sem perguntar.
- **Só o Lucas confere:** o visual das telas.
- **Dados de teste no servidor:** os pedidos 1031 a 1039 são desta etapa, com nomes fictícios.
- **Para a etapa c (feito):**
  - o aviso "Seu pedido foi recebido." a quem saiu durante o envio;
  - com o relógio do celular atrasado em horas, a biblioteca pode mandar uma sessão vencida, e o servidor a recusaria com 401. A tela diria "Não conseguimos enviar…". É suspeita: o 401 foi provado, a causa não;
  - com `smash-burger:visitor` editado à mão com caracteres inválidos, o pedido falha até a pessoa limpar os dados do site.
- **Para a fase 4:** onde o plano cita `versionOf`, leia `shortHash`.
- **`keyboard.mjs`:** o número de controles medidos no anel de foco da Home varia de uma rodada para outra (de 4 a 15), e já variava antes. Nenhum falhou.

### Etapa c: limpeza, servidor fora e vigia (27 a 30/12/2026)

#### Pronto quando

| Item | Resultado | Prova |
|---|---|---|
| Pedido com 7 dias e 1 minuto some, e com 6 dias e 23 horas fica; visitante com pedido no prazo nunca é apagado, nem usuário que não é anônimo | **passou** | `supabase/tests/04_limpeza.sql`, com a quinta migração: 28 de 28 no Postgres 16.16, no 17.12 e no projeto real, dentro de `begin … rollback`. Inclui 7 dias exatos (some) e 1 segundo antes (fica) |
| A tarefa está agendada no projeto real, rodou uma vez sem erro, e nenhum visitante consegue chamá-la | **passou** | Com a quinta migração, aplicada às 22:23 UTC de 30/12: a primeira execução, a das 23:17:00 UTC, saiu `succeeded` em `cron.job_run_details`, em 28 ms. Nas 80 do histórico, 0 sem sucesso. Com a quarta, `cron.job`: `limpa-demonstracao`, `17 * * * *`, ativa. `cron.job_run_details`: 16:17:00 UTC, `succeeded`, 39 ms. Levou só o pedido 1042, com o visitante e a sessão dele, que a sessão tinha criado e envelhecido para isto; os outros 45 ficaram. `anon` e visitante recebem `42501` na função e em todo o esquema `cron` |
| Com o Supabase bloqueado, a loja funciona, o carrinho não se perde, e o "Tentar de novo" funciona quando ele volta | **passou** | `node cena.mjs`, no servidor real, em `59cc100` e com a quinta migração: 36 de 36, `CENA OK`. Passo 5: pedidos 1066 e 1067, feitos pelo "Tentar de novo". `flow.mjs`, com o servidor simulado: 0 falhas |
| Quem sai da tela durante o envio recebe o aviso, sem mudar de página e sem pedido em dobro | **passou** | `flow.mjs`, em `59cc100`: "Seu pedido foi recebido." na Home, 1 pedido no servidor. `PaymentView.test.js`: 7 casos de saída |
| O script do vigia, rodado à mão, passa com o servidor no ar e falha com o endereço errado | **passou** | `node scripts/vigia-servidor.mjs`: "Servidor no ar: 11 produtos e 12 adicionais, com os nomes e os preços do site.", código 0, também no Node 22. Com um endereço errado: `::error::Sem os produtos depois de 3 tentativas: ENOTFOUND.`, código 1. Repetido em 30/12 |
| O axe dá 0 violações nas telas alteradas, sem erro de CSP no console | **passou** | `axe-scan.mjs todos 1440,390`, em `59cc100`, com e sem movimento reduzido: 62 telas e estados (41 da loja, 21 do painel), 248 medições, 0 violações e 0 erros de CSP |
| Os avisos de segurança do Supabase são só os já aceitos e os previstos no plano | **passou** | `get_advisors`, depois da quinta migração: 0029 no `place_order`; 0012 em `orders`, `cron.job` e `cron.job_run_details`; "Leaked Password Protection Disabled", aceito na etapa a |
| Build, lint, a suíte inteira, os testes do banco e os roteiros de `.claude/e2e` passam | **passou** | Em `59cc100`, em 30/12: `vite build` sem avisos; `npx eslint .` com 0 erros; 1097 testes em 87 arquivos. Banco: 158 de 158 (50, 66, 14 e 28) no 16.16 e no 17.12, com as cinco migrações. `flow` 72 em 390 e 71 em 1440; `keyboard` 190 em cada altura (844, 830 e 800); `lacunas` 17; `micro-final` 35; `check-admin` 53; `perf` 15; `tokens-contrast` 99 pares; `cena` 36; `video-tour` até o fim nos dois formatos. 0 falhas |

#### A sessão testou

| Item | Resultado |
|---|---|
| Ensaio antes de aplicar a quarta migração | no projeto real, dentro de `begin … rollback`: 0 de 41 pedidos e 0 de 20 visitantes sairiam, 0 fora da regra |
| Ensaio antes de aplicar a quinta | do mesmo jeito, em 30/12: 0 de 61 pedidos e 0 de 31 visitantes sairiam, 0 fora da regra. Com os prazos trocados de propósito, no local, o ensaio acusa |
| A limpeza de hora em hora | 12 rodadas até 03:17 UTC de 28/12/2026, 0 sem sucesso, a mais demorada em 174 ms; 59 pedidos, nenhum vencido, e 0 visitantes na regra |
| Quarta e quinta migração no servidor | mesmo md5 dos arquivos (`dd8c3031…` e `0d4eed93…`), com a versão que o servidor registrou. Depois da quinta, os mesmos 61 pedidos e 31 visitantes |
| Quinta migração, antes e depois, no 16.16 e no 17.12 (30/12) | um visitante reenvia o próprio pedido vencido e não termina a transação, com 51 vencidos no banco. Antes, a limpeza estoura o prazo e nenhum sai; depois, leva menos de 10 ms, saem os 50 dos outros, e o dele sai na rodada seguinte. Pedido feito durante a limpeza, por visitante de 2 dias: fica, com o visitante |
| Os testes pegam defeito? | 13 defeitos plantados na limpeza e 45 no serviço, na store, nas telas e no vigia. Cinco passaram na primeira rodada, e os testes foram apertados: todos pegos |
| Relógio do aparelho 2 h adiantado, no servidor real | a sessão nova vence em 1 h pela hora do aparelho; a lista não a renova; vencida, a renovação de verdade mantém o visitante e o pedido (1059 e 1062) |
| Volume | 10.000 pedidos vencidos de 10.000 visitantes saem em 0,16 s no Postgres local |
| Sem `pg_cron` | as cinco migrações aplicam num Postgres sem a extensão, e a função roda |
| Visitante apagado com a sessão no navegador | no servidor real, com o visitante que a limpeza levou: "Meus pedidos" abre vazio, sem erro, e o pedido seguinte sai com outro visitante (1048 e 1063) |
| Workflow do vigia | `actionlint` e `zizmor` sem achados |

#### Pendências das etapas a e b

- **Relógio do aparelho atrasado, causa provada antes da correção:** com uma sessão vencida de verdade e o relógio 3 h atrasado, a biblioteca não renovou, mandou a sessão, e o servidor real respondeu `401 PGRST303 JWT expired`; com o relógio certo, a mesma sessão foi renovada. Ela compara o vencimento, que vem do servidor, com o relógio do aparelho. Agora o site tira essa hora da resposta, e a biblioteca calcula o vencimento pela hora do aparelho, com um cálculo que ela já tem. Se o relógio mudar com a sessão aberta, o 401 a renova uma vez e repete a chamada; se a renovação é recusada, só sai do navegador a sessão daquele token.
- **"Tentar de novo" que demorava:** medido antes, 56 s depois de o servidor voltar, no 31º toque; agora, 0,4 s, no primeiro.
- **`smash-burger:visitor` inválida:** com um emoji no token ou sem o código de renovação, nenhuma chamada saía do navegador. Agora a chave ilegível sai, como as outras do site, e o pedido cria outro visitante.
- **"Seu pedido foi recebido."**: feito.

#### Decisões

O que mudou em relação ao plano ou não estava nele.

- **São a quarta e a quinta migração, e não a segunda:** a etapa a já tinha feito duas correções, e a quinta corrige o que a conferência achou na limpeza. A mudança de status passa a ser a sexta.
- **Trava antes de apagar o visitante:** com o `delete` direto, quem tinha mais de 1 dia e nenhum pedido, e pedia no instante da limpeza, recebia "criado" e perdia o pedido em cascata. Provado com duas conexões, no 16 e no 17: sem a trava, 0 pedidos; com ela, 1. No caso contrário, o pedido recebe o `23503`, que o site já trata.
- **`autoRefreshToken: false`,** e não `true` como no plano: com o servidor fora, a renovação em segundo plano guardava uma falha que o primeiro toque recebia depois. A sessão continua sendo renovada quando é usada. Teste: `ordersService.test.js`, "a sessão que venceu com a aba aberta".
- **"Tentar de novo" só quando o servidor não responde:** nos limites e no 429, tentar na hora não resolve.
- **"Seu pedido foi recebido." fica na tela** até a pessoa fechar ou trocar de página, porque o carrinho esvazia sem outro sinal. Não aparece se ela já voltou ao pagamento ou está na confirmação daquele pedido.
- **Falha de quem saiu durante o envio:** continua em silêncio; o carrinho e o envio pendente ficam. O plano só fala do pedido criado.
- **Aviso de erro com botão, no celular:** o botão desce para a linha de baixo, e a reserva do pé cresce. O `keyboard.mjs` pegou o aviso cobrindo o "Confirmar pedido" em 390 px.
- **Sessão recusada sai sem o `signOut` da biblioteca:** ele espera o servidor entre conferir e apagar, e uma sessão boa gravada nesse meio iria junto. O `forgetVisitor` confere e apaga de uma vez.
- **Vigia:** o endereço pode vir como argumento, para testar a falha.
- **Postgres local com o `pg_cron` de verdade,** em vez de um `cron` simulado. O `supabase/local/auth-simulado.sql` ganhou a tabela de sessões e a extensão, quando ela existe.

#### Conferência independente

Dois agentes que não escreveram o código. Nenhum editou nada.

**No site**, em 390 e 1440 px, em Chromium e WebKit, com o servidor bloqueado, lento e voltando no meio do pedido. Cinco achados, todos corrigidos no `727da09`, cada um com teste que falhou antes:

| Achado | Gravidade |
|---|---|
| Com o relógio do aparelho atrasado, a renovação que ficou de uma tentativa anterior, ou de outra aba, apagava a sessão boa, e a pessoa perdia os pedidos de vista. Veio da correção do relógio, nesta etapa | alta no efeito, rara |
| `smash-burger:visitor` sem usuário e com um token ruim travava todo pedido | baixa |
| Sair, voltar, confirmar de novo e sair dava dois avisos para um pedido só | baixa |
| Em "Meus pedidos", uma busca antiga que falhava cobria a lista que já tinha chegado | baixa a média |
| O foco do teclado se perdia quando a resposta esvaziava o carrinho | baixa |

**No banco**, só com a chave pública: não conseguiu chamar a limpeza, ler ou mexer no agendamento, nem fazer sair um pedido no prazo. Achou dois caminhos no sentido contrário:

- **Um visitante impedia a limpeza de todos (corrigido):** repetindo o envio de um pedido vencido com um filtro lento na URL, ele segurava a trava até a limpeza estourar o prazo, que é de 2 min no servidor real. Reproduzido no 16 e no 17: 51 pedidos vencidos, nenhum saía. Com a quinta migração, a limpeza pula o que está travado: 13 ms, e saem os 50 das outras pessoas.
- **Visitante que deixa de ser anônimo (não corrigido, para o Lucas decidir):** a troca de e-mail do Supabase aceita o visitante mesmo com o login por e-mail desligado. Quem confirmasse o link viraria conta permanente, que a limpeza não apaga; o pedido dela sairia do mesmo jeito. A documentação diz que, sem um serviço de e-mail próprio, o Supabase só envia à equipe do projeto. Em 27/12/2026 não havia nenhuma conta assim. Não foi provado, para não mandar e-mail a ninguém.

**Segunda conferência, só do que mudou:**

- **Banco, no 16 e no 17 locais: nenhum defeito.** O ataque e as variações (pedido, visitante, travas do `place_order`) não param mais a limpeza: o atacante só adia os próprios dados. Com 10.000 vencidos e 12 pedidos presos, 0,36 s. Nas corridas em massa, 0 pedidos no prazo apagados e 0 impasses. Só uma sessão presa ainda faz a limpeza esperar, e o agente não achou como um visitante a prenderia.
- **Site:** as correções resistiram, menos a de "Meus pedidos", que ficou incompleta. Mais quatro achados, corrigidos com teste que falhou antes:
  - com o relógio do aparelho 1 h ou mais **adiantado**, a sessão que outra aba, ou outra tentativa, acabava de renovar parecia vencida, e a loja criava outro visitante. Gravidade alta no efeito, rara; já existia na etapa b;
  - em "Meus pedidos", o aviso de falha ficava por cima da lista que chegava depois, uma resposta antiga trocava a lista nova pela velha, e voltar para a aba tirava o foco de "Ver cardápio".
  - Os roteiros do agente, repetidos em Chromium e WebKit: 20 falhas antes, 0 depois, em 113 conferências.

**Quinta migração já aplicada, em 30/12/2026, por outro agente: nenhum defeito.**

- **No 16 e no 17 locais:** os prazos, com dados gravados de verdade; o visitante que segura o próprio pedido; e uma corrida de 12 s com 24 conexões pedindo e duas limpezas em laço: 7.143 e 6.166 pedidos criados, 0 perdidos. A mesma corrida com uma limpeza sem a trava, como controle, perdeu 33 e 67.
- **No servidor real, só com a chave pública:** a limpeza, os esquemas `private` e `cron`, mudar a data de um pedido, apagar ou inserir direto e token forjado: tudo recusado.

**Da terceira à sexta conferência do site, só do que mudou.** O relógio do aparelho voltou em quatro delas, sempre com duas abas:

| Rodada | O que ainda falhava | Correção |
|---|---|---|
| 3ª | Relógio 10 min atrasado: visitante perdido em 5 de 12 rodadas no Chromium e 2 de 12 no WebKit. Relógio 2 h adiantado: a loja criava outro visitante, ou a biblioteca apagava o novo. E, em "Meus pedidos", o aviso de falha sumia sozinho com o servidor fora | `4873f2a`: o vencimento passa a ser calculado pela hora do aparelho; a busca antiga não esconde mais a falha de uma nova |
| 4ª | Relógio mudado com a sessão aberta: a recusa da renovação antiga ainda apagava a sessão que a outra aba acabava de gravar (11 de 270 rodadas) | `5b2a44f`: só sai do navegador a sessão do token que o servidor recusou |
| 5ª | Relógio que pula 1 h ou mais no segundo em que as duas abas renovam: a loja criava outro visitante (1 de 120 rodadas) | `59cc100`: com sessão guardada e não recusada, a tela oferece "Tentar de novo" em vez de criar outro |
| 6ª | Nada nessas correções. Um caso anterior, quase impossível: ver "Pendente" | nenhuma |

Cada correção tem teste que falhou antes dela. Na última rodada, 0 visitantes perdidos em 180 sorteios com pedido no meio, e 0 pessoas presas em 224 sessões editadas à mão.

#### Pendente

- **Quinta migração (`limpeza_sem_espera`), conferida em 30/12/2026, às 23:18 UTC, só com leitura:** a primeira execução depois dela foi `succeeded`. Continuam os 67 pedidos e os 35 visitantes, nenhum vencido nem na regra.
- **Limitação conhecida, a biblioteca apaga a sessão nova:** a limpeza já levou o visitante, a pessoa tem duas abas, faz um pedido numa delas, e o relógio pula 2 h nos segundos antes de a outra receber a recusa. O pedido continua no servidor, mas ela deixa de vê-lo. As três coisas precisam coincidir.
- **Troca de e-mail do visitante:** ver a conferência do banco, acima. Precisa estar resolvida antes de o projeto ter um serviço de e-mail próprio.
- **Duas abas abertas antes do envio, com o mesmo carrinho:** confirmar nas duas cria dois pedidos. Já era assim na etapa b, e o plano não trata do caso. A aba aberta durante o envio não duplica.
- **Só o Lucas confere:** os textos novos ("Tentar de novo" e "Seu pedido foi recebido.") e o resumo do vigia.
- **Só depois de publicar (seção 4 do plano):** rodar o vigia em Actions e reativar a tarefa uma vez, para o aviso de falha chegar a quem a reativou. Até lá, o selo do README aparece sem resultado, e o projeto pode pausar por falta de uso.
- **A partir de 03/01/2027:** os primeiros pedidos de verdade vencem. Confira se saíram.
- **Dados de teste no servidor:** os pedidos 1040 a 1069 são desta etapa, com nomes fictícios.

## Fase 2b: o lado do dono (30/12/2026)

### Pronto quando

| Item | Resultado | Prova | Commit |
|---|---|---|---|
| A cena da seção 1 roda inteira em 390 px e em 1440 px, com um toque em cada sentido | **passou** | `node cena.mjs`, no servidor real, com o código final: 56 de 56, `CENA OK` (pedidos 1084 a 1087). Um toque em "Ver como o dono recebe" abre o painel no pedido; um toque em "Ver como cliente" volta a ele, já em "Em preparo". Outro agente fez a mesma cena até "Concluído", no WebKit em 390 px, também no servidor real | `869487a` |

### A sessão testou

| Item | Resultado |
|---|---|
| Pendência da 2a, antes de escrever código | a limpeza rodou sem erro depois da quinta migração (ver "Pendente" da etapa c) |
| Dois visitantes que não se veem | `cena.mjs`, passo 4, nos dois lados: nenhum vê o pedido do outro, nem um navegador limpo com o número gravado à mão. `prova-visitantes.mjs`: 27 de 27 |
| Painel aberto direto, por quem nunca pediu | só os dois exemplos, nenhum erro e 0 chamadas ao servidor (`check-admin.mjs`) |
| Mudar total, dono ou status inválido | recusado no servidor real: `42501` nas outras colunas, também junto com o status, e `23514` no status inventado |
| Mudar o status do pedido alheio | zero linhas, igual a um número que não existe; o pedido do outro fica como estava |
| Pedido já alterado em outra aba | `cena.mjs` e `check-admin.mjs`: a aba velha não pula etapa, mostra o status de lá e avisa |
| Sexta migração (`20261230232029_mudanca_de_status.sql`) | aplicada depois da trava da seção 3.6; mesmo md5 do arquivo (`f91b2cb6…`). `get_advisors`: só os avisos já aceitos |
| Testes do banco | 190 de 190 (49, 66, 14, 28 e 33) no Postgres 16.16 e no 17.12. No projeto real, em `begin … rollback`: `01_acesso.sql` (49) e `05_status.sql` (33). O 02, o 03 e o 04 não foram repetidos no real: a migração não toca no que eles testam |
| Build, lint e testes | build sem avisos; `npx eslint .` com 0 erros; 1164 testes em 88 arquivos |
| axe | `axe-scan.mjs`, com e sem movimento reduzido, em 1440 e 390 px: 55 telas e estados (41 da loja, 14 do painel), 220 medições, 0 violações e 0 erros de CSP |
| Teclado | `keyboard.mjs` com `KB_ALTURA` 844, 830 e 800: 162 em cada, 0 falhas |
| Outros roteiros | `flow` 72 em 390 e 71 em 1440; `check-admin` 70; `lacunas` 16; `micro-final` 35; `perf` 15; `tokens-contrast` 99 pares; `video-tour` até o fim nos dois formatos. 0 falhas |
| Buscas da §13.2 e `dist/` | as 14 buscas dão zero; o `dist/` não tem nada das direções visuais nem do admin de teste |

### Conferências que saíram dos roteiros

Saíram porque a tela não tem mais rota, e não porque falharam. Estão no histórico, em `0faaa05`, e voltam com a tela que cada uma confere.

- **Login do painel, Meu perfil e o menu do avatar:** não voltam; as telas saem do código na fase 6.
- **Painel, Produtos, Relatórios e Configurações,** com o formulário de produto e o "Excluir produto?": fases 4 e 5. Até lá, nenhum roteiro abre no navegador um diálogo de confirmação de exclusão (`alertdialog`); os testes unitários dele continuam.

### Decisões

O que mudou em relação ao plano ou não estava nele.

- **É a sexta migração, e não a terceira:** a 2a precisou de cinco.
- **O `01_acesso.sql` perdeu um teste,** o que dizia que o visitante ainda não muda o status. O `05_status.sql` o substitui.
- **O pedido vai no endereço (`?order=`),** nos dois sentidos: a tela abre com o pedido à vista e o foco nele, e recarregar mantém. Número que não é do visitante não faz nada.
- **O status muda no toque, e o aviso só sai quando o servidor confirma.** Enquanto grava, o botão mostra "Atualizando…" e não aceita outro toque. O que não foi confirmado não entra na lista nem no navegador.
- **Um aviso por pedido:** a mudança seguinte troca o aviso anterior, inclusive o de erro, que não expira.
- **"Ver como o dono recebe" é o botão principal da confirmação;** "Ver meus pedidos" passou a secundário, e "Voltar ao cardápio", a botão de texto.
- **"Pedido de exemplo"** escrito nos dois exemplos, para ninguém achar que são pedidos de outra pessoa.
- **Abaixo de 768 px, o botão do cabeçalho mostra "Loja",** para caber ao lado da busca. O nome para leitores de tela é "Voltar para a loja".
- **As telas fechadas continuam no roteador,** atrás da lista do `painelDemo.js`: abrir uma é acrescentá-la ali.
- **"Atualizar" e "Tentar de novo" também no painel,** iguais aos de "Meus pedidos", com a busca ao voltar para a aba.
- **Textos novos, para o Lucas ler:**
  - "Não conseguimos mudar o status do pedido #N agora. Tente de novo em instantes."
  - "O pedido #N já tinha mudado. Agora está em “X”."
  - "O pedido #N saiu da lista: cada pedido fica guardado por 7 dias."
  - "Carregando seus pedidos…"

### Conferência independente

Dois agentes que não escreveram o código. Nenhum editou nada.

**No site,** em 390 e 1440 px, em Chromium e WebKit, com rede lenta, caída e respostas fora de ordem: todas as frases do plano passaram. Seis achados, nenhum grave. Cinco corrigidos no `869487a`, cada um com teste que falhou antes; os roteiros do agente, repetidos nos dois motores, deram 0 falhas:

| Achado | Gravidade |
|---|---|
| Em 390 px, dois toques em "Atualizar status" deixavam dois avisos por cima dos botões do pedido | média |
| Na gaveta, tocar em "Pedidos" já em Pedidos não a fechava | média a baixa |
| Concluir um pedido pelo toque levava a página ao topo | baixa, já existia |
| Com barra no fim do endereço, a busca não filtrava ao digitar | baixa, já existia |
| Um `?order=` escrito à mão, com texto, dava erro no console | muito baixa |
| Duas abas mudando exemplos diferentes: a última grava por cima da outra | baixa, não corrigida (ver Pendente) |

A sessão já tinha achado e corrigido outro, com o `check-admin.mjs`: o aviso de erro continuava na tela depois de a nova tentativa dar certo.

**No banco,** no 16 e no 17 locais e, com moderação, no servidor real, só com a chave pública: a permissão nova faz só o combinado. Não conseguiu mudar outra coluna, mudar ou descobrir pedido alheio, mexer em pedido vencido, nem atrapalhar a limpeza. Numa corrida com 1.000 pedidos vencendo no meio, os 200 no prazo ficaram, 0 vencidos sobraram e não houve impasse. Dois achados:

- **Escrita repetida ocupa espaço no banco (não corrigido, para o Lucas decidir):** ver Pendente.
- **O `05_status.sql` deixava passar 4 defeitos plantados que importam,** entre eles um que renovaria a data do pedido a cada mudança. O teste foi apertado e pega os quatro (`3e02dc0`).

### Pendente

- **Escrita repetida, para o Lucas decidir:** um visitante mal-intencionado consegue ocupar espaço no banco e gastar números de pedido sem passar pelo limite de 10 por dia. O caminho maior existe desde a 2a; a mudança de status abriu outro, menor. Nenhum lê nem altera dado de ninguém, e o pior caso é o banco encher e a loja parar de aceitar pedidos. No Postgres local, o espaço do maior voltou sozinho em cerca de 1 minuto. Os passos não ficam aqui, porque o repositório é público.
- **Limitação conhecida, exemplos em duas abas:** com o painel aberto em duas abas, mudar um exemplo em cada uma guarda só a última mudança. Os pedidos do visitante não são afetados.
- **Só o Lucas confere:** os textos novos e, depois de publicar, a cena completa no próprio celular. É a condição da fase 6.
- **Só depois de publicar:** a CSP no endereço real; o vigia (rodar em Actions e reativar a tarefa uma vez); e a limpeza dos primeiros pedidos reais, a partir de 03/01/2027.
- **Dados de teste no servidor:** os pedidos 1070 a 1087 são desta fase, com nomes fictícios. Saem pela limpeza de 7 dias.
