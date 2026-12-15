-- ============================================================================
-- 20261215000004_admin_console.sql
-- The admin console's backend. Every staff action is a security-definer function
-- that checks the caller's role, validates, writes, and records an audit entry.
-- The console never writes to tables directly. Idempotent: safe to run twice.
-- ============================================================================

-- ---------------------------------------------------------------- 1. settings: one fare formula, owned here
alter table public.settings
  add column if not exists fare_base_motorbike numeric(8,2) not null default 8,
  add column if not exists fare_per_km_motorbike numeric(8,2) not null default 2.8,
  add column if not exists fare_min_motorbike numeric(8,2) not null default 12,
  add column if not exists fare_base_moto_king numeric(8,2) not null default 14,
  add column if not exists fare_per_km_moto_king numeric(8,2) not null default 4.2,
  add column if not exists fare_min_moto_king numeric(8,2) not null default 20,
  add column if not exists surcharge_medium numeric(8,2) not null default 3,
  add column if not exists surcharge_large numeric(8,2) not null default 8,
  add column if not exists max_offer_rounds int not null default 6,
  add column if not exists support_phone text not null default '0302 000 000',
  add column if not exists support_whatsapp text not null default '233302000000',
  add column if not exists updated_by uuid references public.profiles(id);

-- the apps promise riders a GH₵100 limit; the original default was 20
update public.settings set credit_limit = 100 where credit_limit = 20;

-- fare = base + per_km * km + size surcharge, rounded UP to the next 50 pesewas, never below the minimum
create or replace function public.quote_fare(p_vehicle vehicle_type, p_km numeric, p_size text default 'small')
returns numeric
language sql stable security definer
set search_path = public, pg_temp as $$
  select greatest(
    case when p_vehicle = 'moto_king' then s.fare_min_moto_king else s.fare_min_motorbike end,
    ceil((
      case when p_vehicle = 'moto_king' then s.fare_base_moto_king + s.fare_per_km_moto_king * p_km
           else s.fare_base_motorbike + s.fare_per_km_motorbike * p_km end
      + case p_size when 'medium' then s.surcharge_medium when 'large' then s.surcharge_large else 0 end
    ) * 2) / 2
  )::numeric(10,2)
  from public.settings s limit 1;
$$;
revoke all on function public.quote_fare(vehicle_type, numeric, text) from public, anon;
grant execute on function public.quote_fare(vehicle_type, numeric, text) to authenticated;

-- ---------------------------------------------------------------- 2. people
alter table public.profiles
  add column if not exists deleted_at timestamptz,
  add column if not exists last_seen_at timestamptz;

alter table public.riders
  add column if not exists momo_name text,
  add column if not exists vehicle_make text,
  add column if not exists vehicle_colour text,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists suspended_at timestamptz;

-- internal notes staff keep on a delivery, a rider or a customer
create table if not exists public.staff_notes (
  id bigint generated always as identity primary key,
  subject_type text not null check (subject_type in ('delivery', 'rider', 'customer')),
  subject_id text not null,
  author_id uuid not null references public.profiles(id),
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.staff_notes enable row level security;
create index if not exists idx_staff_notes_subject on public.staff_notes (subject_type, subject_id, created_at desc);
revoke all on public.staff_notes from anon, authenticated;
grant select on public.staff_notes to authenticated;
drop policy if exists staff_notes_select on public.staff_notes;
create policy staff_notes_select on public.staff_notes for select using (public.is_staff());

-- ---------------------------------------------------------------- 3. rider applications (mirrors the web rider onboarding)
create table if not exists public.rider_applications (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'in_review', 'changes', 'approved', 'rejected')),
  steps jsonb not null default '{}',          -- { about: {...}, identity: {...}, ... } each with done: true
  flags jsonb not null default '[]',          -- [{ step, note }] set by staff when asking for changes
  note text,                                  -- message to the rider from the reviewer
  history jsonb not null default '[]',        -- [{ status, at, by }]
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.rider_applications enable row level security;
create index if not exists idx_rider_applications_status on public.rider_applications (status, submitted_at);
revoke all on public.rider_applications from anon, authenticated;
grant select on public.rider_applications to authenticated;
drop policy if exists rider_applications_select on public.rider_applications;
create policy rider_applications_select on public.rider_applications for select
  using (profile_id = auth.uid() or public.is_staff());

-- private bucket for identity documents: riders write their own folder, staff read everything
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rider-docs', 'rider-docs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists rider_docs_own_write on storage.objects;
create policy rider_docs_own_write on storage.objects for insert to authenticated
  with check (bucket_id = 'rider-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists rider_docs_own_update on storage.objects;
create policy rider_docs_own_update on storage.objects for update to authenticated
  using (bucket_id = 'rider-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists rider_docs_read on storage.objects;
create policy rider_docs_read on storage.objects for select to authenticated
  using (bucket_id = 'rider-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

-- rider: save one step of the application (only while it is a draft or has changes requested)
create or replace function public.rider_save_step(p_step text, p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare a public.rider_applications;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_step not in ('about', 'identity', 'licence', 'vehicle', 'payout', 'people', 'training', 'agreement') then
    raise exception 'unknown step %', p_step;
  end if;
  insert into public.rider_applications (profile_id, history)
    values (auth.uid(), jsonb_build_array(jsonb_build_object('status', 'draft', 'at', now())))
    on conflict (profile_id) do nothing;
  select * into a from public.rider_applications where profile_id = auth.uid() for update;
  if a.status not in ('draft', 'changes') then raise exception 'application is %, it can no longer be edited', a.status; end if;
  update public.rider_applications
     set steps = jsonb_set(steps, array[p_step], p_data || jsonb_build_object('done', true, 'saved_at', now())),
         flags = coalesce((select jsonb_agg(f) from jsonb_array_elements(flags) f where f->>'step' <> p_step), '[]'),
         updated_at = now()
   where profile_id = auth.uid() returning * into a;
  if p_step = 'about' and coalesce(p_data->>'full_name', '') <> '' then
    update public.profiles set full_name = p_data->>'full_name', updated_at = now() where id = auth.uid();
  end if;
  return to_jsonb(a);
end $$;

create or replace function public.rider_submit_application()
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare a public.rider_applications; missing text;
begin
  select * into a from public.rider_applications where profile_id = auth.uid() for update;
  if not found then raise exception 'no application'; end if;
  if a.status not in ('draft', 'changes') then raise exception 'already %', a.status; end if;
  select string_agg(s, ', ') into missing
    from unnest(array['about', 'identity', 'licence', 'vehicle', 'payout', 'people', 'training', 'agreement']) s
   where not coalesce((a.steps->s->>'done')::boolean, false);
  if missing is not null then raise exception 'unfinished steps: %', missing; end if;
  if jsonb_array_length(a.flags) > 0 then raise exception 'fix the flagged steps first'; end if;
  update public.rider_applications
     set status = 'submitted', submitted_at = now(), updated_at = now(),
         history = history || jsonb_build_object('status', 'submitted', 'at', now())
   where profile_id = auth.uid() returning * into a;
  return to_jsonb(a);
end $$;

-- staff: open, approve, ask for changes, or reject
create or replace function public.admin_review_application(
  p_rider uuid, p_decision text, p_note text default null, p_flags jsonb default '[]'
)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare a public.rider_applications; v jsonb; veh vehicle_type;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  if p_decision not in ('in_review', 'approved', 'changes', 'rejected') then raise exception 'unknown decision'; end if;
  select * into a from public.rider_applications where profile_id = p_rider for update;
  if not found then raise exception 'application not found'; end if;
  if a.status not in ('submitted', 'in_review') then raise exception 'application is %', a.status; end if;
  if p_decision in ('changes', 'rejected') and coalesce(length(trim(p_note)), 0) < 5 then
    raise exception 'tell the rider why (at least a short sentence)';
  end if;
  if p_decision = 'changes' and jsonb_array_length(coalesce(p_flags, '[]')) = 0 then
    raise exception 'flag at least one step to fix';
  end if;

  update public.rider_applications
     set status = p_decision,
         flags = case when p_decision = 'changes' then p_flags else '[]' end,
         note = p_note,
         reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now(),
         history = history || jsonb_build_object('status', p_decision, 'at', now(), 'by', auth.uid(), 'note', p_note)
   where profile_id = p_rider returning * into a;

  if p_decision = 'approved' then
    v := a.steps->'vehicle';
    veh := case when v->>'type' = 'moto_king' then 'moto_king'::vehicle_type else 'motorbike'::vehicle_type end;
    update public.profiles set role = 'rider', full_name = coalesce(nullif(a.steps->'about'->>'full_name', ''), full_name), updated_at = now()
     where id = p_rider and role = 'customer';
    insert into public.riders (profile_id, vehicle, plate_number, vehicle_make, vehicle_colour, vehicle_photo_path,
        ghana_card_front_path, ghana_card_back_path, selfie_path, licence_path,
        momo_number, momo_network, momo_name, verification, approved_at, approved_by)
    values (p_rider, veh, v->>'plate', v->>'make', v->>'colour', v->>'photo_front',
        a.steps->'identity'->>'front', a.steps->'identity'->>'back', a.steps->'identity'->>'selfie', a.steps->'licence'->>'photo',
        a.steps->'payout'->>'number', a.steps->'payout'->>'network', a.steps->'payout'->>'account_name', 'approved', now(), auth.uid())
    on conflict (profile_id) do update set
        vehicle = excluded.vehicle, plate_number = excluded.plate_number, vehicle_make = excluded.vehicle_make,
        vehicle_colour = excluded.vehicle_colour, vehicle_photo_path = excluded.vehicle_photo_path,
        ghana_card_front_path = excluded.ghana_card_front_path, ghana_card_back_path = excluded.ghana_card_back_path,
        selfie_path = excluded.selfie_path, licence_path = excluded.licence_path,
        momo_number = excluded.momo_number, momo_network = excluded.momo_network, momo_name = excluded.momo_name,
        verification = 'approved', rejection_reason = null, approved_at = now(), approved_by = auth.uid(), updated_at = now();
  end if;

  if p_decision <> 'in_review' then
    insert into public.audit_log (actor_id, action, target, reason, metadata)
    values (auth.uid(), 'review_application', p_rider::text, p_note, jsonb_build_object('decision', p_decision, 'flags', p_flags));
  end if;
  return to_jsonb(a);
end $$;

-- ---------------------------------------------------------------- 4. orders
-- phone/WhatsApp orders with real map points; the server prices it unless staff override with a reason
create or replace function public.dispatcher_create_order_v2(
  p_caller_name text, p_caller_phone text,
  p_pickup_lng double precision, p_pickup_lat double precision, p_pickup_text text, p_pickup_note text,
  p_dropoff_lng double precision, p_dropoff_lat double precision, p_dropoff_text text, p_dropoff_note text,
  p_receiver_name text, p_receiver_phone text,
  p_vehicle vehicle_type, p_package_size text, p_package_description text, p_payer text,
  p_distance_km numeric, p_fare_override numeric default null, p_override_reason text default null
)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  s public.settings; v_guest uuid; v_quote uuid; v_id uuid := gen_random_uuid(); v_code text; v_fare numeric(10,2);
  v_pick geography; v_drop geography; v_src text := 'osrm';
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  select * into s from public.settings limit 1;
  if p_caller_phone !~ '^0[25][0-9]{8}$' then raise exception 'caller phone must be a Ghana mobile number like 0244123456'; end if;
  if p_receiver_phone !~ '^0[25][0-9]{8}$' then raise exception 'receiver phone must be a Ghana mobile number'; end if;
  if coalesce(length(trim(p_receiver_name)), 0) < 2 then raise exception 'receiver name required'; end if;
  if p_package_size not in ('small', 'medium', 'large') then raise exception 'unknown package size'; end if;
  if p_package_size = 'large' and p_vehicle <> 'moto_king' then raise exception 'large parcels need a moto king'; end if;
  if p_payer not in ('sender', 'receiver') then raise exception 'payer must be sender or receiver'; end if;
  if p_distance_km is null or p_distance_km <= 0 or p_distance_km > 60 then raise exception 'distance looks wrong'; end if;
  if p_pickup_lat not between 9.0 and 9.9 or p_pickup_lng not between -1.4 and -0.3
     or p_dropoff_lat not between 9.0 and 9.9 or p_dropoff_lng not between -1.4 and -0.3 then
    raise exception 'pickup and drop-off must be in the Tamale area';
  end if;
  v_pick := st_setsrid(st_makepoint(p_pickup_lng, p_pickup_lat), 4326)::geography;
  v_drop := st_setsrid(st_makepoint(p_dropoff_lng, p_dropoff_lat), 4326)::geography;
  if st_distance(v_pick, v_drop) < 50 then raise exception 'pickup and drop-off are the same place'; end if;

  v_fare := public.quote_fare(p_vehicle, round(p_distance_km, 1), p_package_size);
  if p_fare_override is not null then
    if coalesce(length(trim(p_override_reason)), 0) < 5 then raise exception 'give a reason for changing the price'; end if;
    if p_fare_override <= 0 or p_fare_override > s.max_price_override then
      raise exception 'price must be between 0 and %', s.max_price_override;
    end if;
    v_fare := p_fare_override; v_src := 'staff_override';
  end if;

  select id into v_guest from public.guest_contacts where phone = p_caller_phone order by created_at desc limit 1;
  if v_guest is null then
    insert into public.guest_contacts (full_name, phone, created_by)
    values (coalesce(nullif(trim(p_caller_name), ''), 'Phone caller'), p_caller_phone, auth.uid()) returning id into v_guest;
  elsif coalesce(trim(p_caller_name), '') <> '' then
    update public.guest_contacts set full_name = trim(p_caller_name) where id = v_guest;
  end if;

  insert into public.delivery_quotes (requested_by, vehicle, pickup, dropoff, distance_km, fare, commission_rate,
      route_source, override_by, override_reason, expires_at)
  values (auth.uid(), p_vehicle, v_pick, v_drop, round(p_distance_km, 1), v_fare, s.commission_rate,
      v_src, case when v_src = 'staff_override' then auth.uid() end, case when v_src = 'staff_override' then p_override_reason end,
      now() + interval '30 minutes')
  returning id into v_quote;

  insert into public.deliveries (id, quote_id, guest_contact_id, created_by, status, vehicle,
      pickup, pickup_text, pickup_note, dropoff, dropoff_text, dropoff_note, receiver_name, receiver_phone,
      package_size, package_description, distance_km, fare, commission_rate, payer)
  values (v_id, v_quote, v_guest, auth.uid(), 'searching', p_vehicle,
      v_pick, p_pickup_text, nullif(trim(p_pickup_note), ''), v_drop, p_dropoff_text, nullif(trim(p_dropoff_note), ''),
      trim(p_receiver_name), p_receiver_phone, p_package_size, nullif(trim(p_package_description), ''),
      round(p_distance_km, 1), v_fare, s.commission_rate, p_payer);

  v_code := lpad((1000 + floor(random() * 9000))::int::text, 4, '0');
  insert into public.delivery_codes (delivery_id, code) values (v_id, v_code);
  insert into public.delivery_events (delivery_id, event_type, actor_id, metadata)
  values (v_id, 'created_by_dispatch', auth.uid(), jsonb_build_object('fare', v_fare, 'source', v_src));
  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), 'create_order', v_id::text, p_override_reason,
          jsonb_build_object('fare', v_fare, 'source', v_src, 'vehicle', p_vehicle));
  return jsonb_build_object('ok', true, 'delivery_id', v_id, 'code', v_code, 'fare', v_fare);
end $$;

-- manual assignment now respects the credit limit and the one-job rule
create or replace function public.admin_assign_rider(p_delivery_id uuid, p_rider_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
declare d public.deliveries; r public.riders; s public.settings;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  select * into s from public.settings limit 1;
  select * into d from public.deliveries where id = p_delivery_id for update;
  if not found or d.status not in ('searching', 'unassigned') then raise exception 'this delivery is not waiting for a rider'; end if;
  select * into r from public.riders where profile_id = p_rider_id for update;
  if not found or r.verification <> 'approved' then raise exception 'rider is not approved'; end if;
  if not r.is_online then raise exception 'rider is offline'; end if;
  if d.vehicle = 'moto_king' and r.vehicle <> 'moto_king' then raise exception 'this job needs a moto king'; end if;
  if r.wallet_balance - round(d.fare * d.commission_rate, 2) < -s.credit_limit then
    raise exception 'rider is over the credit limit and must top up first';
  end if;
  if exists (select 1 from public.deliveries where rider_id = p_rider_id
             and status in ('accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff')) then
    raise exception 'rider is already on a job';
  end if;
  update public.delivery_offers set status = 'withdrawn', responded_at = now() where delivery_id = d.id and status = 'offered';
  update public.deliveries set rider_id = p_rider_id, status = 'accepted', accepted_at = now() where id = d.id;
  insert into public.delivery_events (delivery_id, event_type, actor_id, metadata)
  values (d.id, 'staff_assigned', auth.uid(), jsonb_build_object('rider_id', p_rider_id, 'reason', p_reason));
  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), 'assign_rider', d.id::text, p_reason, jsonb_build_object('rider_id', p_rider_id));
end $$;

-- take a job off a rider before pickup (no-show, breakdown) and put it back in the queue
create or replace function public.admin_unassign_rider(p_delivery_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
declare d public.deliveries;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then raise exception 'give a reason'; end if;
  select * into d from public.deliveries where id = p_delivery_id for update;
  if not found or d.status not in ('accepted', 'arrived_pickup') then
    raise exception 'only jobs not yet picked up can be taken back';
  end if;
  update public.deliveries set rider_id = null, status = 'unassigned', accepted_at = null where id = d.id;
  insert into public.delivery_events (delivery_id, event_type, actor_id, metadata)
  values (d.id, 'staff_unassigned', auth.uid(), jsonb_build_object('rider_id', d.rider_id, 'reason', p_reason));
  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), 'unassign_rider', d.id::text, p_reason, jsonb_build_object('rider_id', d.rider_id));
end $$;

-- staff reveal the handover code (logged, so it is never read casually)
create or replace function public.admin_reveal_code(p_delivery uuid, p_reason text)
returns text
language plpgsql security definer
set search_path = public, pg_temp as $$
declare v text;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then raise exception 'give a reason'; end if;
  select code into v from public.delivery_codes where delivery_id = p_delivery;
  if not found then raise exception 'no code for this delivery'; end if;
  insert into public.audit_log (actor_id, action, target, reason) values (auth.uid(), 'reveal_code', p_delivery::text, p_reason);
  return v;
end $$;

-- unlock a code after 5 wrong tries, once staff have confirmed the receiver by phone
create or replace function public.admin_unlock_code(p_delivery uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then raise exception 'give a reason'; end if;
  update public.delivery_codes set failed_attempts = 0, locked_until = null where delivery_id = p_delivery;
  insert into public.audit_log (actor_id, action, target, reason) values (auth.uid(), 'unlock_code', p_delivery::text, p_reason);
end $$;

create or replace function public.admin_add_note(p_type text, p_id text, p_body text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  insert into public.staff_notes (subject_type, subject_id, author_id, body) values (p_type, p_id, auth.uid(), trim(p_body));
end $$;

-- ---------------------------------------------------------------- 5. riders and money
-- suspend or reinstate (replaces the looser admin_review_rider for these two actions)
create or replace function public.admin_set_rider_status(p_rider uuid, p_status verification_status, p_reason text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  if p_status not in ('approved', 'suspended') then raise exception 'use suspend or reinstate'; end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then raise exception 'give a reason'; end if;
  if p_status = 'suspended' and exists (select 1 from public.deliveries where rider_id = p_rider
       and status in ('accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff')) then
    raise exception 'rider is on a job; take it back or let them finish first';
  end if;
  update public.riders set verification = p_status,
         rejection_reason = case when p_status = 'suspended' then p_reason end,
         suspended_at = case when p_status = 'suspended' then now() end,
         is_online = case when p_status = 'suspended' then false else is_online end,
         updated_at = now()
   where profile_id = p_rider;
  if not found then raise exception 'rider not found'; end if;
  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), case when p_status = 'suspended' then 'suspend_rider' else 'reinstate_rider' end, p_rider::text, p_reason, '{}');
end $$;

-- a manual wallet correction (positive credits the rider, negative debits). Big ones are admin-only.
create or replace function public.admin_wallet_adjust(p_rider uuid, p_amount numeric, p_reason text, p_key text)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare s public.settings; nb numeric(12,2);
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  select * into s from public.settings limit 1;
  if p_amount = 0 then raise exception 'amount cannot be zero'; end if;
  if abs(p_amount) > s.max_dispatcher_credit and not public.is_admin() then
    raise exception 'adjustments above % need an admin', s.max_dispatcher_credit;
  end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then raise exception 'give a reason'; end if;
  if exists (select 1 from public.wallet_transactions where idempotency_key = 'adjust:' || p_key) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  update public.riders set wallet_balance = wallet_balance + p_amount, updated_at = now()
   where profile_id = p_rider returning wallet_balance into nb;
  if not found then raise exception 'rider not found'; end if;
  insert into public.wallet_transactions (rider_id, type, amount, balance_after, idempotency_key, created_by, reason)
  values (p_rider, 'adjustment', p_amount, nb, 'adjust:' || p_key, auth.uid(), p_reason);
  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), 'wallet_adjust', p_rider::text, p_reason, jsonb_build_object('amount', p_amount, 'balance', nb));
  return jsonb_build_object('ok', true, 'balance', nb);
end $$;

-- ---------------------------------------------------------------- 6. settings and staff (admin only)
create or replace function public.admin_update_settings(p jsonb, p_reason text)
returns jsonb
language plpgsql security definer
set search_path = public, pg_temp as $$
declare before jsonb; after jsonb; k text;
  allowed text[] := array['commission_rate', 'credit_limit', 'offer_timeout_seconds', 'search_radius_m', 'max_active_deliveries_per_customer',
    'max_price_override', 'max_dispatcher_credit', 'maintenance', 'fare_base_motorbike', 'fare_per_km_motorbike', 'fare_min_motorbike',
    'fare_base_moto_king', 'fare_per_km_moto_king', 'fare_min_moto_king', 'surcharge_medium', 'surcharge_large', 'max_offer_rounds',
    'support_phone', 'support_whatsapp', 'min_app_version'];
begin
  if not public.is_admin() then raise exception 'only admins can change settings'; end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then raise exception 'give a reason'; end if;
  for k in select jsonb_object_keys(p) loop
    if not k = any(allowed) then raise exception 'setting % cannot be changed here', k; end if;
  end loop;
  select to_jsonb(s) into before from public.settings s limit 1;
  update public.settings s set
    commission_rate = coalesce((p->>'commission_rate')::numeric, commission_rate),
    credit_limit = coalesce((p->>'credit_limit')::numeric, credit_limit),
    offer_timeout_seconds = coalesce((p->>'offer_timeout_seconds')::int, offer_timeout_seconds),
    search_radius_m = coalesce((p->>'search_radius_m')::int, search_radius_m),
    max_active_deliveries_per_customer = coalesce((p->>'max_active_deliveries_per_customer')::int, max_active_deliveries_per_customer),
    max_price_override = coalesce((p->>'max_price_override')::numeric, max_price_override),
    max_dispatcher_credit = coalesce((p->>'max_dispatcher_credit')::numeric, max_dispatcher_credit),
    maintenance = coalesce((p->>'maintenance')::boolean, maintenance),
    fare_base_motorbike = coalesce((p->>'fare_base_motorbike')::numeric, fare_base_motorbike),
    fare_per_km_motorbike = coalesce((p->>'fare_per_km_motorbike')::numeric, fare_per_km_motorbike),
    fare_min_motorbike = coalesce((p->>'fare_min_motorbike')::numeric, fare_min_motorbike),
    fare_base_moto_king = coalesce((p->>'fare_base_moto_king')::numeric, fare_base_moto_king),
    fare_per_km_moto_king = coalesce((p->>'fare_per_km_moto_king')::numeric, fare_per_km_moto_king),
    fare_min_moto_king = coalesce((p->>'fare_min_moto_king')::numeric, fare_min_moto_king),
    surcharge_medium = coalesce((p->>'surcharge_medium')::numeric, surcharge_medium),
    surcharge_large = coalesce((p->>'surcharge_large')::numeric, surcharge_large),
    max_offer_rounds = coalesce((p->>'max_offer_rounds')::int, max_offer_rounds),
    support_phone = coalesce(p->>'support_phone', support_phone),
    support_whatsapp = coalesce(p->>'support_whatsapp', support_whatsapp),
    min_app_version = coalesce(p->>'min_app_version', min_app_version),
    updated_at = now(), updated_by = auth.uid();
  select to_jsonb(s) into after from public.settings s limit 1;
  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), 'update_settings', 'settings', p_reason, jsonb_build_object('changes', p, 'before', before));
  return after;
end $$;

create or replace function public.admin_set_staff(p_profile uuid, p_role user_role, p_active boolean, p_reason text)
returns void
language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'only admins manage staff'; end if;
  if p_profile = auth.uid() and (p_role <> 'admin' or not p_active) then raise exception 'you cannot remove your own admin access'; end if;
  if p_role not in ('dispatcher', 'admin') then raise exception 'staff role must be dispatcher or admin'; end if;
  update public.profiles set role = p_role, is_active = p_active, updated_at = now() where id = p_profile;
  if not found then raise exception 'person not found'; end if;
  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), 'set_staff', p_profile::text, p_reason, jsonb_build_object('role', p_role, 'active', p_active));
end $$;

-- ---------------------------------------------------------------- 7. read models for the console
-- audit log: staff can read, nobody can write directly
grant select on public.audit_log to authenticated;
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select using (public.is_staff());

-- one row per delivery with everything the console lists (coordinates as lng/lat, names joined).
-- delivery_codes stays revoked from clients; staff read the lockout counters through admin_code_status().
create or replace view public.admin_deliveries with (security_invoker = true) as
select d.id, d.status, d.vehicle, d.package_size, d.package_description, d.payer, d.fare, d.distance_km,
       d.commission_rate, d.commission_amount, d.rider_earning,
       d.pickup_text, d.pickup_note, st_x(d.pickup::geometry) as pickup_lng, st_y(d.pickup::geometry) as pickup_lat,
       d.dropoff_text, d.dropoff_note, st_x(d.dropoff::geometry) as dropoff_lng, st_y(d.dropoff::geometry) as dropoff_lat,
       d.receiver_name, d.receiver_phone, d.created_at, d.accepted_at, d.picked_up_at, d.delivered_at, d.cancelled_at, d.cancel_reason,
       d.customer_id, d.guest_contact_id, d.rider_id, d.created_by,
       coalesce(cp.full_name, g.full_name) as sender_name, coalesce(cp.phone, g.phone) as sender_phone,
       case when d.customer_id is not null then 'app' else 'phone' end as channel,
       rp.full_name as rider_name, rp.phone as rider_phone, r.plate_number as rider_plate
  from public.deliveries d
  left join public.profiles cp on cp.id = d.customer_id
  left join public.guest_contacts g on g.id = d.guest_contact_id
  left join public.profiles rp on rp.id = d.rider_id
  left join public.riders r on r.profile_id = d.rider_id;
grant select on public.admin_deliveries to authenticated;

create or replace function public.admin_code_status(p_delivery uuid)
returns jsonb
language sql stable security definer
set search_path = public, pg_temp as $$
  select case when public.is_staff() then
    (select jsonb_build_object('failed_attempts', failed_attempts, 'locked_until', locked_until) from public.delivery_codes where delivery_id = p_delivery)
  end;
$$;

create or replace view public.admin_riders with (security_invoker = true) as
select r.profile_id as id, p.full_name, p.phone, p.is_active, r.vehicle, r.plate_number, r.vehicle_make, r.vehicle_colour,
       r.verification, r.rejection_reason, r.is_online, r.wallet_balance, r.rating_avg, r.rating_count,
       r.completed_trips, r.cancelled_trips, r.momo_number, r.momo_network, r.momo_name, r.approved_at, r.suspended_at, r.created_at,
       st_x(l.location::geometry) as lng, st_y(l.location::geometry) as lat, l.updated_at as location_at, l.heading,
       (select d.id from public.deliveries d where d.rider_id = r.profile_id
          and d.status in ('accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff') limit 1) as active_delivery_id
  from public.riders r
  join public.profiles p on p.id = r.profile_id
  left join public.rider_live_location l on l.rider_id = r.profile_id;
grant select on public.admin_riders to authenticated;

create or replace view public.admin_applications with (security_invoker = true) as
select a.*, p.full_name, p.phone
  from public.rider_applications a join public.profiles p on p.id = a.profile_id;
grant select on public.admin_applications to authenticated;

-- the dashboard numbers in one round trip (Africa/Accra is UTC, so "today" is the UTC day)
create or replace function public.admin_dashboard()
returns jsonb
language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare out jsonb;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  select jsonb_build_object(
    'waiting', (select count(*) from deliveries where status in ('searching', 'unassigned')),
    'unassigned', (select count(*) from deliveries where status = 'unassigned'),
    'in_progress', (select count(*) from deliveries where status in ('accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff')),
    'delivered_today', (select count(*) from deliveries where status = 'delivered' and delivered_at >= date_trunc('day', now())),
    'cancelled_today', (select count(*) from deliveries where status = 'cancelled' and cancelled_at >= date_trunc('day', now())),
    'fares_today', (select coalesce(sum(fare), 0) from deliveries where status = 'delivered' and delivered_at >= date_trunc('day', now())),
    'commission_today', (select coalesce(sum(commission_amount), 0) from deliveries where status = 'delivered' and delivered_at >= date_trunc('day', now())),
    'riders_online', (select count(*) from riders where is_online and verification = 'approved'),
    'riders_busy', (select count(distinct rider_id) from deliveries where status in ('accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff')),
    'riders_over_limit', (select count(*) from riders r, settings s where r.verification = 'approved' and r.wallet_balance < -s.credit_limit),
    'applications_waiting', (select count(*) from rider_applications where status in ('submitted', 'in_review')),
    'topups_waiting', (select count(*) from topup_requests where status = 'pending'),
    'owed_commission', (select coalesce(-sum(wallet_balance), 0) from riders where wallet_balance < 0),
    'last_7_days', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select gs::date as day,
               (select count(*) from deliveries where status = 'delivered' and delivered_at::date = gs::date) as delivered,
               (select coalesce(sum(fare), 0) from deliveries where status = 'delivered' and delivered_at::date = gs::date) as fares
          from generate_series(current_date - 6, current_date, interval '1 day') gs) x)
  ) into out;
  return out;
end $$;

-- ---------------------------------------------------------------- 8. grants
do $$ declare f text; begin
  foreach f in array array[
    'public.rider_save_step(text, jsonb)', 'public.rider_submit_application()',
    'public.admin_review_application(uuid, text, text, jsonb)',
    'public.dispatcher_create_order_v2(text, text, double precision, double precision, text, text, double precision, double precision, text, text, text, text, vehicle_type, text, text, text, numeric, numeric, text)',
    'public.admin_assign_rider(uuid, uuid, text)', 'public.admin_unassign_rider(uuid, text)',
    'public.admin_reveal_code(uuid, text)', 'public.admin_unlock_code(uuid, text)', 'public.admin_add_note(text, text, text)',
    'public.admin_set_rider_status(uuid, verification_status, text)', 'public.admin_wallet_adjust(uuid, numeric, text, text)',
    'public.admin_update_settings(jsonb, text)', 'public.admin_set_staff(uuid, user_role, boolean, text)',
    'public.admin_dashboard()', 'public.admin_code_status(uuid)']
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- 9. realtime: the console listens to these
do $$ declare t text; begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['deliveries', 'riders', 'rider_live_location', 'topup_requests', 'rider_applications', 'delivery_events'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
