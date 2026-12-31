import { describe, it, expect } from 'vitest';
import { CUSTOMER_STATUS, ORDER_STATUSES, OWNER_STATUS } from '@/utils/orderStatus';
import { PAYMENT_METHODS, paymentLabel } from '@/utils/paymentMethods';

describe('status do pedido', () => {
  it('na ordem do andamento, com o rótulo e o tom de cada lado', () => {
    expect(ORDER_STATUSES).toEqual(['pending', 'preparing', 'delivery', 'completed']);
    expect(ORDER_STATUSES.map((status) => OWNER_STATUS[status])).toEqual([
      { label: 'Pendente', tone: 'aviso' },
      { label: 'Em preparo', tone: 'info' },
      { label: 'A caminho', tone: 'info' },
      { label: 'Concluído', tone: 'sucesso' },
    ]);
  });

  it('o cliente vê o pendente como "Recebido", e o resto igual ao dono', () => {
    expect(CUSTOMER_STATUS).toEqual({ ...OWNER_STATUS, pending: { label: 'Recebido', tone: 'info' } });
  });
});

describe('formas de pagamento', () => {
  it('o código que o servidor guarda vira o rótulo da tela', () => {
    expect(PAYMENT_METHODS.map(({ value }) => paymentLabel(value))).toEqual([
      'Cartão de crédito',
      'Cartão de débito',
      'PIX',
      'Dinheiro',
    ]);
  });
});
