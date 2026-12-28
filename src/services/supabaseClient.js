import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/config/supabase';
import { isVisitorSession } from '@/utils/storedState';

export const VISITOR_KEY = 'smash-burger:visitor';
export const CALL_TIMEOUT = 10_000;

const SIGNUP_PATH = '/auth/v1/signup';
const REFRESH_PATH = '/auth/v1/token';
const REFRESH_REFUSED = 400;

// O vencimento vem com a hora do servidor, e a biblioteca o compara com a do aparelho: com o relógio errado, uma sessão
// boa pareceria vencida e seria apagada. Sem ele, a biblioteca o calcula pela hora do aparelho
const withoutServerTime = async (response) =>
  new Response(JSON.stringify({ ...(await response.json()), expires_at: undefined }));

// Sem o cancelamento, um login anônimo esquecido poderia responder depois e trocar o visitante que já pediu
const fetchFromSupabase = async (url, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    // Só a recusa do serviço de login encerra o visitante. A biblioteca também apagaria a sessão com 429 (muita
    // gente na rede) ou 540 (projeto pausado), e a pessoa perderia os pedidos; como falha de rede, a sessão fica
    if (!response.ok && url.includes(REFRESH_PATH) && response.status !== REFRESH_REFUSED) {
      throw new Error(`renovação da sessão sem resposta: ${response.status}`);
    }
    const isNewSession = response.ok && (url.includes(SIGNUP_PATH) || url.includes(REFRESH_PATH));
    return isNewSession ? await withoutServerTime(response) : response;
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
          // Renovar em segundo plano, com o servidor fora, guardaria uma falha que o primeiro toque receberia depois
          autoRefreshToken: false,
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

// Depois de não conseguir renovar a sessão, a biblioteca repete a falha guardada por até 60 s, sem tentar. Um
// cliente novo tenta na hora
export const discardSupabase = () => {
  client?.then((supabase) => supabase.auth.dispose(), () => {});
  client = null;
};

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const savedRefreshToken = () => parse(localStorage.getItem(VISITOR_KEY))?.refresh_token;

// Outra aba, ou outra tentativa, pode já ter gravado uma sessão boa. O signOut da biblioteca espera o servidor entre
// conferir e apagar, e levaria a boa junto
export const forgetVisitor = (refreshToken) => {
  if (savedRefreshToken() === refreshToken) localStorage.removeItem(VISITOR_KEY);
};

export const hasVisitor = () => {
  const saved = localStorage.getItem(VISITOR_KEY);
  if (!saved) return false;
  if (isVisitorSession(parse(saved))) return true;
  localStorage.removeItem(VISITOR_KEY);
  return false;
};
