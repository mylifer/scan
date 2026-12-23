-- =====================================================================
-- Faaliyet kontrolü: alınan şey kullanıcının vergi levhasındaki faaliyetiyle ilişkilendirilebiliyor mu?
-- 1) user_extras.faaliyet: kullanıcının kendi yazdığı faaliyet (boşsa kontrol yapılmaz).
-- 2) receipt_items.faaliyet_disi: fişteki tek tek ürünlerin işareti (null: kontrol edilmedi).
-- 3) efatura_isaretleri: gelen e-Faturaların işareti. Faturaların kendisi saklanmaz, yalnızca ETTN ve karar.
-- İşaretler yalnızca bilgidir; hiçbir tutarı ve KDV hesabını değiştirmez.
-- 010 kurulumundan sonra çalıştırılır. Mevcut verilere dokunmaz, tekrar çalıştırılabilir.
-- =====================================================================

alter table public.user_extras add column if not exists faaliyet text;
alter table public.user_extras drop constraint if exists user_extras_faaliyet_check;
alter table public.user_extras add constraint user_extras_faaliyet_check
  check (faaliyet is null or char_length(faaliyet) between 1 and 200);

alter table public.receipt_items add column if not exists faaliyet_disi boolean;

create table if not exists public.efatura_isaretleri (
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ettn           text not null check (char_length(ettn) between 1 and 64 and ettn = lower(ettn)),
  faaliyet_disi  boolean not null,
  -- Faaliyet dışı satırların faturadaki sırası (0'dan)
  kalemler       smallint[] not null default '{}',
  -- otomatik: yapay zekâ; elle: kullanıcının kararı (otomatik kontrol bir daha değiştirmez)
  kaynak         text not null default 'otomatik' check (kaynak in ('otomatik', 'elle')),
  updated_at     timestamptz not null default now(),
  primary key (user_id, ettn)
);

alter table public.efatura_isaretleri enable row level security;
grant select, insert, update, delete on public.efatura_isaretleri to authenticated;

drop policy if exists "efatura_isaret_select_own" on public.efatura_isaretleri;
create policy "efatura_isaret_select_own" on public.efatura_isaretleri
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "efatura_isaret_insert_own" on public.efatura_isaretleri;
create policy "efatura_isaret_insert_own" on public.efatura_isaretleri
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "efatura_isaret_update_own" on public.efatura_isaretleri;
create policy "efatura_isaret_update_own" on public.efatura_isaretleri
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "efatura_isaret_delete_own" on public.efatura_isaretleri;
create policy "efatura_isaret_delete_own" on public.efatura_isaretleri
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Haftalık anlık kopyaya yeni tablo da eklenir (gerisi 010 ile aynı)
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
    'efatura_isaretleri', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.efatura_isaretleri t)
  ));
  delete from yedek.anlik where id not in (select id from yedek.anlik order by id desc limit 12);
  return adet;
end $$;
revoke all on function yedek.al() from public, anon, authenticated;

-- Uygulama kurulumun yapıldığını bu fonksiyondan anlar
create or replace function public.receipt_schema_version() returns integer
  language sql stable set search_path = '' as $$ select 11 $$;
grant execute on function public.receipt_schema_version() to authenticated;

notify pgrst, 'reload schema';
