# Progresso do plano de evolução

A memória de uma sessão para a outra. O plano é o [PLAN.md](./PLAN.md); o formato deste arquivo está na seção 5.0 dele. O repositório é público: nada de senha, chave secreta, dado pessoal ou link de sessão aqui.

| Fase | Situação | Branch |
|---|---|---|
| 1. Etapas 11 e 12 do visual | **pronta** e publicada em 27/12/2026 (PRs #68 e #69), junto com as correções de dependências (#70 e #71) | `claude/fase-1-limpeza-visual` |
| 2a. Pedir sem conta | **etapa a feita, com um item em aberto**: um aviso do Supabase fora do previsto, à espera do Lucas. As etapas b e c não começaram | `claude/fase-2a-pedido-sem-conta` |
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
| Os avisos de segurança do Supabase são só os previstos no plano | **falhou** | `get_advisors`: 0029 no `place_order` e 0012 em `orders`, previstos, **e um terceiro, não previsto**: "Leaked Password Protection Disabled". Ver "Pendente" | `b7bf421` |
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
- **Prazo de 10 s em dois lugares:** cancela cada chamada e também a etapa inteira, porque sem rede a biblioteca insiste na renovação por até 30 s.
- **Testes do banco numa saída só:** cada arquivo junta as linhas do pgTAP e as mostra no fim, porque o conector só devolve o último resultado. O `restart` da numeração no começo é desfeito pelo `rollback`; sem ele, cada rodada gastaria números de pedidos.

#### Conferência independente

Dois agentes que não escreveram o código.

- **Contra o plano e no site:** 10 telas em 390 e 1440 px, comparadas com o build de antes da etapa: captura, HTML e rede iguais, 0 erros no console, 0 violações de CSP e nenhuma chamada ao Supabase. `flow.mjs`, `check-admin.mjs` e `lacunas.mjs` sem falhas. Achou dois defeitos no `ordersService.js`, corrigidos em `d22a15b`. Na reconferência, os dois passaram, e uma ponta que sobrou foi corrigida em `e1bbd0f`.
- **Ataque só com a chave pública:** não conseguiu ler, alterar nem apagar pedido alheio, mudar preço ou total, inserir direto, forjar token ou criar conta. Achou quatro pontos; três foram corrigidos em `786da16`, e o quarto está em "Pendente". Na reconferência, as três correções seguraram, mas a do teto tinha aberto o atraso descrito em "Decisões", corrigido em `b7bf421`. Na última rodada, no servidor real, o pedido de quem esperava caiu de 3.078 ms para 115 ms, e as corridas locais pararam em 10.000 exatos.

#### Pendente

- **Só o Lucas decide: o terceiro aviso do Supabase.** Ele pede para recusar senhas vazadas. O projeto não tem senha: só o login anônimo está ligado, e nenhum usuário tem e-mail ou senha. A proteção só existe no plano pago. Enquanto não houver um "aceito", o item acima fica como falhou.
- **Só o Lucas confere, opcional:** o Realtime aceita mensagens de quem tem a chave pública. Não expõe dados, e o site não o usa; dá para desligar o acesso público nas configurações do Realtime.
- **Dados de teste no servidor:** os pedidos e visitantes desta etapa ficam no banco até a etapa c, porque a limpeza de 7 dias ainda não existe.
- **Não provado no servidor real:** o visitante apagado com a sessão ainda no navegador. Está coberto no banco (erro `23503`) e no serviço, com o servidor simulado. Dá para provar na etapa c, com a limpeza.
- **Para a etapa b:** o pedido volta com a forma de pagamento em código (`pix`), e a tela precisa do rótulo. A chave `smash-burger:visitor` entra na lista do README e do `CLAUDE.md` quando uma tela passar a usá-la.
- **Para a etapa c:** depois de uma falha ao renovar a sessão, a biblioteca repete a falha guardada por até 60 s. O "Tentar de novo" pode demorar esse tempo para funcionar.
- **Para a fase 4:** o retorno `unavailable` traz o nome do produto inativo, como o plano pede. Quem testar números descobre o nome de um produto escondido; o preço, não. Hoje não há produto inativo.
