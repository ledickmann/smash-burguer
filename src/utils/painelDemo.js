// As telas do painel que abrem na demonstração. O roteador, a sidebar e a busca leem daqui; os outros endereços do
// painel levam à primeira
export const OPEN_SCREENS = [
  { path: '/admin/orders', title: 'Pedidos', icon: ['fas', 'shopping-cart'], searchable: true },
];

export const PANEL_NOTICE =
  'Você está no lado do dono. Esta é uma demonstração: só você vê os seus pedidos.';
