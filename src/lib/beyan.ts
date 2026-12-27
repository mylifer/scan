import { ayEkle } from './kdvAy';
import { daysUntil, formatTrDate, nextBusinessDay } from './taxCalendar';

/** KDV beyannamesinin son günü: dönemi izleyen ayın 28'i, tatile denk gelirse ilk iş günü */
export const kdvSonGunu = (ay: string) => nextBusinessDay(`${ayEkle(ay, 1)}-28`);

/**
 * Sıradaki beyannamenin dönemi (YYYY-MM): son günü henüz geçmemiş en eski ay. Genellikle geçen ay;
 * ayın 28'i geçtiyse bu ay, son gün izleyen aya kaydıysa iki ay öncesi.
 */
export function beyanDonemi(bugun: string): string {
  const buAy = bugun.slice(0, 7);
  for (const n of [-2, -1]) {
    const ay = ayEkle(buAy, n);
    if (kdvSonGunu(ay) >= bugun) return ay;
  }
  return buAy;
}

/** "2026-11" → bu aya göre kaç ay geride (0: bu ay, -1: geçen ay) */
export function ayFarki(ay: string, bugun: string): number {
  return (Number(ay.slice(0, 4)) - Number(bugun.slice(0, 4))) * 12 + (Number(ay.slice(5, 7)) - Number(bugun.slice(5, 7)));
}

export interface BeyanDurumu {
  sonGun: string;
  /** Kalan gün; bugün son günse 0, geçtiyse eksi */
  kalan: number;
  /** "Son gün 28 Aralık 2026 Pazartesi · 2 gün kaldı" */
  metin: string;
  /** Son 5 gün */
  yakin: boolean;
}

export function beyanDurumu(ay: string, bugun: string): BeyanDurumu {
  const sonGun = kdvSonGunu(ay);
  const kalan = daysUntil(sonGun, bugun);
  const ek = kalan < 0 ? 'süresi doldu' : kalan === 0 ? 'bugün son gün' : `${kalan} gün kaldı`;
  return { sonGun, kalan, metin: `Beyanname son günü ${formatTrDate(sonGun)} · ${ek}`, yakin: kalan >= 0 && kalan <= 5 };
}
