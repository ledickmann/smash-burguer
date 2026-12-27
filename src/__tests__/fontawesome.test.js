// @vitest-environment node
// Ícones do plugin (SPEC-material §4.3): cada um registrado é usado por nome em src/, acervo incluído,
// e cada um que a loja e o painel pedem por nome está registrado. Um ícone sem registro some da tela
// só com um aviso no console; um registrado sem uso pesa no build.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { library } from '@fortawesome/fontawesome-svg-core';
import { describe, expect, it, vi } from 'vitest';

const SRC = fileURLToPath(new URL('../', import.meta.url));
const arquivos = readdirSync(SRC, { recursive: true })
  .map((caminho) => caminho.replace(/\\/g, '/'))
  .filter((caminho) => /\.(vue|js)$/.test(caminho) && !/(^|\/)__tests__\//.test(caminho) && caminho !== 'plugins/fontawesome.js')
  .map((caminho) => [caminho, readFileSync(`${SRC}${caminho}`, 'utf8')]);

// O plugin registra ao ser importado; o espião guarda o que ele passa à biblioteca
const add = vi.spyOn(library, 'add');
await import('@/plugins/fontawesome');
const registrados = add.mock.calls.flat();
// O nome e os apelidos do pacote: o "tachometer-alt" de hoje é o "gauge-high"
const nomesDe = ({ iconName, icon }) => [iconName, ...icon[2].filter((apelido) => typeof apelido === 'string')];

describe('ícones do Font Awesome', () => {
  it('cada ícone registrado é usado em src/', () => {
    expect(registrados.length).toBeGreaterThan(20);
    const semUso = registrados.filter((icone) => !nomesDe(icone).some((nome) => arquivos.some(([, fonte]) => new RegExp(`["'\`]${nome}["'\`]`).test(fonte))));
    expect(semUso.map(({ prefix, iconName }) => `${prefix} ${iconName}`)).toEqual([]);
  });

  it('cada ícone pedido por prefixo e nome está registrado', () => {
    const existentes = new Set(registrados.flatMap((icone) => nomesDe(icone).map((nome) => `${icone.prefix} ${nome}`)));
    const pedidos = arquivos.flatMap(([caminho, fonte]) =>
      [...fonte.matchAll(/\[\s*["'](fa[srb])["'],\s*["']([a-z0-9-]+)["']\s*\]/g)].map(([, prefixo, nome]) => [caminho, `${prefixo} ${nome}`])
    );
    expect(pedidos.length).toBeGreaterThan(20);
    // As redes do dados.js do acervo são só dado: nenhuma Home as mostra (os testes dela conferem)
    const faltando = pedidos.filter(([caminho, icone]) => !existentes.has(icone) && !(caminho === 'direcoes/compartilhado/dados.js' && icone.startsWith('fab ')));
    expect(faltando.map(([caminho, icone]) => `${caminho}: ${icone}`)).toEqual([]);
  });
});
