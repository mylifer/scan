import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import { ayAdiYil } from './devredenKdv';
import { fisTutarsizligi } from './fisTutarlilik';
import { kdvAyAyrintisi } from './kdvAy';
import type { OncekiFaturalar } from './kdvDonemi';
import { findDuplicateGroups, invalidTaxIdRows } from './receiptExtras';

/** Ay kapanışı: beyannameden önce tamamlanacak işler tek listede (mobil ve web ortak) */
export type KapanisAnahtari = 'taslak' | 'mukerrer' | 'tutar' | 'vkn' | 'gonderilmemis' | 'efatura' | 'devreden';

/** Maddeye dokununca açılan listenin adı */
export const KAPANIS_LISTE_ADI: Partial<Record<KapanisAnahtari, string>> = {
  mukerrer: 'Mükerrer Olabilecekler',
  tutar: 'KDV\'si Uyuşmayanlar',
  vkn: 'Vergi No Hatalı',
};

export interface KapanisIsi {
  anahtar: KapanisAnahtari;
  baslik: string;
  aciklama: string;
  adet: number;
  /** tamam: yapılacak yok · bekliyor: kullanıcı işi · bilgi: zorunlu değil */
  durum: 'tamam' | 'bekliyor' | 'bilgi';
  fisler: ReceiptRecord[];
}

export interface KapanisGirdisi {
  ay: string;
  /** Onay bekleyen taslaklar; bilinmiyorsa null */
  taslak: number | null;
  /** Bu ayın KDV'sine giren fişler (kdvFisFiltresi ile alınır) */
  fisler: ReceiptRecord[];
  gelen: EFatura[];
  /** Geç gönderilen fişlerin aylarındaki e-Faturalar */
  onceki?: OncekiFaturalar;
  giden: EFatura[];
  /** e-Faturalar QNB'den alınabildi mi */
  efaturaTamam: boolean;
  /** Devreden KDV girilmiş mi; kurulum yoksa null */
  devredenVar: boolean | null;
  haric?: ReadonlySet<string>;
  simdikiAy?: string;
}

export function ayKapanisi(g: KapanisGirdisi): { isler: KapanisIsi[]; kalan: number; ayrinti: ReturnType<typeof kdvAyAyrintisi> } {
  const ayrinti = kdvAyAyrintisi(g.gelen, g.giden, g.fisler, g.haric, g.ay, g.simdikiAy, g.onceki?.gelen, g.onceki?.giden);
  const l = ayrinti.listeler;
  // Yalnızca bu dönemin fişleri: süresi dolanlar beyana girmediği için listelenmez
  const donem = [...Object.values(l.fisler).flat(), ...l.eslesen, ...l.kdvDisi];
  const gruplar = findDuplicateGroups(donem);
  const mukerrer = gruplar.flat();
  const vkn = invalidTaxIdRows(donem);
  const tutarsiz = donem.filter((r) => fisTutarsizligi(r));
  // KDV fazlaysa bir rakam kesin yanlıştır; azsa fişte KDV'siz ürün olabilir (yalnızca bilgi)
  const kesinYanlis = tutarsiz.some((r) => fisTutarsizligi(r)?.yon === 'fazla');
  const gonderilmemis = donem.filter((r) => !r.muhasebe_gonderildi_at);
  const isler: KapanisIsi[] = [];
  const ekle = (anahtar: KapanisAnahtari, adet: number, bekleyen: [string, string], tamam: string, fisler: ReceiptRecord[] = [], bilgi = false) =>
    isler.push({
      anahtar,
      adet,
      baslik: adet ? bekleyen[0] : tamam,
      aciklama: adet ? bekleyen[1] : '',
      durum: adet ? (bilgi ? 'bilgi' : 'bekliyor') : 'tamam',
      fisler,
    });
  if (g.taslak !== null) ekle('taslak', g.taslak, [`${g.taslak} taslak onay bekliyor`, 'Onaylanmayan fişler KDV hesabına girmez.'], 'Onay bekleyen taslak yok');
  ekle('mukerrer', gruplar.length, [`${gruplar.length} fiş iki kez kaydedilmiş olabilir`, "Aynı fişin fazladan kaydı KDV'yi iki kez düşürür."], 'Mükerrer fiş yok', mukerrer);
  ekle(
    'tutar',
    tutarsiz.length,
    [`${tutarsiz.length} fişin KDV'si toplamıyla uyuşmuyor`, "Fişi fotoğrafıyla karşılaştırıp düzeltin. Fişte KDV'siz ürün varsa sorun yoktur."],
    "Fişlerin KDV'si toplamlarıyla uyuşuyor",
    tutarsiz,
    !kesinYanlis,
  );
  ekle('vkn', vkn.length, [`${vkn.length} fişin vergi numarası hatalı görünüyor`, 'Fişteki numarayla karşılaştırıp düzeltin.'], 'Vergi numaraları düzgün', vkn);
  ekle(
    'gonderilmemis',
    gonderilmemis.length,
    [`${gonderilmemis.length} fiş muhasebeciye gönderilmedi`, `${ayAdiYil(g.ay)} KDV'sinden düşmesi için beyannameden önce gönderin.`],
    'Bütün fişler muhasebeciye gönderildi',
    gonderilmemis,
  );
  ekle('efatura', g.efaturaTamam ? 0 : 1, ["e-Faturalar QNB'den tam alınamadı", 'KDV tutarı eksik olabilir. Yenileyip tekrar deneyin.'], 'e-Faturalar alındı');
  if (g.devredenVar !== null) {
    ekle('devreden', g.devredenVar ? 0 : 1, ['Devreden KDV girilmedi', 'Son beyannamenizde devreden KDV varsa ekleyin; yoksa bu satırı geçin.'], 'Devreden KDV girildi', [], true);
  }
  return { isler, kalan: isler.filter((i) => i.durum === 'bekliyor').length, ayrinti };
}
