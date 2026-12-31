import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SUPABASE_URL } from '@/config/supabase';

// A biblioteca é a de verdade; só o servidor é simulado, por endereço
const VISITOR_KEY = 'smash-burger:visitor';
const LOGIN = '/auth/v1/signup';
const RENOVACAO = '/auth/v1/token';
const PEDIR = '/rest/v1/rpc/place_order';
const LISTAR = '/rest/v1/orders';

const agora = () => Math.floor(Date.now() / 1000);
const sessao = (nome, expiraEm = 3600) => ({
  access_token: `acesso-${nome}`,
  refresh_token: `renova-${nome}`,
  token_type: 'bearer',
  expires_in: expiraEm,
  expires_at: agora() + expiraEm,
  user: { id: nome, is_anonymous: true },
});
const responde = (corpo, status = 200) => () =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
const semRede = () => {
  throw new TypeError('Failed to fetch');
};
const semResposta = (url, { signal }) =>
  new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));

let servidor;
const chamadas = (caminho) => fetch.mock.calls.filter(([url]) => new URL(url).pathname === caminho);
const corpoDe = ([, init]) => JSON.parse(init.body);
const tokenDe = ([, init]) => new Headers(init.headers).get('Authorization');

const linha = {
  id: 1001,
  customer_name: null,
  payment_method: 'pix',
  items: [{ productId: 1, category: 'foods', name: 'Cheese Bacon', unitPrice: 25.99, quantity: 1 }],
  total: 25.99,
  status: 'pending',
  created_at: '2026-12-27T12:00:00+00:00',
};
const pedido = {
  id: 1001,
  date: '2026-12-27T12:00:00+00:00',
  status: 'pending',
  total: 25.99,
  paymentMethod: 'pix',
  customerName: null,
  items: linha.items,
};
const envio = {
  requestId: 'aaaaaaaa-0000-4000-8000-0000000000aa',
  items: [
    {
      productId: 1,
      category: 'foods',
      name: 'Cheese Bacon',
      image: 'data:image/png;base64,AAAA',
      unitPrice: 29.49,
      quantity: 2,
      removedIngredients: ['Tomate'],
      additionals: [{ name: 'Bacon', price: 3.5, quantity: 1 }],
      observation: 'bem passado',
    },
  ],
  paymentMethod: 'pix',
  customerName: 'Ana',
  expectedTotal: 58.98,
};

let createOrder;
let listOrders;
let setOrderStatus;

beforeEach(async () => {
  localStorage.clear();
  servidor = {
    [LOGIN]: responde(sessao('novo')),
    [PEDIR]: responde({ result: 'created', order: linha }),
    [LISTAR]: responde([linha]),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init) => {
      const { origin, pathname } = new URL(url);
      if (origin !== SUPABASE_URL || !servidor[pathname]) throw new Error(`chamada inesperada: ${url}`);
      return servidor[pathname](url, init);
    }),
  );
  // A biblioteca avisa no console a cada falha de rede
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.resetModules();
  ({ createOrder, listOrders, setOrderStatus } = await import('@/services/ordersService'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const guardar = (dados) => localStorage.setItem(VISITOR_KEY, JSON.stringify(dados));

describe('createOrder', () => {
  it('cria o visitante no primeiro pedido e devolve o pedido no modelo do site', async () => {
    expect(await createOrder(envio)).toEqual({ result: 'created', order: pedido });
    expect(chamadas(LOGIN)).toHaveLength(1);
    expect(tokenDe(chamadas(PEDIR)[0])).toBe('Bearer acesso-novo');
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-novo');
  });

  it('manda as escolhas, sem nome, preço nem imagem, que são do servidor', async () => {
    await createOrder(envio);

    expect(corpoDe(chamadas(PEDIR)[0])).toEqual({
      p_request_id: envio.requestId,
      p_items: [
        {
          productId: 1,
          category: 'foods',
          quantity: 2,
          removedIngredients: ['Tomate'],
          additionals: [{ name: 'Bacon', quantity: 1 }],
          observation: 'bem passado',
        },
      ],
      p_payment_method: 'pix',
      p_customer_name: 'Ana',
      p_expected_total: 58.98,
    });
  });

  it('usa o visitante que o navegador já tem', async () => {
    guardar(sessao('antigo'));
    await createOrder(envio);

    expect(chamadas(LOGIN)).toHaveLength(0);
    expect(tokenDe(chamadas(PEDIR)[0])).toBe('Bearer acesso-antigo');
  });

  it('dois cliques ao mesmo tempo criam um visitante só', async () => {
    await Promise.all([createOrder(envio), createOrder(envio)]);

    expect(chamadas(LOGIN)).toHaveLength(1);
    expect(chamadas(PEDIR).map(tokenDe)).toEqual(['Bearer acesso-novo', 'Bearer acesso-novo']);
  });

  it.each([
    { result: 'total_changed', items: linha.items, total: 25.99 },
    { result: 'unavailable', names: ['Batata Frita'] },
    { result: 'invalid' },
    { result: 'limit', reason: 'visitor' },
    { result: 'limit', reason: 'lines' },
    { result: 'limit', reason: 'total' },
  ])('repassa a recusa do servidor: $result $reason', async (recusa) => {
    servidor[PEDIR] = responde(recusa);

    expect(await createOrder(envio)).toEqual(recusa);
  });

  it.each([
    ['o caractere nulo', '22P05'],
    ['um emoji cortado ao meio', 'PGRST102'],
  ])('texto que o servidor não consegue ler (%s) vira invalid, e não servidor fora', async (_, code) => {
    servidor[PEDIR] = responde({ code, message: 'ilegível' }, 400);

    expect(await createOrder(envio)).toEqual({ result: 'invalid' });
  });

  it('o limite de visitantes novos da rede (429) vira busy, sem tentar o pedido', async () => {
    servidor[LOGIN] = responde({ code: 429, error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' }, 429);

    expect(await createOrder(envio)).toEqual({ result: 'busy' });
    expect(chamadas(PEDIR)).toHaveLength(0);
  });

  it.each([
    ['o login anônimo cai', LOGIN, semRede],
    ['o login anônimo dá erro 500', LOGIN, responde({ msg: 'erro' }, 500)],
    ['o pedido cai', PEDIR, semRede],
    ['o pedido dá erro 500', PEDIR, responde({ message: 'erro' }, 500)],
  ])('quando %s, é offline', async (_, caminho, falha) => {
    servidor[caminho] = falha;

    expect(await createOrder(envio)).toEqual({ result: 'offline' });
  });

  it('sem resposta em 10 s, é offline', async () => {
    vi.useFakeTimers();
    guardar(sessao('antigo'));
    servidor[PEDIR] = semResposta;
    const resultado = createOrder(envio);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await resultado).toEqual({ result: 'offline' });
  });

  it('sem rede para renovar a sessão, é offline em até 10 s e o visitante continua o mesmo', async () => {
    vi.useFakeTimers();
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = semRede;
    const resultado = createOrder(envio);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await resultado).toEqual({ result: 'offline' });

    const segundo = createOrder(envio);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await segundo).toEqual({ result: 'offline' });
    expect(chamadas(LOGIN)).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-antigo');
  });

  it.each([401, 402, 403, 404, 429, 540, 544])('com %i na renovação, é offline e o visitante continua o mesmo', async (status) => {
    vi.useFakeTimers();
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = responde({ message: 'tente mais tarde' }, status);
    const resultado = createOrder(envio);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(await resultado).toEqual({ result: 'offline' });
    expect(chamadas(LOGIN)).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-antigo');
  });

  it('com a renovação recusada (visitante apagado), cria outro e pede', async () => {
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = responde({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400);

    expect((await createOrder(envio)).result).toBe('created');
    expect(tokenDe(chamadas(PEDIR)[0])).toBe('Bearer acesso-novo');
  });

  describe('visitante apagado com a sessão ainda no navegador', () => {
    const chaveEstrangeira = responde({ code: '23503', message: 'violates foreign key constraint' }, 409);

    it('troca de visitante e tenta uma vez, com o mesmo request_id', async () => {
      guardar(sessao('antigo'));
      servidor[PEDIR] = vi.fn(responde({ result: 'created', order: linha })).mockImplementationOnce(chaveEstrangeira);

      expect(await createOrder(envio)).toEqual({ result: 'created', order: pedido });
      expect(chamadas(PEDIR).map(tokenDe)).toEqual(['Bearer acesso-antigo', 'Bearer acesso-novo']);
      expect(chamadas(PEDIR).map((c) => corpoDe(c).p_request_id)).toEqual([envio.requestId, envio.requestId]);
      expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-novo');
    });

    it('dois envios juntos trocam de visitante uma vez só, mesmo com as recusas em momentos diferentes', async () => {
      guardar(sessao('antigo'));
      let logins = 0;
      servidor[LOGIN] = () => responde(sessao(`novo${(logins += 1)}`))();
      let recusas = 0;
      servidor[PEDIR] = async (url, init) => {
        if (tokenDe([url, init]) !== 'Bearer acesso-antigo') return responde({ result: 'created', order: linha })();
        recusas += 1;
        if (recusas === 2) await new Promise((resolve) => setTimeout(resolve, 100));
        return chaveEstrangeira();
      };

      await Promise.all([createOrder(envio), createOrder(envio)]);

      expect(chamadas(PEDIR).map(tokenDe)).toEqual([
        'Bearer acesso-antigo',
        'Bearer acesso-antigo',
        'Bearer acesso-novo1',
        'Bearer acesso-novo1',
      ]);
      expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-novo1');
    });

    it('não insiste uma segunda vez', async () => {
      guardar(sessao('antigo'));
      servidor[PEDIR] = chaveEstrangeira;

      expect(await createOrder(envio)).toEqual({ result: 'offline' });
      expect(chamadas(PEDIR)).toHaveLength(2);
      expect(chamadas(LOGIN)).toHaveLength(1);
    });
  });
});

// O servidor que só aceita a sessão renovada ou nova: a guardada já venceu para ele
const vencida = (resposta) => (url, init) =>
  tokenDe([url, init]) === 'Bearer acesso-antigo'
    ? responde({ code: 'PGRST303', message: 'JWT expired' }, 401)()
    : resposta(url, init);

// O vencimento foi calculado pelo relógio do aparelho, e ele mudou depois
describe('com o relógio atrasado depois de a sessão começar, a vencida parece boa', () => {
  beforeEach(() => {
    guardar(sessao('antigo'));
    servidor[LISTAR] = vencida(responde([linha]));
    servidor[PEDIR] = vencida(responde({ result: 'created', order: linha }));
    servidor[RENOVACAO] = responde(sessao('renovado'));
  });
  const recusada = responde({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400);

  it('a lista renova a sessão recusada e vem', async () => {
    expect(await listOrders()).toEqual({ result: 'ok', orders: [pedido] });
    expect(chamadas(LISTAR).map(tokenDe)).toEqual(['Bearer acesso-antigo', 'Bearer acesso-renovado']);
  });

  it('o pedido sai com o mesmo visitante e o mesmo request_id', async () => {
    expect(await createOrder(envio)).toEqual({ result: 'created', order: pedido });
    expect(chamadas(LOGIN)).toHaveLength(0);
    expect(chamadas(PEDIR).map((c) => corpoDe(c).p_request_id)).toEqual([envio.requestId, envio.requestId]);
    expect(tokenDe(chamadas(PEDIR)[1])).toBe('Bearer acesso-renovado');
  });

  it('se o visitante foi apagado, a lista fica vazia, e a sessão sai do navegador', async () => {
    servidor[RENOVACAO] = recusada;
    expect(await listOrders()).toEqual({ result: 'ok', orders: [] });
    expect(localStorage.getItem(VISITOR_KEY)).toBeNull();
  });

  it('se o visitante foi apagado, o pedido sai com outro', async () => {
    servidor[RENOVACAO] = recusada;
    expect((await createOrder(envio)).result).toBe('created');
    expect(tokenDe(chamadas(PEDIR).at(-1))).toBe('Bearer acesso-novo');
  });

  it('sem rede para renovar, é offline e o visitante continua o mesmo', async () => {
    vi.useFakeTimers();
    servidor[RENOVACAO] = semRede;
    const resultado = createOrder(envio);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await resultado).toEqual({ result: 'offline' });

    // A renovação abandonada só desiste uns 25 s depois, e não pode levar a sessão junto
    await vi.advanceTimersByTimeAsync(40_000);
    expect(chamadas(LOGIN)).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-antigo');
  });

  it('a renovação abandonada termina depois do "Tentar de novo" e não encerra a sessão que ele gravou', async () => {
    vi.useFakeTimers();
    servidor[RENOVACAO] = semRede;
    const caiu = createOrder(envio);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await caiu).toEqual({ result: 'offline' });

    servidor[RENOVACAO] = responde(sessao('renovado'));
    expect((await createOrder(envio)).result).toBe('created');
    await vi.advanceTimersByTimeAsync(40_000);

    expect(chamadas(RENOVACAO).length).toBeGreaterThan(2);
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-renovado');
  });

  it.each([
    ['aceita', responde(sessao('renovado'))],
    ['recusada', recusada],
  ])('com a renovação %s depois de outra aba gravar a dela, vale a sessão da outra aba', async (_, resposta) => {
    servidor[RENOVACAO] = () => {
      guardar(sessao('outra-aba'));
      return resposta();
    };

    expect(await listOrders()).toEqual({ result: 'ok', orders: [pedido] });
    expect(tokenDe(chamadas(LISTAR)[1])).toBe('Bearer acesso-outra-aba');
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-outra-aba');
  });

  describe('duas buscas juntas dividem a renovação, e outra aba grava a dela no meio', () => {
    let soltarBusca;
    let soltarRenovacao;
    beforeEach(() => {
      soltarBusca = [];
      soltarRenovacao = null;
      const listar = servidor[LISTAR];
      servidor[LISTAR] = async (url, init) => {
        if (tokenDe([url, init]) === 'Bearer acesso-antigo') await new Promise((resolve) => soltarBusca.push(resolve));
        return listar(url, init);
      };
    });
    const renovarCom = (resposta) => {
      servidor[RENOVACAO] = () => new Promise((resolve) => (soltarRenovacao = () => resolve(resposta())));
    };
    const espera = () => new Promise((resolve) => setTimeout(resolve, 20));

    describe.each([
      ['aceita', responde(sessao('renovado'))],
      ['recusada', recusada],
    ])('com a renovação %s', (_, resposta) => {
      const lista = { result: 'ok', orders: [pedido] };

      it('as duas recebem 401', async () => {
        renovarCom(resposta);
        const buscas = [listOrders(), listOrders()];
        await vi.waitFor(() => expect(soltarBusca).toHaveLength(2));
        soltarBusca[0]();
        await vi.waitFor(() => expect(soltarRenovacao).not.toBeNull());
        guardar(sessao('outra-aba'));
        soltarBusca[1]();
        await espera();
        soltarRenovacao();

        expect(await Promise.all(buscas)).toEqual([lista, lista]);
        expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-outra-aba');
      });

      it('uma recebe 401 e, na outra, a biblioteca já viu a sessão vencida', async () => {
        renovarCom(resposta);
        const primeira = listOrders();
        await vi.waitFor(() => expect(soltarBusca).toHaveLength(1));
        guardar(sessao('antigo', -60));
        const segunda = listOrders();
        await vi.waitFor(() => expect(soltarRenovacao).not.toBeNull());
        guardar(sessao('outra-aba'));
        soltarBusca[0]();
        await espera();
        soltarRenovacao();

        expect(await Promise.all([primeira, segunda])).toEqual([lista, lista]);
        expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-outra-aba');
      });
    });
  });

  it('se o servidor recusa também a renovada, desiste em vez de insistir', async () => {
    servidor[LISTAR] = responde({ code: 'PGRST301', message: 'JWT inválido' }, 401);

    expect(await listOrders()).toEqual({ result: 'offline' });
    expect(chamadas(LISTAR)).toHaveLength(2);
  });
});

// O relógio pula, a biblioteca desiste na hora, e a falha de rede chega antes do prazo de 10 s
describe('o celular que dorme no meio da renovação, sem rede', () => {
  it.each([
    ['vencida', -60],
    ['que só o servidor recusa', 3600],
  ])('com a sessão %s, é offline, e o toque seguinte pede com o mesmo visitante', async (_, expiraEm) => {
    vi.useFakeTimers();
    guardar(sessao('antigo', expiraEm));
    servidor[PEDIR] = vencida(responde({ result: 'created', order: linha }));
    servidor[RENOVACAO] = semRede;
    const resultado = createOrder(envio);
    await vi.advanceTimersByTimeAsync(100);
    vi.setSystemTime(Date.now() + 40_000);
    await vi.advanceTimersByTimeAsync(5_000);

    expect(await resultado).toEqual({ result: 'offline' });
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-antigo');

    servidor[RENOVACAO] = responde(sessao('renovado'));
    expect((await createOrder(envio)).result).toBe('created');
    expect(chamadas(LOGIN)).toHaveLength(0);
  });
});

describe('o relógio pula 2 h logo depois de outra aba renovar a sessão', () => {
  let soltarRenovacao;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    guardar(sessao('antigo', -60));
    soltarRenovacao = null;
    servidor[RENOVACAO] = () => new Promise((resolve) => (soltarRenovacao = () => resolve(responde(sessao('renovado'))())));
  });
  const pular = async () => {
    await vi.waitFor(() => expect(soltarRenovacao).not.toBeNull());
    guardar(sessao('outra-aba'));
    vi.setSystemTime(Date.now() + 7_200_000);
    servidor[RENOVACAO] = responde(sessao('renovado'));
    soltarRenovacao();
  };

  it('o pedido espera o toque seguinte, em vez de sair com outro visitante', async () => {
    const primeiro = createOrder(envio);
    await pular();
    expect(await primeiro).toEqual({ result: 'offline' });

    expect((await createOrder(envio)).result).toBe('created');
    expect(chamadas(LOGIN)).toHaveLength(0);
    expect(corpoDe(chamadas(RENOVACAO).at(-1)).refresh_token).toBe('renova-outra-aba');
  });

  it('a lista diz que falhou, em vez de aparecer vazia', async () => {
    const primeira = listOrders();
    await pular();
    expect(await primeira).toEqual({ result: 'offline' });
    expect(await listOrders()).toEqual({ result: 'ok', orders: [pedido] });
  });
});

// O servidor manda o vencimento com a hora dele. Comparado ao relógio do aparelho, ele faria a sessão recém-criada
// parecer vencida, ou a vencida parecer boa
describe.each([
  ['adiantado', 7200],
  ['atrasado', -7200],
])('com o relógio do aparelho 2 h %s', (_, desvio) => {
  const doServidor = (nome) => ({ ...sessao(nome), expires_at: agora() + 3600 - desvio });
  const recusada = responde({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400);
  const guardada = () => JSON.parse(localStorage.getItem(VISITOR_KEY));

  beforeEach(() => {
    servidor[LOGIN] = responde(doServidor('novo'));
    servidor[RENOVACAO] = responde(doServidor('renovado'));
  });

  it('a sessão do primeiro pedido vale 1 h pelo relógio do aparelho, e a lista não a renova', async () => {
    await createOrder(envio);
    expect(Math.abs(guardada().expires_at - agora() - 3600)).toBeLessThan(5);

    await listOrders();
    expect(chamadas(RENOVACAO)).toHaveLength(0);
  });

  it('a sessão renovada também', async () => {
    guardar(sessao('antigo', -60));
    await listOrders();
    await listOrders();

    expect(chamadas(RENOVACAO)).toHaveLength(1);
    expect(Math.abs(guardada().expires_at - agora() - 3600)).toBeLessThan(5);
  });

  it('a recusa atrasada do visitante apagado não encerra o que veio depois dele', async () => {
    vi.useFakeTimers();
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = semRede;
    const caiu = createOrder(envio);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await caiu).toEqual({ result: 'offline' });

    servidor[RENOVACAO] = recusada;
    expect((await createOrder(envio)).result).toBe('created');
    await vi.advanceTimersByTimeAsync(40_000);

    expect(chamadas(RENOVACAO).length).toBeGreaterThan(2);
    expect(guardada()?.refresh_token).toBe('renova-novo');
  });
});

describe('quando o servidor volta', () => {
  beforeEach(() => vi.useFakeTimers());

  // Até uns 25 s, a biblioteca ainda insiste na renovação antiga; depois, repete a falha guardada
  it.each([
    ['listar', 'logo depois da falha', 0, () => listOrders(), 'ok'],
    ['listar', 'depois de 25 s', 25_000, () => listOrders(), 'ok'],
    ['pedir', 'logo depois da falha', 0, () => createOrder(envio), 'created'],
    ['pedir', 'depois de 25 s', 25_000, () => createOrder(envio), 'created'],
  ])('%s funciona no toque seguinte, %s', async (acao, quando, espera, tentar, esperado) => {
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = semRede;
    const caiu = tentar();
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await caiu).result).toBe('offline');

    await vi.advanceTimersByTimeAsync(espera);
    servidor[RENOVACAO] = responde(sessao('antigo'));
    const voltou = tentar();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await Promise.race([voltou, 'ainda esperando'])).toMatchObject({ result: esperado });
  });

  it('a sessão que venceu com a aba aberta e o servidor fora não custa um toque a mais', async () => {
    guardar(sessao('antigo', 200));
    expect((await listOrders()).result).toBe('ok');
    servidor[RENOVACAO] = semRede;
    await vi.advanceTimersByTimeAsync(230_000);
    servidor[RENOVACAO] = responde(sessao('renovado'));

    const primeiro = listOrders();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await Promise.race([primeiro, 'ainda esperando'])).toEqual({ result: 'ok', orders: [pedido] });
  });
});

// Sem a conferência, nenhuma destas chega ao servidor, e a pessoa só pediria depois de limpar os dados do site
describe('smash-burger:visitor editado à mão', () => {
  const invalidas = [
    ['um emoji no token', JSON.stringify({ ...sessao('antigo'), access_token: 'acesso🍔' })],
    ['aspas curvas no token', JSON.stringify({ ...sessao('antigo'), access_token: '“acesso”' })],
    ['a renovação vazia', JSON.stringify({ ...sessao('antigo', -60), refresh_token: '' })],
    ['um token qualquer e nenhum usuário', JSON.stringify({ ...sessao('antigo'), access_token: 'abc', user: undefined })],
    ['um texto que não é JSON', '{abc'],
    ['um número', '5'],
  ];

  it.each(invalidas)('com %s, o pedido sai com um visitante novo', async (_, valor) => {
    localStorage.setItem(VISITOR_KEY, valor);

    expect((await createOrder(envio)).result).toBe('created');
    expect(tokenDe(chamadas(PEDIR)[0])).toBe('Bearer acesso-novo');
    expect(JSON.parse(localStorage.getItem(VISITOR_KEY)).refresh_token).toBe('renova-novo');
  });

  it.each(invalidas)('com %s, a lista fica vazia, sem chamar o servidor, e a chave sai', async (_, valor) => {
    localStorage.setItem(VISITOR_KEY, valor);

    expect(await listOrders()).toEqual({ result: 'ok', orders: [] });
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem(VISITOR_KEY)).toBeNull();
  });
});

describe('listOrders', () => {
  it('sem visitante no navegador, devolve lista vazia sem carregar a biblioteca nem chamar o servidor', async () => {
    const getSupabase = vi.fn();
    vi.resetModules();
    vi.doMock('@/services/supabaseClient', async (original) => ({ ...(await original()), getSupabase }));
    const servico = await import('@/services/ordersService');
    vi.doUnmock('@/services/supabaseClient');

    expect(await servico.listOrders()).toEqual({ result: 'ok', orders: [] });
    expect(getSupabase).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('lista os pedidos do visitante, do mais novo ao mais antigo, no modelo do site', async () => {
    guardar(sessao('antigo'));

    expect(await listOrders()).toEqual({ result: 'ok', orders: [pedido] });
    const [chamada] = chamadas(LISTAR);
    expect(tokenDe(chamada)).toBe('Bearer acesso-antigo');
    expect(new URL(chamada[0]).searchParams.get('order')).toBe('id.desc');
  });

  it('com a renovação recusada (visitante apagado), devolve lista vazia, e não erro', async () => {
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = responde({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400);

    expect(await listOrders()).toEqual({ result: 'ok', orders: [] });
    expect(chamadas(LISTAR)).toHaveLength(0);
    expect(chamadas(LOGIN)).toHaveLength(0);
  });

  it.each([
    ['a consulta cai', LISTAR, semRede],
    ['a consulta dá erro 500', LISTAR, responde({ message: 'erro' }, 500)],
  ])('quando %s, é offline, e não lista vazia', async (_, caminho, falha) => {
    vi.useFakeTimers();
    guardar(sessao('antigo'));
    servidor[caminho] = falha;
    const resultado = listOrders();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await resultado).toEqual({ result: 'offline' });
  });

  it('com o projeto pausado na renovação (540), é offline, e os pedidos voltam com o servidor', async () => {
    vi.useFakeTimers();
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = responde({ message: 'project paused' }, 540);
    const pausado = listOrders();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await pausado).toEqual({ result: 'offline' });

    servidor[RENOVACAO] = responde(sessao('antigo'));
    const deVolta = listOrders();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await deVolta).toEqual({ result: 'ok', orders: [pedido] });
  });

  it('sem rede para renovar a sessão, é offline em até 10 s', async () => {
    vi.useFakeTimers();
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = semRede;
    const resultado = listOrders();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await resultado).toEqual({ result: 'offline' });

    const segunda = listOrders();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await segunda).toEqual({ result: 'offline' });
  });
});

describe('setOrderStatus', () => {
  const mudanca = { id: 1001, from: 'pending', to: 'preparing' };
  const recusada = responde({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400);
  beforeEach(() => {
    guardar(sessao('antigo'));
    servidor[LISTAR] = responde([{ ...linha, status: 'preparing' }]);
  });

  it('grava só se o pedido ainda está no status da tela, e devolve o pedido como ficou', async () => {
    expect(await setOrderStatus(mudanca)).toEqual({ result: 'updated', order: { ...pedido, status: 'preparing' } });

    const [chamada] = chamadas(LISTAR);
    expect(chamada[1].method).toBe('PATCH');
    expect(corpoDe(chamada)).toEqual({ status: 'preparing' });
    const { searchParams } = new URL(chamada[0]);
    expect([searchParams.get('id'), searchParams.get('status')]).toEqual(['eq.1001', 'eq.pending']);
    expect(tokenDe(chamada)).toBe('Bearer acesso-antigo');
  });

  it('nenhuma linha mudada não é sucesso: o pedido já mudou em outra aba, ou venceu', async () => {
    servidor[LISTAR] = responde([]);

    expect(await setOrderStatus(mudanca)).toEqual({ result: 'stale' });
  });

  it('sem visitante, não consulta o servidor nem cria um', async () => {
    localStorage.clear();

    expect(await setOrderStatus(mudanca)).toEqual({ result: 'stale' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('com o visitante já apagado, também não cria outro', async () => {
    guardar(sessao('antigo', -60));
    servidor[RENOVACAO] = recusada;

    expect(await setOrderStatus(mudanca)).toEqual({ result: 'stale' });
    expect(chamadas(LOGIN)).toHaveLength(0);
    expect(chamadas(LISTAR)).toHaveLength(0);
  });

  it.each([
    ['cai', semRede],
    ['dá erro 500', responde({ message: 'erro' }, 500)],
    ['recusa o status', responde({ code: '23514', message: 'check' }, 400)],
  ])('quando o servidor %s, é offline', async (_, falha) => {
    servidor[LISTAR] = falha;

    expect(await setOrderStatus(mudanca)).toEqual({ result: 'offline' });
  });

  it('sem resposta em 10 s, é offline', async () => {
    vi.useFakeTimers();
    servidor[LISTAR] = semResposta;
    const resultado = setOrderStatus(mudanca);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await resultado).toEqual({ result: 'offline' });
  });

  it('com a sessão vencida para o servidor, renova e repete a mudança', async () => {
    servidor[LISTAR] = vencida(responde([{ ...linha, status: 'preparing' }]));
    servidor[RENOVACAO] = responde(sessao('renovado'));

    expect((await setOrderStatus(mudanca)).result).toBe('updated');
    expect(chamadas(LISTAR).map(tokenDe)).toEqual(['Bearer acesso-antigo', 'Bearer acesso-renovado']);
  });
});
