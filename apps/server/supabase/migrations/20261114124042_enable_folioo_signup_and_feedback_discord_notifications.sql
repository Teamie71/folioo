set local lock_timeout = '3s';

create function folioo_notifications.enqueue_discord_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_schema = 'public' and tg_table_name = 'users' then
    insert into folioo_notifications.discord_events (event_type, record_id)
    values ('signup', new.id)
    on conflict (event_type, record_id) do nothing;
  elsif tg_table_schema = 'public' and tg_table_name = 'feedback_response' then
    insert into folioo_notifications.discord_events (event_type, record_id)
    values ('feedback', new.id)
    on conflict (event_type, record_id) do nothing;
  end if;
  return new;
exception when others then
  raise warning 'Discord notification could not be queued for %.% (SQLSTATE %)',
    tg_table_schema, tg_table_name, sqlstate;
  return new;
end;
$$;

revoke all on function folioo_notifications.enqueue_discord_event() from public, anon, authenticated;

create trigger folioo_notify_new_active_user
after insert on public.users
for each row
when (new.status = 'ACTIVE')
execute function folioo_notifications.enqueue_discord_event();

create trigger folioo_notify_user_activated
after update of status on public.users
for each row
when (old.status = 'PENDING' and new.status = 'ACTIVE')
execute function folioo_notifications.enqueue_discord_event();

create trigger folioo_notify_feedback_received
after insert on public.feedback_response
for each row
execute function folioo_notifications.enqueue_discord_event();

select cron.schedule(
  'folioo-discord-notifications',
  '* * * * *',
  'select folioo_notifications.dispatch_discord_events();'
);

