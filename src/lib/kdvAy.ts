import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import { FAALIYET_DISI, isaretli, KDV_DISI, kismenFaaliyetDisi } from './fisIsareti';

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
  /** gelenEfatura.kdv + fis.kdv − iade.kdv */
  dusulebilir: number;
  /** kestigim.beyan − dusulebilir; pozitif: ödenecek, negatif: sonraki aya devreden */
  sonuc: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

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

/** Fiş ile gelen e-Fatura aynı alışveriş mi: aynı gün, tutar ±5 kuruş, iki tarafta da VKN varsa aynı VKN */
export function ayniAlisveris(fis: ReceiptRecord, f: EFatura): boolean {
  if (fis.tarih !== f.tarih) return false;
  if (Math.abs(fis.toplam_tutar - f.tutar) > 0.05) return false;
  const v1 = (fis.vkn ?? '').trim();
  const v2 = (f.vkn ?? '').trim();
  return !v1 || !v2 || v1 === v2;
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

/** En fazla bu kadar önceki ayın gelen e-Faturası devreden fişlerle eşleştirmek için getirilir (QNB yükü sınırlı) */
export const DEVREDEN_ESLESTIRME_MAX_AY = 12;

/**
 * Hedef ayın KDV'sine giren ama tarihi daha eski olan (devreden) fişlerin ayları, yeniden eskiye.
 * Bu ayların gelen e-Faturaları kdvAyHesapla'ya `oncekiGelen` olarak verilir.
 */
export function devredenFisAylari(
  fisler: Pick<ReceiptRecord, 'tarih' | 'muhasebe_gonderildi_at'>[],
  hedefAy: string,
  simdikiAy: string = simdikiIstanbulAyi(),
  max = DEVREDEN_ESLESTIRME_MAX_AY,
): string[] {
  const aylar = new Set<string>();
  for (const f of fisler) {
    const ay = (f.tarih || '').slice(0, 7);
    if (ay && ay < hedefAy && !kdvSuresiGecti(f.tarih, hedefAy) && fisAyaAitMi(f, hedefAy, simdikiAy)) aylar.add(ay);
  }
  return [...aylar].sort().reverse().slice(0, max);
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
  /** Toplamdan hariç tutulan olağan dışı faturalar */
  haric: EFatura[];
}

/** kdvAyHesapla ile aynı hesap; ayrıca tutarları oluşturan listeleri de verir */
export function kdvAyAyrintisi(
  gelen: EFatura[],
  giden: EFatura[],
  fisler: ReceiptRecord[],
  haric: ReadonlySet<string> = new Set(),
  hedefAy?: string,
  simdikiAy?: string,
  oncekiGelen: EFatura[] = []
): { ozet: KdvAy; listeler: KdvListeleri } {
  const gecerli = (f: EFatura) => !f.iptal && !f.taslak && f.paraBirimi === 'TRY' && !haric.has(f.ettn.toLowerCase());

  const satis = giden.filter((f) => gecerli(f) && f.tip !== 'IADE');
  const iadeler = giden.filter((f) => gecerli(f) && f.tip === 'IADE');
  const faturada = r2(satis.reduce((t, f) => t + (f.kdv ?? 0), 0));
  const tevkifat = r2(satis.reduce((t, f) => t + (f.tevkifat ?? 0), 0));

  const gelenGecerli = gelen.filter(gecerli);
  const gelenKdv = r2(gelenGecerli.reduce((t, f) => t + (f.kdv ?? 0), 0));

  const ay = hedefAy || gelenGecerli[0]?.tarih?.slice(0, 7) || satis[0]?.tarih?.slice(0, 7) || iadeler[0]?.tarih?.slice(0, 7);
  const nowMonth = simdikiAy ?? (hedefAy ? simdikiIstanbulAyi() : (ay || simdikiIstanbulAyi()));
  const gecerliFisler = ay ? fisler.filter((f) => fisAyaAitMi(f, ay, nowMonth)) : fisler;

  // Eşleşme aynı gün ister; bu yüzden önceki ayların faturaları bu ayın fişleriyle karışmaz
  const gorulen = new Set(gelenGecerli.map((f) => f.ettn.toLowerCase()));
  const adaylar = [...gelenGecerli];
  for (const f of oncekiGelen) {
    const k = f.ettn.toLowerCase();
    if (!gecerli(f) || gorulen.has(k)) continue;
    gorulen.add(k);
    adaylar.push(f);
  }
  const kullanildi = new Set<EFatura>();
  const listeler: KdvListeleri = {
    satis,
    iade: iadeler,
    gelen: gelenGecerli,
    fisler: {},
    eslesen: [],
    suresiGecen: [],
    kdvDisi: [],
    haric: [...gelen, ...giden].filter((f) => !f.iptal && !f.taslak && haric.has(f.ettn.toLowerCase())),
  };
  let eslesen = 0;
  let buAyKdv = 0;
  const suresiGecen = { kdv: 0, adet: 0 };
  const kdvDisi = { kdv: 0, adet: 0 };
  const faaliyetDisi = { kdv: 0, adet: 0 };
  let faaliyetKismen = 0;
  let buAyAdet = 0;
  const devredenMap = new Map<string, { kdv: number; adet: number }>();

  for (const fis of gecerliFisler) {
    if (ay && kdvSuresiGecti(fis.tarih, ay)) {
      suresiGecen.kdv = r2(suresiGecen.kdv + (fis.toplam_kdv ?? 0));
      suresiGecen.adet += 1;
      listeler.suresiGecen.push(fis);
      continue;
    }
    const es = adaylar.find((f) => !kullanildi.has(f) && ayniAlisveris(fis, f));
    if (es) {
      kullanildi.add(es);
      eslesen += 1;
      listeler.eslesen.push(fis);
      continue;
    }
    const fisAy = (fis.tarih || '').slice(0, 7);
    const kdv = fis.toplam_kdv ?? 0;
    // Eşleştirmeden sonra: e-Faturası olan fişin KDV'si zaten faturadan sayılır, buradan çıkarılmış gibi görünmesin
    if (isaretli(fis, KDV_DISI)) {
      kdvDisi.kdv = r2(kdvDisi.kdv + kdv);
      kdvDisi.adet += 1;
      listeler.kdvDisi.push(fis);
      continue;
    }
    if (isaretli(fis, FAALIYET_DISI)) {
      faaliyetDisi.kdv = r2(faaliyetDisi.kdv + kdv);
      faaliyetDisi.adet += 1;
    } else if (kismenFaaliyetDisi(fis)) faaliyetKismen += 1;
    (listeler.fisler[fisAy] ??= []).push(fis);
    if (ay && fisAy && fisAy < ay) {
      const prev = devredenMap.get(fisAy) || { kdv: 0, adet: 0 };
      devredenMap.set(fisAy, { kdv: r2(prev.kdv + kdv), adet: prev.adet + 1 });
    } else {
      buAyKdv += kdv;
      buAyAdet += 1;
    }
  }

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
        kdv: r2(val.kdv),
        adet: val.adet,
      };
    });

  const devredenKdv = r2(devredenler.reduce((acc, d) => acc + d.kdv, 0));
  const devredenAdet = devredenler.reduce((acc, d) => acc + d.adet, 0);
  buAyKdv = r2(buAyKdv);
  const fisKdv = r2(buAyKdv + devredenKdv);
  const fisAdet = buAyAdet + devredenAdet;

  const iadeKdv = r2(iadeler.reduce((t, f) => t + (f.kdv ?? 0), 0));
  const beyan = r2(faturada - tevkifat);
  const dusulebilir = r2(gelenKdv + fisKdv - iadeKdv);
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
    dusulebilir,
    sonuc: r2(beyan - dusulebilir),
  };
  return { ozet, listeler };
}
