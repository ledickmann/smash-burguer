-- 10 pedidos por visitante em 24 horas, 20 linhas por pedido e 10.000 pedidos no total: seção 3.3 do docs/evolucao/PLAN.md.
begin;
create extension if not exists pgtap with schema extensions;
-- O rollback desfaz o RESTART (o nextval, não): sem ele, o teste gastaria números de pedidos de verdade.
alter table public.orders alter column id restart with 900001;

create temp table tap (n integer generated always as identity, linha text) on commit drop;

insert into auth.users (id, is_anonymous, created_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', true, now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', true, now()),
  ('cccccccc-0000-4000-8000-000000000003', true, now());

create function pg_temp.pedir(p_visitante text, p_linhas integer, p_envio uuid default gen_random_uuid()) returns jsonb language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_visitante)::text, true);
  return public.place_order(p_envio,
    (select jsonb_agg('{"productId":2,"category":"drinks","quantity":1}'::jsonb) from generate_series(1, p_linhas)),
    'pix', null, 4.99 * p_linhas);
end $$;

insert into tap (linha) select plan(14);

-- Por visitante: 5 de ontem não contam; 9 de hoje deixam lugar para mais um
insert into public.orders (visitor_id, request_id, payment_method, items, total, created_at)
select 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 1,
  now() - case when n <= 5 then interval '24 hours 1 minute' else interval '23 hours 59 minutes' end
from generate_series(1, 14) n;
insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001', 1, 'aaaaaaaa-0000-4000-8000-0000000000aa') ->> 'result',
  'created', 'o 10º pedido em 24 horas é aceito');
insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001', 1),
  '{"result":"limit","reason":"visitor"}', 'o 11º é recusado');
insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001', 1, 'aaaaaaaa-0000-4000-8000-0000000000aa') ->> 'result',
  'created', 'no limite, o envio repetido ainda devolve o pedido já feito');
insert into tap (linha) select is((select count(*) from public.orders where visitor_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  15::bigint, 'e nada além do 10º foi gravado');

-- Linhas por pedido
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', 20) ->> 'result', 'created', '20 linhas são aceitas, e o limite do A não vale para o B');
-- A trava só solta no fim da transação, e quem pede consegue esticá-la com um filtro lento na URL
insert into tap (linha) select ok(not exists (
  select 1 from pg_locks where pid = pg_backend_pid() and locktype = 'advisory' and objsubid = 2),
  'longe do teto, não há trava comum: um visitante não atrasa os outros');
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', 21),
  '{"result":"limit","reason":"lines"}', '21 linhas são recusadas');
insert into tap (linha) select is((select count(*) from public.orders where visitor_id = 'bbbbbbbb-0000-4000-8000-000000000002'),
  1::bigint, 'e não gravam');

-- Total guardado: completa até 9.999, contando o que já houver no banco
insert into public.orders (visitor_id, request_id, payment_method, items, total, created_at)
select 'cccccccc-0000-4000-8000-000000000003', gen_random_uuid(), 'pix', '[]', 1, now() - interval '2 days'
from generate_series(1, 9999 - (select count(*) from public.orders));
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', 1, 'bbbbbbbb-0000-4000-8000-0000000000bb') ->> 'result',
  'created', 'o pedido de número 10.000 é aceito');
insert into tap (linha) select ok(exists (
  select 1 from pg_locks where pid = pg_backend_pid() and locktype = 'advisory' and objsubid = 2 and granted),
  'perto do teto, há: sem ela, envios simultâneos passariam dos 10.000');
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', 1),
  '{"result":"limit","reason":"total"}', 'o 10.001 é recusado');
insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001', 1),
  '{"result":"limit","reason":"visitor"}', 'quem passou do próprio limite recebe o próprio motivo');
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', 1, 'bbbbbbbb-0000-4000-8000-0000000000bb') ->> 'result',
  'created', 'com a demonstração cheia, o envio repetido ainda devolve o pedido já feito');
insert into tap (linha) select is((select count(*) from public.orders), 10000::bigint, 'ficam 10.000 guardados');

insert into tap (linha) select * from finish();
select linha from tap order by n;
rollback;
