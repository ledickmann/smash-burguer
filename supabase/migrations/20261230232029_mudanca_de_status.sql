-- O painel de demonstração: o visitante muda o status dos próprios pedidos, e só isso (seção 3.2 do
-- docs/evolucao/PLAN.md). O servidor aceita qualquer etapa; quem só avança é a tela.

grant update (status) on public.orders to authenticated;

create policy "visitante muda o status dos proprios pedidos" on public.orders
  for update to authenticated
  using (visitor_id = (select auth.uid()) and created_at > now() - interval '7 days')
  with check (visitor_id = (select auth.uid()));
