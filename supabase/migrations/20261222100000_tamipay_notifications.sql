-- TamiPay transaction alert inbox
-- Notification records are created only by trusted backend processes after
-- a transaction's final status is verified. Never notify from client-side claims.

create table if not exists public.tamipay_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (
    event_type in (
      'deposit_success',
      'deposit_failed',
      'withdrawal_success',
      'withdrawal_failed',
      'referral_reward',
      'security_alert'
    )
  ),
  title text not null,
  message text not null,
  transaction_id uuid references public.tamipay_transactions(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists tamipay_notifications_user_created_idx
  on public.tamipay_notifications(user_id, created_at desc);

alter table public.tamipay_notifications enable row level security;

drop policy if exists "Users read own notifications" on public.tamipay_notifications;
create policy "Users read own notifications"
  on public.tamipay_notifications
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users mark own notifications read" on public.tamipay_notifications;
create policy "Users mark own notifications read"
  on public.tamipay_notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke insert, delete on public.tamipay_notifications from anon, authenticated;
grant select, update on public.tamipay_notifications to authenticated;

comment on table public.tamipay_notifications is
  'Private customer alert inbox. Trusted backend writes alerts only after verifying final transaction status.';
