import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import { eslestir, iadeMi, tekilFaturalar } from './eslestirme';
import { FAALIYET_DISI, isaretli, KDV_DISI, kismenFaaliyetDisi } from './fisIsareti';
import { round2 } from './format';
import { indirilecekFisKdv, kisiselTutarlar } from './kisisel';

/**
 * Tarihi daha eski olup bu ayın hesabına giren fişler (geç gönderilen ya da bekleyen), aya göre.
 * Beyannamedeki "önceki dönemden devreden KDV" değildir (o: lib/devredenKdv.ts).
 */
export interface DevredenKdvKalemi {
  /** YYYY-MM biçiminde fişin kaynak ayı */
  ay: string;
  /** Ay adı (ör. 'Ocak' veya yıl farklıysa 'Ocak 2025') */
  ayAdi: string;
  /** Kullanıcıya gösterilecek satır etiketi (ör. 'Ocak tarihli fişler') */
  etiket: string;
  /** Bu fişlerin KDV toplamı (TRY) */
  kdv: number;
  /** Fiş adedi */
  adet: number;
}

/** Bir ayın KDV hesabı (TRY) */
export interface KdvAy {
  /** Giden satış faturalarında yazan KDV ve tevkifat */
  kestigim: { faturada: number; tevkifat: number; beyan: number; adet: number };
  /** Kestiğim iade faturalarının KDV'si: iade ettiğim alışların daha önce indirilen KDV'si, düşülebilirden çıkar */
  iade: { kdv: number; adet: number };
  /** Gelen e-Faturalarda ödenen KDV; eksik: KDV bilgisi gelmeyen fatura sayısı */
  gelenEfatura: { kdv: number; adet: number; eksik: number };
  /** Taranan fişler; eslesen: bir gelen e-Faturayla aynı alışveriş olduğu için sayılmayan fişler */
  fis: {
    kdv: number;
    adet: number;
    eslesen: number;
    /** İndirim süresi dolduğu için sayılmayan fişler (bkz. kdvSuresiGecti); yoksa alan bulunmaz */
    suresiGecen?: { kdv: number; adet: number };
    /** "KDV'ye dahil değil" işaretli olduğu için sayılmayan fişler (bkz. fisIsareti); yoksa alan bulunmaz */
    kdvDisi?: { kdv: number; adet: number };
    /** "Faaliyet dışı" işaretli olup toplama dahil edilen fişler; yoksa alan bulunmaz */
    faaliyetDisi?: { kdv: number; adet: number };
    /** Yalnızca bazı kalemleri faaliyet dışı olan fiş sayısı */
    faaliyetKismen?: number;
    /** Hesaba katılan fişlerin kişisel kısmı (KDV'si `kdv` toplamında yoktur); yoksa alan bulunmaz */
    kisisel?: { kdv: number; adet: number };
    /** Yalnızca bu ayın tarihli fişlerinin KDV toplamı */
    buAyKdv?: number;
    /** Bu ayın tarihli fiş adedi */
    buAyAdet?: number;
    /** Önceki aylardan devreden fiş KDV'lerinin aya göre dökümü */
    devredenler?: DevredenKdvKalemi[];
    /** Önceki aylardan devreden toplam KDV tutarı */
    devredenKdv?: number;
    /** Önceki aylardan devreden toplam fiş adedi */
    devredenAdet?: number;
  };
  /**
   * Bu ayın e-Faturalarından, fişi "KDV'ye dahil değil" işaretli ya da kısmen kişisel olanların indirilmeyecek KDV'si;
   * yoksa alan bulunmaz
   */
  dahilDegil?: { kdv: number; adet: number };
  /** TL olmadığı için hesaba katılamayan fatura sayısı; yoksa alan bulunmaz */
  dovizli?: number;
  /** KDV bilgisi gelmediği için 0 sayılan, kestiğim faturalar; yoksa alan bulunmaz (gelenlerinki gelenEfatura.eksik) */
  gidenEksik?: number;
  /** gelenEfatura.kdv + fis.kdv − iade.kdv − dahilDegil.kdv */
  dusulebilir: number;
  /** kestigim.beyan − dusulebilir; pozitif: ödenecek, negatif: sonraki aya devreden */
  sonuc: number;
}

const AY_ISIMLERI = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const;

/**
 * Türkiye saat dilimine (Europe/Istanbul) göre mevcut ay (YYYY-MM).
 */
export function simdikiIstanbulAyi(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Istanbul',
      year: 'numeric',
      month: '2-digit',
    }).format(now);
  } catch {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
}

/**
 * Tarihi daha eski fişlerin satır etiketi (ör. 'Ocak tarihli fişler' ya da 'Aralık 2025 tarihli fişler').
 */
export function devredenEtiketi(ay: string, hedefAy?: string): string {
  const mIndex = Number(ay.slice(5, 7)) - 1;
  const ayAdi = AY_ISIMLERI[mIndex] ?? ay;
  const ayniYil = hedefAy ? ay.slice(0, 4) === hedefAy.slice(0, 4) : true;
  return ayniYil ? `${ayAdi} tarihli fişler` : `${ayAdi} ${ay.slice(0, 4)} tarihli fişler`;
}

/** YYYY-MM ayına n ay ekler (negatif: geri gider). */
export function ayEkle(ay: string, n: number): string {
  const y = Number(ay.slice(0, 4));
  const m = Number(ay.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}`;
}

/** Fişin muhasebeciye gönderildiği ay (YYYY-MM, Türkiye saatiyle); gönderilmediyse null. */
export function gonderimAyi(fis: Pick<ReceiptRecord, 'muhasebe_gonderildi_at'>): string | null {
  if (!fis.muhasebe_gonderildi_at) return null;
  try {
    const d = new Date(fis.muhasebe_gonderildi_at);
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit' }).format(d);
    }
  } catch {}
  return String(fis.muhasebe_gonderildi_at).slice(0, 7);
}

/**
 * Fişin KDV'sinin düşüleceği dönem (YYYY-MM).
 *
 * Muhasebeciye bir ay içinde gönderilen fişler bir önceki ayın beyannamesine girer
 * (Kasım'da gönderilen → Ekim). Bu yüzden:
 * 1) Gönderilmiş fiş: gönderim ayı − 1.
 * 2) Gönderilmemiş fiş: içinde bulunulan ay − 1 (bu ay gönderileceği varsayılır).
 * Her iki durumda da fiş, kendi tarihinden önceki bir aya düşülemez: fiş tarihi daha yeniyse
 * kendi ayında kalır (Kasım'dayken eklenen Kasım fişi Kasım'dan düşer).
 */
export function fisKdvAyi(
  fis: Pick<ReceiptRecord, 'tarih' | 'muhasebe_gonderildi_at'>,
  simdikiAy: string = simdikiIstanbulAyi(),
): string {
  const gonderim = gonderimAyi(fis);
  const donem = ayEkle(gonderim ?? simdikiAy, -1);
  const fisAy = (fis.tarih || '').slice(0, 7);
  return fisAy && fisAy > donem ? fisAy : donem;
}

/**
 * Fişin KDV'si, verilen dönemde (YYYY-MM) artık indirilemez mi? İndirim hakkı, fişin tarihini taşıyan yılı
 * izleyen takvim yılının sonunda biter (KDVK 29/3): 2024 fişi en geç Aralık 2025 döneminde indirilebilir.
 */
export function kdvSuresiGecti(tarih: string, donem: string): boolean {
  const fisYili = Number((tarih || '').slice(0, 4));
  const donemYili = Number(donem.slice(0, 4));
  return fisYili > 0 && donemYili > fisYili + 1;
}

/** Fiş, hedef ayın (YYYY-MM) KDV indirimine dahil mi (bkz. fisKdvAyi). */
export function fisAyaAitMi(
  fis: Pick<ReceiptRecord, 'tarih' | 'muhasebe_gonderildi_at'>,
  hedefAy: string,
  simdikiAy: string = simdikiIstanbulAyi(),
): boolean {
  if (!fis.tarih) return false;
  return fisKdvAyi(fis, simdikiAy) === hedefAy;
}

/**
 * Hedef ayın KDV fişlerini veritabanından çekmek için PostgREST `or` filtresi. Aday fişler
 * (kesin eleme sonradan fisAyaAitMi ile yapılır):
 * - tarihi hedef ayda olanlar,
 * - hedef aydan bir sonraki ay muhasebeciye gönderilenler,
 * - hedef ay "bulunulan ay − 1" ise: hedef ayın sonuna kadar tarihli, gönderilmemiş tüm fişler.
 * Türkiye'de yaz saati olmadığından saat dilimi sabit +03:00 alınır.
 */
export function kdvFisFiltresi(hedefAy: string, simdikiAy: string = simdikiIstanbulAyi()): string {
  const bas = `${hedefAy}-01`;
  const sonraki = `${ayEkle(hedefAy, 1)}-01`;
  const ikiSonraki = `${ayEkle(hedefAy, 2)}-01`;
  const kosullar = [
    `and(tarih.gte.${bas},tarih.lt.${sonraki})`,
    `and(muhasebe_gonderildi_at.gte.${sonraki}T00:00:00+03:00,muhasebe_gonderildi_at.lt.${ikiSonraki}T00:00:00+03:00)`,
  ];
  if (hedefAy === ayEkle(simdikiAy, -1)) {
    kosullar.push(`and(muhasebe_gonderildi_at.is.null,tarih.lt.${sonraki})`);
  }
  return kosullar.join(',');
}

/**
 * En fazla bu kadar önceki ayın e-Faturası, geç gönderilen fişlerle eşleştirmek için getirilir. İndirim süresi en çok
 * 23 ay geriye uzanır (Ocak fişi → izleyen yılın Aralık dönemi); daha düşük bir sınır bazı fişleri iki kez saydırır.
 */
export const DEVREDEN_ESLESTIRME_MAX_AY = 24;

/**
 * Hedef ayın KDV'sine giren ama tarihi daha eski olan (devreden) fişlerin ayları, yeniden eskiye.
 * Bu ayların gelen e-Faturaları kdvAyHesapla'ya `oncekiGelen` olarak verilir.
 */
export function devredenFisAylari(
  fisler: (Pick<ReceiptRecord, 'tarih' | 'muhasebe_gonderildi_at'> & Partial<Pick<ReceiptRecord, 'toplam_tutar'>>)[],
  hedefAy: string,
  simdikiAy: string = simdikiIstanbulAyi(),
  max = DEVREDEN_ESLESTIRME_MAX_AY,
): string[] {
  const aylar = new Set<string>();
  for (const f of fisler) {
    const ay = (f.tarih || '').slice(0, 7);
    if (ay && ay < hedefAy && ((f.toplam_tutar ?? 0) < 0 || !kdvSuresiGecti(f.tarih, hedefAy)) && fisAyaAitMi(f, hedefAy, simdikiAy)) aylar.add(ay);
  }
  return [...aylar].sort().reverse().slice(0, max);
}

/** Geç gönderilen iade fişlerinin ayları: bu ayların giden (kestiğim iade) faturaları da gerekir */
export const devredenIadeAylari = (fisler: ReceiptRecord[], hedefAy: string, simdikiAy?: string) => devredenFisAylari(fisler.filter(iadeMi), hedefAy, simdikiAy);

/**
 * Hedef aya giren ama tarihi daha eski olan fişlerin günleri. O günlerin bütün fişleri de yüklenir: aynı gün aynı tutarlı
 * iki fişten yalnızca birinin e-Faturası varsa hangisinin eşleştiği her ay aynı bulunsun.
 */
export function eskiFisGunleri(fisler: Pick<ReceiptRecord, 'tarih' | 'muhasebe_gonderildi_at'>[], hedefAy: string, simdikiAy: string = simdikiIstanbulAyi()): string[] {
  return [...new Set(fisler.filter((f) => f.tarih.slice(0, 7) < hedefAy && fisAyaAitMi(f, hedefAy, simdikiAy)).map((f) => f.tarih))].sort();
}

/**
 * Ayın KDV'si. Giden: iptal, taslak ve hariç tutulan (olağan dışı) faturalar sayılmaz.
 * Düşülebilir: gelen e-Fatura KDV'si + e-Faturayla eşleşmeyen fişlerin KDV'si − kestiğim iade faturalarının KDV'si
 * (alışı iade edince o alışın KDV'si artık indirilemez). Yalnızca TRY.
 *
 * Fişler fisKdvAyi'ye göre döneme atanır: gönderilenler gönderim ayı − 1, gönderilmeyenler bulunulan ay − 1
 * (fiş tarihi daha yeniyse kendi ayı). Daha eski tarihli fişler `fis.devredenler` altında aya göre ayrı kalemler
 * halinde listelenir. İndirim süresi dolan fişler (kdvSuresiGecti) toplama katılmaz, `fis.suresiGecen` altında sayılır.
 * "KDV'ye dahil değil" işaretli fişler de katılmaz (`fis.kdvDisi`); "Faaliyet dışı" işareti yalnızca bilgidir (`fis.faaliyetDisi`).
 * Kişisel kısmı olan fişin yalnızca kalan KDV'si sayılır. Böyle bir fişin e-Faturası da varsa KDV faturadan sayıldığı için
 * indirilmeyecek kısım, faturanın ayında `dahilDegil` olarak ayrıca düşülür.
 * İade fişi (eksi tutar) indirilecek KDV'yi azaltır; süresi dolmaz. İade faturası da kestiysem ikisi bir kez sayılır.
 *
 * fisler: döneme giren fişlerin yanında hedef ay tarihli bütün fişler ve geç gelen fişlerin günlerindeki öteki fişler de
 * verilmelidir (bkz. kdvFisFiltresi, eskiFisGunleri); döneme girmeyenler yalnızca eşleştirmede kullanılır.
 *
 * oncekiGelen: devreden fişlerin kendi aylarındaki gelen e-Faturalar (bkz. devredenFisAylari). Bu faturaların KDV'si
 * kendi aylarında sayıldığı için burada toplanmaz; yalnızca o aydan devreden fişin aynı alışveriş olup olmadığına
 * bakmak için kullanılır. Verilmezse geç gönderilen bir fişin KDV'si e-Faturasıyla birlikte iki kez indirilir.
 */
export function kdvAyHesapla(...girdi: Parameters<typeof kdvAyAyrintisi>): KdvAy {
  return kdvAyAyrintisi(...girdi).ozet;
}

/** KDV ekranındaki her tutarın arkasındaki fiş ve faturalar (tutara dokununca listelenir) */
export interface KdvListeleri {
  /** Kestiğim satış faturaları */
  satis: EFatura[];
  /** Kestiğim iade faturaları */
  iade: EFatura[];
  gelen: EFatura[];
  /** Hesaba katılan fişler, fişin tarihinin ayına (YYYY-MM) göre */
  fisler: Record<string, ReceiptRecord[]>;
  /** Gelen bir e-Faturayla aynı alışveriş olduğu için sayılmayan fişler */
  eslesen: ReceiptRecord[];
  suresiGecen: ReceiptRecord[];
  kdvDisi: ReceiptRecord[];
  /** Hesaba katılan ama bir kısmı kişisel olan fişler */
  kisisel: ReceiptRecord[];
  /** e-Faturasının KDV'si indirilmeyen (işaretli ya da kısmen kişisel) fişler */
  dahilDegil: ReceiptRecord[];
  /** Toplamdan hariç tutulan olağan dışı faturalar */
  haric: EFatura[];
}

/** kdvAyHesapla ile aynı hesap; ayrıca tutarları oluşturan listeleri de verir */
export function kdvAyAyrintisi(
  gelenListe: EFatura[],
  gidenListe: EFatura[],
  fisler: ReceiptRecord[],
  haric: ReadonlySet<string> = new Set(),
  hedefAy?: string,
  simdikiAy?: string,
  oncekiGelen: EFatura[] = [],
  oncekiGiden: EFatura[] = [],
): { ozet: KdvAy; listeler: KdvListeleri } {
  const gelen = tekilFaturalar(gelenListe);
  const giden = tekilFaturalar(gidenListe);
  const gecerli = (f: EFatura) => !f.iptal && !f.taslak && f.paraBirimi === 'TRY' && !haric.has(f.ettn.toLowerCase());

  const satis = giden.filter((f) => gecerli(f) && f.tip !== 'IADE');
  const iadeler = giden.filter((f) => gecerli(f) && f.tip === 'IADE');
  const faturada = round2(satis.reduce((t, f) => t + (f.kdv ?? 0), 0));
  const tevkifat = round2(satis.reduce((t, f) => t + (f.tevkifat ?? 0), 0));

  const gelenGecerli = gelen.filter(gecerli);
  const gelenKdv = round2(gelenGecerli.reduce((t, f) => t + (f.kdv ?? 0), 0));

  const ay = hedefAy || gelenGecerli[0]?.tarih?.slice(0, 7) || satis[0]?.tarih?.slice(0, 7) || iadeler[0]?.tarih?.slice(0, 7);
  const nowMonth = simdikiAy ?? (hedefAy ? simdikiIstanbulAyi() : (ay || simdikiIstanbulAyi()));
  const gecerliFisler = ay ? fisler.filter((f) => fisAyaAitMi(f, ay, nowMonth)) : fisler;

  // Eşleşme aynı gün ister; bu yüzden önceki ayların faturaları bu ayın fişleriyle karışmaz
  const eslesmeler = eslestir(fisler, [...gelenGecerli, ...oncekiGelen.filter(gecerli)], [...iadeler, ...oncekiGiden.filter(gecerli)]);
  const listeler: KdvListeleri = {
    satis,
    iade: iadeler,
    gelen: gelenGecerli,
    fisler: {},
    eslesen: [],
    suresiGecen: [],
    kdvDisi: [],
    kisisel: [],
    dahilDegil: [],
    haric: [...gelen, ...giden].filter((f) => !f.iptal && !f.taslak && haric.has(f.ettn.toLowerCase())),
  };
  let eslesen = 0;
  let buAyKdv = 0;
  const suresiGecen = { kdv: 0, adet: 0 };
  const kdvDisi = { kdv: 0, adet: 0 };
  const faaliyetDisi = { kdv: 0, adet: 0 };
  const kisisel = { kdv: 0, adet: 0 };
  let faaliyetKismen = 0;
  let buAyAdet = 0;
  const devredenMap = new Map<string, { kdv: number; adet: number }>();

  for (const fis of gecerliFisler) {
    if (ay && !iadeMi(fis) && kdvSuresiGecti(fis.tarih, ay)) {
      suresiGecen.kdv = round2(suresiGecen.kdv + (fis.toplam_kdv ?? 0));
      suresiGecen.adet += 1;
      listeler.suresiGecen.push(fis);
      continue;
    }
    if (eslesmeler.has(fis.id)) {
      eslesen += 1;
      listeler.eslesen.push(fis);
      continue;
    }
    const fisAy = (fis.tarih || '').slice(0, 7);
    // Eşleştirmeden sonra: e-Faturası olan fişin indirilmeyecek kısmı faturanın ayında dahilDegil ile düşülür
    if (isaretli(fis, KDV_DISI)) {
      kdvDisi.kdv = round2(kdvDisi.kdv + (fis.toplam_kdv ?? 0));
      kdvDisi.adet += 1;
      listeler.kdvDisi.push(fis);
      continue;
    }
    const kdv = indirilecekFisKdv(fis);
    const ozel = kisiselTutarlar(fis);
    if (ozel.tutar) {
      kisisel.kdv = round2(kisisel.kdv + ozel.kdv);
      kisisel.adet += 1;
      listeler.kisisel.push(fis);
    }
    if (isaretli(fis, FAALIYET_DISI)) {
      faaliyetDisi.kdv = round2(faaliyetDisi.kdv + kdv);
      faaliyetDisi.adet += 1;
    } else if (kismenFaaliyetDisi(fis) && !ozel.tutar) faaliyetKismen += 1;
    (listeler.fisler[fisAy] ??= []).push(fis);
    if (ay && fisAy && fisAy < ay) {
      const prev = devredenMap.get(fisAy) || { kdv: 0, adet: 0 };
      devredenMap.set(fisAy, { kdv: round2(prev.kdv + kdv), adet: prev.adet + 1 });
    } else {
      buAyKdv += kdv;
      buAyAdet += 1;
    }
  }

  // Bu ayın faturalarından indirilmeyecekler: fişi hangi döneme düşerse düşsün, KDV faturanın ayında sayıldığı için burada
  const dahilDegil = { kdv: 0, adet: 0 };
  const buAyFatura = new Set<EFatura>([...gelenGecerli, ...iadeler]);
  const bakilan = new Set<string>();
  for (const fis of fisler) {
    const es = eslesmeler.get(fis.id);
    if (!es || !buAyFatura.has(es.fatura) || bakilan.has(fis.id)) continue;
    bakilan.add(fis.id);
    const faturaKdv = es.fatura.kdv ?? 0;
    const cikan = isaretli(fis, KDV_DISI) ? faturaKdv : Math.min(faturaKdv, kisiselTutarlar(fis).kdv);
    if (!cikan) continue;
    // İade faturası indirilecekten düşülmüştü; alışı hiç indirilmediyse geri eklenir
    dahilDegil.kdv = round2(dahilDegil.kdv + (es.yon === 'giden' ? -cikan : cikan));
    dahilDegil.adet += 1;
    listeler.dahilDegil.push(fis);
  }
  const dovizli = [...gelen, ...giden].filter((f) => !f.iptal && !f.taslak && f.paraBirimi !== 'TRY').length;

  const devredenler: DevredenKdvKalemi[] = [...devredenMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mAy, val]) => {
      const etiket = devredenEtiketi(mAy, ay);
      const mIdx = Number(mAy.slice(5, 7)) - 1;
      const ayAdi = ay && mAy.slice(0, 4) === ay.slice(0, 4)
        ? AY_ISIMLERI[mIdx] ?? mAy
        : `${AY_ISIMLERI[mIdx] ?? mAy} ${mAy.slice(0, 4)}`;
      return {
        ay: mAy,
        ayAdi,
        etiket,
        kdv: round2(val.kdv),
        adet: val.adet,
      };
    });

  const devredenKdv = round2(devredenler.reduce((acc, d) => acc + d.kdv, 0));
  const devredenAdet = devredenler.reduce((acc, d) => acc + d.adet, 0);
  buAyKdv = round2(buAyKdv);
  const fisKdv = round2(buAyKdv + devredenKdv);
  const fisAdet = buAyAdet + devredenAdet;

  const iadeKdv = round2(iadeler.reduce((t, f) => t + (f.kdv ?? 0), 0));
  const beyan = round2(faturada - tevkifat);
  const dusulebilir = round2(gelenKdv + fisKdv - iadeKdv - dahilDegil.kdv);
  const gidenEksik = [...satis, ...iadeler].filter((f) => typeof f.kdv !== 'number').length;
  const ozet: KdvAy = {
    kestigim: { faturada, tevkifat, beyan, adet: satis.length },
    iade: { kdv: iadeKdv, adet: iadeler.length },
    gelenEfatura: { kdv: gelenKdv, adet: gelenGecerli.length, eksik: gelenGecerli.filter((f) => typeof f.kdv !== 'number').length },
    fis: {
      kdv: fisKdv,
      adet: fisAdet,
      eslesen,
      ...(suresiGecen.adet > 0 ? { suresiGecen } : {}),
      ...(kdvDisi.adet > 0 ? { kdvDisi } : {}),
      ...(faaliyetDisi.adet > 0 ? { faaliyetDisi } : {}),
      ...(faaliyetKismen > 0 ? { faaliyetKismen } : {}),
      ...(kisisel.adet > 0 ? { kisisel } : {}),
      ...(devredenler.length > 0
        ? {
            buAyKdv,
            buAyAdet,
            devredenler,
            devredenKdv,
            devredenAdet,
          }
        : {}),
    },
    ...(dahilDegil.adet > 0 ? { dahilDegil } : {}),
    ...(dovizli > 0 ? { dovizli } : {}),
    ...(gidenEksik > 0 ? { gidenEksik } : {}),
    dusulebilir,
    sonuc: round2(beyan - dusulebilir),
  };
  return { ozet, listeler };
}
