import AsyncStorage from '@react-native-async-storage/async-storage';
import { Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
  BOS_DURUM,
  type BulutDurumu,
  durumlariIsle,
  durumOku,
  type ICloudYedekDurumu,
  icloudDosyaAdi,
  otomatikZamani,
  silinecekler,
  sonTam,
  yedekIzi,
} from '../../lib/icloudYedek';
import { writeStreamToCache } from '../export/exportReceipts';
import { getUserExtras, markBackupDone } from '../supabase/extrasRepository';
import { getSummary } from '../supabase/receiptsRepository';
import { type BackupResult, createBackup } from './backup';
import { icloud } from './icloudModulu';

/**
 * iCloud yedeği: "Tam Yedek Al" ve otomatik yedek seçilen iCloud Drive klasörüne yazar.
 * Kurallar lib/icloudYedek'te; dosyayı koyan yerel parça modules/icloud-yedek'te.
 */
export interface ICloudYedekGorunumu {
  /** Bu kurulumda yerel parça var mı (eski TestFlight sürümünde ve web'de yok) */
  destek: boolean;
  /** Seçili klasörün adı; seçilmediyse null */
  klasor: string | null;
  /** Klasör seçili ama ulaşılamıyorsa false (silinmiş ya da iCloud kapalı) */
  klasorVar: boolean;
  durum: ICloudYedekDurumu;
}

const anahtar = (uid: string) => `icloud-yedek:v1:${uid}`;
const YUKLEME_BEKLEME_MS = 60_000;

let kullanici = '';
let gorunum: ICloudYedekGorunumu = { destek: !!icloud, klasor: null, klasorVar: true, durum: BOS_DURUM };
const dinleyiciler = new Set<() => void>();
let suren = false;

const bekle = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function yayinla(degisen: Partial<ICloudYedekGorunumu>) {
  gorunum = { ...gorunum, ...degisen };
  dinleyiciler.forEach((d) => d());
}

async function durumYaz(degistir: (d: ICloudYedekDurumu) => ICloudYedekDurumu): Promise<void> {
  if (!kullanici) return;
  yayinla({ durum: degistir(gorunum.durum) });
  await AsyncStorage.setItem(anahtar(kullanici), JSON.stringify(gorunum.durum)).catch(() => {});
}

export function useICloudYedek(): ICloudYedekGorunumu {
  return useSyncExternalStore(
    (d) => {
      dinleyiciler.add(d);
      return () => dinleyiciler.delete(d);
    },
    () => gorunum,
    () => gorunum,
  );
}

/** Giriş yapılınca (uid) kayıtları okur; çıkışta ('') sıfırlar */
export async function icloudKullanici(uid: string): Promise<void> {
  if (!icloud || uid === kullanici) return;
  kullanici = uid;
  yayinla({ durum: BOS_DURUM });
  if (!uid) return;
  const metin = await AsyncStorage.getItem(anahtar(uid)).catch(() => null);
  if (kullanici === uid) yayinla({ durum: durumOku(metin) });
}

/** Klasöre ve yedeklerin iCloud durumuna bakar; yüklenen yedeği "alındı" sayar, eskileri siler. Hata fırlatmaz. */
export async function icloudKontrol(): Promise<void> {
  if (!icloud || !kullanici) return;
  const uid = kullanici;
  let bulut: Record<string, BulutDurumu>;
  try {
    yayinla({ klasor: await icloud.klasor(), klasorVar: true });
    if (!gorunum.klasor || !gorunum.durum.kayitlar.length) return;
    bulut = await icloud.durumlar(gorunum.durum.kayitlar.map((k) => k.ad));
  } catch {
    yayinla({ klasorVar: false });
    return;
  }
  if (kullanici !== uid) return;
  await durumYaz((d) => durumlariIsle(d, bulut));

  const son = sonTam(gorunum.durum);
  if (son?.bulut === 'yuklendi' && !son.bildirildi) {
    // Web'den daha yeni bir yedek alındıysa tarihi geri alınmaz
    const kayitli = await getUserExtras().then((e) => e?.sonYedekAt ?? null, () => null);
    if (kullanici !== uid) return;
    if ((kayitli && Date.parse(kayitli) >= Date.parse(son.at)) || (await markBackupDone(new Date(son.at)))) {
      if (kullanici !== uid) return;
      await durumYaz((d) => ({ ...d, kayitlar: d.kayitlar.map((k) => (k.ad === son.ad ? { ...k, bildirildi: true } : k)) }));
    }
  }
  for (const ad of silinecekler(gorunum.durum)) {
    try {
      await icloud.sil(ad);
    } catch {
      continue; // bir sonraki kontrolde yeniden denenir
    }
    if (kullanici !== uid) return;
    await durumYaz((d) => ({ ...d, kayitlar: d.kayitlar.filter((k) => k.ad !== ad) }));
  }
}

/** Klasör seçtirir ve otomatik yedeği açar. Vazgeçilirse false. */
export async function icloudKlasorSec(): Promise<boolean> {
  if (!icloud) return false;
  const ad = await icloud.klasorSec();
  if (!ad) return false;
  yayinla({ klasor: ad, klasorVar: true });
  await durumYaz(({ sonDeneme: _, eksikFoto: __, ...d }) => ({ ...d, otomatik: true }));
  return true;
}

export const icloudOtomatikAyarla = (otomatik: boolean): Promise<void> =>
  durumYaz(({ eksikFoto: _, sonDeneme: __, ...d }) => ({ ...d, otomatik }));

/** Yarıda kalmış yedek dosyalarını önbellekten siler */
function onbellegiTemizle() {
  try {
    for (const f of Paths.cache.list()) if (/^Fis_Yedek_.*\.zip$/.test(f.name)) f.delete();
  } catch {
    // temizlik başarısızsa önemli değil
  }
}

/** eksikse 'birak': fotoğrafı eksik yedek klasöre konmaz (otomatik); 'koy': konur ama tam sayılmaz (elle) */
async function yedekle(eksikse: 'koy' | 'birak', onProgress?: (done: number, total: number) => void): Promise<{ sonuc: BackupResult; bulut: BulutDurumu | null }> {
  if (!icloud) throw new Error('Bu sürümde iCloud yedeği yok.');
  if (suren) throw new Error('Şu an başka bir yedek alınıyor. Birazdan yeniden deneyin.');
  suren = true;
  const uid = kullanici;
  try {
    onbellegiTemizle();
    const an = new Date();
    const ad = icloudDosyaAdi(an);
    const { file, result: sonuc } = await writeStreamToCache(ad, (sink) => createBackup(sink, onProgress));
    try {
      if (kullanici !== uid) throw new Error('Yedek alınırken hesap değişti.');
      if (sonuc.failedPhotos && eksikse === 'birak') return { sonuc, bulut: null };
      await icloud.kaydet(file.uri, ad);
    } finally {
      if (file.exists) file.delete();
    }
    await durumYaz(({ eksikFoto: _, ...d }) => ({
      ...d,
      kayitlar: [...d.kayitlar, { ad, at: an.toISOString(), iz: sonuc.iz, tam: !sonuc.failedPhotos, bulut: 'bekliyor' }],
    }));
    const bulut = () => gorunum.durum.kayitlar.find((k) => k.ad === ad)?.bulut ?? 'yok';
    for (const son = Date.now() + YUKLEME_BEKLEME_MS; ; ) {
      await icloudKontrol();
      if (bulut() !== 'bekliyor' || Date.now() >= son || kullanici !== uid) break;
      await bekle(3000);
    }
    return { sonuc, bulut: bulut() };
  } finally {
    suren = false;
  }
}

/** "Tam Yedek Al": bulut, dosyanın iCloud'daki son durumudur ('bekliyor': yükleme arka planda sürüyor) */
export async function icloudYedekAl(onProgress?: (done: number, total: number) => void): Promise<{ sonuc: BackupResult; bulut: BulutDurumu }> {
  const { sonuc, bulut } = await yedekle('koy', onProgress);
  return { sonuc, bulut: bulut ?? 'yok' };
}

/** Uygulama öne gelince: zamanı geldiyse, Wi-Fi varsa ve fişler değiştiyse sessizce yedek alır. Hata fırlatmaz. */
export async function icloudOtomatikDene(): Promise<void> {
  if (!icloud || !kullanici || suren) return;
  await icloudKontrol();
  const zaman = otomatikZamani(gorunum.durum);
  if (zaman === 'hayir' || !gorunum.klasor || !gorunum.klasorVar) return;
  const uid = kullanici;
  let arkaPlanaGecti = false;
  const abone = AppState.addEventListener('change', (s) => {
    if (s === 'background') arkaPlanaGecti = true;
  });
  try {
    if (!(await icloud.ucretsizBaglanti())) return;
    const { fisler } = await getSummary();
    // Hesap boşsa eski yedeklerin yerini boş yedek almasın
    if (!fisler.length || kullanici !== uid || suren) return;
    if (zaman === 'degistiyse' && yedekIzi(fisler) === sonTam(gorunum.durum)?.iz) return;
    await durumYaz((d) => ({ ...d, sonDeneme: new Date().toISOString() }));
    const { sonuc } = await yedekle('birak');
    // Uygulama kapatıldığı için yarım kalan indirme fotoğraf sorunu değildir; sessizce yeniden denenir
    if (sonuc.failedPhotos && !arkaPlanaGecti && kullanici === uid) await durumYaz((d) => ({ ...d, eksikFoto: sonuc.failedPhotos }));
  } catch {
    // bağlantı koptu ya da klasöre yazılamadı: birkaç saat sonra yeniden denenir
  } finally {
    abone.remove();
  }
}
