-- Pedido sem conta: tabelas, regras de acesso, place_order e carga do cardápio.
-- O desenho está nas seções 3.1 a 3.3 do docs/evolucao/PLAN.md.
--
-- Avisos esperados no verificador de segurança do Supabase:
-- 0029, no place_order: é a única porta de entrada de pedidos e precisa gravar no lugar do visitante.
-- 0012, nas três tabelas: todo visitante daqui é anônimo. Não aplique a correção sugerida
-- (is_anonymous is false), que bloquearia todos.

drop extension if exists pg_graphql;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

create table public.products (
  category    text    not null check (category in ('foods', 'drinks', 'desserts')),
  id          integer not null check (id > 0),
  name        text    not null check (char_length(btrim(name)) between 1 and 60),
  description text    not null default '' check (char_length(description) <= 160),
  price       numeric(6,2) not null check (price > 0),
  image       text    not null check (image ~ '^/images/(foods|drinks|desserts)/[a-z0-9-]+$'),
  ingredients text[]  not null default '{}',
  active      boolean not null default true,
  position    integer not null default 0,
  -- Os ids só são únicos dentro da categoria
  primary key (category, id)
);

create table public.additionals (
  category text    not null check (category in ('foods', 'desserts')),
  id       integer not null check (id > 0),
  name     text    not null check (char_length(btrim(name)) between 1 and 60),
  price    numeric(6,2) not null check (price >= 0),
  active   boolean not null default true,
  position integer not null default 0,
  primary key (category, id),
  -- O carrinho identifica o adicional pelo nome
  unique (category, name)
);

create table public.orders (
  id             bigint generated always as identity (start with 1001) primary key,
  visitor_id     uuid not null references auth.users (id) on delete cascade,
  request_id     uuid not null,
  customer_name  text check (char_length(customer_name) between 1 and 40),
  payment_method text not null check (payment_method in ('credit', 'debit', 'pix', 'cash')),
  -- Cópia dos itens com nome e preço da hora do pedido
  items          jsonb not null,
  total          numeric(10,2) not null check (total > 0),
  status         text not null default 'pending'
                 check (status in ('pending', 'preparing', 'delivery', 'completed')),
  created_at     timestamptz not null default now(),
  -- O mesmo envio repetido não cria dois pedidos
  unique (visitor_id, request_id)
);
create index orders_created_at_idx on public.orders (created_at);

alter table public.products enable row level security;
alter table public.additionals enable row level security;
alter table public.orders enable row level security;

revoke all on public.products, public.additionals, public.orders from anon, authenticated;
grant select on public.products, public.additionals to anon, authenticated;
grant select on public.orders to authenticated;

create policy "todos leem os produtos ativos" on public.products
  for select to anon, authenticated using (active);
create policy "todos leem os adicionais ativos" on public.additionals
  for select to anon, authenticated using (active);
create policy "visitante le os proprios pedidos" on public.orders
  for select to authenticated
  using (visitor_id = (select auth.uid()) and created_at > now() - interval '7 days');

create function private.is_count(p_value jsonb, p_max integer) returns boolean
language sql immutable set search_path = ''
as $$
  -- O case garante a ordem: converter um texto em número daria erro
  select case when jsonb_typeof(p_value) = 'number'
    then p_value::numeric between 1 and p_max and p_value::numeric = trunc(p_value::numeric)
    else false
  end
$$;

-- As mesmas regras do resolveCartItem (src/utils/cartItems.js), com os preços do banco.
-- Devolve o item refeito, {"unavailable": [nomes]} ou null se ele não bate com o cardápio.
create function private.resolve_order_item(p_item jsonb) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  v_product     public.products;
  v_additional  public.additionals;
  v_observation jsonb := coalesce(p_item -> 'observation', '""');
  v_removed     jsonb := coalesce(p_item -> 'removedIngredients', '[]');
  v_additionals jsonb := coalesce(p_item -> 'additionals', '[]');
  v_entry       jsonb;
  v_chosen      jsonb := '[]';
  v_unit_price  numeric;
  v_unavailable jsonb := '[]';
begin
  select * into v_product from public.products
  where category = p_item ->> 'category' and to_jsonb(id) = p_item -> 'productId';
  if not found
    or not private.is_count(p_item -> 'quantity', 10)
    or jsonb_typeof(v_observation) <> 'string'
    or char_length(v_observation #>> '{}') > 140
    or jsonb_typeof(v_removed) <> 'array'
    or jsonb_typeof(v_additionals) <> 'array'
  then
    return null;
  end if;

  if not v_removed <@ to_jsonb(v_product.ingredients)
    or (select count(*) <> count(distinct value) from jsonb_array_elements(v_removed))
    or (select count(*) <> count(distinct value ->> 'name') from jsonb_array_elements(v_additionals))
  then
    return null;
  end if;

  if not v_product.active then
    v_unavailable := v_unavailable || to_jsonb(v_product.name);
  end if;

  v_unit_price := v_product.price;
  for v_entry in select value from jsonb_array_elements(v_additionals) loop
    select * into v_additional from public.additionals
    where category = v_product.category and name = v_entry ->> 'name';
    if not found or not private.is_count(v_entry -> 'quantity', 5) then
      return null;
    end if;
    if not v_additional.active then
      v_unavailable := v_unavailable || to_jsonb(v_additional.name);
    end if;
    v_unit_price := v_unit_price + v_additional.price * (v_entry -> 'quantity')::integer;
    v_chosen := v_chosen || jsonb_build_object(
      'name', v_additional.name, 'price', v_additional.price, 'quantity', (v_entry -> 'quantity')::integer);
  end loop;

  if v_unavailable <> '[]' then
    return jsonb_build_object('unavailable', v_unavailable);
  end if;
  return jsonb_build_object(
    'productId', v_product.id,
    'category', v_product.category,
    'name', v_product.name,
    'unitPrice', v_unit_price,
    'quantity', (p_item -> 'quantity')::integer,
    'removedIngredients', v_removed,
    'additionals', v_chosen,
    'observation', v_observation);
end;
$$;

create function public.place_order(
  p_request_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_customer_name text,
  p_expected_total numeric
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_visitor     uuid := auth.uid();
  v_name        text := nullif(btrim(p_customer_name), '');
  v_order       public.orders;
  v_entry       jsonb;
  v_item        jsonb;
  v_items       jsonb := '[]';
  v_unavailable jsonb := '[]';
  v_total       numeric := 0;
begin
  if v_visitor is null then
    raise exception 'visitante sem identificação' using errcode = '42501';
  end if;
  -- Um envio por vez de cada visitante: dois ao mesmo tempo passariam juntos pela repetição e pelo limite
  perform pg_advisory_xact_lock(hashtextextended(v_visitor::text, 0));

  select * into v_order from public.orders
  where visitor_id = v_visitor and request_id = p_request_id;
  if found then
    return jsonb_build_object('result', 'created', 'order', to_jsonb(v_order) - array['visitor_id', 'request_id']);
  end if;

  if (select count(*) >= 10 from public.orders
      where visitor_id = v_visitor and created_at > now() - interval '24 hours') then
    return '{"result": "limit", "reason": "visitor"}';
  end if;
  if (select count(*) >= 10000 from public.orders) then
    return '{"result": "limit", "reason": "total"}';
  end if;

  if p_request_id is null
    or jsonb_typeof(p_items) is distinct from 'array'
    or p_items = '[]'
    or char_length(v_name) > 40
    or p_payment_method is null
    or p_payment_method not in ('credit', 'debit', 'pix', 'cash')
  then
    return '{"result": "invalid"}';
  end if;
  if jsonb_array_length(p_items) > 20 then
    return '{"result": "limit", "reason": "lines"}';
  end if;

  for v_entry in select value from jsonb_array_elements(p_items) loop
    v_item := private.resolve_order_item(v_entry);
    if v_item is null then
      return '{"result": "invalid"}';
    end if;
    if v_item ? 'unavailable' then
      v_unavailable := v_unavailable || (v_item -> 'unavailable');
    else
      v_items := v_items || v_item;
      v_total := v_total + (v_item -> 'unitPrice')::numeric * (v_item -> 'quantity')::integer;
    end if;
  end loop;

  if v_unavailable <> '[]' then
    return jsonb_build_object('result', 'unavailable', 'names',
      (select jsonb_agg(distinct value) from jsonb_array_elements(v_unavailable)));
  end if;
  -- O total do site é soma em ponto flutuante: 30.979999999999997 vale 30,98
  if round(p_expected_total, 2) is distinct from v_total then
    return jsonb_build_object('result', 'total_changed', 'items', v_items, 'total', v_total);
  end if;

  insert into public.orders (visitor_id, request_id, customer_name, payment_method, items, total)
  values (v_visitor, p_request_id, v_name, p_payment_method, v_items, v_total)
  returning * into v_order;
  return jsonb_build_object('result', 'created', 'order', to_jsonb(v_order) - array['visitor_id', 'request_id']);
end;
$$;

revoke execute on function public.place_order(uuid, jsonb, text, text, numeric) from public, anon;
grant execute on function public.place_order(uuid, jsonb, text, text, numeric) to authenticated;

-- O src/__tests__/precos-servidor.test.js compara este JSON com o src/json/products.json
with carga as (
  select $cardapio$
{
  "products": [
    {"category":"foods","id":1,"name":"Cheese Bacon","description":"Hambúrguer artesanal com queijo e bacon crocante, alface, tomate e maionese","price":25.99,"image":"/images/foods/cheese-bacon","ingredients":["Pão de hambúrguer","Hambúrguer artesanal","Queijo","Bacon","Alface","Tomate","Maionese"],"position":0},
    {"category":"foods","id":2,"name":"Smash Burger","description":"Hambúrguer artesanal com queijo, cebola caramelizada, alface, tomate e maionese","price":22.5,"image":"/images/foods/smash-burger","ingredients":["Pão de hambúrguer","Hambúrguer artesanal","Queijo","Cebola caramelizada","Alface","Tomate","Maionese"],"position":1},
    {"category":"foods","id":3,"name":"Veggie Burger","description":"Hambúrguer artesanal vegetariano com queijo, alface, tomate, hambúrguer de soja e maionese","price":24.9,"image":"/images/foods/veggie-burger","ingredients":["Pão de hambúrguer","Hambúrguer de soja","Queijo","Alface","Tomate","Maionese"],"position":2},
    {"category":"foods","id":4,"name":"X-Salada","description":"Hambúrguer artesanal com queijo, alface, tomate, cebola, maionese e ketchup","price":20.9,"image":"/images/foods/x-salada","ingredients":["Pão de hambúrguer","Hambúrguer artesanal","Queijo","Alface","Tomate","Cebola","Maionese","Ketchup"],"position":3},
    {"category":"foods","id":5,"name":"Chicken Burger","description":"Hambúrguer artesanal de frango com queijo, alface, tomate, pepino e maionese","price":23.9,"image":"/images/foods/chicken-burger","ingredients":["Pão de hambúrguer","Hambúrguer de frango","Queijo","Alface","Tomate","Pepino","Maionese"],"position":4},
    {"category":"foods","id":6,"name":"Burger Picanha","description":"Hambúrguer artesanal de picanha com queijo, alface, tomate, cebola, pickles e maionese","price":29.9,"image":"/images/foods/burger-picanha","ingredients":["Pão de hambúrguer","Hambúrguer de picanha","Queijo","Alface","Tomate","Cebola","Pickles","Maionese"],"position":5},
    {"category":"foods","id":7,"name":"Batata Frita","description":"Porção de batata frita crocante","price":10.9,"image":"/images/foods/batata-frita","ingredients":["Batata","Sal"],"position":6},
    {"category":"drinks","id":1,"name":"Copo de Refrigerante","description":"Copo de refrigerante 500ml","price":5.99,"image":"/images/drinks/copo-refrigerante","position":0},
    {"category":"drinks","id":2,"name":"Coca Cola Lata","description":"Lata de Coca Cola 350ml","price":4.99,"image":"/images/drinks/coca-cola-lata","position":1},
    {"category":"drinks","id":3,"name":"Suco de Abacaxi","description":"Suco de abacaxi natural 500ml","price":7.99,"image":"/images/drinks/suco-abacaxi","position":2},
    {"category":"desserts","id":1,"name":"Sorvete de Pote","description":"Sorvete de creme no pote 500ml","price":12.9,"image":"/images/desserts/sorvete-pote","ingredients":["Leite","Açúcar","Creme de leite"],"position":0}
  ],
  "additionals": [
    {"category":"foods","id":1,"name":"Bacon","price":3.5,"position":0},
    {"category":"foods","id":2,"name":"Ovo","price":2.5,"position":1},
    {"category":"foods","id":3,"name":"Queijo","price":2,"position":2},
    {"category":"foods","id":4,"name":"Queijo Cheddar","price":3,"position":3},
    {"category":"foods","id":5,"name":"Cebola Caramelizada","price":2.5,"position":4},
    {"category":"desserts","id":1,"name":"Calda de Chocolate","price":3,"position":0},
    {"category":"desserts","id":2,"name":"Granulado","price":1.5,"position":1},
    {"category":"desserts","id":3,"name":"Leite Ninho","price":1,"position":2},
    {"category":"desserts","id":4,"name":"Paçoca","price":1.5,"position":3},
    {"category":"desserts","id":5,"name":"Nutella","price":3,"position":4},
    {"category":"desserts","id":6,"name":"Morango","price":2,"position":5},
    {"category":"desserts","id":7,"name":"Cereja","price":1.5,"position":6}
  ]
}
  $cardapio$::jsonb as cardapio
), produtos as (
  insert into public.products (category, id, name, description, price, image, ingredients, position)
  -- As bebidas não têm ingredientes no cardápio do site
  select p.category, p.id, p.name, p.description, p.price, p.image, coalesce(p.ingredients, '{}'), p.position
  from carga, jsonb_to_recordset(cardapio -> 'products') as p (
    category text, id integer, name text, description text, price numeric, image text, ingredients text[], position integer)
)
insert into public.additionals (category, id, name, price, position)
select a.category, a.id, a.name, a.price, a.position
from carga, jsonb_to_recordset(cardapio -> 'additionals') as a (
  category text, id integer, name text, price numeric, position integer);
