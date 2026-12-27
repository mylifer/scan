import type { ReceiptRecord } from '../types/receipt';
import { ayAdiYil } from './devredenKdv';
import { ayEkle } from './kdvAy';
import { round2 } from './format';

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

