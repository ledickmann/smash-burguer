import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validateBirthDate, validateCEP, validateEmail } from '../utils/validators';

describe('validateEmail', () => {
  it.each(['maria@example.com', 'maria+loja@example.com', 'm.silva_1%x@sub.example.com.br', 'a@b.technology'])(
    'aceita "%s"',
    (email) => {
      expect(validateEmail(email).isValid).toBe(true);
    }
  );

  it.each(['', 'maria', 'maria@example', 'maria silva@example.com', '@example.com'])('recusa "%s"', (email) => {
    expect(validateEmail(email).isValid).toBe(false);
  });

  // "E-mail", como nos rótulos (SPEC.md §8); o erro de formato sugere a correção (3.3.3)
  it('as mensagens escrevem "E-mail", e a de formato mostra o formato esperado', () => {
    expect(validateEmail('').message).toBe('O e-mail é obrigatório');
    expect(validateEmail('maria@example').message).toBe('E-mail inválido. Use o formato voce@exemplo.com');
    expect(validateEmail('maria@example.com').message).toBe('');
  });
});

describe('validateBirthDate', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('aceita datas que existem, de 1900 até hoje, inclusive 29/02 de ano bissexto', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 20, 15, 0));

    for (const date of ['1900-01-01', '2000-02-29', '1990-05-10', '2026-11-20']) {
      expect(validateBirthDate(date)).toEqual({ isValid: true, message: '' });
    }
  });

  it('recusa data no futuro, data que não existe, antes de 1900 e formato estranho', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 20, 15, 0));

    expect(validateBirthDate('2026-11-21').message).toBe('A data de nascimento não pode estar no futuro');
    expect(validateBirthDate('2099-05-10').isValid).toBe(false);
    expect(validateBirthDate('2000-02-31').message).toBe('Data de nascimento inválida');
    expect(validateBirthDate('2001-02-29').isValid).toBe(false);
    expect(validateBirthDate('1899-12-31').message).toBe('O ano deve ser 1900 ou depois');
    expect(validateBirthDate('10/05/1990').isValid).toBe(false);
    expect(validateBirthDate('').message).toBe('A data de nascimento é obrigatória');
  });

  it('o segundo argumento que o formulário passa não muda o resultado', () => {
    expect(validateBirthDate('1990-05-10', { dateOfBirth: '1990-05-10' }).isValid).toBe(true);
  });
});

// O ViaCEP vem primeiro; a BrasilAPI só entra quando ele falha, não responde ou devolve outra coisa
describe('validateCEP', () => {
  const VIACEP = { logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP' };
  const BRASILAPI = { street: 'Praça da Sé', neighborhood: 'Sé', city: 'São Paulo', state: 'SP', service: 'open-cep' };
  const ADDRESS = { street: 'Praça da Sé', neighborhood: 'Sé', city: 'São Paulo', state: 'SP' };
  const NOT_FOUND = 'CEP não encontrado.';
  const UNAVAILABLE = 'Não foi possível consultar o CEP agora. Tente de novo.';

  const answer = (data, status = 200) => () => Promise.resolve({ status, json: async () => data });
  const fail = () => Promise.reject(new TypeError('Failed to fetch'));
  // Só termina se a própria consulta for cancelada
  const hang = (signal) =>
    new Promise((_, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('Cancelada', 'AbortError')));
    });

  const stubServices = ({ viaCep, brasilApi }) => {
    const fetchMock = vi.fn((url, { signal } = {}) =>
      url.startsWith('https://viacep.com.br/') ? viaCep(signal) : brasilApi(signal)
    );
    vi.stubGlobal('fetch', fetchMock);
    return () => fetchMock.mock.calls.map(([url]) => new URL(url).host);
  };

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('com o ViaCEP respondendo, não consulta a BrasilAPI', async () => {
    const hosts = stubServices({ viaCep: answer(VIACEP), brasilApi: answer(BRASILAPI) });

    expect(await validateCEP('01001-000')).toEqual({ isValid: true, message: '', address: ADDRESS });
    expect(hosts()).toEqual(['viacep.com.br']);
  });

  it('CEP que o ViaCEP diz não existir não vai para a BrasilAPI, que aceita alguns inexistentes', async () => {
    const hosts = stubServices({ viaCep: answer({ erro: 'true' }), brasilApi: answer(BRASILAPI) });

    expect(await validateCEP('99999-999')).toMatchObject({ isValid: false, message: NOT_FOUND, address: null });
    expect(hosts()).toEqual(['viacep.com.br']);
  });

  it.each([
    ['fora do ar', fail],
    ['com uma resposta que não é JSON', () => Promise.resolve({ status: 502, json: () => Promise.reject(new SyntaxError('<html>')) })],
    ['com uma resposta sem a cidade', answer({ message: 'Too many requests' }, 429)],
  ])('com o ViaCEP %s, usa o endereço da BrasilAPI', async (_, viaCep) => {
    const hosts = stubServices({ viaCep, brasilApi: answer(BRASILAPI) });

    expect(await validateCEP('01001-000')).toEqual({ isValid: true, message: '', address: ADDRESS });
    expect(hosts()).toEqual(['viacep.com.br', 'brasilapi.com.br']);
  });

  it('com o ViaCEP sem resposta, passa à BrasilAPI em 4 s', async () => {
    vi.useFakeTimers();
    const hosts = stubServices({ viaCep: hang, brasilApi: answer(BRASILAPI) });

    const pending = validateCEP('01001-000');
    await vi.advanceTimersByTimeAsync(3900);
    expect(hosts()).toEqual(['viacep.com.br']);
    await vi.advanceTimersByTimeAsync(100);
    expect(await pending).toMatchObject({ isValid: true, address: ADDRESS });
  });

  it('CEP único da cidade pela BrasilAPI: rua e bairro nulos ou vazios voltam vazios', async () => {
    stubServices({
      viaCep: fail,
      brasilApi: answer({ street: null, neighborhood: '', city: 'Arcos', state: 'MG' }),
    });

    expect((await validateCEP('35588-000')).address).toEqual({
      street: '',
      neighborhood: '',
      city: 'Arcos',
      state: 'MG',
    });
  });

  it('com o ViaCEP fora do ar, o 404 da BrasilAPI vale como CEP não encontrado', async () => {
    stubServices({ viaCep: fail, brasilApi: answer({ name: 'CepPromiseError' }, 404) });

    expect(await validateCEP('00000-001')).toMatchObject({ isValid: false, message: NOT_FOUND, address: null });
  });

  it('com os dois serviços fora do ar, pede para tentar de novo', async () => {
    stubServices({ viaCep: fail, brasilApi: fail });

    expect(await validateCEP('01001-000')).toMatchObject({ isValid: false, message: UNAVAILABLE, address: null });
  });
});
