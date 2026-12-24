-- Run on a fresh project after migration; no live invitation or password needed.
begin;
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c text;
begin
  select code into strict c from mogg.invites where slot=1 and member is null;
  insert into auth.users(id,email,encrypted_password,raw_user_meta_data)
    values(a,'check_a@mogg.invalid',gen_random_uuid()::text,jsonb_build_object('invite',upper(c)));
  begin
    insert into auth.users(id,email,encrypted_password,raw_user_meta_data)
      values(b,'check_b@mogg.invalid',gen_random_uuid()::text,jsonb_build_object('invite',upper(c)));
    raise exception 'duplicate accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invitation required' then raise; end if;
  end;
  insert into auth.users(id,email,encrypted_password,raw_user_meta_data)
    select b,'check_b@mogg.invalid',gen_random_uuid()::text,jsonb_build_object('invite',code)
      from mogg.invites where slot=2;
  perform set_config('request.jwt.claim.sub',a::text,true);
  set local role authenticated;
  if (select count(*) from public.mogg_progress)<>1 then raise exception 'visibility'; end if;
  update public.mogg_progress set revision=1 where owner=a;
  if not found then raise exception 'save'; end if;
  update public.mogg_progress set revision=1 where owner=b;
  if found then raise exception 'isolation'; end if;
end $$;
rollback;
