-- Limpeza de 7 dias, os dois lados de cada prazo, e o agendamento: seção 3.4 do docs/evolucao/PLAN.md.
begin;
create extension if not exists pgtap with schema extensions;
-- O rollback desfaz o RESTART (o nextval, não): sem ele, o teste gastaria números de pedidos de verdade.
alter table public.orders alter column id restart with 900001;

create temp table tap (n integer generated always as identity, linha text) on commit drop;
grant insert on tap to anon, authenticated;

insert into auth.users (id, is_anonymous, created_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', true, now() - interval '8 days'),
  ('aaaaaaaa-0000-4000-8000-000000000002', true, now() - interval '8 days'),
  ('aaaaaaaa-0000-4000-8000-000000000003', true, now() - interval '8 days'),
  ('aaaaaaaa-0000-4000-8000-000000000004', true, now()),
  ('aaaaaaaa-0000-4000-8000-000000000005', true, now() - interval '23 hours 59 minutes'),
  ('aaaaaaaa-0000-4000-8000-000000000006', true, now() - interval '24 hours 1 minute'),
  ('bbbbbbbb-0000-4000-8000-000000000001', false, now() - interval '400 days'),
  ('bbbbbbbb-0000-4000-8000-000000000002', false, now() - interval '400 days');
insert into auth.sessions (id, user_id) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('eeeeeeee-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000003');
insert into public.orders (id, visitor_id, request_id, payment_method, items, total, created_at)
overriding system value values
  (800001, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 1, now() - interval '7 days 1 minute'),
  (800002, 'aaaaaaaa-0000-4000-8000-000000000002', gen_random_uuid(), 'pix', '[]', 1, now() - interval '7 days 1 minute'),
  (800003, 'aaaaaaaa-0000-4000-8000-000000000002', gen_random_uuid(), 'pix', '[]', 1, now()),
  (800004, 'aaaaaaaa-0000-4000-8000-000000000003', gen_random_uuid(), 'pix', '[]', 1, now() - interval '6 days 23 hours'),
  (800005, 'aaaaaaaa-0000-4000-8000-000000000003', gen_random_uuid(), 'pix', '[]', 1, now() - interval '7 days'),
  (800006, 'aaaaaaaa-0000-4000-8000-000000000003', gen_random_uuid(), 'pix', '[]', 1, now() - interval '7 days' + interval '1 second'),
  (800007, 'bbbbbbbb-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 1, now() - interval '30 days');

insert into tap (linha) select plan(28);

-- Quem chama e quem agenda
insert into tap (linha) select results_eq(
  $$select schedule, command, username::text, active from cron.job where jobname = 'limpa-demonstracao'$$,
  $$values ('17 * * * *', 'select private.limpar_demonstracao()', 'postgres', true)$$,
  'a limpeza está agendada uma vez só, de hora em hora');

create function pg_temp.recusas(p_quem text) returns setof text language plpgsql as $$
declare
  v_caso text[];
begin
  foreach v_caso slice 1 in array array[
    ['select private.limpar_demonstracao()', 'schema private', 'não chama a limpeza'],
    ['select * from cron.job', 'schema cron', 'não lê o agendamento'],
    ['select * from cron.job_run_details', 'schema cron', 'não lê o histórico'],
    ['select cron.schedule(''x'', ''* * * * *'', ''select 1'')', 'schema cron', 'não agenda'],
    ['select cron.unschedule(''limpa-demonstracao'')', 'schema cron', 'não desmarca'],
    ['delete from cron.job', 'schema cron', 'não apaga o agendamento'],
    ['delete from auth.users', 'table users', 'não apaga visitante']
  ] loop
    return next throws_ok(v_caso[1], '42501', 'permission denied for ' || v_caso[2], p_quem || ' ' || v_caso[3]);
  end loop;
end $$;
grant execute on function pg_temp.recusas(text) to anon, authenticated;
set local role anon;
insert into tap (linha) select pg_temp.recusas('anon');
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}';
insert into tap (linha) select pg_temp.recusas('visitante');
reset role;

-- O histórico do agendamento: o próprio, dos dois lados do prazo, e o de outra tarefa
insert into cron.job_run_details (jobid, runid, status, start_time, end_time)
select jobid, 900000 + n, 'succeeded', quando, quando
from cron.job, (values (1, now() - interval '7 days 1 minute'), (2, now() - interval '6 days 23 hours')) as v (n, quando)
where jobname = 'limpa-demonstracao'
union all
select 900000, 900003, 'succeeded', now() - interval '30 days', now() - interval '30 days';

-- O comando que o agendamento roda, e não a função direto
do $$ begin execute (select command from cron.job where jobname = 'limpa-demonstracao'); end $$;

insert into tap (linha) select set_eq(
  $$select id from public.orders where id between 800001 and 800007$$, array[800003, 800004, 800006]::bigint[],
  'pedido com 7 dias ou mais some; com 6 dias e 23 horas, ou 1 segundo antes do prazo, fica');
insert into tap (linha) select is_empty(
  $$select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000001'$$, 'visitante só com pedido vencido some');
insert into tap (linha) select is_empty(
  $$select 1 from auth.sessions where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'$$, 'e a sessão dele, com IP e navegador, também');
insert into tap (linha) select isnt_empty(
  $$select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000002'$$, 'com um pedido vencido e um novo, fica');
insert into tap (linha) select isnt_empty(
  $$select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000003'$$, 'com um pedido de 6 dias e 23 horas, fica');
insert into tap (linha) select isnt_empty(
  $$select 1 from auth.sessions where user_id = 'aaaaaaaa-0000-4000-8000-000000000003'$$, 'e continua com a sessão');
insert into tap (linha) select isnt_empty(
  $$select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000004'$$, 'sem pedido e criado agora, fica');
insert into tap (linha) select isnt_empty(
  $$select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000005'$$, 'sem pedido e criado há 23 horas e 59 minutos, fica');
insert into tap (linha) select is_empty(
  $$select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000006'$$, 'sem pedido e criado há 24 horas e 1 minuto, some');
insert into tap (linha) select isnt_empty(
  $$select 1 from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000001'$$, 'usuário que não é anônimo fica, mesmo só com pedido vencido');
insert into tap (linha) select isnt_empty(
  $$select 1 from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000002'$$, 'e também sem nenhum pedido');
insert into tap (linha) select set_eq(
  $$select runid from cron.job_run_details where runid between 900001 and 900003$$, array[900002, 900003]::bigint[],
  'do histórico, sai só o da própria tarefa com mais de 7 dias');

do $$ begin perform private.limpar_demonstracao(); end $$;
insert into tap (linha) select set_eq(
  $$select id from public.orders where id between 800001 and 800007$$, array[800003, 800004, 800006]::bigint[],
  'rodar de novo não apaga mais nada');

insert into tap (linha) select * from finish();
select linha from tap order by n;
rollback;
