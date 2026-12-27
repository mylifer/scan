-- 013: iade fişleri (eksi tutar) ve fişin kişisel kısmı.
-- Yalnızca kural değiştirir ve sütun ekler; mevcut fişlere dokunmaz, tekrar çalıştırılabilir.

-- İade fişinin toplamı ve KDV'leri eksi yazılır: bütün toplamlardan kendiliğinden düşer.
-- Bir fişte artı ve eksi tutar karışamaz.
alter table public.receipts drop constraint if exists receipts_toplam_tutar_check;
alter table public.receipts drop constraint if exists receipts_kdv_yuzde1_check;
alter table public.receipts drop constraint if exists receipts_kdv_yuzde10_check;
alter table public.receipts drop constraint if exists receipts_kdv_yuzde20_check;
alter table public.receipts drop constraint if exists receipts_tutar_isaret_check;
alter table public.receipts add constraint receipts_tutar_isaret_check check (
  (toplam_tutar >= 0 and kdv_yuzde1 >= 0 and kdv_yuzde10 >= 0 and kdv_yuzde20 >= 0)
  or (toplam_tutar <= 0 and kdv_yuzde1 <= 0 and kdv_yuzde10 <= 0 and kdv_yuzde20 <= 0)
);

-- Fişin kişisel kısmı: KDV dilimine göre KDV dahil tutarlar {"t0","t1","t10","t20","kalemler"}; yoksa null
alter table public.receipts add column if not exists kisisel jsonb;
alter table public.receipts drop constraint if exists receipts_kisisel_check;
alter table public.receipts add constraint receipts_kisisel_check check (kisisel is null or jsonb_typeof(kisisel) = 'object');

-- Uygulama kurulumun yapıldığını bu fonksiyondan anlar
create or replace function public.receipt_schema_version() returns integer
  language sql stable set search_path = '' as $$ select 13 $$;
grant execute on function public.receipt_schema_version() to authenticated;

notify pgrst, 'reload schema';
