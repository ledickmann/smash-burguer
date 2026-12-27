import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/config/supabase';

export const VISITOR_KEY = 'smash-burger:visitor';
export const CALL_TIMEOUT = 10_000;

const REFRESH_PATH = '/auth/v1/token';
const REFUSALS = [400, 401, 403, 404];

// Sem o cancelamento, um login anônimo esquecido poderia responder depois e trocar o visitante que já pediu
const fetchFromSupabase = async (url, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    // Só uma recusa encerra o visitante. A biblioteca também apagaria a sessão com 429 (muita gente na rede)
    // ou 540 (projeto pausado), e a pessoa perderia os pedidos; como falha de rede, a sessão fica
    if (!response.ok && url.includes(REFRESH_PATH) && !REFUSALS.includes(response.status)) {
      throw new Error(`renovação da sessão sem resposta: ${response.status}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
};

let client = null;

export const getSupabase = () => {
  client ??= import('@supabase/supabase-js')
    .then(({ createClient }) =>
      createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          storageKey: VISITOR_KEY,
          // O # do endereço é do roteador
          detectSessionInUrl: false,
        },
        global: { fetch: fetchFromSupabase },
      }),
    )
    .catch((error) => {
      client = null;
      throw error;
    });
  return client;
};
