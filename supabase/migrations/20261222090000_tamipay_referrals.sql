-- TamiPay referral foundation
-- Apply only to the existing TAMI CENTRAL Supabase project.
-- Reward amounts and wallet crediting remain disabled until Founder configures
-- the campaign and a trusted payment-verification flow is connected.

create table if not exists public.tamipay_referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referral_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.tamipay_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references auth.users(id) on delete restrict,
  referred_user_id uuid not null unique references auth.users(id) on delete restrict,
  referral_code text not null,
  status text not null default 'pending'
    check (status in ('pending', 'qualified', 'rejected')),
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  constraint tamipay_referrals_no_self_referral
    check (referrer_user_id <> referred_user_id)
);

create index if not exists tamipay_referrals_referrer_idx
  on public.tamipay_referrals(referrer_user_id, created_at desc);

create table if not exists public.tamipay_referral_rewards (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.tamipay_referrals(id) on delete restrict,
  beneficiary_user_id uuid not null references auth.users(id) on delete restrict,
  reward_type text not null check (reward_type in ('referrer', 'new_customer')),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'credited', 'rejected', 'reversed')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  credited_at timestamptz,
  unique (referral_id, beneficiary_user_id, reward_type)
);

alter table public.tamipay_referral_codes enable row level security;
alter table public.tamipay_referrals enable row level security;
alter table public.tamipay_referral_rewards enable row level security;

drop policy if exists "Users read own referral code" on public.tamipay_referral_codes;
create policy "Users read own referral code"
  on public.tamipay_referral_codes for select
  to authenticated using (user_id = auth.uid());

drop policy if exists "Users read referrals they participate in" on public.tamipay_referrals;
create policy "Users read referrals they participate in"
  on public.tamipay_referrals for select
  to authenticated
  using (referrer_user_id = auth.uid() or referred_user_id = auth.uid());

drop policy if exists "Users read own referral rewards" on public.tamipay_referral_rewards;
create policy "Users read own referral rewards"
  on public.tamipay_referral_rewards for select
  to authenticated using (beneficiary_user_id = auth.uid());

create or replace function public.tamipay_ensure_referral_code()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select referral_code into v_code
  from public.tamipay_referral_codes
  where user_id = v_user_id;

  if v_code is not null then
    return v_code;
  end if;

  v_code := upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10));

  insert into public.tamipay_referral_codes(user_id, referral_code)
  values (v_user_id, v_code)
  on conflict (user_id) do update
    set user_id = excluded.user_id
  returning referral_code into v_code;

  return v_code;
end;
$$;

create or replace function public.tamipay_apply_referral(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_referrer_id uuid;
  v_referral_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_code is null or length(trim(p_code)) < 5 then
    raise exception 'Invalid referral code';
  end if;

  select user_id into v_referrer_id
  from public.tamipay_referral_codes
  where referral_code = upper(trim(p_code));

  if v_referrer_id is null then
    raise exception 'Referral code not found';
  end if;

  if v_referrer_id = v_user_id then
    raise exception 'You cannot use your own referral code';
  end if;

  insert into public.tamipay_referrals(
    referrer_user_id, referred_user_id, referral_code
  )
  values (v_referrer_id, v_user_id, upper(trim(p_code)))
  on conflict (referred_user_id) do nothing
  returning id into v_referral_id;

  if v_referral_id is null then
    select id into v_referral_id
    from public.tamipay_referrals
    where referred_user_id = v_user_id;
  end if;

  return v_referral_id;
end;
$$;

revoke all on function public.tamipay_ensure_referral_code() from public;
grant execute on function public.tamipay_ensure_referral_code() to authenticated;
revoke all on function public.tamipay_apply_referral(text) from public;
grant execute on function public.tamipay_apply_referral(text) to authenticated;
