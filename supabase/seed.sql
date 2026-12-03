-- Local development only. `npm run db:start` (first run) and `npm run db:reset` load this into the
-- local stack after the migrations; it never runs against the live project.
--
-- Sign in to http://localhost:4321/private/ as dev@example.com. The magic link arrives in the
-- local inbox at http://127.0.0.1:54324 instead of a real mailbox, with no hourly email limit.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  -- Auth reads these as strings; NULLs here break sign-in.
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'dev@example.com', '', now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
  '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  gen_random_uuid(), '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
  '{"sub": "00000000-0000-4000-8000-000000000001", "email": "dev@example.com", "email_verified": true}',
  'email', now(), now(), now()
);

insert into public.private_access_allowlist (user_id)
values ('00000000-0000-4000-8000-000000000001');
