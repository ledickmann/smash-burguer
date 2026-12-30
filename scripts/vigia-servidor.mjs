// Consulta o servidor todo dia: o Supabase pausa o projeto parado, e a falha fica visível no GitHub Actions. Só com a
// chave pública: node scripts/vigia-servidor.mjs [endereço]
import { appendFileSync, readFileSync } from 'node:fs';
import process from 'node:process';
import { setTimeout as esperar } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../src/config/supabase.js';
import { formatPrice } from '../src/utils/formatters.js';

const CONSULTAS = 4;
const TENTATIVAS = 3;
const PRAZO = 10_000;

const cardapio = JSON.parse(readFileSync(new URL('../src/json/products.json', import.meta.url), 'utf8'));
const daCategoria = (category, lista) => lista.map((item) => ({ ...item, category }));
const DO_SITE = {
  products: Object.entries(cardapio.menuItems).flatMap(([category, lista]) => daCategoria(category, lista)),
  additionals: [...daCategoria('foods', cardapio.foodAdditionals), ...daCategoria('desserts', cardapio.dessertAdditionals)],
};
const NOMES = { products: 'os produtos', additionals: 'os adicionais' };

const ler = async (endereco, tabela) => {
  const resposta = await fetch(`${endereco}/rest/v1/${tabela}?select=category,id,name,price`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    signal: AbortSignal.timeout(PRAZO),
  });
  if (!resposta.ok) throw new Error(`resposta ${resposta.status}`);
  const linhas = await resposta.json();
  if (!linhas.length) throw new Error('lista vazia');
  return linhas;
};

const insistir = async (endereco, tabela, pausa) => {
  for (let tentativa = 1; ; tentativa += 1) {
    try {
      return await ler(endereco, tabela);
    } catch (erro) {
      if (tentativa === TENTATIVAS) {
        const motivo = erro.cause?.code ?? erro.message;
        throw new Error(`Sem ${NOMES[tabela]} depois de ${TENTATIVAS} tentativas: ${motivo}.`, { cause: erro });
      }
      await esperar(pausa * tentativa);
    }
  }
};

// Até a fase 4 do docs/evolucao/PLAN.md, o site cobra pelo products.json, e um preço diferente trava os pedidos
const diferencas = (doSite, doServidor) => {
  const chave = ({ category, id }) => `${category}/${id}`;
  const noServidor = new Map(doServidor.map((linha) => [chave(linha), linha]));
  const noSite = new Set(doSite.map(chave));
  return [
    ...doSite.flatMap((item) => {
      const linha = noServidor.get(chave(item));
      if (!linha) return `${item.name}: não está no servidor.`;
      if (linha.name !== item.name) return `${item.name}: no servidor, o nome é “${linha.name}”.`;
      if (linha.price === item.price) return [];
      return `${item.name}: ${formatPrice(item.price)} no site e ${formatPrice(linha.price)} no servidor.`;
    }),
    ...doServidor.filter((linha) => !noSite.has(chave(linha))).map(({ name }) => `${name}: está no servidor, e não no site.`),
  ];
};

export const vigiar = async ({ endereco = SUPABASE_URL, pausa = 3000 } = {}) => {
  const tabelas = Object.keys(DO_SITE);
  let lidas;
  for (let consulta = 1; consulta <= CONSULTAS; consulta += 1) {
    if (consulta > 1) await esperar(pausa);
    lidas = await Promise.allSettled(tabelas.map((tabela) => insistir(endereco, tabela, pausa)));
    const falhas = lidas.filter(({ status }) => status === 'rejected');
    if (falhas.length) return { erros: falhas.map(({ reason }) => reason.message) };
  }
  const [produtos, adicionais] = lidas.map(({ value }) => value);
  return {
    erros: tabelas.flatMap((tabela, i) => diferencas(DO_SITE[tabela], lidas[i].value)),
    produtos: produtos.length,
    adicionais: adicionais.length,
  };
};

// Uma quebra de linha num nome vindo do servidor começaria outro comando do GitHub Actions
const semQuebra = (texto) => texto.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

export const relatar = ({ erros, produtos, adicionais }) => {
  if (!erros.length) {
    const tudoCerto = `Servidor no ar: ${produtos} produtos e ${adicionais} adicionais, com os nomes e os preços do site.`;
    return { codigo: 0, linhas: [tudoCerto], resumo: `### Vigia do servidor\n\n${tudoCerto}\n` };
  }
  return {
    codigo: 1,
    linhas: erros.map((erro) => `::error::${semQuebra(erro)}`),
    resumo: [
      '### Vigia do servidor: algo parou',
      '',
      ...erros.map((erro) => `- ${erro}`),
      '',
      'O que fazer: `docs/evolucao/PLAN.md`, seção 4, "Se algo parar".',
      '',
    ].join('\n'),
  };
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { codigo, linhas, resumo } = relatar(await vigiar({ endereco: process.argv[2] }));
  linhas.forEach((linha) => console.log(linha));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo);
  process.exitCode = codigo;
}
