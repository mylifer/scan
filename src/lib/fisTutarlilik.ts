import type { ReceiptRecord } from '../types/receipt';
import { formatTL, round2 } from './format';
import { type Dilim, DILIMLER, gercekOran, kdvninBrutu, type KdvTutarlari, kdvTutarlari } from './kdvOrani';

/**
 * Fişin KDV'leri toplamıyla tutuyor mu? Her dilimin KDV'sinden o dilimdeki alışverişin tutarı bulunur (20 TL %20 KDV →
 * 120 TL'lik ürün); bunların toplamı fişin toplamına eşit olmalıdır. Fazlaysa bir rakam kesinlikle yanlıştır. Eksikse
 * ya bir KDV satırı okunmamıştır ya da fişte KDV'siz ürün vardır.
 */
export interface Tutarsizlik {
  yon: 'fazla' | 'eksik';
  /** KDV'lerin karşılık geldiği alışveriş tutarı */
  beklenen: number;
  /** Aynı KDV rakamları başka dilimlere yazılınca toplam tutuyorsa doğru yerleşim */
  oneri?: KdvTutarlari;
}

/**
 * Yuvarlama payı: KDV kuruşa yuvarlandığı için bulunan alışveriş tutarı biraz oynar (%1'de 1 kuruş = 1,01 TL). Dilim
 * başına, satır satır yuvarlayan kasaları da karşılayacak kadar KDV farkı kabul edilir. Gerçek fişlerle sınandı.
 */
export const KDV_PAYI: KdvTutarlari = { 1: 0.1, 10: 0.05, 20: 0.05 };

function fark(toplam: number, kdv: KdvTutarlari, tarih: string): { beklenen: number; pay: number } {
  let beklenen = 0;
  let pay = 0.05;
  for (const d of DILIMLER) {
    if (!kdv[d]) continue;
    const oran = gercekOran(d, tarih);
    beklenen += kdvninBrutu(kdv[d], oran);
    pay += kdvninBrutu(KDV_PAYI[d], oran);
  }
  return { beklenen, pay };
}

const SIRALAMALAR: readonly (readonly [Dilim, Dilim, Dilim])[] = [
  [1, 20, 10],
  [10, 1, 20],
  [20, 10, 1],
  [10, 20, 1],
  [20, 1, 10],
];

/** Tutarlıysa null. KDV hiç yazılmamışsa da null döner (ayrı uyarısı vardır). İade fişinde tutarların büyüklüğüne bakılır. */
export function kdvTutarsizligi(tarih: string, toplam: number, kdv: KdvTutarlari): Tutarsizlik | null {
  const t = Math.abs(toplam);
  const k: KdvTutarlari = { 1: Math.abs(kdv[1]), 10: Math.abs(kdv[10]), 20: Math.abs(kdv[20]) };
  if (!t || !(k[1] + k[10] + k[20])) return null;
  const { beklenen, pay } = fark(t, k, tarih);
  if (Math.abs(beklenen - t) <= pay) return null;
  const oneri = SIRALAMALAR.map(([a, b, c]): KdvTutarlari => ({ 1: k[a], 10: k[b], 20: k[c] })).find((x) => {
    const f = fark(t, x, tarih);
    return Math.abs(f.beklenen - t) <= f.pay;
  });
  return { yon: beklenen > t ? 'fazla' : 'eksik', beklenen: round2(beklenen), ...(oneri ? { oneri } : {}) };
}

export const fisTutarsizligi = (r: Pick<ReceiptRecord, 'tarih' | 'toplam_tutar' | 'kdv_yuzde1' | 'kdv_yuzde10' | 'kdv_yuzde20'>) =>
  kdvTutarsizligi(r.tarih, r.toplam_tutar, kdvTutarlari(r));

/** Kullanıcıya gösterilen açıklama */
export function tutarsizlikMetni(t: Tutarsizlik, toplam: number): string {
  const top = formatTL(Math.abs(toplam));
  const bas =
    t.yon === 'fazla'
      ? `KDV tutarları toplamla uyuşmuyor: bu KDV'ler ${formatTL(t.beklenen)} tutarında bir alışverişe ait, fişin toplamı ise ${top}. Rakamlardan biri yanlış.`
      : `KDV tutarları toplamla uyuşmuyor: bu KDV'ler ${formatTL(t.beklenen)} tutarında bir alışverişe ait, fişin toplamı ise ${top}. Fişte KDV'siz ürün yoksa bir rakam eksik ya da yanlış.`;
  if (!t.oneri) return bas;
  const yer = DILIMLER.filter((d) => t.oneri![d]).map((d) => `%${d} için ${formatTL(t.oneri![d])}`);
  return `${bas} KDV yanlış dilime yazılmış olabilir; ${yer.join(', ')} yazılınca toplam tutuyor.`;
}
