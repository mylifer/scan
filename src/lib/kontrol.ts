import type { ReceiptData, ReceiptRecord } from '../types/receipt';
import { isaretle, isaretli, type KontrolIsareti, MUKERRER_DEGIL, VKN_ONAYLI } from './fisIsareti';
import { formatTL, isoToTrDate } from './format';
import { findDuplicateGroups, invalidTaxIdRows, MAX_TAGS } from './receiptExtras';

/**
 * Kayıtlı fişlerdeki veri kontrolleri (mobil ve web ortak). Kullanıcı bir uyarıya "Sorun Değil" diyebilir: karar fişin
 * etiketlerinde saklanır, hiçbir tutarı değiştirmez ve etiket silinince uyarı geri gelir.
 */
export type KontrolTuru = 'mukerrer' | 'vkn';

export interface KontrolMaddesi {
  anahtar: string;
  tur: KontrolTuru;
  /** "MİGROS · 01.12.2026 · ₺100,00 · 2 kayıt" */
  baslik: string;
  fisler: ReceiptRecord[];
}

const ISARET: Record<KontrolTuru, KontrolIsareti> = { mukerrer: MUKERRER_DEGIL, vkn: VKN_ONAYLI };

/**
 * Aynı fişin iki kaydı olabilecek gruplar. Grup ancak bütün fişleri "mükerrer değil" ise gizlenir: sonradan üçüncü bir
 * kayıt eklenirse uyarı geri gelir (KDV iki kez düşülmesin).
 */
export const mukerrerGruplari = (rows: readonly ReceiptRecord[]) => findDuplicateGroups(rows).filter((g) => !g.every((r) => isaretli(r, MUKERRER_DEGIL)));

/** VKN/TCKN'si geçersiz olup "sorun değil" denmemiş fişler */
export const hataliVknler = (rows: readonly ReceiptRecord[]) => invalidTaxIdRows(rows).filter((r) => !isaretli(r, VKN_ONAYLI));

export function kontrolMaddeleri(rows: readonly ReceiptRecord[]): KontrolMaddesi[] {
  const madde = (tur: KontrolTuru, fisler: ReceiptRecord[], ek: string): KontrolMaddesi => {
    const r = fisler[0]!;
    return { anahtar: `${tur}:${r.id}`, tur, baslik: `${r.firma_adi} · ${isoToTrDate(r.tarih)} · ${formatTL(r.toplam_tutar)} · ${ek}`, fisler };
  };
  return [...mukerrerGruplari(rows).map((g) => madde('mukerrer', g, `${g.length} kayıt`)), ...hataliVknler(rows).map((r) => madde('vkn', [r], `VKN ${r.vkn}`))];
}

/** "Sorun Değil" sorusundaki açıklama */
export const sorunDegilAciklamasi = (maddeler: readonly KontrolMaddesi[]): string =>
  [
    maddeler.some((m) => m.tur === 'mukerrer') ? "Yalnızca gerçekten farklı fişlerse işaretleyin: aynı fişin iki kaydıysa KDV'si iki kez düşülür." : '',
    maddeler.some((m) => m.tur === 'vkn') ? 'Vergi numarası olduğu gibi kalır.' : '',
    'Bu uyarı bir daha gösterilmez; tutarlar değişmez.',
  ]
    .filter(Boolean)
    .join(' ');

/** Kararı kaydeder (`acik` false: geri alır). `yaz`: mobil ya da web isaretleReceipts */
export async function sorunDegilYaz(
  maddeler: readonly KontrolMaddesi[],
  yaz: (ids: string[], isaret: KontrolIsareti, acik: boolean) => Promise<number>,
  acik = true,
): Promise<void> {
  for (const tur of ['mukerrer', 'vkn'] as const) {
    const ids = maddeler.filter((m) => m.tur === tur).flatMap((m) => m.fisler.map((r) => r.id));
    if (ids.length) await yaz(ids, ISARET[tur], acik);
  }
}

/**
 * Kaydederken "Farklı Fiş, Kaydet" dendi: aynı şey sonra uyarı olarak yeniden sorulmasın diye iki fiş de "mükerrer değil"
 * sayılır (`data`, kaydedilmek üzere olan fiştir; etiketi eklenir). Yalnızca tek kayıtla kesin eşleşmede: kullanıcı
 * fotoğrafını gördüğü fişi karşılaştırdı, ötekileri değil. Yazılamazsa kayıt sürer, uyarı kalır.
 */
export async function farkliFisYaz(
  data: ReceiptData,
  benzerler: readonly (ReceiptRecord & { mukerrer: 'kesin' | 'olasi' })[],
  yaz: (ids: string[], isaret: KontrolIsareti, acik: boolean) => Promise<number>,
): Promise<void> {
  const kesin = benzerler.filter((r) => r.mukerrer === 'kesin');
  const etiketler = isaretle(data.etiketler ?? [], MUKERRER_DEGIL, true);
  if (kesin.length !== 1 || etiketler.length > MAX_TAGS) return;
  try {
    await yaz([kesin[0]!.id], MUKERRER_DEGIL, true);
    data.etiketler = etiketler;
  } catch {
    // işaret yazılamadı: fiş yine kaydedilir, uyarı görünmeye devam eder
  }
}
