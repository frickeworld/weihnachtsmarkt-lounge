-- Trostpreis-Codes tragen den Vornamen (Entscheidung Louis, 28.11.2026), z. B. LOUNGE-ANNA-K7M.
-- Additiv: nur giveaway_draw() neu; bestehende Codes bleiben gültig.
create or replace function public.code_name_part(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(left(regexp_replace(upper(translate(
    p_name, 'ÄÖÜäöüß', 'AOUaous')), '[^A-Z]', '', 'g'), 8), ''), 'GAST');
$$;

create or replace function public.giveaway_draw(p_admin uuid)
returns table (
  draw_id bigint,
  role text,
  entry_id uuid,
  email text,
  first_name text,
  code text,
  code_used boolean,
  unsubscribe_token text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  s public.settings%rowtype;
  v_draw bigint;
  v_winner uuid;
  v_pool integer;
  v_lots integer;
  v_until date;
  v_redeem_by timestamptz;
begin
  select * into s from public.settings where id = 1;
  v_until := greatest(s.season_end, (now() at time zone 'Europe/Berlin')::date);
  v_redeem_by := now() + make_interval(hours => s.giveaway_code_hours);

  if p_admin is null and exists (
    select 1 from public.giveaway_draws d where d.drawn_at > now() - interval '12 hours'
  ) then
    raise exception 'Heute wurde schon gezogen' using errcode = 'P0003';
  end if;

  drop table if exists pg_temp.giveaway_pool;
  create temp table giveaway_pool on commit drop as
    select e.id, 1 + (select count(*) from public.giveaway_entries f
                       where f.referred_by = e.id and f.confirmed_at is not null)::int as lots
      from public.giveaway_entries e
     where e.confirmed_at is not null and e.unsubscribed_at is null
       and e.won_draw_id is null and e.anonymized_at is null;

  select count(*), coalesce(sum(lots), 0) into v_pool, v_lots from pg_temp.giveaway_pool;
  if v_pool = 0 then
    raise exception 'Keine Teilnehmer im Lostopf' using errcode = 'P0002';
  end if;

  -- Gewichtete Zufallsauswahl (Efraimidis–Spirakis)
  select gp.id into v_winner from pg_temp.giveaway_pool gp order by -ln(1 - random()) / gp.lots limit 1;

  insert into public.giveaway_draws (drawn_by, winner_entry_id, pool_size, lots)
  values (p_admin, v_winner, v_pool, v_lots) returning id into v_draw;
  update public.giveaway_entries set won_draw_id = v_draw where id = v_winner;

  insert into public.discount_codes (code, kind, percent, entry_id, weekdays, allow_specials, valid_until)
  values ('GEWINN-' || public.generate_short_code(8), 'gewinn', 100, v_winner, null, false, v_until)
  on conflict (entry_id, kind) do nothing;

  insert into public.discount_codes
         (code, kind, percent, entry_id, weekdays, allow_specials, valid_until, redeem_by)
  select 'LOUNGE-' || public.code_name_part(e.first_name) || '-' || public.generate_short_code(4),
         'trostpreis', s.giveaway_discount_percent,
         p.id, null, false, v_until, v_redeem_by
    from pg_temp.giveaway_pool p
    join public.giveaway_entries e on e.id = p.id
   where p.id <> v_winner
  on conflict (entry_id, kind) do update
     set percent = excluded.percent,
         weekdays = null,
         allow_specials = false,
         valid_until = excluded.valid_until,
         redeem_by = excluded.redeem_by;

  return query
  select v_draw,
         case when e.id = v_winner then 'gewinn' else 'trostpreis' end,
         e.id, e.email, e.first_name, c.code,
         exists (select 1 from public.bookings b
                  where b.discount_code = c.code and b.status in ('pending', 'paid')),
         e.confirm_token
    from pg_temp.giveaway_pool p
    join public.giveaway_entries e on e.id = p.id
    join public.discount_codes c
      on c.entry_id = e.id and c.kind = case when e.id = v_winner then 'gewinn' else 'trostpreis' end;
end;
$$;
revoke execute on function public.giveaway_draw(uuid) from public, anon, authenticated;
