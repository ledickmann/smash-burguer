export const PAYMENT_METHODS = [
  { value: 'credit', label: 'Cartão de crédito', icon: ['fas', 'credit-card'], description: 'na entrega' },
  { value: 'debit', label: 'Cartão de débito', icon: ['fas', 'credit-card'], description: 'na entrega' },
  { value: 'pix', label: 'PIX', icon: ['fas', 'qrcode'], description: 'aprovação na hora' },
  { value: 'cash', label: 'Dinheiro', icon: ['fas', 'money-bill'], description: 'na entrega' },
];

export const paymentLabel = (value) => PAYMENT_METHODS.find((method) => method.value === value)?.label;
