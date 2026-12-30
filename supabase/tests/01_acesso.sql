-- Quem lê e quem escreve o quê: seção 3.2 do docs/evolucao/PLAN.md.
begin;
create extension if not exists pgtap with schema extensions;
-- O rollback desfaz o RESTART (o nextval, não): sem ele, o teste gastaria números de pedidos de verdade.
alter table public.orders alter column id restart with 900001;

create temp table tap (n integer generated always as identity, linha text) on commit drop;
grant insert on tap to anon, authenticated;

insert into auth.users (id, is_anonymous, created_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', true, now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', true, now());
insert into public.orders (id, visitor_id, request_id, payment_method, items, total, created_at)
overriding system value values
  (800001, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 10, now()),
  (800002, 'bbbbbbbb-0000-4000-8000-000000000002', gen_random_uuid(), 'pix', '[]', 20, now()),
  (800003, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 30, now() - interval '7 days 1 minute'),
  (800004, 'aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 40, now() - interval '6 days 23 hours');
update public.products set active = false where category = 'foods' and id = 7;
update public.additionals set active = false where category = 'foods' and id = 5;

insert into tap (linha) select plan(50);

-- Permissões concedidas, sem depender das regras de linha
insert into tap (linha) select results_eq(
  $$select relname::text collate "default", relrowsecurity from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1$$,
  $$values ('additionals', true), ('orders', true), ('products', true)$$,
  'as três tabelas têm RLS ligada, e não há outra');
insert into tap (linha) select results_eq(
  $$select c.relname::text collate "default", a.grantee::regrole::text, a.privilege_type
    from pg_class c, aclexplode(c.relacl) a
    where c.relnamespace = 'public'::regnamespace
      and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole) order by 1, 2, 3$$,
  $$values ('additionals', 'anon', 'SELECT'), ('additionals', 'authenticated', 'SELECT'),
           ('orders', 'authenticated', 'SELECT'),
           ('products', 'anon', 'SELECT'), ('products', 'authenticated', 'SELECT')$$,
  'os visitantes só têm SELECT, e o anon não tem nada em orders');
insert into tap (linha) select results_eq(
  $$select p.proname::text collate "default", r.rolname::text collate "default" from pg_proc p, pg_roles r
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and r.rolname in ('anon', 'authenticated')
      and has_function_privilege(r.oid, p.oid, 'execute') order by 1, 2$$,
  $$values ('place_order', 'authenticated')$$,
  'a única função que alguém executa é o place_order, e só o authenticated');
insert into tap (linha) select ok(
  not has_schema_privilege('anon', 'private', 'usage') and not has_schema_privilege('authenticated', 'private', 'usage'),
  'ninguém entra no esquema private');

-- Sem identificação
set local role anon;
insert into tap (linha) select throws_ok($$select * from public.orders$$, '42501', null, 'anon não lê pedidos');
insert into tap (linha) select throws_ok(
  $$insert into public.orders (visitor_id, request_id, payment_method, items, total)
    values ('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 1)$$,
  '42501', null, 'anon não insere pedido');
insert into tap (linha) select throws_ok($$update public.orders set total = 1$$, '42501', null, 'anon não altera pedido');
insert into tap (linha) select throws_ok($$delete from public.orders$$, '42501', null, 'anon não apaga pedido');
insert into tap (linha) select throws_ok($$truncate public.orders$$, '42501', null, 'anon não esvazia os pedidos');
insert into tap (linha) select throws_ok(
  $$select public.place_order(gen_random_uuid(), '[]', 'pix', null, 1)$$, '42501', null, 'anon não chama o place_order');
insert into tap (linha) select is((select count(*) from public.products), 10::bigint, 'anon lê os produtos ativos');
insert into tap (linha) select is((select count(*) from public.additionals), 11::bigint, 'anon lê os adicionais ativos');
insert into tap (linha) select is_empty($$select 1 from public.products where category = 'foods' and id = 7$$, 'anon não lê produto inativo');
insert into tap (linha) select is_empty($$select 1 from public.additionals where category = 'foods' and id = 5$$, 'anon não lê adicional inativo');
insert into tap (linha) select throws_ok(
  $$insert into public.products (category, id, name, price, image) values ('foods', 99, 'X', 1, '/images/foods/x')$$,
  '42501', null, 'anon não cria produto');
insert into tap (linha) select throws_ok($$update public.products set price = 0.01$$, '42501', null, 'anon não muda preço');
insert into tap (linha) select throws_ok($$delete from public.products$$, '42501', null, 'anon não apaga produto');
insert into tap (linha) select throws_ok($$update public.additionals set price = 0$$, '42501', null, 'anon não muda preço de adicional');
insert into tap (linha) select throws_ok($$delete from public.additionals$$, '42501', null, 'anon não apaga adicional');

-- Visitante A
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}';
insert into tap (linha) select set_eq($$select id from public.orders$$, array[800001, 800004]::bigint[],
  'A lê só os próprios pedidos com menos de 7 dias');
insert into tap (linha) select is_empty($$select 1 from public.orders where id = 800002$$, 'A não encontra o pedido do B pelo número');
insert into tap (linha) select is_empty(
  $$select 1 from public.orders where visitor_id = 'bbbbbbbb-0000-4000-8000-000000000002'$$, 'nem pelo dono');
insert into tap (linha) select throws_ok(
  $$insert into public.orders (visitor_id, request_id, payment_method, items, total)
    values ('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'pix', '[]', 1)$$,
  '42501', null, 'A não insere direto, nem em nome próprio');
insert into tap (linha) select throws_ok($$update public.orders set total = 1 where id = 800001$$, '42501', null, 'A não muda o próprio total');
insert into tap (linha) select throws_ok($$update public.orders set status = 'completed' where id = 800001$$, '42501', null, 'A ainda não muda o status');
insert into tap (linha) select throws_ok($$update public.orders set total = 1 where id = 800002$$, '42501', null, 'A não altera o pedido do B');
insert into tap (linha) select throws_ok($$delete from public.orders where id = 800002$$, '42501', null, 'A não apaga o pedido do B');
insert into tap (linha) select throws_ok($$delete from public.orders where id = 800001$$, '42501', null, 'A não apaga nem o próprio');
insert into tap (linha) select throws_ok($$truncate public.orders$$, '42501', null, 'A não esvazia os pedidos');
insert into tap (linha) select throws_ok($$select private.is_count('1', 1)$$, '42501', null, 'A não chama função do private');
insert into tap (linha) select is((select count(*) from public.products), 10::bigint, 'A lê os produtos ativos');
insert into tap (linha) select is_empty($$select 1 from public.products where not active$$, 'A não lê produto inativo');
insert into tap (linha) select is_empty($$select 1 from public.additionals where not active$$, 'A não lê adicional inativo');
insert into tap (linha) select throws_ok(
  $$insert into public.products (category, id, name, price, image) values ('foods', 99, 'X', 1, '/images/foods/x')$$,
  '42501', null, 'A não cria produto');
insert into tap (linha) select throws_ok($$update public.products set price = 0.01$$, '42501', null, 'A não muda preço');
insert into tap (linha) select throws_ok($$delete from public.products$$, '42501', null, 'A não apaga produto');
insert into tap (linha) select throws_ok(
  $$insert into public.additionals (category, id, name, price) values ('foods', 99, 'X', 0)$$, '42501', null, 'A não cria adicional');
insert into tap (linha) select throws_ok($$update public.additionals set price = 0$$, '42501', null, 'A não muda preço de adicional');
insert into tap (linha) select throws_ok($$delete from public.additionals$$, '42501', null, 'A não apaga adicional');
insert into tap (linha) select is(
  public.place_order('aaaaaaaa-0000-4000-8000-00000000000f', '[{"productId":2,"category":"drinks","quantity":1}]', 'pix', null, 4.99) ->> 'result',
  'created', 'A pede pelo place_order');
insert into tap (linha) select is((select count(*) from public.orders), 3::bigint, 'e lê o pedido novo');

-- Visitante B
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}';
insert into tap (linha) select set_eq($$select id from public.orders$$, array[800002]::bigint[], 'B lê só o próprio pedido');
insert into tap (linha) select is_empty($$select 1 from public.orders where id in (800001, 900001)$$, 'B não encontra os do A pelo número');

-- Papel authenticated sem dono no token
set local "request.jwt.claims" = '{"role":"authenticated"}';
insert into tap (linha) select is_empty($$select 1 from public.orders$$, 'token sem dono não lê nada');
insert into tap (linha) select throws_ok(
  $$select public.place_order(gen_random_uuid(), '[{"productId":2,"category":"drinks","quantity":1}]', 'pix', null, 4.99)$$,
  '42501', null, 'nem faz pedido');

reset role;
insert into tap (linha) select results_eq(
  $$select id, total from public.orders where id between 800001 and 800004 order by id$$,
  $$values (800001::bigint, 10::numeric), (800002, 20), (800003, 30), (800004, 40)$$,
  'depois de todas as tentativas, os pedidos estão intactos');
insert into tap (linha) select is((select count(*) from public.products where price < 1), 0::bigint, 'e os preços também');

-- O que o visitante guarda no próprio cadastro
insert into auth.users (id, is_anonymous, raw_user_meta_data) values
  ('cccccccc-0000-4000-8000-000000000003', true, '{"lixo":"x"}'),
  ('dddddddd-0000-4000-8000-000000000004', false, '{"nome":"x"}');
insert into tap (linha) select is((select raw_user_meta_data from auth.users where id = 'cccccccc-0000-4000-8000-000000000003'),
  '{}', 'o visitante nasce sem metadados, mesmo mandando');
update auth.users set raw_user_meta_data = '{"lixo":"y"}' where id = 'cccccccc-0000-4000-8000-000000000003';
insert into tap (linha) select is((select raw_user_meta_data from auth.users where id = 'cccccccc-0000-4000-8000-000000000003'),
  '{}', 'nem consegue guardar depois');
insert into tap (linha) select is((select raw_user_meta_data from auth.users where id = 'dddddddd-0000-4000-8000-000000000004'),
  '{"nome":"x"}', 'uma conta que não é anônima não é afetada');

insert into tap (linha) select * from finish();
select linha from tap order by n;
rollback;
