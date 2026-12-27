# Progresso do plano de evolução

A memória de uma sessão para a outra. O plano é o [PLAN.md](./PLAN.md); o formato deste arquivo está na seção 5.0 dele. O repositório é público: nada de senha, chave secreta, dado pessoal ou link de sessão aqui.

| Fase | Situação | Branch |
|---|---|---|
| 1. Etapas 11 e 12 do visual | **pronta** e publicada em 27/12/2026 (PRs #68 e #69), junto com as correções de dependências (#70 e #71) | `claude/fase-1-limpeza-visual` |
| 2a. Pedir sem conta | **etapa a em andamento**: passa no Postgres local; a migração ainda não foi aplicada no projeto real | `claude/fase-2a-pedido-sem-conta` |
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
