// @vitest-environment node
// A página das Homes do acervo (exceção autorizada em 27/12/2026: SPEC-material §11.4). O body, o anel
// de foco e o skip link da produção leem os papéis do M3; o bloco de ../_tokens.scss os devolve aos
// apelidos que cada estilo redefine. Vale só para as três Homes, e não para o índice nem para a loja.
// Os arquivos são lidos pelo node:fs (no Vitest, um .scss importado com ?raw chega vazio).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass-embedded';
import { describe, expect, it } from 'vitest';
import { DIRECOES } from '../direcoes';

const PASTA = fileURLToPath(new URL('../', import.meta.url));
const ler = (caminho) => readFileSync(`${PASTA}${caminho}`, 'utf8');
const css = compile(`${PASTA}_tokens.scss`).css;
const regras = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, seletor, corpo]) => ({
  seletor: seletor.trim().replace(/\s+/g, ' '),
  corpo: corpo.trim().replace(/\s+/g, ' '),
}));
const daPagina = regras.filter(({ seletor }) => seletor !== ':root');
const PREFIXO = `:where(:root:is(${DIRECOES.map(({ slug }) => `[data-direcao=${slug}]`).join(', ')}))`;
const corpoDe = (alvo) => daPagina.find(({ seletor }) => seletor === `${PREFIXO} ${alvo}`)?.corpo ?? '';

describe('página das Homes do acervo', () => {
  it('cada regra vale só para as três Homes, sem peso extra na especificidade', () => {
    expect(DIRECOES.map(({ slug }) => slug)).toEqual(['material', 'esqueumorfismo', 'neumorfismo']);
    expect(daPagina).toHaveLength(5);
    expect(daPagina.filter(({ seletor }) => !seletor.startsWith(`${PREFIXO} `)).map(({ seletor }) => seletor)).toEqual([]);
  });

  it('devolve ao estilo o fundo, o texto, o anel de foco e o skip link', () => {
    expect(corpoDe('body')).toBe(
      'background: var(--color-bg); color: var(--color-ink); font: 400 var(--text-md)/var(--leading-body) var(--font-text);'
    );
    expect(corpoDe(':focus-visible')).toBe('outline-color: var(--color-focus);');
    expect(corpoDe(':is(input, select, textarea):focus-visible')).toBe('border-color: var(--color-accent);');
    expect(corpoDe('.skip-link')).toBe('border-radius: var(--radius-sm); background: var(--color-accent); color: var(--color-accent-ink);');
    expect(corpoDe('.skip-link:focus-visible')).toBe('outline-color: var(--color-ink);');
  });

  // A produção não define mais esses nomes: um que falte num estilo apaga a declaração inteira
  it.each(DIRECOES.map(({ slug }) => slug))('%s define todos os nomes que o bloco lê', (slug) => {
    const lidos = [...new Set(daPagina.flatMap(({ corpo }) => [...corpo.matchAll(/var\(--([a-z0-9-]+)\)/g)].map(([, nome]) => nome)))];
    const definidos = new Set([...ler(`estilos/${slug}/_tokens.scss`).matchAll(/--([a-z0-9-]+):/g)].map(([, nome]) => nome));
    expect(lidos).toHaveLength(9);
    expect(lidos.filter((nome) => !definidos.has(nome))).toEqual([]);
  });
});
