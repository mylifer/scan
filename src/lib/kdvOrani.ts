import type { ReceiptRecord } from '../types/receipt';
import { trDateToIso } from './format';

/** Fişteki KDV sütunları. 10 ve 20 sütunları, oranların değiştiği 10.07.2023'ten önceki fişlerde %8 ve %18'dir. */
export type Dilim = 1 | 10 | 20;
export const DILIMLER: readonly Dilim[] = [1, 10, 20];
const ORAN_DEGISIMI = '2023-07-10';

/** Dilimin fiş tarihindeki gerçek KDV oranı. Tarih YYYY-AA-GG ya da formdaki gibi GG.AA.YYYY olabilir. */
export function gercekOran(dilim: Dilim, tarih: string): number {
  const iso = /^\d{4}-/.test(tarih) ? tarih : trDateToIso(tarih);
  if (dilim === 1 || !iso || iso >= ORAN_DEGISIMI) return dilim;
  return dilim === 10 ? 8 : 18;
}

export type KdvTutarlari = Record<Dilim, number>;

export const kdvTutarlari = (r: Pick<ReceiptRecord, 'kdv_yuzde1' | 'kdv_yuzde10' | 'kdv_yuzde20'>): KdvTutarlari => ({
  1: r.kdv_yuzde1,
  10: r.kdv_yuzde10,
  20: r.kdv_yuzde20,
});

/** KDV dahil tutarın içindeki KDV (yuvarlanmamış) */
export const icindekiKdv = (brut: number, oran: number) => (brut * oran) / (100 + oran);

/** Bu KDV'nin çıktığı alışverişin KDV dahil tutarı (yuvarlanmamış) */
export const kdvninBrutu = (kdv: number, oran: number) => (kdv * (100 + oran)) / oran;
