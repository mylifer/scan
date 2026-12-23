-- =====================================================================
-- 1) user_extras: son KDV beyannamesindeki "sonraki döneme devreden KDV" ve son indirilen yedeğin tarihi
--    (telefon ve web ortak kullanır).
-- 2) Haftalık anlık kopya: fiş kayıtları her pazar veritabanının dışarıya kapalı "yedek" şemasına kopyalanır,
--    son 12 kopya tutulur. Yanlış silme ya da hatalı güncellemeye karşıdır; fotoğrafları içermez ve Supabase
--    projesinin kendisi kaybolursa işe yaramaz (onun için Ayarlar → Yedekleme'den ZIP indirilir).
-- 009 kurulumundan sonra çalıştırılır. Mevcut verilere dokunmaz, tekrar çalıştırılabilir.
-- =====================================================================

create table if not exists public.user_extras (
  user_id             uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- Beyannamenin dönemi (YYYY-MM) ve o beyannamede sonraki döneme devreden tutar; ikisi birlikte dolu ya da boş
  kdv_devreden_ay     text check (kdv_devreden_ay is null or kdv_devreden_ay ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  kdv_devreden_tutar  numeric(14, 2) check (kdv_devreden_tutar is null or kdv_devreden_tutar >= 0),
  son_yedek_at        timestamptz,
  updated_at          timestamptz not null default now(),
  constraint user_extras_devreden_birlikte check ((kdv_devreden_ay is null) = (kdv_devreden_tutar is null))
);

alter table public.user_extras enable row level security;
grant select, insert, update on public.user_extras to authenticated;

drop policy if exists "extras_select_own" on public.user_extras;
create policy "extras_select_own" on public.user_extras
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "extras_insert_own" on public.user_extras;
create policy "extras_insert_own" on public.user_extras
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "extras_update_own" on public.user_extras;
create policy "extras_update_own" on public.user_extras
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---------- Haftalık anlık kopya ----------
create schema if not exists yedek;
revoke all on schema yedek from public, anon, authenticated;

create table if not exists yedek.anlik (
  id         bigint generated always as identity primary key,
  alindi_at  timestamptz not null default now(),
  fis_adedi  integer not null,
  icerik     jsonb not null
);
alter table yedek.anlik enable row level security;
revoke all on yedek.anlik from public, anon, authenticated;

create or replace function yedek.al() returns integer
  language plpgsql set search_path = '' as $$
declare
  adet integer;
begin
  select count(*) into adet from public.receipts;
  -- Fişler tümüyle silinmişse boş kopya alınmaz: dolu eski kopyalar sırayla silinip kaybolmasın
  if adet = 0 then return 0; end if;
  insert into yedek.anlik (fis_adedi, icerik) values (adet, jsonb_build_object(
    'receipts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.receipts t),
    'receipt_items', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.receipt_items t),
    'receipt_trash', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.receipt_trash t),
    'receipt_drafts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.receipt_drafts t),
    'receipt_categories', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.receipt_categories t),
    'user_settings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.user_settings t),
    'user_extras', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.user_extras t)
  ));
  delete from yedek.anlik where id not in (select id from yedek.anlik order by id desc limit 12);
  return adet;
end $$;
revoke all on function yedek.al() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'haftalik-yedek') then
    perform cron.unschedule('haftalik-yedek');
  end if;
end $$;
-- Pazar 01:17 UTC (Türkiye 04:17)
select cron.schedule('haftalik-yedek', '17 1 * * 0', 'select yedek.al()');

-- İlk kopya hemen alınır (kurulum yeniden çalıştırılırsa bir daha alınmaz)
do $$
begin
  if not exists (select 1 from yedek.anlik) then perform yedek.al(); end if;
end $$;

-- Uygulama kurulumun yapıldığını bu fonksiyondan anlar
create or replace function public.receipt_schema_version() returns integer
  language sql stable set search_path = '' as $$ select 10 $$;
grant execute on function public.receipt_schema_version() to authenticated;

notify pgrst, 'reload schema';
