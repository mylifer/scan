import type { ReceiptRecord } from '../types/receipt';

/**
 * iCloud yedeğinin kuralları (telefon). Dosyayı koyan yerel parça: modules/icloud-yedek.
 * Bir yedek ancak dosya iCloud'a yüklendiği telefondan doğrulanınca "alındı" sayılır ve eskiler ancak o zaman silinir.
 */

/** Yerel parçanın bir dosya için bildirdiği durum */
export type BulutDurumu = 'yuklendi' | 'bekliyor' | 'dolu' | 'hata' | 'bilinmiyor' | 'yok';

export interface YedekKaydi {
  ad: string;
  /** Yedeğin hazırlandığı an (ISO) */
  at: string;
  /** Yedekteki fişlerin parmak izi: değişiklik olup olmadığı bununla anlaşılır */
  iz: string;
  /** Bütün fotoğraflar yedekte mi */
  tam: boolean;
  bulut: BulutDurumu;
  /** Yedek tarihi hesaba yazıldı mı (web de görsün) */
  bildirildi?: boolean;
}

export interface ICloudYedekDurumu {
  otomatik: boolean;
  /** Bu telefonun bu hesap için koyduğu yedekler, eskiden yeniye. Klasördeki başka dosyalara dokunulmaz. */
  kayitlar: YedekKaydi[];
  /** Son otomatik deneme (ISO): başarısız olursa hemen yeniden denenmez */
  sonDeneme?: string;
  /** Son otomatik denemede indirilemeyen fotoğraf sayısı */
  eksikFoto?: number;
}

export const BOS_DURUM: ICloudYedekDurumu = { otomatik: false, kayitlar: [] };

const SAAT = 3_600_000;
const GUN = 24 * SAAT;
export const OTOMATIK_GUN = 7;
/** Hiçbir şey değişmese de bu kadar günde bir yenilenir (web'deki 30 günlük hatırlatma çıkmasın) */
export const EN_GEC_GUN = 28;
export const SAKLANAN = 3;
const TEKRAR_DENEME_SAAT = 6;
/** Bu süreden uzun yüklenemeyen yedek bildirilir */
export const BEKLEME_GUN = 2;

export function durumOku(metin: string | null): ICloudYedekDurumu {
  try {
    const v = JSON.parse(metin ?? '') as Partial<ICloudYedekDurumu> | null;
    if (!v || typeof v !== 'object') return BOS_DURUM;
    return {
      otomatik: v.otomatik === true,
      kayitlar: Array.isArray(v.kayitlar) ? v.kayitlar.filter((k) => k && typeof k.ad === 'string' && Number.isFinite(Date.parse(k.at))) : [],
      ...(typeof v.sonDeneme === 'string' ? { sonDeneme: v.sonDeneme } : {}),
      ...(typeof v.eksikFoto === 'number' ? { eksikFoto: v.eksikFoto } : {}),
    };
  } catch {
    return BOS_DURUM;
  }
}

/** "Fis_Yedek_2026-12-27_14-52-08.zip": aynı gün ikinci yedek ilkinin üzerine yazmasın */
export function icloudDosyaAdi(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Fis_Yedek_${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}_${p(now.getHours())}-${p(now.getMinutes())}-${p(now.getSeconds())}.zip`;
}

/** Fişlerin parmak izi: herhangi bir fiş eklenir, silinir ya da değişirse değişir (sıraya bağlı değildir) */
export function yedekIzi(fisler: readonly ReceiptRecord[]): string {
  const satirlar = fisler.map((f) => JSON.stringify(Object.entries(f).sort(([a], [b]) => (a < b ? -1 : 1)))).sort();
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const satir of satirlar) {
    for (let i = 0; i <= satir.length; i++) {
      const c = i === satir.length ? 10 : satir.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
  }
  return `${fisler.length}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

export const sonTam = (d: ICloudYedekDurumu): YedekKaydi | null => d.kayitlar.filter((k) => k.tam).at(-1) ?? null;

const yas = (iso: string, now: Date) => now.getTime() - Date.parse(iso);

/**
 * Otomatik yedek zamanı: 'evet' (değişiklik olmasa da), 'degistiyse' (parmak izine bakılmalı) ya da 'hayir'.
 */
export function otomatikZamani(d: ICloudYedekDurumu, now = new Date()): 'evet' | 'degistiyse' | 'hayir' {
  if (!d.otomatik) return 'hayir';
  if (d.sonDeneme && yas(d.sonDeneme, now) >= 0 && yas(d.sonDeneme, now) < TEKRAR_DENEME_SAAT * SAAT) return 'hayir';
  const son = sonTam(d);
  if (!son) return 'evet';
  const gecen = yas(son.at, now);
  // Saat geri alınmışsa (gelecekteki yedek) beklemek yerine yenilenir
  if (gecen < 0 || gecen >= EN_GEC_GUN * GUN) return 'evet';
  // Yüklenmeyi bekleyen yedeğin üstüne yenisi yığılmaz (iCloud doluysa yer açılınca o yüklenir)
  if (son.bulut !== 'yuklendi') return 'hayir';
  return gecen >= OTOMATIK_GUN * GUN ? 'degistiyse' : 'hayir';
}

/** Yerel parçanın bildirdiği durumları işler; klasörden silinmiş yedekler listeden düşer */
export function durumlariIsle(d: ICloudYedekDurumu, bulut: Readonly<Record<string, BulutDurumu>>): ICloudYedekDurumu {
  return { ...d, kayitlar: d.kayitlar.map((k) => ({ ...k, bulut: bulut[k.ad] ?? k.bulut })).filter((k) => k.bulut !== 'yok') };
}

/**
 * Silinebilecek eski yedekler: yüklendiği doğrulanmış en yeni üç tam yedek kalır. En yeni doğrulanmış tam
 * yedekten eski eksik ya da yüklenmemiş yedekler de gider. Doğrulanmış yedek yoksa hiçbir şey silinmez.
 */
export function silinecekler(d: ICloudYedekDurumu): string[] {
  const saglam = d.kayitlar.filter((k) => k.tam && k.bulut === 'yuklendi');
  const enYeni = saglam.at(-1);
  if (!enYeni) return [];
  const kalan = new Set(saglam.slice(-SAKLANAN).map((k) => k.ad));
  return d.kayitlar.filter((k) => !kalan.has(k.ad) && Date.parse(k.at) < Date.parse(enYeni.at)).map((k) => k.ad);
}

export interface YedekSorunu {
  baslik: string;
  aciklama: string;
}

/** Kullanıcıya gösterilecek sorun; yoksa null. klasorVar false: seçilen klasöre ulaşılamıyor */
export function yedekSorunu(d: ICloudYedekDurumu, klasorVar: boolean, now = new Date()): YedekSorunu | null {
  if (!klasorVar) return { baslik: 'iCloud klasörüne ulaşılamıyor', aciklama: 'Klasörü yeniden seçin' };
  const son = d.kayitlar.at(-1);
  if (son?.bulut === 'dolu') return { baslik: 'iCloud alanınız dolu', aciklama: 'Yer açılınca yedek kendiliğinden yüklenir' };
  if (son && son.bulut !== 'yuklendi' && yas(son.at, now) >= BEKLEME_GUN * GUN) {
    return son.bulut === 'bilinmiyor'
      ? { baslik: 'Yedeğin yüklendiği doğrulanamadı', aciklama: 'Dosyalar uygulamasından klasöre bakın' }
      : { baslik: 'Yedek iCloud’a yüklenemedi', aciklama: 'Dosya telefonda duruyor; iCloud Drive’ın açık olduğuna bakın' };
  }
  if (d.otomatik && d.eksikFoto) return { baslik: 'Otomatik yedek tamamlanamadı', aciklama: `${d.eksikFoto} fotoğraf indirilemedi; yeniden denenecek` };
  return null;
}
