-- Corrige a limpeza de 7 dias: ela esperava a trava de cada pedido. Um visitante que segurasse a dos próprios pedidos
-- vencidos, repetindo o envio com um filtro lento na URL, estourava o prazo de 2 min, e nada de ninguém saía.

create or replace function private.limpar_demonstracao() returns void
language plpgsql set search_path = ''
as $$
declare
  v_sem_pedido uuid[];
begin
  -- O pedido travado fica para a hora seguinte
  delete from public.orders where id in (
    select id from public.orders where created_at <= now() - interval '7 days' for update skip locked);

  -- Trava antes de conferir de novo: quem pede neste instante perderia o pedido novo, apagado em cascata com o visitante.
  -- A folga de 1 dia poupa quem está no meio do primeiro pedido
  v_sem_pedido := array(
    select u.id from auth.users u
    where u.is_anonymous
      and u.created_at < now() - interval '1 day'
      and not exists (select 1 from public.orders o where o.visitor_id = u.id)
    for update skip locked);
  delete from auth.users u
  where u.id = any (v_sem_pedido)
    and not exists (select 1 from public.orders o where o.visitor_id = u.id);

  -- O Postgres dos testes pode não ter o pg_cron
  if to_regclass('cron.job_run_details') is not null then
    delete from cron.job_run_details
    where jobid in (select jobid from cron.job where jobname = 'limpa-demonstracao')
      and coalesce(end_time, start_time) < now() - interval '7 days';
  end if;
end;
$$;
