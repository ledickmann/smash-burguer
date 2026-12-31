// Supabase simulado para os roteiros: o servidor real aceita 10 pedidos por visitante em 24 horas e cerca de
// 30 visitantes novos por hora. Confere o total e o envio repetido como o place_order; o cena.mjs usa o real.
const PRECOS = {
  'foods-1': ['Cheese Bacon', 25.99],
  'foods-2': ['Smash Burger', 22.5],
  'foods-4': ['X-Salada', 20.9],
  'drinks-2': ['Coca Cola Lata', 4.99],
  'drinks-3': ['Suco de Abacaxi', 7.99],
  'desserts-1': ['Sorvete de Pote', 12.9],
};
const ADICIONAIS = { Bacon: 3.5, Ovo: 2.5, 'Queijo Cheddar': 3 };

const sessao = (nome = 'simulado') => ({
  access_token: `acesso-${nome}`,
  refresh_token: `renova-${nome}`,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', is_anonymous: true },
});

// Para semear o localStorage de quem já pediu
export const visitante = () => ({ 'smash-burger:visitor': sessao() });

const item = ({ productId, category, quantity, removedIngredients = [], additionals = [], observation = '' }) => {
  const [name, price] = PRECOS[`${category}-${productId}`];
  const escolhidos = additionals.map((a) => ({ name: a.name, price: ADICIONAIS[a.name], quantity: a.quantity }));
  const unitPrice = escolhidos.reduce((soma, a) => soma + a.price * a.quantity, price);
  return { productId, category, name, unitPrice: Number(unitPrice.toFixed(2)), quantity, removedIngredients, additionals: escolhidos, observation };
};
const soma = (itens) => Number(itens.reduce((total, i) => total + i.unitPrice * i.quantity, 0).toFixed(2));

export const pedido = (id, escolhas, mudancas = {}) => {
  const items = escolhas.map(item);
  return { id, customer_name: null, payment_method: 'pix', items, total: soma(items), status: 'pending', created_at: '2026-12-27T15:30:00+00:00', ...mudancas };
};

/**
 * `alvo` é o contexto ou a página. O objeto devolvido pode mudar no meio do roteiro: `pedidos` (do mais novo ao
 * mais antigo), `atraso` em ms, `resposta` (o próximo retorno do place_order), `fora` (sem rede), `semRenovacao` (só
 * a renovação da sessão falha), `vencida` (o servidor só aceita a sessão renovada) e `apagado` (a limpeza levou o
 * visitante que o navegador ainda guarda).
 */
export async function simularSupabase(alvo, { pedidos = [], atraso = 0 } = {}) {
  const servidor = { pedidos, atraso, resposta: null, fora: false, semRenovacao: false, vencida: false, apagado: false, chamadas: [] };
  const envios = new Map();
  const pedir = (corpo) => {
    if (servidor.resposta) {
      const { resposta } = servidor;
      servidor.resposta = null;
      return resposta;
    }
    if (envios.has(corpo.p_request_id)) return { result: 'created', order: envios.get(corpo.p_request_id) };
    const novo = pedido((servidor.pedidos[0]?.id ?? 1000) + 1, corpo.p_items, {
      customer_name: corpo.p_customer_name.trim() || null,
      payment_method: corpo.p_payment_method,
      created_at: new Date().toISOString(),
    });
    if (Number(corpo.p_expected_total.toFixed(2)) !== novo.total) return { result: 'total_changed', items: novo.items, total: novo.total };
    envios.set(corpo.p_request_id, novo);
    servidor.pedidos.unshift(novo);
    return { result: 'created', order: novo };
  };

  // Como o PATCH do servidor: só muda o pedido que ainda está no status da tela, e nenhuma linha não é erro
  const mudarStatus = (busca, { status }) => {
    const [id, atual] = ['id', 'status'].map((coluna) => busca.get(coluna)?.replace('eq.', ''));
    const alvo = servidor.pedidos.find((p) => String(p.id) === id && p.status === atual);
    if (!alvo) return [];
    alvo.status = status;
    return [alvo];
  };

  const recusa = (pathname, antiga) => {
    if (servidor.apagado && pathname === '/auth/v1/token') return [400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }];
    if (!antiga) return null;
    if (servidor.vencida && pathname.startsWith('/rest/')) return [401, { code: 'PGRST303', message: 'JWT expired' }];
    if (servidor.apagado && pathname === '/rest/v1/rpc/place_order') return [409, { code: '23503', message: 'violates foreign key constraint' }];
    return null;
  };

  await alvo.route('https://*.supabase.co/**', async (rota) => {
    const requisicao = rota.request();
    const { pathname, searchParams } = new URL(requisicao.url());
    // O navegador pergunta antes de um PATCH de outra origem
    if (requisicao.method() === 'OPTIONS') return rota.continue();
    servidor.chamadas.push(pathname);
    if (servidor.fora || (servidor.semRenovacao && pathname === '/auth/v1/token')) return rota.abort();
    // Sem o unref, um atraso longo seguraria o processo depois do fim do roteiro
    if (servidor.atraso) await new Promise((resolve) => setTimeout(resolve, servidor.atraso).unref());
    const headers = { 'access-control-allow-origin': '*' };
    const recusada = recusa(pathname, requisicao.headers().authorization === 'Bearer acesso-simulado');
    if (recusada) return rota.fulfill({ status: recusada[0], json: recusada[1], headers }).catch(() => {});
    let json = sessao({ '/auth/v1/token': 'renovado', '/auth/v1/signup': 'novo' }[pathname]);
    if (pathname === '/rest/v1/rpc/place_order') json = pedir(requisicao.postDataJSON());
    else if (pathname === '/rest/v1/orders') {
      json = requisicao.method() === 'PATCH' ? mudarStatus(searchParams, requisicao.postDataJSON()) : servidor.pedidos;
    }
    // A página pode ter fechado durante o atraso
    return rota.fulfill({ json, headers }).catch(() => {});
  });
  return servidor;
}
