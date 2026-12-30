# Smash Burger

[![Deploy no GitHub Pages](https://github.com/ledickmann/smash-burguer/actions/workflows/deploy.yml/badge.svg)](https://github.com/ledickmann/smash-burguer/actions/workflows/deploy.yml)
[![Vigia do servidor](https://github.com/ledickmann/smash-burguer/actions/workflows/vigia-servidor.yml/badge.svg)](https://github.com/ledickmann/smash-burguer/actions/workflows/vigia-servidor.yml)

Front-end de delivery de hambúrgueres artesanais feito em Vue 3, com:

- cardápio com personalização do lanche;
- carrinho e checkout;
- pedido sem conta, com o andamento em "Meus pedidos";
- painel administrativo.

É um projeto de portfólio. Os pedidos da loja ficam num banco no Supabase, por 7 dias; o carrinho e o painel, no `localStorage` do navegador. O pagamento é simulado: nada é cobrado nem entregue.

**Demonstração:** [ledickmann.github.io/smash-burguer](https://ledickmann.github.io/smash-burguer/)

<p align="center">
  <img src="docs/screenshots/home-desktop.webp" alt="Home no desktop: chamada &quot;Smash na chapa, entregue quente&quot; ao lado da foto de um hambúrguer" width="100%">
</p>
<p align="center">
  <img src="docs/screenshots/personalizar-celular.webp" alt="Modal Personalizar no celular, com o hambúrguer montado em camadas e a lista de ingredientes" width="260">
  <img src="docs/screenshots/carrinho-celular.webp" alt="Carrinho no celular com dois itens, detalhes da personalização e resumo do pedido" width="260">
</p>

## Funcionalidades

### Loja

- **Cardápio** com as categorias Hambúrgueres, Bebidas e Sobremesas. Os produtos ficam em `src/json/products.json`, e a Home mostra todos os hambúrgueres num feed, com o Smash Burger em destaque, os adicionais de lanche e de sobremesa com o acréscimo de cada um, e as bebidas e as sobremesas numa lista, cada produto com o botão de adicionar.
- **Personalizar** abre um modal antes de o item entrar no carrinho:
  - nos hambúrgueres e na sobremesa, dá para tirar ingredientes e somar adicionais (até 5 de cada), com o preço recalculado na hora;
  - nos hambúrgueres, um montador 3D mostra as camadas do lanche;
  - nas bebidas, escolhe-se a quantidade (1 a 10);
  - em todos, há um campo de observação de até 140 caracteres.
- **Carrinho:**
  - quantidade de 1 a 10 por item;
  - remover com a opção "Desfazer", que fica no aviso até a pessoa usá-la, fechar o aviso ou sair do carrinho (com uma nova remoção, o "Desfazer" anterior fica mais 10 segundos);
  - resumo com subtotal e total.
- **Checkout, sem conta:**
  - o endereço é de exemplo, e o nome é opcional: ninguém informa dado pessoal para pedir;
  - formas de pagamento: cartão de crédito ou débito na entrega, PIX ou dinheiro;
  - o servidor confere os preços: se o total mudou, a tela mostra o novo e pede outra confirmação;
  - dois cliques, ou recarregar depois de um envio sem resposta, não criam dois pedidos;
  - com o servidor fora do ar, o carrinho fica guardado e o aviso oferece "Tentar de novo";
  - quem sai da tela durante o envio recebe o aviso quando o pedido chega, sem mudar de página;
  - termina numa confirmação com o número do pedido, que continua lá ao recarregar.
- **Meus pedidos:** os pedidos feitos neste navegador, com os itens, o total e o andamento. Outro navegador não os vê, e cada pedido é apagado do servidor em 7 dias.

As telas de login, cadastro e perfil da loja continuam no código, sem rota, até a fase 6 do [plano](./docs/evolucao/PLAN.md). Os endereços antigos delas levam a "Meus pedidos".

### Painel administrativo (protótipo)

Fica em `#/admin/login` e tem estas telas:

- **Painel:** indicadores de venda.
- **Produtos:** criar, editar e excluir produtos (com confirmação). O formulário confere os campos e aceita só imagens PNG, JPEG e WebP de até 300 kB. O cardápio editado fica salvo neste navegador.
- **Pedidos** (de exemplo; os da loja ainda não chegam aqui): lista com filtro por status, botão para avançar o status e "Detalhes" do pedido num diálogo. O status fica salvo neste navegador. A barra do painel conta os pedidos pendentes e em preparo e leva à lista já filtrada.
- **Relatórios.**
- **Busca** na barra do painel: filtra Produtos (nome e descrição) e Pedidos (número, cliente e itens), sem diferença de acento. Nas outras telas, o Enter leva a Produtos.
- **Meu perfil** e **Configurações**, no menu do avatar. Configurações restaura o cardápio original e os pedidos de exemplo.

Os indicadores, os relatórios e os pedidos iniciais são dados de exemplo; veja as [limitações conhecidas](#limitações-conhecidas).

<p align="center">
  <img src="docs/screenshots/admin-desktop.webp" alt="Painel administrativo no desktop: lista de pedidos com filtro por status" width="100%">
</p>

### Interface

- **Design system em Material 3 Expressive:** os tokens de cor, tipografia, forma, elevação e movimento são os papéis do M3, no esquema claro gerado da semente verde-alface `#5DBB63` e na fonte Roboto. A regra base dos títulos (`h1` a `h3`) segue a escala tipográfica do M3, e o anel de foco tem 3 px. O `BaseButton` desenha os botões do M3 (filled, tonal e de texto, com a troca de forma ao pressionar e o retorno "Adicionado"), e a Home de `#/` é a do M3, igual à de referência: o hero com a "prensa" (o disco de 12 lobos que se achata uma vez na entrada, só com o movimento liberado), o feed "Hambúrgueres" com o Smash Burger em destaque e a folha de ingredientes no botão dividido de cada card, os adicionais de lanche e de sobremesa em chips, com o acréscimo de cada um, bebidas e sobremesas numa lista segmentada e o horário e contato. Os componentes dela ficam em `src/components/home/` e `src/components/ui/`. O Cardápio e o modal Personalizar também são do M3: o título direto na superfície, sem a foto atrás; as categorias num grupo conectado, com a marcada em verde; a grade com os cards do feed; e, no modal, o montador do burger sobre um prato, os ingredientes em linhas de checkbox e os adicionais numa lista segmentada. O carrinho, o pagamento e a confirmação também: os itens do carrinho numa lista segmentada, com a miniatura na forma que o produto tem na Home, e o resumo num contêiner tonal que fica à vista a partir de 1024 px; no pagamento, a entrega e a forma de pagamento em contêineres, com as formas numa lista de opções em que a marcada muda de forma e ganha o check; e, na confirmação, uma faixa verde com o número e a forma do pedido, colada ao resumo. Em "Meus pedidos", o histórico numa lista segmentada, com o andamento num rótulo de status. O login, o cadastro e o perfil, hoje sem rota, também: o painel tonal com os campos de contorno e o rótulo acima, a senha com o botão de mostrar, o erro de envio junto do botão e, no perfil, os dados e os pedidos em contêineres, com o histórico numa lista segmentada. A moldura da loja é a do M3, em todas as rotas: o cabeçalho com a marca; a toolbar com Início, Cardápio e Pedidos numa pílula e o botão do carrinho com o contador, que no celular e no tablet flutua no canto de baixo e a partir de 1024 px fica no cabeçalho fixo; e o rodapé, que fora da Home mostra também horário, endereço, WhatsApp e e-mail. Os componentes base também são do M3: o aviso é o snackbar escuro no pé da tela, que não some sozinho quando tem uma ação ou é de erro e espera um diálogo aberto fechar para aparecer; o diálogo é tonal e, no celular, vira uma folha na altura do conteúdo; as confirmações de exclusão abrem com o foco no "Cancelar"; o estado vazio fica alinhado ao início; o seletor de quantidade usa dois botões redondos, que continuam focáveis no limite; e o botão de perigo, o botão de ícone, o carregando e o desabilitado seguem o M3. A migração, etapa por etapa, está no [SPEC-material.md](./docs/direcoes/SPEC-material.md), e o design system anterior, a "Brasa", no [SPEC.md](./SPEC.md). Dos nomes de token antigos, ficam só os que as direções visuais leem.
- **Acessibilidade**, verificada com o axe-core (nenhuma violação WCAG 2.2 AA em 62 telas e estados, 41 da loja e 21 do painel, em 1440 e 390 px, com e sem movimento reduzido):
  - navegação completa por teclado, foco visível e link "Pular para o conteúdo", sem o foco ficar debaixo da toolbar nem de um aviso;
  - diálogos que prendem e devolvem o foco;
  - avisos lidos por leitores de tela;
  - botões com área de toque de 44 px.
- **Micro-interações só com CSS:** a "prensa" do hero; o botão dividido dos cards, que troca de forma ao pressionar e mostra o retorno "Adicionado"; o check dos ingredientes no modal e o da forma de pagamento marcada; o montador do burger; e o contador do carrinho, que aparece com escala. Com `prefers-reduced-motion`, viram transições de opacidade.
- **Imagens:** WebP responsivas com `<picture>` e `srcset`. A Home carrega menos de 1 MB no celular.
- **Direções visuais (exploração):** no `yarn dev`, `#/direcoes` mostra três Homes novas, uma por estilo de interface (Material 3 Expressive, esqueumorfismo e neumorfismo), cada uma com as próprias seções e componentes, e uma ficha por estilo. O Material 3 Expressive foi o escolhido para o sistema inteiro ([docs/direcoes/SPEC-material.md](./docs/direcoes/SPEC-material.md)); o esqueumorfismo e o neumorfismo ficam como acervo de ideias de UI/UX. Essas páginas não entram no build. A pesquisa, com as fontes, está em [docs/direcoes/PESQUISA.md](./docs/direcoes/PESQUISA.md).

## Tecnologias

| Tecnologia | Uso |
|---|---|
| [Vue 3](https://vuejs.org/) | Interface, com Composition API e `<script setup>` |
| [Vue Router 4](https://router.vuejs.org/) | Rotas com hash (`#/menu`), que funcionam no GitHub Pages |
| [Pinia 3](https://pinia.vuejs.org/) + [pinia-plugin-persistedstate](https://prazdevs.github.io/pinia-plugin-persistedstate/) | Estado do carrinho, dos pedidos e do painel, salvo no `localStorage` |
| [Vite 6](https://vite.dev/) | Servidor de desenvolvimento e build |
| [Sass](https://sass-lang.com/) | Estilos, tokens de design e mixins |
| [Font Awesome 6](https://fontawesome.com/) | Ícones |
| [Fontsource](https://fontsource.org/) | Fonte Roboto servida pelo próprio site. Archivo, Bebas Neue, Courier Prime e Nunito são `devDependencies`: só as direções visuais as usam, no `yarn dev` |
| [Supabase](https://supabase.com/) | Banco dos pedidos (Postgres), com um visitante anônimo por navegador. A biblioteca só é baixada ao confirmar um pedido ou, por quem já pediu, ao abrir "Meus pedidos" ou a confirmação |
| [ViaCEP](https://viacep.com.br/) | Endereço a partir do CEP, nas telas de conta (hoje sem rota) |
| [BrasilAPI](https://brasilapi.com.br/) | Reserva do ViaCEP, quando ele falha ou não responde |
| [Vitest 4](https://vitest.dev/) + [Vue Test Utils](https://test-utils.vuejs.org/) + [jsdom](https://github.com/jsdom/jsdom) | Testes unitários |
| [ESLint](https://eslint.org/) + [Prettier](https://prettier.io/) | Lint e formatação |
| [GitHub Actions](https://docs.github.com/actions) + [GitHub Pages](https://pages.github.com/) | Deploy e a consulta diária ao servidor |

## Como rodar localmente

### Pré-requisitos

- [Node.js](https://nodejs.org/) 22, a mesma versão do deploy, a partir da 22.22.2, que o jsdom dos testes exige.
- Yarn 3.8.7, ativado pelo Corepack, que já vem com o Node. A versão está fixada no `package.json`. Não use o Yarn 1: o `yarn.lock` está no formato do Yarn 3.

### Passo a passo

```bash
git clone https://github.com/ledickmann/smash-burguer.git
cd smash-burguer
corepack enable       # passa a usar a versão do Yarn definida no projeto
yarn install
yarn dev
```

Abra <http://localhost:5173/smash-burguer/>. O caminho `/smash-burguer/` vem do `base` do `vite.config.js`.

### Acessar o painel administrativo

O login do painel compara o e-mail e a senha com o administrador salvo no `localStorage`, na chave `admin`. A sessão do painel fica em outra chave (`smash-burger:admin-session`), então sair e entrar de novo sempre funciona.

- **No `yarn dev`:** há também um administrador de teste, com credenciais fictícias e públicas, que dispensa o cadastro no navegador. Em <http://localhost:5173/smash-burguer/#/admin/login>, o botão "Usar admin de teste" preenche o formulário. Ele fica atrás de `import.meta.env.DEV` e não vai para o build.
- **No site publicado:** o painel só abre com um administrador criado à mão. Na página do site, rode no console do navegador o comando abaixo, com dados fictícios. A senha entra em texto, e o primeiro login a troca pelo hash:

  ```js
  localStorage.setItem('admin', JSON.stringify({ firstName: 'Admin', lastName: 'Teste', email: 'voce@example.com', password: 'troque123', role: 'admin' }))
  ```

O hash das senhas usa o WebCrypto, que o navegador só oferece em HTTPS e em `localhost`. Aberto por HTTP num IP da rede (por exemplo, `yarn dev --host` no celular), o login do painel avisa que é preciso HTTPS. Pedir na loja funciona dos dois jeitos.

## Scripts

| Comando | O que faz |
|---|---|
| `yarn dev` | Servidor de desenvolvimento em <http://localhost:5173/smash-burguer/>. O Vue DevTools fica em `/smash-burguer/__devtools__/`, e as direções visuais em `#/direcoes`. |
| `yarn build` | Build de produção em `dist/` |
| `yarn preview` | Serve o build em <http://localhost:4173/smash-burguer/> |
| `yarn test:unit` | Vitest em modo observação. Para rodar uma vez: `yarn test:unit --run` |
| `yarn test:coverage` | Testes com relatório de cobertura em `coverage/` |
| `yarn lint` | ESLint, já corrigindo o que for automático (`--fix`) |
| `yarn format` | Prettier em `src/`. Boa parte do código ainda não segue o `.prettierrc.json`, então o comando reformata dezenas de arquivos. Se for rodar, faça isso num commit separado. |

## Estrutura do projeto

```text
.
├── .claude/
│   ├── e2e/              # verificação no navegador (Playwright + axe-core)
│   └── lockfile-audit.py # confere as versões do yarn.lock na base de advisories do npm
├── .github/
│   ├── workflows/        # deploy no GitHub Pages e o vigia do servidor
│   └── dependabot.yml    # PR mensal com as versões novas das actions
├── docs/
│   ├── direcoes/         # direções visuais: PESQUISA.md, pesquisa/<estilo>.md (dossiês) e desenho/<estilo>.md (+ .json)
│   ├── evolucao/         # plano do back-end em fases (PLAN.md) e o que cada fase provou (PROGRESSO.md)
│   └── screenshots/      # imagens deste README
├── scripts/              # vigia-servidor.mjs, a consulta diária ao servidor
├── supabase/
│   ├── migrations/       # tabelas, regras de acesso, place_order, carga do cardápio e limpeza de 7 dias
│   ├── tests/            # testes do banco (pgTAP) e a prova com dois visitantes no servidor real
│   └── local/            # o mínimo do Supabase para rodar os testes num Postgres comum
├── public/images/        # fotos do cardápio, fundos, ícones e manifest
├── src/
│   ├── __tests__/        # testes unitários (Vitest)
│   ├── assets/
│   │   ├── main.scss     # estilos globais: só a base
│   │   └── styles/       # base/ (tokens, breakpoints, movimento), components/, layouts/, pages/
│   ├── components/       # componentes da loja
│   │   ├── home/         # seções da Home do M3 (hero, feed, adicionais, bebidas e sobremesas, horário e contato)
│   │   ├── ui/           # componentes base (BaseButton, BaseDialog, AppToast…) e os do M3 (M3Foto, M3BotaoDividido…)
│   │   ├── layout/       # cabeçalho, toolbar e rodapé do M3
│   │   └── admin/        # componentes do painel
│   ├── config/           # endereço e chave pública do Supabase
│   ├── composables/      # lógica reutilizável (imagens, CEP, endereço sem rua, validação, saída do painel, card e folha do M3, cardápio, contador do carrinho…)
│   ├── direcoes/         # direções visuais (só no yarn dev): rotas, índice, compartilhado/ (só lógica) e estilos/<estilo>/ (Home, secoes/, componentes/, scss/, __tests__/)
│   ├── handlers/         # fluxo de login e cadastro
│   ├── json/             # cardápio (products.json)
│   ├── layouts/          # MainLayout (loja) e AdminLayout (painel)
│   ├── plugins/          # registro dos ícones do Font Awesome
│   ├── router/           # rotas, guards, título da página e foco
│   ├── services/         # autenticação simulada do cliente e do administrador, cliente do Supabase e pedidos no servidor
│   ├── stores/           # Pinia: carrinho, pedidos, produtos, admin, pedidos do painel, avisos e a sessão das telas de conta
│   ├── utils/            # textos da loja (textosLoja.js), preço, máscaras, validações, hash de senha, busca, contraste, contatos, status do pedido, formas de pagamento, formulário de produto e dados de exemplo do painel
│   └── views/            # páginas da loja, admin/ e auth/ (as telas de conta, sem rota)
├── AUDIT.md              # auditoria de UI/UX que deu origem ao redesign
├── SPEC.md               # especificação do redesign "Brasa"
├── TESTING.md            # testes
└── CLAUDE.md             # orientações para o Claude Code
```

## Dados no navegador

Os pedidos ficam no servidor. O resto do estado fica no `localStorage`, nestas chaves:

| Chave | Conteúdo |
|---|---|
| `smash-burger:cart:v1` | Itens do carrinho (sem as imagens enviadas pelo painel, que voltam do cardápio) |
| `smash-burger:visitor` | Identificação anônima do visitante no Supabase, criada no primeiro pedido. É ela que dá acesso aos pedidos: apagar esta chave é perdê-los de vista. Fora do formato, ela sai, e o próximo pedido cria outra |
| `smash-burger:orders` | Número do último pedido e o envio ainda sem resposta (forma de pagamento, nome e o código que evita o pedido em dobro). A lista de pedidos não é gravada |
| `smash-burger:session` e `smash-burger:account` | Sessão e cadastro das telas de conta, hoje sem rota: a loja não os grava mais. Os pedidos guardados ali por versões antigas não aparecem em "Meus pedidos" |
| `admin` | Administrador criado à mão (no site publicado), com a senha em hash depois do primeiro login |
| `smash-burger:admin-session` | Sessão do painel (sem a senha) |
| `smash-burger:catalog` | Cardápio editado no painel, com as imagens enviadas |
| `smash-burger:admin-orders` | Pedidos do painel e o status de cada um |

- **Cardápio publicado novo:** quando o `products.json` muda, as alterações do painel salvas neste navegador dão lugar a ele.
- **Dados editados à mão:** ao carregar, o carrinho é conferido com o cardápio (preço, nome e imagem vêm do catálogo, e o item que não bate com ele sai); o último pedido, o envio sem resposta, o painel, o cardápio salvo e os pedidos do painel são conferidos campo a campo, e o que não estiver no formato sai. Ao confirmar o pedido, o carrinho é conferido de novo, aqui e no servidor: se algum preço mudou, o pedido espera uma nova confirmação.
- **Espaço:** as imagens enviadas pelo painel têm um limite no navegador; sem espaço, o modal pede uma imagem menor.

Para recomeçar do zero, apague os dados do site nas ferramentas do navegador.

## Testes

Há 1097 testes unitários, em 87 arquivos: 1031 em `src/__tests__/` e 66 nas direções visuais. Eles cobrem os pares de contraste dos tokens, a base de estilo (movimento reduzido, títulos, anel de foco, mixins do M3 e nenhum nome de token antigo na produção), os ícones registrados, o `BaseButton` (inclusive a folha de estilo compilada), os componentes e a lógica da Home do M3 copiados para a produção (foto, botão dividido, folha de ingredientes, itens de lista, cardápio, contatos, textos da loja, retorno "Adicionado", contador do carrinho e links), a moldura do M3 (toolbar, rodapé, layout da loja e as folhas de estilo compiladas), o Cardápio do M3 (o grupo de categorias com rádios nativos, a região da grade nomeada pela categoria, a categoria vazia, a folha que fecha ao trocar de categoria e o retorno no card de origem), o modal Personalizar (o prato do montador, a foto, as linhas de checkbox, os adicionais e o CTA) e as folhas de estilo dos dois, o carrinho, o pagamento e a confirmação do M3 (a lista segmentada com a miniatura pela categoria, o foco depois de remover e de desfazer, as seções com títulos, os rádios sem marcado ao abrir, o aviso de demonstração, o nome opcional, cada resposta do servidor, a confirmação recarregada, o CTA desabilitado e carregando, a faixa com o número e a forma do pedido) e as folhas de estilo deles, o campo de formulário do M3 (o erro no lugar da ajuda, a região viva do CEP, o somente leitura e o botão de mostrar a senha), o login, o cadastro e o perfil do M3 (o banner junto do botão, o aviso de conta salva, as seções, o histórico em lista segmentada e o rótulo de status) e as folhas de estilo deles, o painel do M3 (a coluna e a gaveta modal com o `inert` e a volta do foco, um item atual por rota, os atalhos com o selo, o card de produto, o rótulo de status, o seletor de imagem e o login com o banner junto do botão) e as folhas de estilo dele, a Home do M3 (as seções do desenho, o feed com o destaque, a folha de ingredientes, os adicionais em chips, as listas, o horário e contato, o modal aberto pela Home, o contrato de que nenhuma seção usa o carrinho e o cookie do destaque), os componentes base do M3 (o aviso e a store dele, com as listas vivas, o tempo por tipo, a saída na troca de rota, o foco depois de fechar e a retenção com um diálogo aberto; o diálogo, com o foco preso também a partir do título, os divisores e a região de anúncio; o estado vazio; o seletor de quantidade no limite; e as folhas de estilo deles), o isolamento da produção em relação às direções visuais, `AppToast`, o carrinho e a conferência dele com o cardápio, a conta (login, senha em hash, sessão, histórico, perfil e exclusão), as máscaras e as validações, o estado salvo no `localStorage`, as telas de cadastro, de perfil e de pagamento, "Meus pedidos" e a store dos pedidos (o envio pendente, a repetição sem pedido em dobro e a lista vazia), o painel (login e admin de teste, produtos, formulário e imagem do produto, pedidos, contadores, busca, detalhes, perfil, configurações e dados salvos), a consulta de CEP, as rotas, o script de auditoria do lockfile, as proteções do CI e do repositório (inclusive o Vitest e o ESLint sem os worktrees de `.claude/worktrees/`, e um Vite só no `yarn.lock`), o vigia do servidor, a Content-Security-Policy, o que o build descarta (`console.log` e o admin de teste), o serviço de pedidos no servidor, os preços do servidor iguais aos do site e nenhuma chave secreta nos arquivos versionados. O banco tem os próprios testes, em `supabase/tests/`. O que cada um cobre, como rodar e a verificação no navegador estão em [TESTING.md](./TESTING.md).

## Deploy

Todo push na `main` dispara o workflow [`deploy.yml`](./.github/workflows/deploy.yml), que:

1. instala as dependências com `yarn install --immutable --check-cache` (Node 22), com o Yarn conferido pelo hash do `packageManager` e cada pacote do `.yarn/cache` comparado com o do registro do npm;
2. gera o build;
3. publica a pasta `dist/` no GitHub Pages.

O job que instala e gera o build só tem permissão de leitura; a escrita no Pages fica no job que publica. As actions são fixadas por SHA, e o Dependabot abre uma PR por mês para a `develop` com as versões novas. As PRs de segurança dele vão para a `main` e nem sempre corrigem o alerta: confira antes de mergear.

Como cada pacote é baixado de novo, o deploy depende do registro do npm: se ele estiver fora do ar, rode o workflow de novo mais tarde.

O GitHub Pages não permite configurar cabeçalhos, então a Content-Security-Policy fica numa `<meta>` do `index.html`: scripts só do próprio site, e conexões só com ele, com o projeto no Supabase, com o ViaCEP e com a BrasilAPI. Um recurso novo de outra origem (script, API, imagem ou fonte) precisa entrar nessa política. O build também descarta as chamadas de `console.log` cujo valor não é usado, e o ESLint recusa um `console.log` como corpo de arrow function sem chaves, caso que o build não alcança.

### Vigia do servidor

O workflow [`vigia-servidor.yml`](./.github/workflows/vigia-servidor.yml) roda todo dia, às 7h23 de Brasília, só na `main`, e consulta o cardápio no Supabase com a chave pública. Ele evita que o projeto seja pausado por falta de uso e falha, com um resumo em português, se o servidor não responder, se a lista vier vazia ou se um nome ou preço for diferente do site. O selo no alto deste README mostra o último resultado.

- **À mão:** `node scripts/vigia-servidor.mjs`, sem instalar nada, ou **Actions > Vigia do servidor > Run workflow**.
- **Se falhar:** veja "Se algo parar", na seção 4 do [PLAN.md](./docs/evolucao/PLAN.md). O GitHub desliga agendamentos depois de 60 dias sem atividade no repositório.

Para publicar um fork com outro nome de repositório, ajuste o `base` no `vite.config.js`.

## Documentação de design

- [AUDIT.md](./AUDIT.md): auditoria de UI/UX da versão anterior, com os achados numerados (ex.: `[FLX-09]`).
- [SPEC.md](./SPEC.md): especificação do redesign "Brasa": tokens, componentes, telas, micro-interações e critérios de aceite.
- [docs/direcoes/PESQUISA.md](./docs/direcoes/PESQUISA.md): pesquisa dos estilos das direções visuais (sete na rodada 1, três na rodada 2), com as fontes, as decisões e o que não abriu; os dossiês da rodada 2 ficam em `docs/direcoes/pesquisa/` e os desenhos das Homes novas em `docs/direcoes/desenho/`.
- [docs/evolucao/PLAN.md](./docs/evolucao/PLAN.md): plano do back-end no Supabase, em fases; o andamento e as provas de cada fase ficam no [PROGRESSO.md](./docs/evolucao/PROGRESSO.md).

## Limitações conhecidas

- **Pedidos ligados ao navegador:** sem conta, só o navegador que pediu vê o pedido. Limpar os dados do site, trocar de aparelho ou usar uma janela anônima começa do zero.
- **Limites da demonstração:** 10 pedidos por visitante em 24 horas e 20 itens diferentes por pedido. Uma tarefa no banco apaga, de hora em hora, os pedidos com 7 dias e os visitantes anônimos sem pedido, criados há mais de 1 dia.
- **Servidor fora do ar:** o cardápio e o carrinho funcionam. O pedido não sai, o carrinho fica guardado, e o pagamento, a confirmação e "Meus pedidos" oferecem "Tentar de novo".
- **Senha do painel:** guardada como hash PBKDF2-SHA256 (WebCrypto, sal aleatório, 600 mil iterações), mas no navegador, onde o login também é conferido. Use dados fictícios.
- **Pagamento simulado:** nenhuma cobrança é feita.
- **Painel administrativo:**
  - indicadores, relatórios e os pedidos iniciais são dados de exemplo;
  - o cardápio e os pedidos editados valem só no navegador onde foram editados, e os pedidos da loja ainda não aparecem no painel. O servidor cobra pelo cardápio publicado: um preço editado no painel não vale no pedido, e um produto criado lá não pode ser pedido.
- **CEP:** a busca, nas telas de conta sem rota, depende do ViaCEP e, se ele falhar ou não responder em 4 s, da BrasilAPI.
- **Embutir em `<iframe>`:** a diretiva `frame-ancestors` não vale em `<meta>`, e o GitHub Pages não deixa enviá-la por cabeçalho. Por isso, outro site pode exibir este dentro de um `<iframe>`.

## Próximos passos

- [x] Pedidos num banco de dados, sem conta
- [ ] Cardápio no banco de dados
- [ ] Integração com um gateway de pagamento
- [ ] Painel administrativo com dados reais, salvos no back-end
- [ ] Notificações do andamento do pedido em tempo real
- [ ] Mais testes (utilitários, rotas, telas) e verificação no navegador no CI

## Como contribuir

1. Crie um branch a partir da `develop` atualizada, por exemplo `feature/nome-da-mudanca` ou `fix/nome-do-problema`. Quem não é do projeto deve fazer um fork.
2. Escreva os commits em português, no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/), por exemplo `feat(carrinho): ...`, `fix(fluxo): ...` ou `docs: ...`.
3. Antes do pull request, rode `yarn lint`, `yarn test:unit --run` e `yarn build`.
4. Abra o pull request para a `develop`. A `develop` vai para a `main` por outro pull request. Use "Create a merge commit" para os dois branches manterem os mesmos commits.

## Autor

**Lucas Elias Dickmann**: [LinkedIn](https://www.linkedin.com/in/lucas-dickmann) · [GitHub](https://github.com/ledickmann)
