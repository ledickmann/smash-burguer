// Pedidos no servidor. Nenhuma função lança erro: o que deu errado vem em `result`, com os retornos do
// place_order (docs/evolucao/PLAN.md, seção 3.3) mais `busy` (visitantes demais nesta rede) e `offline`.
import {
  CALL_TIMEOUT,
  discardSupabase,
  forgetVisitor,
  getSupabase,
  hasVisitor,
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

// A sessão recusada já saiu do navegador. Se ainda há uma guardada, a renovação falhou, e não o visitante: criar outro
// aqui faria a pessoa perder os pedidos
const currentSession = async (supabase) => {
  const { data, error } = await supabase.auth.getSession();
  if (!data.session && hasVisitor()) throw new Error('sessão não renovada', { cause: error });
  return data.session;
};

// O relógio do aparelho pode mudar com a sessão aberta: atrasado, ele deixa passar a vencida, e só o servidor a recusa
const renewSession = async (supabase) => {
  const { error } = await supabase.auth.refreshSession();
  if (error?.name === 'AuthRetryableFetchError') throw error;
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

// Devolve `null` sem consultar quando não há visitante: sem identificação, o servidor responderia com falta de
// permissão, e pareceria fora do ar
const asVisitor = async (query) => {
  if (!hasVisitor()) return null;
  const supabase = await withTimeout(getSupabase());
  return withValidSession(
    supabase,
    async () => (await withTimeout(currentSession(supabase))) && withTimeout(query(supabase.from('orders'))),
  );
};

export const listOrders = () =>
  guarded(async () => {
    const response = await asVisitor((orders) => orders.select(ORDER_COLUMNS).order('id', { ascending: false }));
    if (!response) return { result: 'ok', orders: [] };

    const { data, error } = response;
    return error ? { result: 'offline' } : { result: 'ok', orders: data.map(toOrder) };
  });

export const setOrderStatus = ({ id, from, to }) =>
  guarded(async () => {
    const response = await asVisitor((orders) =>
      orders.update({ status: to }).eq('id', id).eq('status', from).select(ORDER_COLUMNS),
    );
    if (response?.error) return { result: 'offline' };
    // Nenhuma linha não é erro para o servidor: o pedido já não estava em `from`, ou venceu
    return response?.data.length ? { result: 'updated', order: toOrder(response.data[0]) } : { result: 'stale' };
  });
