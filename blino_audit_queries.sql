-- ============================================================
-- BLINO — zapytania diagnostyczne (tylko odczyt, bezpieczne)
-- Uruchom w Supabase SQL Editor i sprawdz wyniki.
-- ============================================================

-- A) Wszystkie tabele w public bez wlaczonego RLS (powinno byc puste)
select c.relname as table_without_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- B) Wszystkie polityki RLS (sprawdz: czy klient moze UPDATE bookings, kto czyta payment_tokens)
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public'
order by tablename, cmd, policyname;

-- C) Konta z podwyzszona rola (powinny byc tylko Twoje)
select id, email, role, created_at
from profiles where role in ('manager','owner') order by created_at;

-- D) Harmonogram przypomnien (powinien byc job 'blino-daily-reminders')
select jobid, jobname, schedule, active from cron.job;
select status, start_time, return_message
from cron.job_run_details order by start_time desc limit 10;

-- E) Czy ustawiono app.supabase_url / app.service_role_key (potrzebne cronowi i triggerowi SMS)
select current_setting('app.supabase_url', true) as supabase_url,
       (current_setting('app.service_role_key', true) is not null) as service_key_set;
