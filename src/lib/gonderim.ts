import type { ReceiptRecord } from '../types/receipt';
import { ayAdiYil } from './devredenKdv';
import { isoToTrDate, round2 } from './format';
import { ayEkle } from './kdvAy';
import { todayIso } from './taxCalendar';

/** Muhasebeciye gönderme akışının ortak kısmı (mobil ve web) */

/** Bugün gönderilen fişlerin gireceği KDV dönemi: gönderim ayından bir önceki ay */
export const gonderimDonemi = (simdikiAy: string) => ayEkle(simdikiAy, -1);

/** Henüz gönderilmemiş fişler, yeniden eskiye */
export const bekleyenler = (fisler: readonly ReceiptRecord[]) => fisler.filter((r) => !r.muhasebe_gonderildi_at);

export function gonderimOzeti(fisler: readonly ReceiptRecord[]) {
  return {
    adet: fisler.length,
    toplam: round2(fisler.reduce((t, r) => t + r.toplam_tutar, 0)),
    kdv: round2(fisler.reduce((t, r) => t + r.toplam_kdv, 0)),
    fotografsiz: fisler.filter((r) => !r.image_path).length,
  };
}

/** Paketin adı: "Muhasebe_Paketi_2026-12-27" (gönderildiği gün) */
export const paketAdi = (bugun: string) => `Muhasebe_Paketi_${bugun}.zip`;

export const donemAciklamasi = (simdikiAy: string) =>
  `Bu ay gönderilen fişlerin KDV'si ${ayAdiYil(gonderimDonemi(simdikiAy))} döneminden düşer; bu ay tarihli fişler kendi ayında kalır.`;

/* ---- Gönderim günü (geç işaretlenen fişler) ---- */

type GonderilenFis = Pick<ReceiptRecord, 'tarih' | 'muhasebe_gonderildi_at'>;

/** Gönderildiği gün, Türkiye saatiyle: "2026-10-12" */
export const gonderildigiGun = (at: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));

/** Gönderildiği gün, Türkiye saatiyle: "12 Ekim 2026" */
export const gonderimGunuMetni = (at: string): string =>
  new Date(at).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric' });

/** Fiş detayının üstündeki durum: "Muhasebeciye gönderildi · 12 Ekim 2026" */
export const gonderimDurumu = (at: string | null | undefined): string =>
  at ? `Muhasebeciye gönderildi · ${gonderimGunuMetni(at)}` : 'Muhasebeciye gönderilmedi';

/** Seçilen günün kaydedilecek zamanı: bugünse şu an, geçmiş günse Türkiye saatiyle öğlen (gün ve ay her saat diliminde aynı kalsın) */
export const gonderimAni = (gun: string, now = new Date()): string =>
  gun === todayIso(now) ? now.toISOString() : new Date(`${gun}T12:00:00+03:00`).toISOString();

/** Seçicinin açılacağı gün: hepsi aynı gün gönderilmişse o gün, değilse bugün */
export function gonderimGunu(fisler: readonly GonderilenFis[], bugun: string): string {
  const gunler = new Set(fisler.map((r) => (r.muhasebe_gonderildi_at ? gonderildigiGun(r.muhasebe_gonderildi_at) : null)));
  const [gun] = gunler;
  return gunler.size === 1 && gun && gun <= bugun ? gun : bugun;
}

/** Seçilen gün geçerli değilse nedeni */
export function gonderimGunuHatasi(gun: string | null, fisler: readonly GonderilenFis[], bugun: string): string | null {
  if (!gun) return 'Tarihi GG.AA.YYYY biçiminde yazın.';
  if (gun > bugun) return 'Gönderim günü ileri bir tarih olamaz.';
  const sonra = fisler.filter((r) => r.tarih > gun).length;
  if (!sonra) return null;
  return `${fisler.length === 1 ? 'Fişin' : `${sonra} fişin`} tarihi bu günden sonra (en yenisi ${isoToTrDate(fisler.reduce((m, r) => (r.tarih > m ? r.tarih : m), ''))}). Daha yeni bir gün seçin.`;
}

/** Seçilen günün KDV'ye etkisi ve daha önce işaretlenmiş fişler */
export function gonderimGunuBilgisi(gun: string, fisler: readonly GonderilenFis[]): string {
  const ay = gun.slice(0, 7);
  const eski = fisler.filter((r) => r.muhasebe_gonderildi_at).length;
  return [
    `KDV'si ${ayAdiYil(gonderimDonemi(ay))} dönemine yazılır; ${ayAdiYil(ay)} tarihli fişler kendi ayında kalır.`,
    eski ? (fisler.length === 1 ? 'Kayıtlı gönderim günü değişir.' : `${eski} fişin kayıtlı gönderim günü değişir.`) : '',
  ]
    .filter(Boolean)
    .join(' ');
}
