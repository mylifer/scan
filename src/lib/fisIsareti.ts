import type { FaaliyetDurumu } from '../../supabase/functions/_shared/faaliyet';
import type { ReceiptRecord } from '../types/receipt';
import { formatTL } from './format';
import { normalizeForSearch } from './search';

/**
 * Fiş işaretleri: ayrı bir veritabanı alanı yerine kullanıcı etiketlerinden ikisi özel anlam taşır.
 * Böylece yedek, çöp kutusu, arama ve Excel'de kendiliğinden yer alırlar, veritabanı kurulumu da istemezler.
 *
 * - FAALIYET_DISI: yalnızca not. Fiş, faaliyetle ilgisiz görünüyor; KDV'si hesaba dahil kalır.
 * - KDV_DISI: karar. Fiş harcamalarda durur ama KDV hesabına katılmaz (bkz. kdvAyHesapla).
 *
 * Faaliyet kayıtlıysa (Ayarlar → Faaliyetim) FAALIYET_DISI fiş okunurken kendiliğinden konur; fişin yalnızca bazı
 * kalemleri ilgisizse FAALIYET_KISMEN konur. Kaydedilmiş fişe otomatik işaret eklenmez: kaldırılan işaret geri gelmez.
 */
export const FAALIYET_DISI = 'faaliyet dışı';
/** Yalnızca okuma sırasında konur, elle konmaz; "Faaliyet dışı" açılınca ya da kaldırılınca silinir */
export const FAALIYET_KISMEN = 'kısmen faaliyet dışı';
export const KISMEN_ETIKETI = 'Kısmen faaliyet dışı';
export const KDV_DISI = 'KDV dışı';
export type FisIsareti = typeof FAALIYET_DISI | typeof KDV_DISI;
/** Veri kontrolü uyarısına "Sorun Değil" denmiş (bkz. kontrol.ts); hiçbir hesabı değiştirmez */
export const MUKERRER_DEGIL = 'mükerrer değil';
export const VKN_ONAYLI = 'VKN kontrol edildi';
export type KontrolIsareti = typeof MUKERRER_DEGIL | typeof VKN_ONAYLI;
type Isaret = FisIsareti | KontrolIsareti;

/** Ekranlarda görünen adlar */
export const ISARET_ETIKETLERI: Record<FisIsareti, string> = {
  [FAALIYET_DISI]: 'Faaliyet dışı',
  [KDV_DISI]: "KDV'ye dahil değil",
};

type Etiketli = Partial<Pick<ReceiptRecord, 'etiketler'>>;

const ayni = (a: string, b: string) => normalizeForSearch(a) === normalizeForSearch(b);

const etiketli = (r: Etiketli, etiket: string) => !!r.etiketler?.some((t) => ayni(t, etiket));

export const isaretli = (r: Etiketli, isaret: Isaret) => etiketli(r, isaret);

/** Fişin yalnızca bazı kalemleri faaliyet dışı */
export const kismenFaaliyetDisi = (r: Etiketli) => !isaretli(r, FAALIYET_DISI) && etiketli(r, FAALIYET_KISMEN);

/** İşaretli ya da (faaliyet dışı için) kısmen işaretli: süzgeçte görünür ve "Kaldır" ile temizlenebilir */
export const isaretiVar = (r: Etiketli, isaret: Isaret) => isaretli(r, isaret) || (isaret === FAALIYET_DISI && kismenFaaliyetDisi(r));

/** Kişisel kısmı ayrılmış fişin rozeti */
export const KISISEL_ETIKETI = 'Bir kısmı kişisel';

/** Fişin işaret adları (listelerde satırın başında yazılır) */
export const isaretAdlari = (r: Etiketli & Partial<Pick<ReceiptRecord, 'toplam_tutar' | 'kisisel'>>): string[] => [
  ...((r.toplam_tutar ?? 0) < 0 ? ['İade'] : []),
  ...(r.kisisel ? [KISISEL_ETIKETI] : []),
  ...(isaretli(r, KDV_DISI) ? [ISARET_ETIKETLERI[KDV_DISI]] : []),
  ...(isaretli(r, FAALIYET_DISI) ? [ISARET_ETIKETLERI[FAALIYET_DISI]] : kismenFaaliyetDisi(r) ? [KISMEN_ETIKETI] : []),
];

/** Uygulamanın kendi koyduğu işaret mi (kullanıcının etiketi değil) */
export const ozelEtiket = (etiket: string) => [KDV_DISI, FAALIYET_DISI, FAALIYET_KISMEN, MUKERRER_DEGIL, VKN_ONAYLI].some((i) => ayni(etiket, i));

/** İşaretler dışındaki etiketler */
export const digerEtiketler = (r: Etiketli): string[] => (r.etiketler ?? []).filter((t) => !ozelEtiket(t));

/** Okuma sırasındaki faaliyet kontrolünün sonucuna karşılık gelen etiket */
export const durumEtiketi = (durum: FaaliyetDurumu) => (durum === 'tam' ? FAALIYET_DISI : durum === 'kismi' ? FAALIYET_KISMEN : null);

/** İşareti ekler ya da kaldırır; diğer etiketler korunur. İşaret başa yazılır (etiket sayısı sınırında düşmesin). */
export function isaretle(etiketler: readonly string[], isaret: Isaret, acik: boolean): string[] {
  const kalan = etiketler.filter((t) => !ayni(t, isaret) && !(isaret === FAALIYET_DISI && ayni(t, FAALIYET_KISMEN)));
  return acik ? [isaret, ...kalan] : kalan;
}

/** Toplu işaretlemede değişecek fişler, yeni etiket listesi aynı olanlar birlikte (az istekle yazmak için) */
export function isaretGruplari(rows: readonly { id: string; etiketler: string[] }[], isaret: Isaret, acik: boolean): { etiketler: string[]; ids: string[] }[] {
  const gruplar = new Map<string, { etiketler: string[]; ids: string[] }>();
  for (const r of rows) {
    if (acik ? isaretli(r, isaret) : !isaretiVar(r, isaret)) continue;
    const etiketler = isaretle(r.etiketler, isaret, acik);
    const k = JSON.stringify(etiketler);
    const g = gruplar.get(k);
    if (g) g.ids.push(r.id);
    else gruplar.set(k, { etiketler, ids: [r.id] });
  }
  return [...gruplar.values()];
}

export type IsaretFiltresi = 'all' | FisIsareti;

export const isaretFiltresineUyar = (r: Etiketli, filtre: IsaretFiltresi) => filtre === 'all' || isaretiVar(r, filtre);

/** KDV sayfasındaki açıklamalar (mobil + web); yoksa boş metin */
export function isaretNotlari(fis: { kdvDisi?: { kdv: number; adet: number }; faaliyetDisi?: { kdv: number; adet: number }; faaliyetKismen?: number; kisisel?: { kdv: number; adet: number } }): string[] {
  return [
    fis.kdvDisi ? `"${ISARET_ETIKETLERI[KDV_DISI]}" işaretli ${fis.kdvDisi.adet} fişin KDV'si (${formatTL(fis.kdvDisi.kdv)}) sayılmadı.` : '',
    fis.kisisel ? `${fis.kisisel.adet} fişin kişisel kısmının KDV'si (${formatTL(fis.kisisel.kdv)}) sayılmadı.` : '',
    fis.faaliyetDisi
      ? `"${ISARET_ETIKETLERI[FAALIYET_DISI]}" işaretli ${fis.faaliyetDisi.adet} fişin KDV'si (${formatTL(fis.faaliyetDisi.kdv)}) hesaba dahil. Muhasebeciniz kabul etmiyorsa bu fişleri "${ISARET_ETIKETLERI[KDV_DISI]}" olarak işaretleyin.`
      : '',
    fis.faaliyetKismen ? `${fis.faaliyetKismen} fişte yalnızca bazı ürünler faaliyet dışı görünüyor; bu fişlerin KDV'si hesaba dahil. İsterseniz fişi açıp o ürünleri "Kişisel kısım" olarak ayırın.` : '',
  ].filter(Boolean);
}
