-- Limpeza de 7 dias, de hora em hora. O desenho está na seção 3.4 do docs/evolucao/PLAN.md.
--
-- Avisos esperados no verificador de segurança do Supabase: 0012 em cron.job e cron.job_run_details. São tabelas da
-- extensão, e os visitantes nem entram no esquema cron.

create function private.limpar_demonstracao() returns void
language plpgsql set search_path = ''
as $$
declare
  v_sem_pedido uuid[];
begin
  delete from public.orders where created_at <= now() - interval '7 days';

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
revoke execute on function private.limpar_demonstracao() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('limpa-demonstracao', '17 * * * *', 'select private.limpar_demonstracao()');
  end if;
end;
$$;
