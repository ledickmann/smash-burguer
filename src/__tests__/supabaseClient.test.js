import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/config/supabase';

const createClient = vi.fn(() => ({}));

const carregar = async () => (await import('@/services/supabaseClient')).getSupabase;

beforeEach(() => {
  vi.resetModules();
  createClient.mockClear();
  vi.doMock('@supabase/supabase-js', () => ({ createClient }));
});

afterEach(() => {
  vi.doUnmock('@supabase/supabase-js');
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('config do Supabase', () => {
  it('só tem o endereço e a chave pública nova', () => {
    expect(SUPABASE_URL).toMatch(/^https:\/\/[a-z]{20}\.supabase\.co$/);
    expect(SUPABASE_PUBLISHABLE_KEY).toMatch(/^sb_publishable_/);
  });
});

describe('getSupabase', () => {
  it('cria um cliente só, mesmo com duas chamadas ao mesmo tempo', async () => {
    const getSupabase = await carregar();
    const [a, b] = await Promise.all([getSupabase(), getSupabase()]);

    expect(a).toBe(b);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient.mock.calls[0].slice(0, 2)).toEqual([SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY]);
  });

  it('guarda a sessão numa chave própria, não lê o # do endereço, que é do roteador, e só renova quando alguém pede', async () => {
    await (await carregar())();

    expect(createClient.mock.calls[0][2].auth).toEqual({
      persistSession: true,
      autoRefreshToken: false,
      storageKey: 'smash-burger:visitor',
      detectSessionInUrl: false,
    });
  });

  it('se a biblioteca não carregar, tenta de novo na chamada seguinte', async () => {
    const getSupabase = await carregar();
    createClient.mockImplementationOnce(() => {
      throw new Error('sem rede');
    });

    await expect(getSupabase()).rejects.toThrow('sem rede');
    await expect(getSupabase()).resolves.toEqual({});
  });

  it('descartado, o cliente é encerrado, e a chamada seguinte cria outro', async () => {
    const dispose = vi.fn();
    createClient.mockReturnValueOnce({ auth: { dispose } });
    const { getSupabase, discardSupabase } = await import('@/services/supabaseClient');
    const antigo = await getSupabase();

    discardSupabase();

    expect(await getSupabase()).not.toBe(antigo);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('cancela a chamada sem resposta em 10 s', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))),
    );
    await (await carregar())();
    const erro = createClient.mock.calls[0][2].global
      .fetch('https://exemplo.test', { method: 'POST' })
      .catch(({ name }) => name);

    expect(fetch).toHaveBeenCalledWith('https://exemplo.test', expect.objectContaining({ method: 'POST' }));
    await vi.advanceTimersByTimeAsync(9_999);
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await erro).toBe('AbortError');
  });
});
