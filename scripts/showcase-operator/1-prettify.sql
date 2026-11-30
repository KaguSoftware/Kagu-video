-- Showcase stack only (touchpadel-showcase, port 59322). Turns the dev
-- fixtures + bench volume into a believable, entirely FAKE club for screenshots.
begin;
select setseed(0.42);

-- 1. Drop the bench cafe (placeholder items, stale dates); we write our own below.
alter table public.payments disable trigger payments_ao;
create temp table b_tabs on commit drop as select id from tabs where id::text like 'bec4%' or day_session_id::text like 'bec4%';
create temp table b_orders on commit drop as select id from orders where id::text like 'bec4%' or tab_id in (select id from b_tabs);
delete from order_item_modifiers where order_item_id in (select id from order_items where order_id in (select id from b_orders));
delete from order_items where order_id in (select id from b_orders);
delete from tickets where order_id in (select id from b_orders);
delete from payments where tab_id in (select id from b_tabs) or day_session_id::text like 'bec4%';
delete from orders where id in (select id from b_orders);
delete from tabs where id in (select id from b_tabs);
delete from day_sessions where id::text like 'bec4%';
delete from menu_item_modifier_groups where item_id::text like 'bec40000-0000-4000-8000-00000000a1%';
delete from modifiers where id::text like 'bec40000-0000-4000-8000-00000000a4%';
delete from modifier_groups where id::text like 'bec40000-0000-4000-8000-00000000a3%';
delete from menu_item_variants where id::text like 'bec40000-0000-4000-8000-00000000a2%';
delete from menu_items where id::text like 'bec40000-0000-4000-8000-00000000a1%';
delete from menu_categories where id = 'bec40000-0000-4000-8000-00000000a001';
delete from cafe_tables where id = 'bec40000-0000-4000-8000-00000000b001';

-- 2. Courts: the four bench courts become the club's courts; the two fixture courts rest.
update courts set is_active = false where id::text like 'f1f7%';
update courts set name_en = v.en, name_ar = v.ar, description_en = v.d, description_ar = v.d
  from (values
    ('bec40000-0000-4000-8000-00000000c001'::uuid, 'Court 1', 'ملعب 1', 'Panoramic glass, indoor'),
    ('bec40000-0000-4000-8000-00000000c002'::uuid, 'Court 2', 'ملعب 2', 'Panoramic glass, indoor'),
    ('bec40000-0000-4000-8000-00000000c003'::uuid, 'Court 3', 'ملعب 3', 'Outdoor, floodlit'),
    ('bec40000-0000-4000-8000-00000000c004'::uuid, 'Court 4', 'ملعب 4', 'Outdoor, floodlit')) v(id, en, ar, d)
 where courts.id = v.id;
update courts set sort_order = sort_order - 900 where id::text like 'bec4%' and sort_order > 900;

-- 3. Fake guests: first + last name, deterministic per profile.
create temp table fn on commit drop as select row_number() over () - 1 as i, n from unnest(array[
  'Ali','Hussein','Mohammed','Ahmed','Omar','Zainab','Fatima','Noor','Sara','Mustafa','Hassan','Karrar',
  'Haider','Abbas','Yousif','Rania','Dina','Lina','Mariam','Zahraa','Ammar','Bilal','Saif','Tariq','Laith',
  'Rami','Yasmin','Huda','Aya','Reem','Murtadha','Ruqaya','Sajad','Hiba','Kamal','Layla','Adam','Tiba']) n;
create temp table ln on commit drop as select row_number() over () - 1 as i, n from unnest(array[
  'Al-Jubouri','Al-Obaidi','Kareem','Al-Rubaie','Saleh','Jawad','Al-Tamimi','Kadhim','Al-Saadi','Hamid',
  'Nasser','Mahdi','Al-Bayati','Faisal','Al-Khafaji','Salman','Al-Dulaimi','Yassin','Al-Hashimi','Majid','Aziz']) n;
update profiles p set full_name = fn.n || ' ' || ln.n
  from fn, ln
 where p.id::text like 'bec40000-0000-4000-8000-9%'
   and fn.i = (('x' || right(p.id::text, 8))::bit(32)::int) % 38
   and ln.i = ((('x' || right(p.id::text, 8))::bit(32)::int) * 5 + 3) % 21;
update reservations r set guest_name = p.full_name from profiles p where r.guest_id = p.id and r.guest_name like 'bench-guest-%';
update reservations set guest_name = 'Walk-in' where guest_name like 'bench-guest-%';
update profiles set full_name = 'Yasmin Hadi' where full_name = 'Test Tester';
update reservations set cancellation_reason = 'Guest cancelled' where cancellation_reason = 'bench-cancel';

-- 4. Today reads like today: finished games completed, the game on now arrived,
--    the rest of the evening confirmed (60 min, so the overlap rule holds).
update reservations set status = 'completed'
 where kind = 'booking' and court_id::text like 'bec4%' and end_at <= now()
   and start_at >= (current_date::timestamp at time zone 'Asia/Baghdad') and status in ('confirmed','no_show');
update reservations set status = 'arrived', end_at = start_at + interval '60 minutes'
 where kind = 'booking' and court_id::text like 'bec4%' and start_at <= now() and end_at > now()
   and start_at >= (current_date::timestamp at time zone 'Asia/Baghdad');
update reservations set status = 'confirmed', end_at = start_at + interval '60 minutes', price_iqd = 40000,
       cancelled_at = null, cancelled_by = null, cancellation_reason = null
 where kind = 'booking' and court_id::text like 'bec4%' and start_at > now();

-- 5. Upcoming fortnight: confirmed hour bookings on the same rotating pattern.
insert into reservations (id, court_id, kind, status, start_at, end_at, guest_id, guest_name, source, rate_rule_id, price_iqd, created_at)
select ('bec40000-0000-4000-8000-e' || lpad(to_hex(row_number() over ()::int), 11, '0'))::uuid,
       c.id, 'booking', 'confirmed', s, s + interval '60 minutes',
       p.id, p.full_name,
       (case when random() < 0.62 then 'mobile' else 'desk' end)::reservation_source,
       c.rule_id, 40000, now() - interval '1 day'
  from generate_series(1, 14) g(d)
  cross join (values
    ('bec40000-0000-4000-8000-00000000c001'::uuid, 0, 'bec40000-0000-4000-8000-00000000d001'::uuid),
    ('bec40000-0000-4000-8000-00000000c002'::uuid, 1, 'bec40000-0000-4000-8000-00000000d002'::uuid),
    ('bec40000-0000-4000-8000-00000000c003'::uuid, 2, 'bec40000-0000-4000-8000-00000000d003'::uuid),
    ('bec40000-0000-4000-8000-00000000c004'::uuid, 3, 'bec40000-0000-4000-8000-00000000d004'::uuid)) c(id, idx, rule_id)
  cross join generate_series(0, 13) h(hidx)
  cross join lateral (select ((current_date + g.d)::timestamp + make_interval(hours => 9 + h.hidx)) at time zone 'Asia/Baghdad' as s) t
  cross join lateral (select id, full_name from profiles where id::text like 'bec40000-0000-4000-8000-9%'
                       order by md5(g.d::text || c.idx || h.hidx) limit 1) p
 where ((h.hidx * 5 + g.d + c.idx) % 14) < (case when g.d <= 3 then 9 else 6 end)
on conflict (id) do nothing;

-- 6. Staff with fake names.
update staff set display_name = v.n from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'Ali Kareem'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'Sara Hussein'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'Zainab Abbas'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'Mustafa Jawad'),
  ('a0000000-0000-4000-8000-000000000005'::uuid, 'Haider Saleh'),
  ('a0000000-0000-4000-8000-000000000006'::uuid, 'Rania Faisal'),
  ('a0000000-0000-4000-8000-000000000007'::uuid, 'Laith Majid')) v(id, n)
 where staff.id = v.id;

-- 7. Day sessions: 60 closed days and today open.
insert into day_sessions (id, business_date, status, opened_at, opened_by, opening_float_iqd, closed_at, closed_by, cash_expected_iqd, cash_counted_iqd, cash_variance_iqd, notes)
select ('5c000000-0000-4000-8000-' || lpad(d::text, 12, '0'))::uuid, current_date - d, 'closed',
       ((current_date - d)::timestamp + interval '9 hours') at time zone 'Asia/Baghdad', 'a0000000-0000-4000-8000-000000000002', 100000,
       ((current_date - d)::timestamp + interval '26 hours') at time zone 'Asia/Baghdad', 'a0000000-0000-4000-8000-000000000002', 0, 0, 0, 'showcase'
  from generate_series(1, 60) d
 where not exists (select 1 from day_sessions x where x.business_date = current_date - d);
update day_sessions set status = 'closed', closed_at = coalesce(closed_at, now() - interval '1 day'), closed_by = coalesce(closed_by, opened_by)
 where status = 'open' and business_date < current_date;
insert into day_sessions (id, business_date, status, opened_at, opened_by, opening_float_iqd, notes)
select '5c000000-0000-4000-8000-000000000000', current_date, 'open',
       (current_date::timestamp + interval '9 hours') at time zone 'Asia/Baghdad', 'a0000000-0000-4000-8000-000000000002', 100000, 'showcase'
 where not exists (select 1 from day_sessions x where x.business_date = current_date);

-- 8. Court fees paid for every played game in the last 60 days (and today's).
create temp table menu on commit drop as
select row_number() over (order by mi.sort_order) as k, mi.id as item_id, v.id as variant_id, v.price_iqd
  from menu_items mi join menu_item_variants v on v.item_id = mi.id and v.is_default
 where mi.is_active and mi.id::text like 'f1f7%';
create temp table ct on commit drop as
select r.id as rid, r.price_iqd, r.start_at, ds.id as day_id,
       gen_random_uuid() as tab_id
  from reservations r
  join day_sessions ds on ds.business_date = (r.start_at at time zone 'Asia/Baghdad')::date
 where r.kind = 'booking' and r.status in ('completed','arrived') and r.court_id::text like 'bec4%'
   and r.start_at > now() - interval '60 days'
   and (r.status = 'completed' and r.end_at < now() - interval '15 minutes' or r.status = 'arrived');
-- Leave three of today's finished games owed, so "To collect" is real but small.
delete from ct where rid in (select rid from ct where start_at > current_date::timestamp at time zone 'Asia/Baghdad' order by start_at desc offset 0 limit 3);
insert into tabs (id, day_session_id, status, reservation_id, label, opened_by_staff_id, subtotal_iqd, tax_iqd, discount_iqd, total_iqd, court_iqd, opened_at, settled_at, device_id)
select tab_id, day_id, 'settled', rid, null, 'a0000000-0000-4000-8000-000000000005', price_iqd, 0, 0, price_iqd, price_iqd, start_at, start_at + interval '5 minutes', 'SHOWCASE' from ct;
insert into payments (id, tab_id, day_session_id, method, amount_iqd, tendered_iqd, change_iqd, recorded_by, created_at, device_id, idempotency_key)
select gen_random_uuid(), tab_id, day_id, m, price_iqd, case when m = 'cash' then price_iqd end, case when m = 'cash' then 0 end,
       'a0000000-0000-4000-8000-000000000005', start_at + interval '5 minutes', 'SHOWCASE', 'SHOWCASE:court:' || rid
  from (select *, (case when random() < 0.58 then 'cash' else 'card' end)::payment_method m from ct) x;

-- 9. Cafe: 60 days of till tabs (busier at the weekend, after 17:00), 1-4 lines each.
create temp table ctabs on commit drop as
select gen_random_uuid() as tab_id, ds.id as day_id, ds.business_date,
       (ds.business_date::timestamp + make_interval(mins => (600 + floor(power(random(), 0.6) * 900))::int)) at time zone 'Asia/Baghdad' as opened_at,
       (select id from cafe_tables where is_active and table_number ~ '^T' order by random() limit 1) as table_id,
       (case when random() < 0.6 then 'cash' else 'card' end)::payment_method as m
  from day_sessions ds
  cross join lateral generate_series(1, 22 + (case when extract(dow from ds.business_date) in (4,5) then 18 else 0 end) + floor(random() * 10)::int) n
 where ds.notes = 'showcase' and ds.status = 'closed';
create temp table clines on commit drop as
select gen_random_uuid() as id, x.tab_id, x.ln, m.item_id, m.variant_id, m.price_iqd, x.qty
  from (select t.tab_id, l.ln,
               1 + floor(random() * (select count(*) from menu))::int as k,
               case when random() < 0.25 then 2 else 1 end as qty
          from ctabs t cross join lateral generate_series(1, 1 + floor(random() * 4)::int) l(ln)) x
  join menu m on m.k = x.k;
insert into tabs (id, day_session_id, status, table_id, label, opened_by_staff_id, subtotal_iqd, tax_iqd, discount_iqd, total_iqd, opened_at, settled_at, device_id)
select t.tab_id, t.day_id, 'settled', t.table_id, null, 'a0000000-0000-4000-8000-000000000003', s.total, 0, 0, s.total, t.opened_at, t.opened_at + interval '45 minutes', 'SHOWCASE'
  from ctabs t join (select tab_id, sum(price_iqd * qty) total from clines group by tab_id) s using (tab_id);
insert into orders (id, tab_id, source, placed_by_staff_id, status, placed_at, device_id, idempotency_key)
select tab_id, tab_id, 'till', 'a0000000-0000-4000-8000-000000000003', 'served', opened_at + interval '2 minutes', 'SHOWCASE', 'SHOWCASE:order:' || tab_id from ctabs;
insert into order_items (id, order_id, menu_item_id, variant_id, qty, unit_price_iqd, line_total_iqd, list_price_iqd, line_no)
select id, tab_id, item_id, variant_id, qty, price_iqd, price_iqd * qty, price_iqd, ln from clines;
insert into payments (id, tab_id, day_session_id, method, amount_iqd, tendered_iqd, change_iqd, recorded_by, created_at, device_id, idempotency_key)
select gen_random_uuid(), t.tab_id, t.day_id, t.m, s.total, case when t.m = 'cash' then s.total end, case when t.m = 'cash' then 0 end,
       'a0000000-0000-4000-8000-000000000003', t.opened_at + interval '45 minutes', 'SHOWCASE', 'SHOWCASE:pay:' || t.tab_id
  from ctabs t join (select tab_id, sum(price_iqd * qty) total from clines group by tab_id) s using (tab_id);

alter table public.payments enable trigger payments_ao;
commit;
