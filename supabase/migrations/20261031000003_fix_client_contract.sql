-- 20261031000003_fix_client_contract.sql
-- Purpose: give the apps RPCs for actions that RLS correctly blocks as direct writes.
-- Written from the audit brief, NOT from the actual migration files. Verify column
-- names against 20261019000001_initial_schema.sql before running, and run on a
-- scratch Supabase project first.

-- 1. Rider goes online/offline. Only approved riders can go online.
create or replace function public.rider_set_online(p_online boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_online and not exists (
    select 1 from public.riders
    where profile_id = auth.uid() and verification = 'approved'
  ) then
    raise exception 'Rider is not approved';
  end if;

  update public.riders
     set is_online = p_online, updated_at = now()
   where profile_id = auth.uid();

  if not found then
    raise exception 'Not a rider';
  end if;
end $$;

-- 2. Rider advances a delivery one stage at a time (forward-only state machine).
-- complete_delivery() still owns arrived_dropoff -> delivered.
create or replace function public.rider_advance_delivery(
  p_delivery uuid,
  p_status public.delivery_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.deliveries;
begin
  select * into d from public.deliveries where id = p_delivery for update;

  if not found or d.rider_id is distinct from auth.uid() then
    raise exception 'Not your delivery';
  end if;

  if not (
    (d.status = 'accepted'       and p_status = 'arrived_pickup') or
    (d.status = 'arrived_pickup' and p_status = 'picked_up') or
    (d.status = 'picked_up'      and p_status = 'arrived_dropoff')
  ) then
    raise exception 'Invalid transition % -> %', d.status, p_status;
  end if;

  update public.deliveries
     set status = p_status,
         picked_up_at = case when p_status = 'picked_up' then now() else picked_up_at end
   where id = p_delivery;

  insert into public.delivery_events (delivery_id, event_type, actor_id)
  values (p_delivery, 'status_' || p_status::text, auth.uid());
end $$;

-- 3. Staff approve / reject / suspend a rider, with audit trail.
create or replace function public.admin_review_rider(
  p_rider uuid,
  p_verification public.verification_status,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Unauthorized';
  end if;

  if p_verification in ('rejected', 'suspended') and coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is required to reject or suspend';
  end if;

  update public.riders
     set verification = p_verification,
         rejection_reason = case when p_verification in ('rejected', 'suspended') then p_reason else null end,
         is_online = case when p_verification = 'approved' then is_online else false end,
         updated_at = now()
   where profile_id = p_rider;

  if not found then
    raise exception 'Rider not found';
  end if;

  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(), 'review_rider', p_rider::text, p_reason,
          jsonb_build_object('verification', p_verification));
end $$;

-- 4. Staff confirm or reject a MoMo top-up. Credits the wallet via the ledger.
create or replace function public.admin_confirm_topup(
  p_topup uuid,
  p_approve boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.topup_requests;
  new_balance numeric(12,2);
begin
  if not public.is_staff() then
    raise exception 'Unauthorized';
  end if;

  select * into t from public.topup_requests where id = p_topup for update;
  if not found then
    raise exception 'Top-up not found';
  end if;
  if t.status <> 'pending' then
    raise exception 'Top-up already %', t.status;
  end if;

  if p_approve then
    update public.riders
       set wallet_balance = wallet_balance + t.amount, updated_at = now()
     where profile_id = t.rider_id
    returning wallet_balance into new_balance;

    insert into public.wallet_transactions
      (rider_id, type, amount, balance_after, idempotency_key, reference, created_by, reason)
    values
      (t.rider_id, 'topup', t.amount, new_balance, 'topup:' || t.id::text,
       t.momo_reference, auth.uid(), p_reason);
  end if;

  update public.topup_requests
     set status = case when p_approve then 'confirmed' else 'rejected' end,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         review_reason = p_reason
   where id = p_topup;

  insert into public.audit_log (actor_id, action, target, reason, metadata)
  values (auth.uid(),
          case when p_approve then 'confirm_topup' else 'reject_topup' end,
          p_topup::text, p_reason,
          jsonb_build_object('amount', t.amount, 'rider', t.rider_id));

  return jsonb_build_object('ok', true, 'balance', new_balance);
end $$;

-- Lock down execution: authenticated only (functions are public-executable by default).
revoke all on function public.rider_set_online(boolean) from public;
revoke all on function public.rider_advance_delivery(uuid, public.delivery_status) from public;
revoke all on function public.admin_review_rider(uuid, public.verification_status, text) from public;
revoke all on function public.admin_confirm_topup(uuid, boolean, text) from public;

grant execute on function public.rider_set_online(boolean) to authenticated;
grant execute on function public.rider_advance_delivery(uuid, public.delivery_status) to authenticated;
grant execute on function public.admin_review_rider(uuid, public.verification_status, text) to authenticated;
grant execute on function public.admin_confirm_topup(uuid, boolean, text) to authenticated;
