// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vitestConfig from '../../vitest.config.js';
import eslintConfig from '../../eslint.config.js';

// Regressão das proteções do CI e do repositório: escrita só no job que publica,
// actions fixadas por SHA, Yarn conferido pelo hash, --check-cache e .gitignore
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const ler = (caminho) => readFileSync(`${RAIZ}${caminho}`, 'utf8').replace(/\r\n/g, '\n');

// Tira os comentários, para um texto explicativo não contar como configuração
const semComentarios = (texto) =>
  texto
    .split('\n')
    .map((linha) => linha.replace(/(^|\s)#.*$/, ''))
    .join('\n');

const lerWorkflow = (nome) => {
  const workflow = ler(`.github/workflows/${nome}`);
  const [topo, jobsTexto] = semComentarios(workflow).split(/^jobs:[ \t]*$/m);
  // Cada job começa numa linha com dois espaços de recuo, o nome e dois-pontos
  const jobs = Object.fromEntries(
    jobsTexto
      .split(/^(?= {2}[\w-]+:[ \t]*$)/m)
      .filter((bloco) => /^ {2}[\w-]+:/.test(bloco))
      .map((bloco) => [bloco.match(/^ {2}([\w-]+):/)[1], bloco]),
  );
  return { topo, jobs, usos: (workflow.match(/^\s*(?:-\s+)?uses:.*$/gm) ?? []).map((uso) => uso.trim()) };
};

const { topo, jobs, usos } = lerWorkflow('deploy.yml');

describe('workflows', () => {
  it.each(readdirSync(`${RAIZ}.github/workflows`))('%s fixa cada action pelo SHA do commit, com a versão em comentário', (nome) => {
    const { usos } = lerWorkflow(nome);

    expect(usos).not.toHaveLength(0);
    expect(usos.filter((uso) => !/uses: [\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(uso))).toEqual([]);
  });
});

describe('workflow de deploy', () => {

  it('dá escrita só ao job deploy, e o build não guarda o token', () => {
    expect(topo).toMatch(/^permissions:\n {2}contents: read\n(?! {2}\S)/m);
    expect(Object.keys(jobs).filter((nome) => /:\s*write\b/.test(jobs[nome]))).toEqual(['deploy']);
    expect(jobs.deploy).toMatch(/^ {4}permissions:\n {6}pages: write\n {6}id-token: write\n(?! {6}\S)/m);
    expect(jobs.build).toMatch(/^ {4}permissions:\n {6}contents: read\n {6}pages: read\n(?! {6}\S)/m);
    expect(jobs.build).toMatch(/^ {10}persist-credentials: false$/m);
  });

  it('confere o Yarn pelo hash e o .yarn/cache pelo registro', () => {
    const { packageManager } = JSON.parse(ler('package.json'));

    expect(packageManager).toMatch(/^yarn@\d+\.\d+\.\d+\+sha512\.[0-9a-f]{128}$/);
    // Com a versão na linha de comando (corepack yarn@x.y.z), o Corepack não confere o hash
    expect(Object.values(jobs).join('')).not.toMatch(/corepack\s+yarn@/);
    expect(jobs.build).toMatch(/^ {8}run: corepack yarn install --immutable --check-cache$/m);
  });
});

describe('workflow do vigia', () => {
  const vigia = lerWorkflow('vigia-servidor.yml');
  const job = Object.values(vigia.jobs).join('');

  it('roda todo dia, fora da hora cheia, e também à mão', () => {
    const [, minuto, resto] = vigia.topo.match(/^ {4}- cron: '(\d+) (.+)'$/m);

    expect(Number(minuto)).toBeGreaterThan(0);
    expect(resto).toBe('10 * * *');
    expect(vigia.topo).toMatch(/^ {2}workflow_dispatch:$/m);
  });

  it('só roda na main, só lê e não guarda o token', () => {
    expect(Object.keys(vigia.jobs)).toHaveLength(1);
    expect(job).toMatch(/^ {4}if: github\.ref == 'refs\/heads\/main'$/m);
    expect(vigia.topo).toMatch(/^permissions:\n {2}contents: read\n(?! {2}\S)/m);
    expect(job).not.toMatch(/permissions:|:\s*write\b|secrets\./);
    expect(job).toMatch(/^ {10}persist-credentials: false$/m);
  });

  it('usa as mesmas actions do deploy e só o Node, sem instalar nada', () => {
    expect(vigia.usos.filter((uso) => !usos.includes(uso))).toEqual([]);
    expect(job.match(/^\s*run:.*$/gm).map((linha) => linha.trim())).toEqual(['run: node scripts/vigia-servidor.mjs']);
  });
});

// O Vitest aceita os Vites 6, 7 e 8. Sem isto, o lockfile guarda um segundo Vite só para os testes, com
// alertas próprios que o Dependabot não corrige (na PR #62, ele subiu o outro). Se reprovar, rode
// `corepack yarn dedupe vite`; se continuar, veja "Dependências" no CLAUDE.md
describe('yarn.lock', () => {
  it('tem um Vite só: os testes rodam no mesmo que gera o site', () => {
    const versoes = [...ler('yarn.lock').matchAll(/^ {2}resolution: "vite@npm:([^"]+)"$/gm)].map(([, versao]) => versao);

    expect(versoes).toHaveLength(1);
  });
});

// Os worktrees ficam dentro do checkout principal, em .claude/worktrees/. Sem a exclusão, o Vitest
// da raiz roda os testes deles com o alias @ da raiz, e cada módulo carrega em duas cópias
describe('config do Vitest e do ESLint', () => {
  it('o Vitest não coleta os testes dos worktrees e passa aos workers a flag do webstorage', () => {
    expect(vitestConfig.test.exclude).toContain('.claude/worktrees/**');
    // A partir do Node 25, o localStorage do Node toma o lugar do jsdom
    expect(vitestConfig.test.execArgv).toContain('--no-experimental-webstorage');
  });

  it('o ESLint não lê os arquivos dos worktrees', () => {
    const ignorados = eslintConfig.find((bloco) => bloco.name === 'app/files-to-ignore');

    expect(ignorados.ignores).toContain('**/.claude/worktrees/**');
  });
});

// O core.excludesFile vazio desliga o gitignore global de quem roda o teste
const git = (cwd, args, input) =>
  spawnSync('git', ['-c', 'core.excludesFile=', ...args], { cwd, input, encoding: 'utf8', timeout: 10000 });

// Sem git, ou fora de um repositório, o teste do .gitignore é pulado
const GIT = git(RAIZ, ['rev-parse', '--is-inside-work-tree']).stdout?.trim() === 'true';

describe.skipIf(!GIT)('.gitignore', () => {
  // Repositório vazio, sem template, só com o .gitignore do projeto: assim o
  // .git/info/exclude e o gitignore global de cada máquina não entram na conta
  let pasta;

  beforeAll(() => {
    pasta = mkdtempSync(join(tmpdir(), 'gitignore-'));
    git(pasta, ['init', '-q', '--template=']);
    copyFileSync(join(RAIZ, '.gitignore'), join(pasta, '.gitignore'));
  });

  afterAll(() => {
    if (pasta) rmSync(pasta, { recursive: true, force: true });
  });

  // Dos caminhos dados, devolve os que o .gitignore ignora (--no-index: só as regras)
  const ignorados = (caminhos) => {
    const r = git(pasta, ['check-ignore', '--no-index', '--stdin', '-z'], caminhos.join('\0'));
    if (r.status !== 0 && r.status !== 1) throw new Error(`git check-ignore falhou: ${r.stderr}`);
    return r.stdout.split('\0').filter(Boolean);
  };

  it('ignora os arquivos de ambiente, o estado da instalação e a pasta .vscode, e nenhum arquivo rastreado', () => {
    expect(
      ignorados([
        '.env',
        '.env.production',
        '.env.local',
        '.env.example',
        '.yarn/install-state.gz',
        '.vscode/extensions.json',
      ]),
    ).toEqual(['.env', '.env.production', '.env.local', '.yarn/install-state.gz', '.vscode/extensions.json']);

    const rastreados = git(RAIZ, ['ls-files', '-z']).stdout.split('\0').filter(Boolean);
    expect(rastreados).not.toHaveLength(0);
    expect(ignorados(rastreados)).toEqual([]);
  });
});

// O repositório é público. A chave sb_publishable_ pode ficar no código; a secreta e os tokens, não.
// O formato inteiro, e não a menção: o PLAN.md cita os dois prefixos
const SEGREDOS = 'sb_secret_[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}';

const arquivosComSegredo = (pasta) => {
  const r = git(pasta, ['grep', '-lIE', '-e', SEGREDOS]);
  if (r.status !== 0 && r.status !== 1) throw new Error(`git grep falhou: ${r.stderr}`);
  return r.stdout.split('\n').filter(Boolean);
};

describe.skipIf(!GIT)('segredos do Supabase', () => {
  it('nenhum arquivo versionado tem chave secreta nem token', () => {
    expect(arquivosComSegredo(RAIZ)).toEqual([]);
  });

  it('controle: a busca acha os dois formatos e aceita a menção e a chave pública', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'segredos-'));
    try {
      git(pasta, ['init', '-q', '--template=']);
      const letras = 'a'.repeat(24);
      const arquivos = {
        'chave.js': `const chave = 'sb_secret_${letras}';`,
        'token.md': `token: eyJ${letras}.eyJ${letras}.${letras}`,
        'mencao.md': 'A `sb_secret_…` e as chaves antigas (`eyJ…`) não entram aqui.',
        'publica.js': `const chave = 'sb_publishable_${letras}';`,
      };
      for (const [nome, texto] of Object.entries(arquivos)) writeFileSync(join(pasta, nome), texto);
      git(pasta, ['add', '.']);

      expect(arquivosComSegredo(pasta)).toEqual(['chave.js', 'token.md']);
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});
