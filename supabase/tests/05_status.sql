-- Quem muda o status do pedido: seção 3.2 do docs/evolucao/PLAN.md.
begin;
create extension if not exists pgtap with schema extensions;

create temp table tap (n integer generated always as identity, linha text) on commit drop;
grant insert on tap to anon, authenticated;

-- O update de zero linhas não é erro: só a contagem mostra que nada mudou
create function pg_temp.alteradas(p_sql text) returns integer language plpgsql as $$
declare
  v_linhas integer;
begin
  execute p_sql;
  get diagnostics v_linhas = row_count;
  return v_linhas;
end;
$$;
grant execute on function pg_temp.alteradas(text) to anon, authenticated;

insert into auth.users (id, is_anonymous, created_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', true, now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', true, now());
insert into public.orders (id, visitor_id, request_id, payment_method, items, total, created_at)
overriding system value values
  (800001, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 10, now()),
  (800002, 'bbbbbbbb-0000-4000-8000-000000000002', gen_random_uuid(), 'pix', '[]', 20, now()),
  (800003, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 30, now() - interval '7 days'),
  (800004, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 40, now() - interval '6 days 23:59:59');

insert into tap (linha) select plan(33);

insert into tap (linha) select results_eq(
  $$select c.relname::text collate "default", a.attname::text collate "default", x.grantee::regrole::text, x.privilege_type
    from pg_attribute a join pg_class c on c.oid = a.attrelid, aclexplode(a.attacl) x
    where c.relnamespace = 'public'::regnamespace$$,
  $$values ('orders', 'status', 'authenticated', 'UPDATE')$$,
  'a única coluna que alguém altera é o status do pedido, e só o authenticated');
-- Sem a permissão na coluna do dono, o with check nunca age: é a segunda trava, se um dia ela for concedida
insert into tap (linha) select results_eq(
  $$select roles::text collate "default", with_check like '%visitor_id = %auth.uid()%' from pg_policies
    where schemaname = 'public' and cmd in ('UPDATE', 'ALL')$$,
  $$values ('{authenticated}', true)$$, 'uma regra só de alteração, que prende o pedido ao dono');
insert into tap (linha) select results_eq(
  $$select m[1] collate "default" from pg_constraint, regexp_matches(pg_get_constraintdef(oid), '''([^'']*)''', 'g') m
    where conrelid = 'public.orders'::regclass and conname = 'orders_status_check' order by 1$$,
  $$values ('completed'), ('delivery'), ('pending'), ('preparing')$$, 'os status são só os quatro da tela');

-- Visitante A
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'preparing' where id = 800001 and status = 'pending'$$),
  1, 'A leva o próprio pedido a "Em preparo"');
insert into tap (linha) select results_eq(
  $$select id, status from public.orders order by id$$,
  $$values (800001::bigint, 'preparing'), (800004, 'pending')$$, 'e lê o status novo, só naquele pedido');
insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'preparing' where id = 800001 and status = 'pending'$$),
  0, 'pedido que já mudou em outra aba: nenhuma linha');
insert into tap (linha) select is(
  pg_temp.alteradas(format('update public.orders set status = %L where id = 800001', status)), 1, 'A leva o pedido a ' || status)
  from unnest(array['delivery', 'completed', 'pending', 'preparing']) with ordinality as s (status, ordem) order by ordem;
insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'preparing' where id = 800004$$), 1, 'um segundo antes de 7 dias, ainda muda');
insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'preparing' where id = 800003$$), 0, 'com 7 dias, não');

insert into tap (linha) select throws_ok(
  format('update public.orders set status = %L where id = 800001', status), '23514', null, format('A não inventa o status %L', status))
  from unnest(array['cancelled', '', 'PREPARING', ' preparing']) with ordinality as s (status, ordem) order by ordem;
insert into tap (linha) select throws_ok(
  $$update public.orders set status = null where id = 800001$$, '23502', null, 'nem o apaga');

insert into tap (linha) select throws_ok(
  format('update public.orders set %s where id = 800001', mudanca), '42501', null, 'A não muda no próprio pedido: ' || mudanca)
  from unnest(array[
    'total = 0.01',
    'status = ''completed'', total = 0.01',
    'visitor_id = ''bbbbbbbb-0000-4000-8000-000000000002''',
    'items = ''[1]''',
    'customer_name = ''x''',
    'payment_method = ''cash''',
    'created_at = now() + interval ''1 year''',
    'request_id = gen_random_uuid()'
  ]) with ordinality as m (mudanca, ordem) order by ordem;

insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'completed' where id = 800002$$), 0, 'A não muda o status do pedido do B');
insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'delivery'$$), 2, 'nem sem filtro: só os próprios, no prazo');
insert into tap (linha) select throws_ok(
  $$delete from public.orders where id = 800001$$, '42501', null, 'e continua sem apagar');

-- Visitante B
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}';
insert into tap (linha) select results_eq(
  $$select id, status from public.orders$$, $$values (800002::bigint, 'pending')$$, 'B lê o pedido dele como estava');
insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'pending' where id in (800001, 800003, 800004)$$), 0, 'e não muda os do A');

-- Papel authenticated sem dono no token
set local "request.jwt.claims" = '{"role":"authenticated"}';
insert into tap (linha) select is(
  pg_temp.alteradas($$update public.orders set status = 'completed'$$), 0, 'token sem dono não muda nada');

-- Sem identificação
set local role anon;
insert into tap (linha) select throws_ok(
  $$update public.orders set status = 'completed' where id = 800001$$, '42501', null, 'quem não tem identificação não muda status');

reset role;
insert into tap (linha) select results_eq(
  $$select id, status, total, visitor_id::text, now() - created_at from public.orders
    where id between 800001 and 800004 order by id$$,
  $$values (800001::bigint, 'delivery', 10::numeric, 'aaaaaaaa-0000-4000-8000-000000000001', interval '0'),
           (800002, 'pending', 20, 'bbbbbbbb-0000-4000-8000-000000000002', '0'),
           (800003, 'pending', 30, 'aaaaaaaa-0000-4000-8000-000000000001', '7 days'),
           (800004, 'delivery', 40, 'aaaaaaaa-0000-4000-8000-000000000001', '6 days 23:59:59')$$,
  'depois de todas as tentativas, só mudou o status, e só nos pedidos do A no prazo');
insert into tap (linha) select * from finish();
select linha from tap order by n;
rollback;
