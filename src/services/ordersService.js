// Pedidos no servidor. Nenhuma função lança erro: o que deu errado vem em `result`, com os retornos do
// place_order (docs/evolucao/PLAN.md, seção 3.3) mais `busy` (visitantes demais nesta rede) e `offline`.
import {
  CALL_TIMEOUT,
  discardSupabase,
  forgetVisitor,
  getSupabase,
  hasVisitor,
  savedRefreshToken,
} from '@/services/supabaseClient';

const FOREIGN_KEY_VIOLATION = '23503';
const UNAUTHORIZED = 401;
// Texto que o Postgres (classe 22) ou o PostgREST não conseguem ler, como um emoji cortado ao meio
const INVALID_DATA = /^(22|PGRST102$)/;
const ORDER_COLUMNS = 'id, customer_name, payment_method, items, total, status, created_at';

// O prazo vale para a etapa inteira: sem rede, a biblioteca insiste em renovar a sessão por até 30 s
const withTimeout = (promise) => {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('sem resposta no prazo')), CALL_TIMEOUT);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

const guarded = async (work) => {
  try {
    return await work();
  } catch (error) {
    if (error?.status === 429) return { result: 'busy' };
    discardSupabase();
    return { result: 'offline' };
  }
};

const isNetworkFailure = (error) => error?.name === 'AuthRetryableFetchError';

// `null` sem visitante ou com a renovação recusada, porque a limpeza o apagou. Falha de rede não é
// recusa: criar outro visitante aqui faria a pessoa perder os pedidos
const currentSession = async (supabase) => {
  const refreshToken = savedRefreshToken();
  const { data, error } = await supabase.auth.getSession();
  if (isNetworkFailure(error)) throw error;
  if (data.session) return data.session;
  // Com o relógio do aparelho adiantado, a biblioteca também devolve `null` quando outra aba, ou outra tentativa,
  // renova a sessão primeiro: a guardada é boa, mas parece vencida
  const renewed = savedRefreshToken();
  return renewed && renewed !== refreshToken ? currentSession(supabase) : null;
};

// A biblioteca confere o vencimento pelo relógio do aparelho: atrasado, ele deixa passar a sessão vencida, e só o
// servidor a recusa
const renewSession = async (supabase) => {
  const refreshToken = savedRefreshToken();
  const { error } = await supabase.auth.refreshSession();
  if (isNetworkFailure(error)) throw error;
  // Visitante apagado pela limpeza: pelo mesmo relógio, a biblioteca guardaria a sessão morta
  if (error) forgetVisitor(refreshToken);
};

const withValidSession = async (supabase, call) => {
  const response = await call();
  if (response?.status !== UNAUTHORIZED) return response;
  await withTimeout(renewSession(supabase));
  return call();
};

let pendingVisitor = null;

// Dois cliques esperam a mesma promise, para não criar dois visitantes
const ensureVisitor = (supabase) => {
  pendingVisitor ??= (async () => {
    // Com prazo próprio, para a tentativa seguinte não esperar a renovação que a biblioteca ainda repete
    const session = hasVisitor() && (await withTimeout(currentSession(supabase)));
    if (session) return session.user.id;
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
    return data.user.id;
  })().finally(() => {
    pendingVisitor = null;
  });
  return pendingVisitor;
};

// Outro envio pode já ter trocado de visitante: encerrar a sessão nova duplicaria o pedido
const dropVisitor = async (supabase, id) => {
  const session = await currentSession(supabase);
  if (session?.user.id === id) forgetVisitor(session.refresh_token);
};

const toOrder = (row) => ({
  id: row.id,
  date: row.created_at,
  status: row.status,
  total: row.total,
  paymentMethod: row.payment_method,
  customerName: row.customer_name,
  items: row.items,
});

export const toChoice = ({ productId, category, quantity, removedIngredients, additionals, observation }) => ({
  productId,
  category,
  quantity,
  removedIngredients,
  additionals: additionals?.map((additional) => ({ name: additional.name, quantity: additional.quantity })),
  observation,
});

export const createOrder = ({ requestId, items, paymentMethod, customerName, expectedTotal }) =>
  guarded(async () => {
    const supabase = await withTimeout(getSupabase());
    let visitorId;
    const send = async () => {
      visitorId = await withTimeout(ensureVisitor(supabase));
      return withTimeout(
        supabase.rpc('place_order', {
          p_request_id: requestId,
          p_items: items.map(toChoice),
          p_payment_method: paymentMethod,
          p_customer_name: customerName,
          p_expected_total: expectedTotal,
        }),
      );
    };

    let { data, error } = await withValidSession(supabase, send);
    // A limpeza apagou o visitante, e o navegador ainda tinha a sessão dele
    if (error?.code === FOREIGN_KEY_VIOLATION) {
      await withTimeout(dropVisitor(supabase, visitorId));
      ({ data, error } = await send());
    }
    if (error) return { result: INVALID_DATA.test(error.code) ? 'invalid' : 'offline' };
    return data.order ? { ...data, order: toOrder(data.order) } : data;
  });

export const listOrders = () =>
  guarded(async () => {
    const empty = { result: 'ok', orders: [] };
    if (!hasVisitor()) return empty;

    const supabase = await withTimeout(getSupabase());
    const response = await withValidSession(
      supabase,
      async () =>
        (await withTimeout(currentSession(supabase))) &&
        withTimeout(supabase.from('orders').select(ORDER_COLUMNS).order('id', { ascending: false })),
    );
    if (!response) return empty;

    const { data, error } = response;
    return error ? { result: 'offline' } : { result: 'ok', orders: data.map(toOrder) };
  });
