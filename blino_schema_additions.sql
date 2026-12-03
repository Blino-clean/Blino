-- ============================================================
-- BLINO — Uzupełnienia schematu (uruchom po blino_schema.sql)
-- ============================================================

-- Tabela push tokenów
create table if not exists push_tokens (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references profiles(id) on delete cascade not null,
  token text not null,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz default now(),
  unique(user_id, platform)
);

alter table push_tokens enable row level security;
drop policy if exists "Users manage own push tokens" on push_tokens;
create policy "Users manage own push tokens" on push_tokens for all using (user_id = auth.uid());

create index if not exists idx_push_tokens_user on push_tokens(user_id);
