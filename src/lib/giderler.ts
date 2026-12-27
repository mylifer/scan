import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { Kategori, ReceiptRecord } from '../types/receipt';
import { eslestir, tekilFaturalar, type Yon } from './eslestirme';
import { round2 } from './format';
import { firmKey } from './search';

/**
 * Ortak giderler: fişler + gelen e-Faturalar. Aynı alışverişin hem fişi hem e-Faturası varsa bir kez sayılır
 * (KDV hesabıyla aynı eşleştirme). İptal/taslak faturalar, müşteriden gelen iadeler (satışın iptali, gider değil) ve
 * TL olmayan faturalar toplama katılmaz. İade fişleri ve benim kestiğim iade faturaları (geri verdiğim alışlar) eksi
 * tutarla girer. Kişisel kısım toplamda kalır.
 */
export interface Gider {
  id: string;
  kaynak: 'fis' | 'efatura';
  /** Faturanın yönü: iade ettiğim alış 'giden' faturadır */
  yon: Yon;
  tarih: string;
  firma: string;
  vkn: string | null;
  kategori: Kategori;
  tutar: number;
  kdv: number;
  fis?: ReceiptRecord;
  /** kaynak 'fis' iken: aynı alışverişin e-Faturası */
  fatura?: EFatura;
}

export interface GiderListesi {
  giderler: Gider[];
  toplam: number;
  kdv: number;
  fisAdet: number;
  faturaAdet: number;
  /** Hem fişi hem e-Faturası olduğu için bir kez sayılanlar */
  eslesen: number;
  /** TL olmadığı için toplama katılmayan faturalar */
  dovizli: number;
}

export const VARSAYILAN_KATEGORI: Kategori = 'diğer';

type Satici = Pick<EFatura, 'vkn' | 'unvan'>;

/** Satıcının kategori anahtarı: VKN/TCKN, yoksa sadeleştirilmiş adı */
export function saticiAnahtari(f: Satici): string {
  const vkn = (f.vkn ?? '').replace(/\D/g, '');
  if (vkn.length === 10 || vkn.length === 11) return vkn;
  return firmKey(f.unvan).slice(0, 120) || 'bilinmeyen';
}

export type SaticiKategorileri = ReadonlyMap<string, Kategori>;

/** Aynı satıcının fişlerinden öğrenilen kategoriler (VKN ve firma adıyla); en yeni fiş geçerlidir. Satırlar yeniden eskiye sıralıdır. */
export function ogrenilenKategoriler(satirlar: readonly { firma_adi: string; vkn?: string | null; kategori: Kategori }[]): SaticiKategorileri {
  const m = new Map<string, Kategori>();
  for (const r of satirlar) {
    if (!r.kategori || r.kategori === VARSAYILAN_KATEGORI) continue;
    for (const k of [(r.vkn ?? '').trim(), firmKey(r.firma_adi)]) if (k && !m.has(k)) m.set(k, r.kategori);
  }
  return m;
}

/** Faturanın kategorisi: kullanıcının seçimi → aynı satıcının fişleri → diğer */
export function faturaKategorisi(f: Satici, secilen: SaticiKategorileri, ogrenilen: SaticiKategorileri): Kategori {
  const k = saticiAnahtari(f);
  return secilen.get(k) ?? ogrenilen.get(k) ?? ogrenilen.get(firmKey(f.unvan)) ?? VARSAYILAN_KATEGORI;
}

const giderFaturasi = (f: EFatura, yon: Yon) => !f.iptal && !f.taslak && (f.tip === 'IADE') === (yon === 'giden');

export function giderleriBirlestir(
  fisler: readonly ReceiptRecord[],
  gelen: readonly EFatura[],
  secilen: SaticiKategorileri = new Map(),
  ogrenilen: SaticiKategorileri = new Map(),
  giden: readonly EFatura[] = [],
): GiderListesi {
  const gelenler = tekilFaturalar(gelen).filter((f) => giderFaturasi(f, 'gelen'));
  const iadeler = tekilFaturalar(giden).filter((f) => giderFaturasi(f, 'giden'));
  const tl = (f: EFatura) => f.paraBirimi === 'TRY';
  const adaylar = [...gelenler.filter(tl).map((f) => ({ f, yon: 'gelen' as Yon })), ...iadeler.filter(tl).map((f) => ({ f, yon: 'giden' as Yon }))];
  const dovizli = gelenler.length + iadeler.length - adaylar.length;
  const eslesmeler = eslestir(fisler, gelenler, iadeler);
  const eslesenler = new Set([...eslesmeler.values()].map((e) => e.fatura));
  const giderler: Gider[] = fisler.map((r) => {
    const es = eslesmeler.get(r.id);
    return {
      id: r.id,
      kaynak: 'fis',
      yon: es?.yon ?? 'gelen',
      tarih: r.tarih,
      firma: r.firma_adi,
      vkn: r.vkn,
      kategori: r.kategori,
      tutar: r.toplam_tutar,
      kdv: r.toplam_kdv,
      fis: r,
      ...(es ? { fatura: es.fatura } : {}),
    };
  });
  for (const { f, yon } of adaylar) {
    if (eslesenler.has(f)) continue;
    const isaret = yon === 'giden' ? -1 : 1;
    giderler.push({
      id: `efatura:${f.ettn || f.belgeNo}`,
      kaynak: 'efatura',
      yon,
      tarih: f.tarih,
      firma: f.unvan,
      vkn: f.vkn || null,
      kategori: faturaKategorisi(f, secilen, ogrenilen),
      tutar: isaret * f.tutar,
      kdv: isaret * (f.kdv ?? 0),
      fatura: f,
    });
  }
  giderler.sort((a, b) => b.tarih.localeCompare(a.tarih) || a.firma.localeCompare(b.firma, 'tr'));
  return {
    giderler,
    toplam: round2(giderler.reduce((t, g) => t + g.tutar, 0)),
    kdv: round2(giderler.reduce((t, g) => t + g.kdv, 0)),
    fisAdet: fisler.length,
    faturaAdet: adaylar.length - eslesenler.size,
    eslesen: eslesenler.size,
    dovizli,
  };
}

/** Kategoriye göre toplamlar, büyükten küçüğe */
export function giderKategorileri(giderler: readonly Gider[]): { kategori: Kategori; toplam: number; adet: number }[] {
  const m = new Map<Kategori, { toplam: number; adet: number }>();
  for (const g of giderler) {
    const c = m.get(g.kategori) ?? { toplam: 0, adet: 0 };
    m.set(g.kategori, { toplam: c.toplam + g.tutar, adet: c.adet + 1 });
  }
  return [...m].map(([kategori, v]) => ({ kategori, toplam: round2(v.toplam), adet: v.adet })).sort((a, b) => b.toplam - a.toplam);
}

/** Toplamın neleri kapsadığı (ekranlarda toplamın altında) */
export function giderNotu(l: Pick<GiderListesi, 'eslesen' | 'dovizli'>, eksikAylar: number): string | null {
  const n = [
    eksikAylar ? `${eksikAylar > 1 ? `${eksikAylar} ayın ` : ''}e-Faturaları tam alınamadı; toplam eksik olabilir.` : '',
    l.eslesen ? `${l.eslesen} alışverişin hem fişi hem e-Faturası var; bir kez sayıldı.` : '',
    l.dovizli ? `${l.dovizli} dövizli fatura toplama katılmadı.` : '',
  ].filter(Boolean);
  return n.length ? n.join(' ') : null;
}

/** [from, to) aralığındaki aylar (YYYY-MM), yeniden eskiye; gelecek aylar hariç */
export function araliktakiAylar(from: string, to: string, simdikiAy: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  for (;;) {
    const ay = `${y}-${String(m).padStart(2, '0')}`;
    if (`${ay}-01` >= to || ay > simdikiAy) break;
    out.push(ay);
    if (++m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out.reverse();
}
