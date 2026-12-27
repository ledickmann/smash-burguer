-- Total, repetição e conferência dos itens: seção 3.3 do docs/evolucao/PLAN.md.
begin;
create extension if not exists pgtap with schema extensions;
-- O rollback desfaz o RESTART (o nextval, não): sem ele, o teste gastaria números de pedidos de verdade.
alter table public.orders alter column id restart with 900001;

create temp table tap (n integer generated always as identity, linha text) on commit drop;

insert into auth.users (id, is_anonymous, created_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', true, now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', true, now()),
  ('cccccccc-0000-4000-8000-000000000003', true, now());
update public.products set active = false where category = 'foods' and id = 7;
update public.additionals set active = false where category = 'foods' and id = 5;

create function pg_temp.pedir(
  p_visitante text, p_items jsonb, p_total numeric,
  p_nome text default null, p_forma text default 'pix', p_envio uuid default gen_random_uuid()
) returns jsonb language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_visitante)::text, true);
  return public.place_order(p_envio, p_items, p_forma, p_nome, p_total);
end $$;
create function pg_temp.lanche(p_muda jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_array('{"productId":1,"category":"foods","quantity":1}'::jsonb || p_muda)
$$;
create function pg_temp.pedidos() returns bigint language sql as $$
  select count(*) from public.orders where visitor_id::text ~ '^(a{8}|b{8}|c{8})-0000-4000-8000-'
$$;

insert into tap (linha) select plan(66);

-- Total e gravação
create temp table feito on commit drop as select pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001',
  '[{"productId":1,"category":"foods","quantity":2,"name":"Falso","unitPrice":0.01,"price":0.01,
     "removedIngredients":["Tomate","Alface"],
     "additionals":[{"name":"Bacon","quantity":2,"price":0},{"name":"Ovo","quantity":1,"price":0}],
     "observation":"bem passado"},
    {"productId":2,"category":"drinks","quantity":1}]',
  75.97, '  Ana  ', 'credit', 'aaaaaaaa-0000-4000-8000-0000000000aa') as r;
insert into tap (linha) select is(r ->> 'result', 'created', 'pedido com adicionais é criado') from feito;
insert into tap (linha) select is(r -> 'order' -> 'total', '75.97', '(25,99 + 2 × 3,50 + 2,50) × 2 + 4,99 = 75,97') from feito;
insert into tap (linha) select is(r -> 'order' -> 'items',
  '[{"productId":1,"category":"foods","name":"Cheese Bacon","unitPrice":35.49,"quantity":2,
     "removedIngredients":["Tomate","Alface"],
     "additionals":[{"name":"Bacon","price":3.5,"quantity":2},{"name":"Ovo","price":2.5,"quantity":1}],
     "observation":"bem passado"},
    {"productId":2,"category":"drinks","name":"Coca Cola Lata","unitPrice":4.99,"quantity":1,
     "removedIngredients":[],"additionals":[],"observation":""}]',
  'nome e preço vêm do banco, e não do que o site mandou') from feito;
insert into tap (linha) select is((r -> 'order') - array['id', 'items', 'total', 'created_at'],
  '{"customer_name":"Ana","payment_method":"credit","status":"pending"}',
  'o retorno traz nome sem espaços, forma e status, sem o dono nem o envio') from feito;
insert into tap (linha) select results_eq(
  $$select id, visitor_id, total, items from public.orders where request_id = 'aaaaaaaa-0000-4000-8000-0000000000aa'$$,
  $$select (r -> 'order' ->> 'id')::bigint, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 75.97, r -> 'order' -> 'items' from feito$$,
  'a linha gravada é a devolvida, em nome de quem pediu');

insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001',
  '[{"productId":1,"category":"foods","quantity":1},{"productId":2,"category":"drinks","quantity":1}]',
  30.979999999999997) -> 'order' -> 'total', '30.98', '30.979999999999997 é aceito e grava 30,98');
insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001',
  '[{"productId":3,"category":"foods","quantity":1},{"productId":3,"category":"foods","quantity":2}]',
  74.69999999999999) -> 'order' -> 'total', '74.70', '74.69999999999999 é aceito e grava 74,70');

-- Total diferente
insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.lanche(), t),
  '{"result":"total_changed","total":25.99,"items":[{"productId":1,"category":"foods","name":"Cheese Bacon","unitPrice":25.99,
    "quantity":1,"removedIngredients":[],"additionals":[],"observation":""}]}',
  format('total %s devolve itens e total do servidor', coalesce(t::text, 'nulo')))
from unnest(array[25.98, 26.00, 0, -25.99, 'NaN', 'Infinity', null]::numeric[]) t;
insert into tap (linha) select is(pg_temp.pedidos(), 3::bigint, 'e não grava');

-- O mesmo envio repetido
insert into tap (linha) select is(pg_temp.pedir('aaaaaaaa-0000-4000-8000-000000000001',
  pg_temp.lanche(), 1, 'Outra', 'cash', 'aaaaaaaa-0000-4000-8000-0000000000aa'), r, 'o envio repetido devolve o pedido já feito') from feito;
insert into tap (linha) select is(pg_temp.pedidos(), 3::bigint, 'e não cria outro');
insert into tap (linha) select isnt(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002',
  pg_temp.lanche(), 25.99, null, 'pix', 'aaaaaaaa-0000-4000-8000-0000000000aa') -> 'order' -> 'id', r -> 'order' -> 'id',
  'o B com o envio do A cria o próprio pedido, e não recebe o do A') from feito;

-- Nome e forma de pagamento
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', pg_temp.lanche(), 25.99, nome)
  -> 'order' -> 'customer_name', coalesce(to_jsonb(esperado), 'null'), 'nome ' || descr)
from (values (null, null, 'ausente grava null'), ('', null, 'vazio grava null'), ('   ', null, 'só com espaços grava null'),
  (repeat('é', 40), repeat('é', 40), 'de 40 caracteres é aceito')) v (nome, esperado, descr);
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', pg_temp.lanche(), 25.99, repeat('a', 41)),
  '{"result":"invalid"}', 'nome de 41 caracteres é recusado');
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', pg_temp.lanche(), 25.99, null, forma),
  '{"result":"invalid"}', format('forma de pagamento %s é recusada', coalesce(forma, 'nula')))
from unnest(array['cheque', 'PIX', '', null]) forma;
insert into tap (linha) select is(pg_temp.pedir('bbbbbbbb-0000-4000-8000-000000000002', pg_temp.lanche(), 25.99, null, 'pix', null),
  '{"result":"invalid"}', 'envio sem request_id é recusado');

-- O que saiu do cardápio
insert into tap (linha) select is(pg_temp.pedir('cccccccc-0000-4000-8000-000000000003', itens, 10.9), esperado::jsonb, descr)
from (values
  ('[{"productId":7,"category":"foods","quantity":1}]'::jsonb, '{"result":"unavailable","names":["Batata Frita"]}', 'produto inativo é recusado, com o nome'),
  (pg_temp.lanche('{"additionals":[{"name":"Cebola Caramelizada","quantity":1}]}'), '{"result":"unavailable","names":["Cebola Caramelizada"]}', 'adicional inativo também'),
  ('[{"productId":7,"category":"foods","quantity":1},{"productId":7,"category":"foods","quantity":2},
     {"productId":1,"category":"foods","quantity":1,"additionals":[{"name":"Cebola Caramelizada","quantity":1}]}]',
   '{"result":"unavailable","names":["Batata Frita","Cebola Caramelizada"]}', 'cada nome aparece uma vez')
) v (itens, esperado, descr);

-- Item fora das regras do carrinho
insert into tap (linha) select is(pg_temp.pedir('cccccccc-0000-4000-8000-000000000003', itens, 25.99), '{"result":"invalid"}', descr || ' é recusado')
from (values
  (null::jsonb, 'lista ausente'),
  ('null', 'lista nula'),
  ('{}', 'objeto no lugar da lista'),
  ('[]', 'pedido sem itens'),
  ('[1]', 'item que não é objeto'),
  ('[[{"productId":1,"category":"foods","quantity":1}]]', 'item dentro de outra lista'),
  (pg_temp.lanche() || '[{"productId":1,"category":"foods","quantity":0}]', 'item ruim depois de um bom'),
  (pg_temp.lanche('{"productId":999}'), 'produto inexistente'),
  (pg_temp.lanche('{"productId":"1"}'), 'id em texto'),
  (pg_temp.lanche('{"category":"foodAdditionals"}'), 'categoria inexistente'),
  (pg_temp.lanche('{"quantity":0}'), 'quantidade 0'),
  (pg_temp.lanche('{"quantity":-1}'), 'quantidade negativa'),
  (pg_temp.lanche('{"quantity":11}'), 'quantidade 11'),
  (pg_temp.lanche('{"quantity":1.5}'), 'quantidade quebrada'),
  (pg_temp.lanche('{"quantity":"1"}'), 'quantidade em texto'),
  (pg_temp.lanche('{"quantity":1e1000}'), 'quantidade enorme'),
  (pg_temp.lanche('{"removedIngredients":["Abacaxi"]}'), 'ingrediente que o produto não tem'),
  (pg_temp.lanche('{"removedIngredients":["Tomate","Tomate"]}'), 'ingrediente repetido'),
  (pg_temp.lanche('{"removedIngredients":"Tomate"}'), 'ingredientes fora de lista'),
  (pg_temp.lanche('{"additionals":[{"name":"Nutella","quantity":1}]}'), 'adicional de outra categoria'),
  ('[{"productId":2,"category":"drinks","quantity":1,"additionals":[{"name":"Bacon","quantity":1}]}]', 'adicional em bebida'),
  (pg_temp.lanche('{"additionals":[{"name":"Bacon","quantity":0}]}'), 'adicional com quantidade 0'),
  (pg_temp.lanche('{"additionals":[{"name":"Bacon","quantity":6}]}'), 'adicional com quantidade 6'),
  (pg_temp.lanche('{"additionals":[{"name":"Bacon","quantity":1},{"name":"Bacon","quantity":1}]}'), 'adicional repetido'),
  (pg_temp.lanche('{"additionals":[{"quantity":1}]}'), 'adicional sem nome'),
  (pg_temp.lanche('{"additionals":{"name":"Bacon","quantity":1}}'), 'adicionais fora de lista'),
  (pg_temp.lanche(jsonb_build_object('observation', repeat('a', 141))), 'observação de 141 caracteres'),
  (pg_temp.lanche('{"observation":5}'), 'observação que não é texto')
) v (itens, descr);
insert into tap (linha) select is((select count(*) from public.orders where visitor_id = 'cccccccc-0000-4000-8000-000000000003'),
  0::bigint, 'nenhum recusado foi gravado');
insert into tap (linha) select is(pg_temp.pedir('cccccccc-0000-4000-8000-000000000003',
  pg_temp.lanche(jsonb_build_object('observation', repeat('ã', 140), 'quantity', 10,
    'additionals', '[{"name":"Bacon","quantity":5}]'::jsonb)), 434.90) ->> 'result', 'created',
  'no limite de cada campo (10 unidades, 5 adicionais, 140 caracteres), é aceito');

-- Envio repetido de um pedido que já passou dos 7 dias: a pessoa não o lê mais
insert into public.orders (id, visitor_id, request_id, payment_method, items, total, created_at)
overriding system value values
  (800001, 'cccccccc-0000-4000-8000-000000000003', 'cccccccc-0000-4000-8000-0000000000c1', 'pix', '[]', 1, now() - interval '7 days 1 minute'),
  (800002, 'cccccccc-0000-4000-8000-000000000003', 'cccccccc-0000-4000-8000-0000000000c2', 'pix', '[]', 1, now() - interval '6 days 23 hours');
create temp table repetido on commit drop as select pg_temp.pedir('cccccccc-0000-4000-8000-000000000003',
  pg_temp.lanche(), 25.99, null, 'pix', 'cccccccc-0000-4000-8000-0000000000c1') as r;
insert into tap (linha) select ok(r ->> 'result' = 'created' and r -> 'order' ->> 'id' <> '800001' and r -> 'order' -> 'total' = '25.99',
  'o envio de um pedido vencido cria um novo, e não devolve o antigo') from repetido;
insert into tap (linha) select is_empty($$select 1 from public.orders where id = 800001$$, 'e o vencido sai, como na limpeza');
insert into tap (linha) select is(pg_temp.pedir('cccccccc-0000-4000-8000-000000000003',
  pg_temp.lanche(), 25.99, null, 'pix', 'cccccccc-0000-4000-8000-0000000000c2') -> 'order' ->> 'id', '800002',
  'com 6 dias e 23 horas, ainda devolve o mesmo');

-- Quem pede
insert into tap (linha) select throws_ok(
  $$select pg_temp.pedir(null, pg_temp.lanche(), 25.99)$$, '42501', null, 'sem identificação, recusa');
insert into tap (linha) select throws_ok(
  $$select pg_temp.pedir('dddddddd-0000-4000-8000-000000000004', pg_temp.lanche(), 25.99)$$, '23503', null,
  'visitante já apagado falha por chave estrangeira, que o site usa para criar outro');

insert into tap (linha) select * from finish();
select linha from tap order by n;
rollback;
