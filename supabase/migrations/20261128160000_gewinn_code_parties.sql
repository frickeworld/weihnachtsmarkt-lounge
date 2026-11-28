-- Gewinn-Code (100 %) gilt auch an Sonderveranstaltungen (Party-Abende), außer Heiligabend 24.12.
-- Nur discount_pricing() neu; Trostpreis- und Admin-Codes bleiben unverändert.
create or replace function public.discount_pricing(p_code text, p_date date, p_start time)
returns table (
  reason text,
  percent integer,
  base_total_cents integer,
  discount_cents integer,
  total_cents integer,
  fee_cents integer,
  price_cents integer,
  taler_cents integer,
  haendler_share_cents integer
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  s public.settings%rowtype;
  c public.discount_codes%rowtype;
  p record;
  v_today date := (now() at time zone 'Europe/Berlin')::date;
  v_disc integer;
  v_total integer;
begin
  select * into s from public.settings where id = 1;
  select * into c from public.discount_codes x where x.code = upper(trim(p_code));
  if c.code is null then
    return query select 'unknown'::text, null::int, null::int, null::int, null::int, null::int, null::int, null::int, null::int;
    return;
  end if;
  select * into p from public.slot_pricing(p_date, p_start);
  if v_today > c.valid_until or p_date > c.valid_until
     or (c.redeem_by is not null and now() > c.redeem_by) then
    return query select 'expired'::text, c.percent, p.total_cents, 0, p.total_cents, null::int, null::int, null::int, null::int;
    return;
  end if;
  if exists (
    select 1 from public.bookings b
     where b.discount_code = c.code and b.status in ('pending', 'paid')
  ) then
    return query select 'used'::text, c.percent, p.total_cents, 0, p.total_cents, null::int, null::int, null::int, null::int;
    return;
  end if;
  if c.weekdays is not null and not (extract(isodow from p_date)::smallint = any (c.weekdays)) then
    return query select 'weekday'::text, c.percent, p.total_cents, 0, p.total_cents, null::int, null::int, null::int, null::int;
    return;
  end if;
  -- Gewinn-Code (Entscheidung Louis, 28.11.2026): auch an Party-Abenden einlösbar, nur Heiligabend nicht.
  if p.special_title is not null and not c.allow_specials
     and not (c.kind = 'gewinn' and p_date <> date '2026-12-24') then
    return query select 'special'::text, c.percent, p.total_cents, 0, p.total_cents, null::int, null::int, null::int, null::int;
    return;
  end if;

  if c.percent = 100 then
    return query select null::text, 100, p.total_cents, p.total_cents, 0, 0, 0, p.taler_cents,
                        p.taler_cents / 2;
    return;
  end if;
  -- Rabatt nur auf den Teil ohne Gebühr und Freiverzehr (Freiverzehr bleibt immer voll).
  v_disc := least(round(p.total_cents * c.percent / 100.0)::int,
                  greatest(p.total_cents - p.fee_cents - p.taler_cents, 0));
  v_total := p.total_cents - v_disc;
  -- Händler: 72 % vom rabattierten Lounge-Preis, mindestens der Freiverzehr
  return query select null::text, c.percent, p.total_cents, v_disc, v_total, p.fee_cents,
                      v_total - p.fee_cents, p.taler_cents,
                      greatest(p.taler_cents,
                               ((v_total - p.fee_cents) * (100 - s.studio_share_percent) / 100)::integer);
end;
$$;
revoke execute on function public.discount_pricing(text, date, time) from public, anon, authenticated;
