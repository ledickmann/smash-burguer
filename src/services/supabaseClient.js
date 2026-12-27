import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/config/supabase';

export const VISITOR_KEY = 'smash-burger:visitor';
export const CALL_TIMEOUT = 10_000;

// Sem o cancelamento, um login anônimo esquecido poderia responder depois e trocar o visitante que já pediu
const fetchWithTimeout = async (url, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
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
        global: { fetch: fetchWithTimeout },
      }),
    )
    .catch((error) => {
      client = null;
      throw error;
    });
  return client;
};
