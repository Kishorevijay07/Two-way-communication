-- Run after creating both confirmed Auth users and disabling public signups.
begin;
create table public.chat_members (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null unique check (name in ('kiss','divi'))
);
insert into public.chat_members
select id, split_part(email,'@',1) from auth.users
where email in ('kiss@between-us.invalid','divi@between-us.invalid');
do $$ begin
  if (select count(*) from public.chat_members) <> 2 then
    raise exception 'Create and confirm both Auth accounts first';
  end if;
end $$;
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null default auth.uid() references public.chat_members(id),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('text','gif','sticker')),
  body text not null check (case when kind='gif' then
    length(body) <= 1400000 and body like 'data:image/gif;base64,R0lGOD%'
    else length(trim(body)) between 1 and 10000 end)
);
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chat_members,public.chat_messages from public,anon,authenticated;
grant select on public.chat_members,public.chat_messages to authenticated;
grant insert(kind,body,id) on public.chat_messages to authenticated;
create policy own_membership on public.chat_members for select to authenticated using (id=auth.uid());
create policy shared_history on public.chat_messages for select to authenticated using
  (exists(select from public.chat_members where id=auth.uid()));
create policy signed_sender on public.chat_messages for insert to authenticated with check
  (sender=auth.uid() and exists(select from public.chat_members where id=auth.uid()));
alter publication supabase_realtime add table public.chat_messages;
commit;
