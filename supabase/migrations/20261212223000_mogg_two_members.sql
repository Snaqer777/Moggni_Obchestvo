-- Dedicated project. Enable email/password + auto-confirm; no real email is used.
-- Owner only, in SQL Editor: select slot, code from mogg.invites order by slot;
create schema mogg;
revoke all on schema mogg from public, anon, authenticated;
create table mogg.invites (
  slot smallint primary key check(slot in (1,2)),
  code uuid unique default gen_random_uuid(), member uuid unique,
  check ((code is null) <> (member is null))
);
insert into mogg.invites(slot) values(1),(2);

-- Same transaction as signup: a failed registration never consumes a slot.
create function mogg.claim_invite() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.email is null or new.email !~ '^[a-z0-9_]{3,24}@mogg[.]invalid$'
      or new.encrypted_password is null or new.encrypted_password='' then
    raise exception 'Invitation required';
  end if;
  update mogg.invites set member=new.id, code=null
    where code::text=lower(new.raw_user_meta_data->>'invite') and member is null;
  if not found then raise exception 'Invitation required'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite';
  return new;
end $$;
revoke all on function mogg.claim_invite() from public,anon,authenticated;
create trigger mogg_require_invite before insert on auth.users
  for each row execute function mogg.claim_invite();

create table public.mogg_progress (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision bigint not null default 0,
  payload jsonb not null default '{}' check(jsonb_typeof(payload)='object')
);
alter table public.mogg_progress enable row level security;
revoke all on public.mogg_progress from public,anon,authenticated;
grant select,update(payload,revision) on public.mogg_progress to authenticated;
create policy own_progress on public.mogg_progress for select to authenticated
  using(owner=(select auth.uid()));
create policy save_progress on public.mogg_progress for update to authenticated
  using(owner=(select auth.uid())) with check(owner=(select auth.uid()));

create function mogg.init_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.mogg_progress(owner) values(new.id);
  return new;
end $$;
revoke all on function mogg.init_profile() from public,anon,authenticated;
create trigger mogg_profile after insert on auth.users
  for each row execute function mogg.init_profile();
