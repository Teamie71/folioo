create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create schema folioo_notifications;
revoke all on schema folioo_notifications from public, anon, authenticated;

create table folioo_notifications.discord_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('signup', 'feedback')),
  record_id integer check (record_id > 0),
  occurred_at timestamptz not null default clock_timestamp(),
  state text not null default 'pending' check (state in ('pending', 'delivered')),
  attempts integer not null default 0,
  next_dispatch_at timestamptz not null default clock_timestamp(),
  dispatch_token uuid unique,
  delivered_at timestamptz,
  discord_message_id text,
  last_error text,
  unique (event_type, record_id)
);

alter table folioo_notifications.discord_events enable row level security;
revoke all on table folioo_notifications.discord_events from public, anon, authenticated;
create index discord_events_due_idx
  on folioo_notifications.discord_events (next_dispatch_at, id)
  where state = 'pending' and attempts < 8;

create function folioo_notifications.dispatch_discord_events()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  notification record;
  queued integer := 0;
begin
  for notification in
    with due as (
      select id from folioo_notifications.discord_events
      where state = 'pending' and attempts < 8 and next_dispatch_at <= now()
      order by next_dispatch_at, id
      limit 5
      for update skip locked
    )
    update folioo_notifications.discord_events as e
    set dispatch_token = gen_random_uuid(),
        next_dispatch_at = clock_timestamp() + interval '1 minute'
    from due where e.id = due.id
    returning e.dispatch_token
  loop
    perform net.http_post(
      url := 'https://shzioyeqkhwuckqorevc.supabase.co/functions/v1/folioo-discord-notifications',
      body := jsonb_build_object('dispatch_token', notification.dispatch_token),
      timeout_milliseconds := 20000
    );
    queued := queued + 1;
  end loop;
  return queued;
end;
$$;

revoke all on function folioo_notifications.dispatch_discord_events() from public, anon, authenticated;

