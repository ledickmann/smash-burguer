// Na ordem do andamento
export const ORDER_STATUSES = ['pending', 'preparing', 'delivery', 'completed'];

export const OWNER_STATUS = {
  pending: { label: 'Pendente', tone: 'aviso' },
  preparing: { label: 'Em preparo', tone: 'info' },
  delivery: { label: 'A caminho', tone: 'info' },
  completed: { label: 'Concluído', tone: 'sucesso' },
};

// Para quem pediu, o pedido que o dono ainda não pegou já foi recebido
export const CUSTOMER_STATUS = { ...OWNER_STATUS, pending: { label: 'Recebido', tone: 'info' } };
