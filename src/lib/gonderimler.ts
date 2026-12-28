import type { ReceiptRecord } from '../types/receipt';
import { ayAdiYil } from './devredenKdv';
import { formatTL } from './format';
import { gonderildigiGun, gonderimGunuMetni, gonderimOzeti } from './gonderim';
import { fisKdvAyi } from './kdvAy';

/**
 * Muhasebeciye yapılan gönderimler, ay ay (mobil ve web ortak). Ayrı bir kayıt tutulmaz: fişlerin "gönderildi" gününden
 * çıkarılır; işaret kaldırılınca ya da gün değişince liste de değişir.
 */
export interface AyGonderimi {
  /** Gönderildiği ay (YYYY-MM, Türkiye saatiyle) */
  ay: string;
  /** "Kasım 2026 Gönderimi" */
  baslik: string;
  ozet: ReturnType<typeof gonderimOzeti>;
  /** Fişlerin KDV'sinin düştüğü dönemler (YYYY-MM), eskiden yeniye */
  kdvAylari: string[];
  /** Gönderildiği günler, yeniden eskiye */
  gunler: { gun: string; baslik: string; fisler: ReceiptRecord[] }[];
}

export const gonderimBasligi = (ay: string) => `${ayAdiYil(ay)} Gönderimi`;

export function gonderimler(rows: readonly ReceiptRecord[]): AyGonderimi[] {
  const gunler = new Map<string, ReceiptRecord[]>();
  for (const r of rows) {
    if (!r.muhasebe_gonderildi_at) continue;
    const gun = gonderildigiGun(r.muhasebe_gonderildi_at);
    const l = gunler.get(gun);
    if (l) l.push(r);
    else gunler.set(gun, [r]);
  }
  const aylar = new Map<string, AyGonderimi['gunler']>();
  for (const [gun, fisler] of [...gunler].sort((a, b) => b[0].localeCompare(a[0]))) {
    fisler.sort((a, b) => b.tarih.localeCompare(a.tarih) || a.firma_adi.localeCompare(b.firma_adi, 'tr'));
    const ay = gun.slice(0, 7);
    aylar.set(ay, [...(aylar.get(ay) ?? []), { gun, baslik: gonderimGunuMetni(fisler[0]!.muhasebe_gonderildi_at!), fisler }]);
  }
  return [...aylar].map(([ay, g]) => {
    const fisler = g.flatMap((x) => x.fisler);
    return { ay, baslik: gonderimBasligi(ay), ozet: gonderimOzeti(fisler), kdvAylari: [...new Set(fisler.map((r) => fisKdvAyi(r)))].sort(), gunler: g };
  });
}

/** "KDV dönemi: Ekim 2026" ya da "KDV dönemi: Ekim 2026, Kasım 2026" */
export const kdvDonemiMetni = (g: Pick<AyGonderimi, 'kdvAylari'>) => `KDV dönemi: ${g.kdvAylari.map(ayAdiYil).join(', ')}`;

/** "12 fiş · ₺1.234,00 · KDV ₺200,00" */
export const gonderimOzetMetni = (o: AyGonderimi['ozet']) => `${o.adet} fiş · ${formatTL(o.toplam)} · KDV ${formatTL(o.kdv)}`;

export const GONDERIM_YOK = 'Muhasebeciye gönderildi olarak işaretlediğiniz fişler burada gönderildikleri aya göre listelenir.';
