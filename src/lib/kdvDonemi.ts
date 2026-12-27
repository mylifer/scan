import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import { ayAdiYil } from './ayAdi';
import { devredenFisAylari, devredenIadeAylari, eskiFisGunleri, kdvFisFiltresi, simdikiIstanbulAyi } from './kdvAy';
import { oncekiGelenleriGetir } from './kdvYukle';

/**
 * Bir dönemin KDV hesabı için gereken fişler: döneme girenler, hedef ay tarihli bütün fişler ve geç gönderilen fişlerin
 * günlerindeki öteki fişler (eşleştirme için; hesap döneme girmeyenleri kendisi ayırır).
 */
export async function kdvFisleriGetir(
  hedefAy: string,
  kaynak: { filtre: (or: string) => Promise<ReceiptRecord[]>; gunler: (gunler: string[]) => Promise<ReceiptRecord[]> },
  simdikiAy: string = simdikiIstanbulAyi(),
): Promise<ReceiptRecord[]> {
  const ilk = await kaynak.filtre(kdvFisFiltresi(hedefAy, simdikiAy));
  const gunler = eskiFisGunleri(ilk, hedefAy, simdikiAy);
  const m = new Map(ilk.map((r) => [r.id, r]));
  if (gunler.length) for (const r of await kaynak.gunler(gunler)) if (!m.has(r.id)) m.set(r.id, r);
  return [...m.values()];
}

export type FaturaYonu = 'gelen' | 'giden';

/** uyari: QNB'nin "liste eksik olabilir" uyarısı */
export interface FaturaListesi {
  faturalar: EFatura[];
  uyari?: string;
}

/** Bir ayın e-Faturaları; ne QNB'den ne kayıttan alınabildiyse null */
export type DonemKaynagi = (yon: FaturaYonu, ay: string) => Promise<FaturaListesi | null>;

/** Geç gönderilen fişlerin aylarındaki e-Faturalar; eksikAylar: ne QNB'den ne de kayıttan alınabilen aylar */
export interface OncekiFaturalar {
  gelen: EFatura[];
  giden: EFatura[];
  eksikAylar: string[];
}

export const ONCEKI_YOK: OncekiFaturalar = { gelen: [], giden: [], eksikAylar: [] };

/** Alış fişleri için o ayların gelen, iade fişleri için giden faturaları. Hiçbir zaman hata fırlatmaz. */
export async function oncekiFaturalariGetir(
  fisler: ReceiptRecord[],
  hedefAy: string,
  kaynak: {
    getir: (yon: FaturaYonu, ay: string) => Promise<FaturaListesi>;
    kayitli: (yon: FaturaYonu, ay: string) => Promise<EFatura[] | null> | EFatura[] | null;
  },
): Promise<OncekiFaturalar> {
  const al = (yon: FaturaYonu, aylar: string[]) => oncekiGelenleriGetir<EFatura>(aylar, { getir: (m) => kaynak.getir(yon, m), kayitli: (m) => kaynak.kayitli(yon, m) });
  const gelen = await al('gelen', devredenFisAylari(fisler, hedefAy));
  const giden = await al('giden', devredenIadeAylari(fisler, hedefAy));
  return { gelen: gelen.faturalar, giden: giden.faturalar, eksikAylar: [...new Set([...gelen.eksikAylar, ...giden.eksikAylar])].sort() };
}

/** Önceki ayların faturaları alınamadıysa: sessizce fazla KDV gösterilmesin */
export const eksikEslesmeNotu = (eksikAylar: readonly string[]) =>
  eksikAylar.length
    ? `${eksikAylar.map(ayAdiYil).join(', ')} e-Faturaları tam alınamadı. O aylardan geç gönderdiğiniz fişlerin e-Faturası da varsa KDV'si iki kez sayılmış olabilir; yenileyip tekrar bakın.`
    : null;

/** Bir KDV döneminin bütün girdileri (ay kapanışı ve muhasebe paketi; mobil ve web ortak) */
export interface KdvDonemi {
  ay: string;
  fisler: ReceiptRecord[];
  gelen: EFatura[];
  giden: EFatura[];
  /** Geç gönderilen fişlerin kendi aylarındaki e-Faturalar (aynı alışveriş iki kez sayılmasın) */
  onceki: OncekiFaturalar;
  /** Gelen ve giden listeler (önceki ayların eşleştirme listeleri dahil) tam alınabildi mi */
  efaturaTamam: boolean;
}

/** null dönen dönem kaynağını oncekiFaturalariGetir'e uyarlar (alınamayan ay eksik sayılır) */
export const listeKaynagi = (donem: DonemKaynagi) => ({
  getir: async (yon: FaturaYonu, m: string) => {
    const f = await donem(yon, m);
    if (!f) throw new Error('alınamadı');
    return f;
  },
  kayitli: () => null,
});

export async function kdvDonemiGetir(
  ay: string,
  kaynak: {
    fisler: (ay: string) => Promise<ReceiptRecord[]>;
    donem: DonemKaynagi;
  },
): Promise<KdvDonemi> {
  const [fisler, gelen] = await Promise.all([kaynak.fisler(ay), kaynak.donem('gelen', ay)]);
  const giden = await kaynak.donem('giden', ay);
  const onceki = await oncekiFaturalariGetir(fisler, ay, listeKaynagi(kaynak.donem));
  return {
    ay,
    fisler,
    gelen: gelen?.faturalar ?? [],
    giden: giden?.faturalar ?? [],
    onceki,
    efaturaTamam: !!gelen && !!giden && !gelen.uyari && !giden.uyari && !onceki.eksikAylar.length,
  };
}
