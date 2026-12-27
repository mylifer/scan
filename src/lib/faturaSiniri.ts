import { formatTL } from './format';

/**
 * Fatura düzenleme sınırı (KDV dahil, TL): bu tutarın üzerindeki alışverişte fiş yerine fatura beklenir.
 * Yalnızca bilinen yıllar yazılır; tutarı açıklanmamış yıl için uyarı verilmez (tahmin edilmez).
 * Yeni yılın tutarı Resmî Gazete'de yayımlanınca buraya eklenir.
 */
export const FATURA_SINIRI: Readonly<Record<number, number>> = { 2025: 9_900, 2026: 12_000 };

/** e-Fatura / e-Arşiv numarası: 3 harf ya da rakam + yıl + 9 rakam (ABC2026000000123) */
const FATURA_NO = /^[A-Z0-9]{3}20\d{11}$/;

/** Sınırın üzerindeki fiş için uyarı (kaydı engellemez); belge zaten faturaysa ya da yıl bilinmiyorsa null */
export function faturaSiniriUyarisi({ tarih, toplam, belgeNo }: { tarih: string; toplam: number; belgeNo?: string | null }): string | null {
  const yil = Number(tarih.slice(0, 4));
  const sinir = FATURA_SINIRI[yil];
  if (!sinir || toplam <= sinir) return null;
  if (FATURA_NO.test((belgeNo ?? '').replace(/\s/g, '').toUpperCase())) return null;
  return `Tutar ${yil} için bilinen fatura sınırının (${formatTL(sinir)}) üzerinde. Bu fiş gider yazılamayabilir; satıcıdan fatura isteyip isteyemeyeceğinizi muhasebecinize sorun.`;
}
