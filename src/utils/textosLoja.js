// Textos, contatos e rótulos reais da loja: a fonte única deles na produção (SPEC-material §4.1,
// "Lógica que vem junto"). Cópia de src/direcoes/compartilhado/dados.js, que segue no acervo, sem o
// carrossel (SECAO) e sem as redes sociais (REDES, §5.10). Onde cada texto aparece está no bloco.
// Módulo puro (sem Vue). Nenhum texto de loja novo além da microcopy da Home revisada (TEXTOS, §8.2).

// Marca, no cabeçalho e no rodapé, e descrição do rodapé. Endereço, telefone e e-mail também saem
// sozinhos, para mostrar o rótulo e o valor separados (sem juntar com "·")
export const MARCA = "Smash Burger";
export const DESCRICAO =
  "Sabor irresistível em cada mordida. Burgers suculentos, ingredientes frescos e um toque especial.";
export const ENDERECO = "Rua Beira da Praia - Navegantes, SC";
export const TELEFONE = "+55 47 5 6355 3265";
export const EMAIL = "contato@smashburger.com.br";
export const HORARIO = "Terça a sexta, das 13h à 01h";

// src/components/home/M3SecaoHero.vue
export const HERO = {
  titulo: "Smash na chapa, entregue quente",
  texto: "Hambúrgueres artesanais prensados na hora. De terça a sexta, das 13h à 01h.",
  acao: "Ver cardápio",
  imagem: "/images/fundos/banner-burger-bg",
  alt: "Hambúrguer artesanal com queijo, carne prensada e alface",
  largura: 960,
  altura: 906,
};

// Recorte com transparência: WebP com alfa em 480 e 960, PNG 960 de reserva
export const IMAGEM_HERO = { widths: [480, 960], fallbackWidth: 960, fallbackExt: "png" };

// Rótulos da lista de horário e contato (M3Rodape e a seção "onde" da Home)
export const RODAPE = {
  endereco: "Endereço",
  horario: "Horário",
};

// Linha de direitos, em três partes e sem separadores: o M3Rodape mostra cada uma num item
// (SPEC-material §10.2)
export const DIREITOS = [`© 2026 ${MARCA}`, "Sabiá Operações", "Desenvolvido por Lucas Elias Dickmann"];

// Ícones por nome, registrados em src/plugins/fontawesome.js
export const NOVA_ABA = " (abre em nova aba)";
export const CONTATOS = [
  {
    chave: "endereco",
    texto: ENDERECO,
    href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ENDERECO)}`,
    externo: true,
    icone: ["fas", "location-dot"],
  },
  {
    chave: "whatsapp",
    // O rótulo sozinho, para mostrar rótulo e número separados (sem o "·")
    rotulo: "WhatsApp",
    texto: `WhatsApp · ${TELEFONE}`,
    href: `https://wa.me/${TELEFONE.replace(/\D/g, "")}`,
    externo: true,
    icone: ["fas", "phone"],
  },
  {
    chave: "email",
    texto: EMAIL,
    href: `mailto:${EMAIL}`,
    externo: false,
    icone: ["far", "envelope"],
  },
];

// Pagamento. O endereço não vai ao servidor
export const ENDERECO_EXEMPLO = ["Rua do Exemplo, 123", "Centro", "Navegantes/SC"];
export const AVISO_DEMONSTRACAO =
  "Esta loja é uma demonstração: nada será cobrado nem entregue. O pedido fica guardado por 7 dias e depois é apagado.";

// src/views/MenuView.vue: a frase do cabeçalho do Cardápio
export const FRASE_CARDAPIO = "Escolha, personalize e peça.";

// src/views/MenuView.vue (opções do CategoryTabs e h2 da região): rótulo de cada lista de
// products.json > menuItems
export const CATEGORIAS = [
  { chave: "foods", rotulo: "Hambúrgueres" },
  { chave: "drinks", rotulo: "Bebidas" },
  { chave: "desserts", rotulo: "Sobremesas" },
];

// Microcopy da Home (src/direcoes/estilos/material/textos.js), revisada pela SPEC-material §8.2 com a
// skill de UX copy. Sem número, prazo, taxa, preço, nota, promessa nem promoção.
// - ingredientes: a legenda da seção do src/components/ModalAdditional.vue;
// - vazio: o título do EmptyState do src/views/MenuView.vue;
// - ondeTitulo: o h2 da seção "onde". Na referência era "Onde e quando", que deixava de fora o WhatsApp
//   e o e-mail; a lista é a "de horário e contato" do rodapé fora da Home (decisão g), e o endereço
//   já ficava entre os contatos no rodapé da Brasa;
// - email: o rótulo dos formulários (LoginView, RegisterView e ProfileView);
// - whatsapp: o CONTATOS[whatsapp].rotulo;
// - monteTitulo: o h2 da seção dos adicionais (etapa 5a), o título "Adicionais" do modal, onde esses
//   itens se escolhem. Na referência é "Monte o seu", que prometia montar o lanche do zero (o modal só
//   tira ingredientes e acrescenta adicionais); escolha do usuário em 21/11/2026;
// - monteLanche e monteSobremesa: os h3 dos dois grupos. "No hambúrguer", e não o rótulo
//   "Hambúrgueres", que inclui a Batata Frita, sem adicionais no modal.
export const TEXTOS = {
  ingredientes: "Ingredientes",
  vazio: "Nada nesta categoria por enquanto",
  ondeTitulo: "Horário e contato",
  email: "E-mail",
  whatsapp: "WhatsApp",
  monteTitulo: "Adicionais",
  monteLanche: "No hambúrguer",
  monteSobremesa: "Na sobremesa",
};
