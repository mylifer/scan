import type { FisKalemi } from '../types/receipt';
import { amountToInput, formatTL, parseAmount, trDateToIso } from './format';
import { dilimTavani, gecerliSecim, kalemlerdenKisisel, type KisiselDilim, KISISEL_DILIMLER, kisiselAnahtar, kisiselTutarlar } from './kisisel';
import { bosKisisel, fromFormValues, type KisiselForm, type ReceiptFormValues } from './receiptForm';

/** Fiş formundaki "bir kısmı kişisel" bölümünün ortak mantığı (mobil ve web) */

/** Gösterilecek alanlar: fişte KDV'si olan dilimler, KDV'siz ürün olabilecek fişte KDV'siz alanı, zaten yazılmış olanlar */
export function kisiselAlanlari(v: ReceiptFormValues): KisiselDilim[] {
  const toplam = parseAmount(v.toplamTutar);
  const kdv = { 1: parseAmount(v.kdvYuzde1), 10: parseAmount(v.kdvYuzde10), 20: parseAmount(v.kdvYuzde20) };
  const tarih = trDateToIso(v.tarih) ?? '';
  const kdvVar = !!(kdv[1] || kdv[10] || kdv[20]);
  return KISISEL_DILIMLER.filter((d) => {
    if (v.kisisel?.[kisiselAnahtar(d)]) return true;
    if (d) return kdv[d] > 0;
    return !kdvVar || dilimTavani(0, toplam, kdv, tarih) >= 5;
  });
}

/** Tutar elle değişince ürün seçimi düşer: seçim artık tutarı açıklamaz */
export function kisiselYaz(v: ReceiptFormValues, d: KisiselDilim, metin: string): KisiselForm {
  const { kalemler: _, ...tutarlar } = v.kisisel ?? bosKisisel();
  return { ...tutarlar, [kisiselAnahtar(d)]: metin };
}

const metin = (n: number) => (n ? amountToInput(n) : '');

/** Formdaki kişisel ürünler (tutarlarla hâlâ uyuşuyorsa) */
export function seciliKalemler(v: ReceiptFormValues, kalemler: readonly FisKalemi[]): number[] {
  return v.kisisel?.kalemler ? gecerliSecim(fromFormValues(v).kisisel, kalemler, trDateToIso(v.tarih) ?? '') : [];
}

/** Ürün seçimini tutarlara çevirir; KDV oranı okunamayan ürünler tutara eklenemez */
export function kalemSec(v: ReceiptFormValues, kalemler: readonly FisKalemi[], secili: readonly number[]): KisiselForm {
  const { tutarlar } = kalemlerdenKisisel(kalemler, secili, trDateToIso(v.tarih) ?? '');
  return {
    t0: metin(tutarlar.t0),
    t1: metin(tutarlar.t1),
    t10: metin(tutarlar.t10),
    t20: metin(tutarlar.t20),
    ...(tutarlar.kalemler ? { kalemler: tutarlar.kalemler } : {}),
  };
}

/** KDV oranı bilinmeyen ürün seçilemez (hangi dilimden düşüleceği belli değil) */
export const secilebilir = (k: FisKalemi) => k.kdvOrani === 1 || k.kdvOrani === 8 || k.kdvOrani === 10 || k.kdvOrani === 18 || k.kdvOrani === 20;

export const faaliyetDisiSecim = (kalemler: readonly FisKalemi[]) => kalemler.flatMap((k, i) => (k.faaliyetDisi && secilebilir(k) ? [i] : []));

/** Bölümün altındaki sonuç: ne kadar tutarın ne kadar KDV'si düşülmeyecek */
export function kisiselOzeti(v: ReceiptFormValues): string {
  const d = fromFormValues(v);
  const k = kisiselTutarlar({ tarih: trDateToIso(d.tarih) ?? '', toplam_tutar: d.toplamTutar, kdv_yuzde1: d.kdvYuzde1, kdv_yuzde10: d.kdvYuzde10, kdv_yuzde20: d.kdvYuzde20, kisisel: d.kisisel });
  if (!k.tutar) return "Kişisel ürünlerin tutarını KDV dahil yazın. Bu kısmın KDV'si düşülmez, tutarı tahmini kâra gider yazılmaz; toplam harcamalarda kalır.";
  return `Kişisel kısım ${formatTL(k.tutar)}; bunun ${formatTL(k.kdv)} KDV'si düşülmeyecek. Tutar toplam harcamalarda kalır, tahmini kâra gider yazılmaz.`;
}

export const KISISEL_INDIRIM_NOTU = 'Üründe ayrıca indirim yapıldıysa indirim satırını da seçin ya da tutarı elle düzeltin.';
