-- Corrige o que o teste de segurança da fase 2a achou:
-- 1. no place_order, o pedido vencido que voltava pela repetição do envio e o teto de 10.000 que envios
--    simultâneos ultrapassavam;
-- 2. em auth.users, os metadados que o visitante grava sem limite (auth.updateUser) e que encheriam o banco
--    sem nenhum pedido. O site não usa esse campo.

create or replace function public.place_order(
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

  -- Vencido, o pedido não volta nem pela repetição do envio: sai agora, como a limpeza de 7 dias faria
  delete from public.orders
  where visitor_id = v_visitor and request_id = p_request_id and created_at <= now() - interval '7 days';
  select * into v_order from public.orders
  where visitor_id = v_visitor and request_id = p_request_id;
  if found then
    return jsonb_build_object('result', 'created', 'order', to_jsonb(v_order) - array['visitor_id', 'request_id']);
  end if;

  if (select count(*) >= 10 from public.orders
      where visitor_id = v_visitor and created_at > now() - interval '24 hours') then
    return '{"result": "limit", "reason": "visitor"}';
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

  -- Trava comum a todos: sem ela, visitantes diferentes ao mesmo tempo passariam do teto. Fica no fim para
  -- um envio pesado não segurar os outros durante a conferência dos itens
  perform pg_advisory_xact_lock(1, 0);
  if (select count(*) >= 10000 from public.orders) then
    return '{"result": "limit", "reason": "total"}';
  end if;

  insert into public.orders (visitor_id, request_id, customer_name, payment_method, items, total)
  values (v_visitor, p_request_id, v_name, p_payment_method, v_items, v_total)
  returning * into v_order;
  return jsonb_build_object('result', 'created', 'order', to_jsonb(v_order) - array['visitor_id', 'request_id']);
end;
$$;

create function private.clear_visitor_metadata() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.raw_user_meta_data := '{}';
  return new;
end;
$$;
create trigger clear_visitor_metadata
  before insert or update of raw_user_meta_data on auth.users
  for each row when (new.is_anonymous) execute function private.clear_visitor_metadata();
