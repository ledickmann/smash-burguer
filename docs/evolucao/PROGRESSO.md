# Progresso do plano de evolução

A memória de uma sessão para a outra. O plano é o [PLAN.md](./PLAN.md); o formato deste arquivo está na seção 5.0 dele. O repositório é público: nada de senha, chave secreta, dado pessoal ou link de sessão aqui.

| Fase | Situação | Branch |
|---|---|---|
| 1. Etapas 11 e 12 do visual | **pronta** e publicada em 27/12/2026 (PRs #68 e #69), junto com as correções de dependências (#70 e #71) | `claude/fase-1-limpeza-visual` |
| 2a. Pedir sem conta | **etapas a e b prontas**. A etapa c não começou | `claude/fase-2a-pedido-sem-conta` |
| 2b em diante | não começou | — |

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
- **Dados de teste no servidor:** os pedidos e visitantes desta etapa ficam no banco até a etapa c, porque a limpeza de 7 dias ainda não existe.
- **Não provado no servidor real:** o visitante apagado com a sessão ainda no navegador. Está coberto no banco (erro `23503`) e no serviço, com o servidor simulado. Dá para provar na etapa c, com a limpeza.
- **Para a etapa b (feito):** o rótulo da forma de pagamento e a chave `smash-burger:visitor` nas listas do README e do `CLAUDE.md`.
- **Para a etapa c:** depois de uma falha ao renovar a sessão, a biblioteca repete a falha guardada por até 60 s. O "Tentar de novo" pode demorar esse tempo para funcionar.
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

- **Só o Lucas confere:** os textos novos e o visual das telas.
- **Não publicar antes da etapa c:** o aviso do pagamento diz que o pedido é apagado em 7 dias, e a limpeza ainda não existe.
- **Dados de teste no servidor:** os pedidos 1031 a 1039 são desta etapa, com nomes fictícios.
- **Para a etapa c:**
  - o aviso "Seu pedido foi recebido." a quem saiu durante o envio;
  - com o relógio do celular atrasado em horas, a biblioteca pode mandar uma sessão vencida, e o servidor a recusaria com 401. A tela diria "Não conseguimos enviar…". É suspeita: o 401 foi provado, a causa não;
  - com `smash-burger:visitor` editado à mão com caracteres inválidos, o pedido falha até a pessoa limpar os dados do site.
- **Para a fase 4:** onde o plano cita `versionOf`, leia `shortHash`.
- **`keyboard.mjs`:** o número de controles medidos no anel de foco da Home varia de uma rodada para outra (de 4 a 15), e já variava antes. Nenhum falhou.
