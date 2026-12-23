import type { ReceiptRecord } from '../types/receipt';
import { formatTL, round2 } from './format';
import { normalizeForSearch } from './search';

/**
 * Fiş işaretleri: ayrı bir veritabanı alanı yerine kullanıcı etiketlerinden ikisi özel anlam taşır.
 * Böylece yedek, çöp kutusu, arama ve Excel'de kendiliğinden yer alırlar, veritabanı kurulumu da istemezler.
 *
 * - FAALIYET_DISI: yalnızca not. Fiş, faaliyetle ilgisiz görünüyor; KDV'si hesaba dahil kalır.
 * - KDV_DISI: karar. Fiş harcamalarda durur ama KDV hesabına katılmaz (bkz. kdvAyHesapla).
 */
export const FAALIYET_DISI = 'faaliyet dışı';
export const KDV_DISI = 'KDV dışı';
export type FisIsareti = typeof FAALIYET_DISI | typeof KDV_DISI;

/** Ekranlarda görünen adlar */
export const ISARET_ETIKETLERI: Record<FisIsareti, string> = {
  [FAALIYET_DISI]: 'Faaliyet dışı',
  [KDV_DISI]: "KDV'ye dahil değil",
};

type Etiketli = Partial<Pick<ReceiptRecord, 'etiketler'>>;

const ayni = (a: string, b: string) => normalizeForSearch(a) === normalizeForSearch(b);

export const isaretli = (r: Etiketli, isaret: FisIsareti) => !!r.etiketler?.some((t) => ayni(t, isaret));

/** İşareti ekler ya da kaldırır; diğer etiketler korunur. İşaret başa yazılır (etiket sayısı sınırında düşmesin). */
export function isaretle(etiketler: readonly string[], isaret: FisIsareti, acik: boolean): string[] {
  const kalan = etiketler.filter((t) => !ayni(t, isaret));
  return acik ? [isaret, ...kalan] : kalan;
}

/** Toplu işaretlemede değişecek fişler, yeni etiket listesi aynı olanlar birlikte (az istekle yazmak için) */
export function isaretGruplari(rows: readonly { id: string; etiketler: string[] }[], isaret: FisIsareti, acik: boolean): { etiketler: string[]; ids: string[] }[] {
  const gruplar = new Map<string, { etiketler: string[]; ids: string[] }>();
  for (const r of rows) {
    if (isaretli(r, isaret) === acik) continue;
    const etiketler = isaretle(r.etiketler, isaret, acik);
    const k = JSON.stringify(etiketler);
    const g = gruplar.get(k);
    if (g) g.ids.push(r.id);
    else gruplar.set(k, { etiketler, ids: [r.id] });
  }
  return [...gruplar.values()];
}

/** "KDV'ye dahil değil" işaretli fişlerin KDV toplamı: özetlerdeki "KDV alacağı" bu kadar azdır */
export const kdvDisiToplam = (rows: readonly (Etiketli & Pick<ReceiptRecord, 'toplam_kdv'>)[]) =>
  round2(rows.reduce((a, r) => a + (isaretli(r, KDV_DISI) ? r.toplam_kdv : 0), 0));

export type IsaretFiltresi = 'all' | FisIsareti;

export const isaretFiltresineUyar = (r: Etiketli, filtre: IsaretFiltresi) => filtre === 'all' || isaretli(r, filtre);

/** KDV sayfasındaki açıklamalar (mobil + web); yoksa boş metin */
export function isaretNotlari(fis: { kdvDisi?: { kdv: number; adet: number }; faaliyetDisi?: { kdv: number; adet: number } }): string[] {
  return [
    fis.kdvDisi ? `"${ISARET_ETIKETLERI[KDV_DISI]}" işaretli ${fis.kdvDisi.adet} fişin KDV'si (${formatTL(fis.kdvDisi.kdv)}) sayılmadı.` : '',
    fis.faaliyetDisi
      ? `"${ISARET_ETIKETLERI[FAALIYET_DISI]}" işaretli ${fis.faaliyetDisi.adet} fişin KDV'si (${formatTL(fis.faaliyetDisi.kdv)}) hesaba dahil. Muhasebeciniz kabul etmiyorsa bu fişleri "${ISARET_ETIKETLERI[KDV_DISI]}" olarak işaretleyin.`
      : '',
  ].filter(Boolean);
}
