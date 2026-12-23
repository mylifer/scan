import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import { ayEkle, devredenFisAylari, kdvAyHesapla } from './kdvAy';
import { oncekiGelenleriGetir } from './kdvYukle';
import type { DevredenKayit } from './userExtras';

/**
 * Önceki dönemden devreden KDV: bir ayda indirilecek KDV hesaplanandan fazlaysa kalan sonraki aya geçer.
 * Başlangıç, kullanıcının son beyannamesinden girdiği tutardır (DevredenKayit); aradaki aylar uygulamanın
 * hesabıyla zincirlenir. Tarihi eski fişlerle (KdvAy.fis.devredenler) karıştırılmamalıdır.
 */

/** Girilen beyannameden bu yana en fazla bu kadar ay hesaplanır (her ay için QNB sorgusu gerekir) */
export const ZINCIR_MAX_AY = 12;

export type DevredenSonuc =
  /** Kayıt yok ya da kayıt bu aydan sonraki bir döneme ait */
  | { durum: 'yok' }
  /** hesaplanan: beyanname ile bu ay arasında uygulamanın hesapladığı aylar (boşsa tutar doğrudan beyannameden) */
  | { durum: 'var'; tutar: number; beyanAyi: string; hesaplanan: string[] }
  /** Aradaki ayın verisi alınamadı */
  | { durum: 'eksik'; ay: string }
  /** Girilen beyanname çok eski */
  | { durum: 'eski'; beyanAyi: string };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Beyanname dönemi ile hedef ay arasında hesaplanması gereken aylar (ikisi de hariç); hedef daha eskiyse null */
export function zincirAylari(beyanAyi: string, hedefAy: string): string[] | null {
  if (beyanAyi >= hedefAy) return null;
  const aylar: string[] = [];
  for (let ay = ayEkle(beyanAyi, 1); ay < hedefAy; ay = ayEkle(ay, 1)) aylar.push(ay);
  return aylar;
}

/** Ayın kendi sonucuna (pozitif: ödenecek) devreden uygulanır; negatif sonuç sonraki aya devreder */
export const netSonuc = (sonuc: number, devreden: number) => r2(sonuc - devreden);

/**
 * Hedef aya devreden KDV'yi bulur. ayinSonucu: ayın devredensiz sonucu (KdvAy.sonuc); alınamadıysa null.
 * Aylar sırayla istenir (QNB aynı anda çok istek almasın).
 */
export async function devredenHesapla(
  kayit: DevredenKayit | null,
  hedefAy: string,
  ayinSonucu: (ay: string) => Promise<number | null>,
): Promise<DevredenSonuc> {
  const aylar = kayit ? zincirAylari(kayit.ay, hedefAy) : null;
  if (!kayit || !aylar) return { durum: 'yok' };
  if (aylar.length > ZINCIR_MAX_AY) return { durum: 'eski', beyanAyi: kayit.ay };
  let tutar = kayit.tutar;
  for (const ay of aylar) {
    let sonuc: number | null = null;
    try {
      sonuc = await ayinSonucu(ay);
    } catch {
      sonuc = null;
    }
    if (sonuc === null) return { durum: 'eksik', ay };
    tutar = Math.max(0, r2(-netSonuc(sonuc, tutar)));
  }
  return { durum: 'var', tutar, beyanAyi: kayit.ay, hesaplanan: aylar };
}

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/** "2026-10" → "Ekim 2026" */
export const ayAdiYil = (ay: string) => `${AYLAR[Number(ay.slice(5, 7)) - 1] ?? ay} ${ay.slice(0, 4)}`;

/** Seçilebilecek beyanname dönemleri: geçen aydan geriye 12 ay (kayıtlı dönem daha eskiyse o da) */
export function beyanAySecenekleri(simdikiAy: string, kayitli?: string): string[] {
  const aylar = Array.from({ length: ZINCIR_MAX_AY }, (_, i) => ayEkle(simdikiAy, -1 - i));
  return kayitli && !aylar.includes(kayitli) ? [...aylar, kayitli] : aylar;
}

/** Devreden KDV'nin nereden geldiğini ya da neden hesaba katılamadığını anlatan not */
export function devredenNotu(d: DevredenSonuc): string {
  switch (d.durum) {
    case 'yok':
      return 'Önceki dönemden devreden KDV girilmedi. Son beyannamenizde devreden tutar varsa ekleyin; ödenecek KDV o kadar azalır.';
    case 'eksik':
      return `${ayAdiYil(d.ay)} e-Faturaları alınamadığı için önceki dönemden devreden KDV hesaplanamadı; sonuç devreden olmadan gösteriliyor.`;
    case 'eski':
      return `Girilen beyanname (${ayAdiYil(d.beyanAyi)}) çok eski. Son beyannamenizdeki devreden KDV'yi girin; sonuç devreden olmadan gösteriliyor.`;
    case 'var':
      return d.hesaplanan.length
        ? `Devreden KDV, ${ayAdiYil(d.beyanAyi)} beyannamesinden başlayıp aradaki aylar uygulamanın hesabıyla eklenerek bulundu. Yeni beyanname verilince tutarı güncelleyin.`
        : `Devreden KDV ${ayAdiYil(d.beyanAyi)} beyannamesinden alındı.`;
  }
}

/**
 * Bir ayın devredensiz KDV sonucu (KdvAy.sonuc), zincir için. donem: ayın e-Faturaları (önce QNB, olmazsa
 * kayıtlı sonuç; ikisi de yoksa null). Gelen ya da giden liste yoksa sonuç null: eksik veriyle devreden hesaplanmaz.
 */
export async function aySonucu(
  ay: string,
  kaynak: {
    fisler: (ay: string) => Promise<ReceiptRecord[]>;
    donem: (yon: 'gelen' | 'giden', ay: string) => Promise<EFatura[] | null>;
  },
  haric?: ReadonlySet<string>,
): Promise<number | null> {
  const [fisler, gelen, giden] = await Promise.all([kaynak.fisler(ay), kaynak.donem('gelen', ay), kaynak.donem('giden', ay)]);
  if (!gelen || !giden) return null;
  const onceki = await oncekiGelenleriGetir<EFatura>(devredenFisAylari(fisler, ay), {
    getir: async (m) => ({ faturalar: (await kaynak.donem('gelen', m)) ?? [] }),
    kayitli: () => null,
  });
  return kdvAyHesapla(gelen, giden, fisler, haric, ay, undefined, onceki.faturalar).sonuc;
}
