import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import { FAALIYET_DISI, isaretli } from './fisIsareti';
import { eslestir, tekilFaturalar } from './eslestirme';
import { round2 } from './format';
import { kisiselTutarlar } from './kisisel';

/**
 * Tahmini kâr ve geçici vergi: yalnızca bilgi amaçlıdır. Gelir: kestiğim faturaların KDV hariç tutarı (müşteri iadeleri
 * düşülür). Gider: gelen e-Faturalar + e-Faturası olmayan fişler (KDV hariç; iade ettiğim alışlar ve fişlerin kişisel
 * kısmı düşülür).
 * Maaş, SGK, kira makbuzu, amortisman, stok ve istisnalar bilinmediği için hesapta yoktur.
 */
export type Mukellef = 'sahis' | 'sirket';
/** Geçici vergi oranları: gelir vergisi mükellefi %15, kurumlar vergisi mükellefi %25 */
export const GECICI_VERGI_ORANI: Record<Mukellef, number> = { sahis: 0.15, sirket: 0.25 };

export interface AyKari {
  ay: string;
  gelir: number;
  gider: number;
  kar: number;
}

const matrah = (f: EFatura) => f.matrah ?? Math.max(0, f.tutar - (f.kdv ?? 0) + (f.tevkifat ?? 0));

export function aylikKar(
  aylar: readonly string[],
  girdi: { giden: readonly EFatura[]; gelen: readonly EFatura[]; fisler: readonly ReceiptRecord[]; haric?: ReadonlySet<string> },
): { aylar: AyKari[]; faaliyetDisi: { adet: number; tutar: number }; dovizli: number } {
  const haric = girdi.haric ?? new Set<string>();
  const gecerli = (f: EFatura) => !f.iptal && !f.taslak && !haric.has(f.ettn.toLowerCase());
  const giden = tekilFaturalar(girdi.giden).filter(gecerli);
  const gelen = tekilFaturalar(girdi.gelen).filter(gecerli);
  const dovizli = [...giden, ...gelen].filter((f) => f.paraBirimi !== 'TRY').length;
  const m = new Map(aylar.map((ay) => [ay, { gelir: 0, gider: 0 }]));
  const ekle = (tarih: string, alan: 'gelir' | 'gider', tutar: number) => {
    const a = m.get(tarih.slice(0, 7));
    if (a) a[alan] += tutar;
  };
  for (const f of giden) if (f.paraBirimi === 'TRY') ekle(f.tarih, f.tip === 'IADE' ? 'gider' : 'gelir', f.tip === 'IADE' ? -matrah(f) : matrah(f));
  const alislar = gelen.filter((f) => f.paraBirimi === 'TRY');
  for (const f of alislar) ekle(f.tarih, f.tip === 'IADE' ? 'gelir' : 'gider', f.tip === 'IADE' ? -matrah(f) : matrah(f));
  const eslesmeler = eslestir(girdi.fisler, gelen, giden);
  const faaliyetDisi = { adet: 0, tutar: 0 };
  for (const r of girdi.fisler) {
    if (!m.has(r.tarih.slice(0, 7))) continue;
    const ozel = kisiselTutarlar(r);
    const ozelMatrah = ozel.tutar - ozel.kdv;
    if (eslesmeler.has(r.id)) {
      // Gider faturadan sayıldı; kişisel kısım oradan düşülür
      if (ozelMatrah) ekle(r.tarih, 'gider', -ozelMatrah);
      continue;
    }
    const tutar = r.toplam_tutar - r.toplam_kdv - ozelMatrah;
    ekle(r.tarih, 'gider', tutar);
    if (isaretli(r, FAALIYET_DISI)) {
      faaliyetDisi.adet += 1;
      faaliyetDisi.tutar = round2(faaliyetDisi.tutar + tutar);
    }
  }
  return {
    aylar: aylar.map((ay) => {
      const a = m.get(ay)!;
      const gelir = round2(a.gelir);
      const gider = round2(a.gider);
      return { ay, gelir, gider, kar: round2(gelir - gider) };
    }),
    faaliyetDisi,
    dovizli,
  };
}

export interface CeyrekKari {
  /** 1–4 */
  ceyrek: number;
  ad: string;
  gelir: number;
  gider: number;
  kar: number;
  /** Yılbaşından bu dönemin sonuna kadar */
  birikenKar: number;
  /** Bu dönemde ödenecek tahmini geçici vergi; 4. dönem için geçici vergi beyannamesi verilmez (null) */
  vergi: number | null;
}

const CEYREK_ADI = ['Ocak–Mart', 'Nisan–Haziran', 'Temmuz–Eylül', 'Ekim–Aralık'];

/**
 * Üç aylık dönemler. Geçici vergi yılbaşından beri biriken kâr üzerinden bulunur, önceki dönemlerde hesaplanan düşülür;
 * zarar varsa vergi çıkmaz.
 */
export function ceyrekKarlari(aylar: readonly AyKari[], mukellef: Mukellef): CeyrekKari[] {
  const oran = GECICI_VERGI_ORANI[mukellef];
  const out: CeyrekKari[] = [];
  let biriken = 0;
  let oncekiVergi = 0;
  for (let c = 1; c <= 4; c++) {
    const kendi = aylar.filter((a) => Math.ceil(Number(a.ay.slice(5, 7)) / 3) === c);
    if (!kendi.length) continue;
    const gelir = round2(kendi.reduce((t, a) => t + a.gelir, 0));
    const gider = round2(kendi.reduce((t, a) => t + a.gider, 0));
    biriken = round2(biriken + gelir - gider);
    let vergi: number | null = null;
    if (c < 4) {
      vergi = round2(Math.max(0, biriken * oran - oncekiVergi));
      oncekiVergi = round2(oncekiVergi + vergi);
    }
    out.push({ ceyrek: c, ad: CEYREK_ADI[c - 1]!, gelir, gider, kar: round2(gelir - gider), birikenKar: biriken, vergi });
  }
  return out;
}

export const KAR_UYARISI =
  'Yalnızca fiş ve faturalardan hesaplanan kaba bir tahmindir; beyanname için kullanmayın. Maaş, SGK, kira, amortisman, stok, istisna ve geçmiş yıl zararı hesapta yoktur. Kesin tutarı muhasebeciniz hesaplar.';
