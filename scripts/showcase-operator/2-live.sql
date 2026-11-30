begin;
select setseed(0.7);
create temp table menu on commit drop as
select row_number() over (order by mi.sort_order) as k, mi.id as item_id, v.id as variant_id, v.price_iqd
  from menu_items mi join menu_item_variants v on v.item_id = mi.id and v.is_default
 where mi.is_active and mi.id::text like 'f1f7%';
-- earlier today: settled tabs; now: open tables
create temp table lt on commit drop as
select gen_random_uuid() as tab_id, x.*
  from (values
    ('settled', null::text, 9.9, 'cash'), ('settled', null, 9.0, 'card'), ('settled', 'T2', 8.1, 'cash'), ('settled', 'T6', 7.5, 'card'),
    ('settled', null, 6.8, 'cash'), ('settled', 'T8', 6.0, 'cash'), ('settled', 'T10', 5.2, 'card'), ('settled', null, 4.4, 'cash'),
    ('settled', 'T4', 3.6, 'card'), ('settled', null, 3.0, 'cash'), ('settled', 'T11', 2.4, 'cash'), ('settled', null, 1.9, 'card'),
    ('open', 'T1', 1.4, null), ('open', 'T3', 0.9, null), ('awaiting_payment', 'T5', 1.2, null), ('open', 'T7', 0.6, null),
    ('open', 'T9', 0.4, null), ('open', 'T12', 0.2, null), ('open', null, 0.3, null)
  ) x(status, tbl, hours_ago, m);
create temp table ll on commit drop as
select gen_random_uuid() as id, x.tab_id, x.ln, m.item_id, m.variant_id, m.price_iqd, x.qty
  from (select t.tab_id, l.ln, 1 + floor(random() * (select count(*) from menu))::int as k,
               case when random() < 0.3 then 2 else 1 end as qty
          from lt t cross join lateral generate_series(1, 2 + floor(random() * 3)::int) l(ln)) x
  join menu m on m.k = x.k;
insert into tabs (id, day_session_id, status, table_id, label, opened_by_staff_id, subtotal_iqd, tax_iqd, discount_iqd, total_iqd, opened_at, settled_at, device_id)
select t.tab_id, '5c000000-0000-4000-8000-000000000000', t.status::tab_status, ct.id,
       case when t.tbl is null then (array['Counter','Takeaway','Court 2 players','Hiba'])[1 + (row_number() over ())::int % 4] end,
       'a0000000-0000-4000-8000-000000000003', s.total, 0, 0, s.total,
       now() - make_interval(secs => t.hours_ago * 3600),
       case when t.status = 'settled' then now() - make_interval(secs => t.hours_ago * 3600) + interval '40 minutes' end, 'SHOWCASE'
  from lt t left join cafe_tables ct on ct.table_number = t.tbl
  join (select tab_id, sum(price_iqd * qty) total from ll group by tab_id) s using (tab_id);
insert into orders (id, tab_id, source, placed_by_staff_id, status, placed_at, device_id, idempotency_key)
select tab_id, tab_id, 'till', 'a0000000-0000-4000-8000-000000000003',
       (case when status = 'open' and hours_ago < 0.5 then 'preparing' when status = 'open' and hours_ago < 1 then 'ready' else 'served' end)::order_status,
       now() - make_interval(secs => hours_ago * 3600) + interval '2 minutes', 'SHOWCASE', 'SHOWCASE:order:' || tab_id from lt;
insert into order_items (id, order_id, menu_item_id, variant_id, qty, unit_price_iqd, line_total_iqd, list_price_iqd, line_no)
select id, tab_id, item_id, variant_id, qty, price_iqd, price_iqd * qty, price_iqd, ln from ll;
alter table public.payments disable trigger payments_ao;
insert into payments (id, tab_id, day_session_id, method, amount_iqd, tendered_iqd, change_iqd, recorded_by, created_at, device_id, idempotency_key)
select gen_random_uuid(), t.tab_id, '5c000000-0000-4000-8000-000000000000', t.m::payment_method, s.total,
       case when t.m = 'cash' then s.total end, case when t.m = 'cash' then 0 end, 'a0000000-0000-4000-8000-000000000003',
       now() - make_interval(secs => t.hours_ago * 3600) + interval '40 minutes', 'SHOWCASE', 'SHOWCASE:pay:' || t.tab_id
  from lt t join (select tab_id, sum(price_iqd * qty) total from ll group by tab_id) s using (tab_id) where t.status = 'settled';
alter table public.payments enable trigger payments_ao;
-- a guest at T4 asking for the bill (anonymous QR guest)
insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at)
values ('5c000000-0000-4000-8000-0000000a0001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now())
on conflict do nothing;
insert into guest_sessions (id, table_id, auth_user_id, created_at, last_activity_at, expires_at)
select '5c000000-0000-4000-8000-0000000a0002', id, '5c000000-0000-4000-8000-0000000a0001', now() - interval '20 minutes', now(), now() + interval '3 hours'
  from cafe_tables where table_number = 'T4' on conflict do nothing;
insert into waiter_calls (table_id, guest_session_id, reason, raised_at)
select id, '5c000000-0000-4000-8000-0000000a0002', 'bill', now() - interval '40 seconds' from cafe_tables where table_number = 'T4';
commit;
