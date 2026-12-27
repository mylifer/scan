import type { SupabaseClient } from '@supabase/supabase-js';

import { ogrenilenKategoriler, type SaticiKategorileri } from '../../lib/giderler';
import type { Kategori } from '../../types/receipt';

/** Gelen e-Faturaların satıcıya göre kategorileri (efatura_kategorileri, 012 kurulumu); mobil ve web ortak kullanır */
type Istemci = { from(t: string): unknown };
/** Web kendi supabase-js kopyasını kullanır; tipler burada birleştirilir */
const tablo = (c: Istemci, t: string) => (c as Pick<SupabaseClient, 'from'>).from(t);
const TABLE = 'efatura_kategorileri';

export interface GiderKategorileri {
  /** Kullanıcının seçtiği kategoriler; kurulum yapılmadıysa null (seçim yapılamaz) */
  secilen: SaticiKategorileri | null;
  ogrenilen: SaticiKategorileri;
}

const tabloYok = (code?: string) => code === '42P01' || code === 'PGRST205';

/** Hiçbir zaman hata fırlatmaz: okunamazsa faturalar "diğer" görünür */
export async function giderKategorileriOku(client: Istemci): Promise<GiderKategorileri> {
  const [secim, gecmis] = await Promise.all([
    tablo(client, TABLE).select('satici,kategori'),
    tablo(client, 'receipts').select('firma_adi,vkn,kategori').order('tarih', { ascending: false }).limit(1000),
  ]);
  return {
    secilen: secim.error ? null : new Map((secim.data ?? []).map((r) => [String(r.satici), String(r.kategori) as Kategori])),
    ogrenilen: ogrenilenKategoriler(gecmis.error ? [] : ((gecmis.data ?? []) as { firma_adi: string; vkn: string | null; kategori: Kategori }[])),
  };
}

/** Satıcının bütün faturalarına uygulanır */
export async function giderKategorisiYaz(client: Istemci, userId: string, satici: string, kategori: Kategori): Promise<void> {
  const { error } = await tablo(client, TABLE).upsert({ user_id: userId, satici, kategori, updated_at: new Date().toISOString() }, { onConflict: 'user_id,satici' });
  if (!error) return;
  if (tabloYok(error.code)) throw new Error('Fatura kategorileri için veritabanı kurulumu (012) gerekli.');
  throw new Error(error.message);
}
