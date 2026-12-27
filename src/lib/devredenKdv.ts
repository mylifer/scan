import type { ReceiptRecord } from '../types/receipt';
import { round2 } from './format';
import { ayAdiYil } from './ayAdi';
import { ayEkle, kdvAyHesapla } from './kdvAy';
import { type DonemKaynagi, listeKaynagi, oncekiFaturalariGetir } from './kdvDonemi';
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
  | {
      durum: 'var';
      tutar: number;
      beyanAyi: string;
      hesaplanan: string[];
      /** Hesaplanan aylardan, e-Fatura listesi ya da KDV bilgisi eksik olabilenler: tutar kesin değildir */
      belirsiz?: string[];
    }
  /** Aradaki ayın verisi alınamadı */
  | { durum: 'eksik'; ay: string }
  /** Girilen beyanname çok eski */
  | { durum: 'eski'; beyanAyi: string };

/** Bir ayın devredensiz sonucu; belirsiz: o ayın e-Fatura bilgisi eksik olabilir */
export interface AySonucu {
  sonuc: number;
  belirsiz?: boolean;
}

/** Beyanname dönemi ile hedef ay arasında hesaplanması gereken aylar (ikisi de hariç); hedef daha eskiyse null */
export function zincirAylari(beyanAyi: string, hedefAy: string): string[] | null {
  if (beyanAyi >= hedefAy) return null;
  const aylar: string[] = [];
  for (let ay = ayEkle(beyanAyi, 1); ay < hedefAy; ay = ayEkle(ay, 1)) aylar.push(ay);
  return aylar;
}

/** Ayın kendi sonucuna (pozitif: ödenecek) devreden uygulanır; negatif sonuç sonraki aya devreder */
export const netSonuc = (sonuc: number, devreden: number) => round2(sonuc - devreden);

/**
 * Hedef aya devreden KDV'yi bulur. ayinSonucu: ayın devredensiz sonucu (KdvAy.sonuc); alınamadıysa null.
 * Aylar sırayla istenir (QNB aynı anda çok istek almasın).
 */
export async function devredenHesapla(
  kayit: DevredenKayit | null,
  hedefAy: string,
  ayinSonucu: (ay: string) => Promise<AySonucu | number | null>,
): Promise<DevredenSonuc> {
  const aylar = kayit ? zincirAylari(kayit.ay, hedefAy) : null;
  if (!kayit || !aylar) return { durum: 'yok' };
  if (aylar.length > ZINCIR_MAX_AY) return { durum: 'eski', beyanAyi: kayit.ay };
  let tutar = kayit.tutar;
  const belirsiz: string[] = [];
  for (const ay of aylar) {
    let r: AySonucu | number | null = null;
    try {
      r = await ayinSonucu(ay);
    } catch {
      r = null;
    }
    if (r === null) return { durum: 'eksik', ay };
    if (typeof r !== 'number' && r.belirsiz) belirsiz.push(ay);
    tutar = Math.max(0, round2(-netSonuc(typeof r === 'number' ? r : r.sonuc, tutar)));
  }
  return { durum: 'var', tutar, beyanAyi: kayit.ay, hesaplanan: aylar, ...(belirsiz.length ? { belirsiz } : {}) };
}

export { ayAdiYil };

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
        ? `Devreden KDV, ${ayAdiYil(d.beyanAyi)} beyannamesinden başlayıp aradaki aylar uygulamanın hesabıyla eklenerek bulundu. Yeni beyanname verilince tutarı güncelleyin.${d.belirsiz ? ` Kesin değil: ${d.belirsiz.map(ayAdiYil).join(', ')} e-Faturaları ya da KDV bilgileri eksik olabilir.` : ''}`
        : `Devreden KDV ${ayAdiYil(d.beyanAyi)} beyannamesinden alındı.`;
  }
}

/**
 * Bir ayın devredensiz KDV sonucu (KdvAy.sonuc), zincir için. donem: ayın e-Faturaları (önce QNB, olmazsa
 * kayıtlı sonuç; ikisi de yoksa null). Gelen ya da giden liste (ya da geç gönderilen fişlerin aylarının listesi) yoksa sonuç null: eksik veriyle devreden hesaplanmaz.
 */
export async function aySonucu(
  ay: string,
  kaynak: {
    fisler: (ay: string) => Promise<ReceiptRecord[]>;
    donem: DonemKaynagi;
  },
  haric?: ReadonlySet<string>,
): Promise<AySonucu | null> {
  const [fisler, gelen, giden] = await Promise.all([kaynak.fisler(ay), kaynak.donem('gelen', ay), kaynak.donem('giden', ay)]);
  if (!gelen || !giden) return null;
  const onceki = await oncekiFaturalariGetir(fisler, ay, listeKaynagi(kaynak.donem));
  if (onceki.eksikAylar.length) return null;
  const k = kdvAyHesapla(gelen.faturalar, giden.faturalar, fisler, haric, ay, undefined, onceki.gelen, onceki.giden);
  const belirsiz = !!gelen.uyari || !!giden.uyari || !!k.gidenEksik || k.gelenEfatura.eksik > 0;
  return { sonuc: k.sonuc, ...(belirsiz ? { belirsiz } : {}) };
}
