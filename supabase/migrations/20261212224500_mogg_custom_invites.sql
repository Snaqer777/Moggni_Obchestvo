-- Set invitation values separately in the private schema; never commit them.
-- claim_invite already lowercases the submitted value.
alter table mogg.invites
  alter column code drop default,
  alter column code type text using code::text,
  alter column code set default gen_random_uuid()::text;
alter table mogg.invites add constraint normalized_code
  check (code = lower(btrim(code)) and length(code) between 8 and 128);
