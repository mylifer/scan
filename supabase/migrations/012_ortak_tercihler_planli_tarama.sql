-- =====================================================================
-- Ortak tercihler ve sunucuda planlı tarama
-- 1) user_extras: olağan dışı faturaların hariç listesi (telefon ve web aynı KDV'yi göstersin).
-- 2) efatura_kategorileri: gelen e-Faturaların kategorisi, satıcıya göre (Giderler). Faturaların kendisi saklanmaz.
-- 3) bildirim_cihazlari: planlı tarama bitince bildirim gönderilecek telefonlar.
-- 4) receipt_drafts: planlanan taslağın okuma isteği, sunucunun okuduğu metin ve deneme bilgisi; zamanı gelen
--    taslakları okuyan planli-tarama fonksiyonunu çağıran zamanlayıcı.
-- 011 kurulumundan sonra çalıştırılır. Mevcut verilere dokunmaz, tekrar çalıştırılabilir.
-- =====================================================================

-- ---------- 1) Hariç tutulan olağan dışı faturalar ----------
-- null: henüz kaydedilmedi
alter table public.user_extras add column if not exists haric_faturalar text[];
alter table public.user_extras add column if not exists olagandisi_dahil boolean not null default false;
alter table public.user_extras drop constraint if exists user_extras_haric_check;
alter table public.user_extras add constraint user_extras_haric_check
  check (haric_faturalar is null or cardinality(haric_faturalar) <= 500);

-- ---------- 2) Gelen e-Fatura kategorileri ----------
create table if not exists public.efatura_kategorileri (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Satıcının VKN/TCKN'si; yoksa sadeleştirilmiş adı (bkz. src/lib/giderler.ts → saticiAnahtari)
  satici      text not null check (char_length(satici) between 1 and 120),
  kategori    text not null check (char_length(btrim(kategori)) between 1 and 40),
  updated_at  timestamptz not null default now(),
  primary key (user_id, satici)
);
alter table public.efatura_kategorileri enable row level security;
grant select, insert, update, delete on public.efatura_kategorileri to authenticated;

drop policy if exists "efatura_kategori_select_own" on public.efatura_kategorileri;
create policy "efatura_kategori_select_own" on public.efatura_kategorileri
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "efatura_kategori_insert_own" on public.efatura_kategorileri;
create policy "efatura_kategori_insert_own" on public.efatura_kategorileri
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "efatura_kategori_update_own" on public.efatura_kategorileri;
create policy "efatura_kategori_update_own" on public.efatura_kategorileri
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "efatura_kategori_delete_own" on public.efatura_kategorileri;
create policy "efatura_kategori_delete_own" on public.efatura_kategorileri
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- 3) Bildirim gönderilecek telefonlar ----------
create table if not exists public.bildirim_cihazlari (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token       text not null check (char_length(token) between 10 and 200),
  updated_at  timestamptz not null default now(),
  primary key (user_id, token)
);
alter table public.bildirim_cihazlari enable row level security;
grant select, insert, update, delete on public.bildirim_cihazlari to authenticated;

drop policy if exists "bildirim_cihaz_select_own" on public.bildirim_cihazlari;
create policy "bildirim_cihaz_select_own" on public.bildirim_cihazlari
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "bildirim_cihaz_insert_own" on public.bildirim_cihazlari;
create policy "bildirim_cihaz_insert_own" on public.bildirim_cihazlari
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "bildirim_cihaz_update_own" on public.bildirim_cihazlari;
create policy "bildirim_cihaz_update_own" on public.bildirim_cihazlari
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "bildirim_cihaz_delete_own" on public.bildirim_cihazlari;
create policy "bildirim_cihaz_delete_own" on public.bildirim_cihazlari
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- 4) Sunucuda planlı tarama ----------
-- istek: uygulamanın planlarken yazdığı okuma isteği (system, user, schema); boşsa taslak eskisi gibi uygulama açılınca okunur
alter table public.receipt_drafts add column if not exists istek jsonb;
-- ham: sunucunun okuduğu metin; uygulama ilk açılışta çözümleyip result alanına yazar
alter table public.receipt_drafts add column if not exists ham text;
alter table public.receipt_drafts add column if not exists deneme smallint not null default 0;
alter table public.receipt_drafts add column if not exists islem_at timestamptz;

create index if not exists receipt_drafts_planli_idx on public.receipt_drafts (scheduled_for)
  where status in ('scheduled', 'processing');

do $$
begin
  if exists (select 1 from cron.job where jobname = 'planli-tarama') then
    perform cron.unschedule('planli-tarama');
  end if;
end $$;

-- 5 dakikada bir bakılır (bir çağrı en çok ~130 sn sürer); zamanı gelmiş (ya da yarıda kalmış) taslak yoksa fonksiyon hiç çağrılmaz.
-- Kimlik doğrulaması 009 kurulumundaki gizli anahtarla (kalem_cron_dogrula)
select cron.schedule(
  'planli-tarama',
  '*/5 * * * *',
  $cron$
  select net.http_post(
    url := 'https://fzhagwcysltvpcgdfrnl.supabase.co/functions/v1/planli-tarama',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-kalem-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'kalem_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  )
  where exists (
    select 1 from public.receipt_drafts
    where istek is not null and scheduled_for <= now()
      and (status = 'scheduled' or (status = 'processing' and islem_at < now() - interval '10 minutes'))
  )
  $cron$
);

-- Haftalık anlık kopyaya yeni tablo da eklenir (gerisi 011 ile aynı)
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
    'user_extras', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.user_extras t),
    'efatura_isaretleri', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.efatura_isaretleri t),
    'efatura_kategorileri', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.efatura_kategorileri t)
  ));
  delete from yedek.anlik where id not in (select id from yedek.anlik order by id desc limit 12);
  return adet;
end $$;
revoke all on function yedek.al() from public, anon, authenticated;

-- Uygulama kurulumun yapıldığını bu fonksiyondan anlar
create or replace function public.receipt_schema_version() returns integer
  language sql stable set search_path = '' as $$ select 12 $$;
grant execute on function public.receipt_schema_version() to authenticated;

notify pgrst, 'reload schema';
