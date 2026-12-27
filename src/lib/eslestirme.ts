import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';

/**
 * Aynı alışverişin hem fişi hem e-Faturası olabilir; bir kez sayılması için ikisi eşleştirilir. KDV, giderler ve
 * tahmini kâr bu tek kuralı kullanır, böylece aynı fiş bir ekranda sayılıp ötekinde sayılmamazlık etmez.
 *
 * - Alış fişi yalnızca gelen (iade olmayan) faturayla, iade fişi yalnızca benim kestiğim iade faturasıyla eşleşir.
 * - Aynı gün, tutar farkı en çok 5 kuruş, iki tarafta da VKN varsa aynı VKN.
 * - Bir fatura en çok bir fişle eşleşir. Birden çok aday varsa önce VKN'si aynı olan, sonra belge numarası aynı olan,
 *   sonra tutarı en yakın olan; hâlâ eşitse kimlik sırası. Sonuç fişlerin geliş sırasına bağlı değildir.
 */
export type Yon = 'gelen' | 'giden';
export interface Eslesme {
  fatura: EFatura;
  yon: Yon;
}

const PAY = 0.05 + 1e-6;

/** Faturanın kimliği; ne ETTN'si ne belge numarası varsa null (böyle iki fatura aynı sayılmaz) */
const kimlik = (f: EFatura) => (f.ettn || (f.belgeNo ? `${f.belgeNo}|${f.vkn}|${f.tarih}` : '')).toLowerCase() || null;

/** Aynı fatura listede iki kez gelirse (ay sınırı, yeniden sorgu) bir kez sayılır */
export function tekilFaturalar(liste: readonly EFatura[]): EFatura[] {
  const gorulen = new Set<string>();
  return liste.filter((f) => {
    const k = kimlik(f);
    if (!k) return true;
    if (gorulen.has(k)) return false;
    gorulen.add(k);
    return true;
  });
}

/** Fiş ile fatura aynı alışveriş olabilir mi (tek çift için; seçim eslestir'de yapılır) */
export function ayniAlisveris(fis: Pick<ReceiptRecord, 'tarih' | 'toplam_tutar' | 'vkn'>, f: Pick<EFatura, 'tarih' | 'tutar' | 'vkn'>): boolean {
  if (fis.tarih !== f.tarih) return false;
  if (Math.abs(Math.abs(fis.toplam_tutar) - f.tutar) > PAY) return false;
  const v1 = (fis.vkn ?? '').trim();
  const v2 = (f.vkn ?? '').trim();
  return !v1 || !v2 || v1 === v2;
}

/** Eşleşmeye girebilen faturalar: iptal, taslak ve dövizli olanlar girmez */
const aday = (f: EFatura) => !f.iptal && !f.taslak && f.paraBirimi === 'TRY';

/** Fiş kimliği → eşleştiği fatura */
export function eslestir(fisler: readonly ReceiptRecord[], gelen: readonly EFatura[], giden: readonly EFatura[] = []): Map<string, Eslesme> {
  const gunler = new Map<string, (Eslesme & { k: string })[]>();
  const gorulen = new Set<string>();
  let sayac = 0;
  const ekle = (f: EFatura, yon: Yon) => {
    const k = kimlik(f) ?? `~${f.vkn}|${f.tarih}|${f.tutar}|${sayac++}`;
    if (!aday(f) || (f.tip === 'IADE') !== (yon === 'giden') || gorulen.has(k)) return;
    gorulen.add(k);
    const g = gunler.get(f.tarih);
    if (g) g.push({ fatura: f, yon, k });
    else gunler.set(f.tarih, [{ fatura: f, yon, k }]);
  };
  for (const f of gelen) ekle(f, 'gelen');
  for (const f of giden) ekle(f, 'giden');

  const ciftler: { id: string; e: Eslesme & { k: string }; sira: [number, number, number] }[] = [];
  const fisGorulen = new Set<string>();
  for (const r of fisler) {
    if (fisGorulen.has(r.id)) continue;
    fisGorulen.add(r.id);
    const yon: Yon = r.toplam_tutar < 0 ? 'giden' : 'gelen';
    for (const e of gunler.get(r.tarih) ?? []) {
      if (e.yon !== yon || !ayniAlisveris(r, e.fatura)) continue;
      const vknAyni = !!(r.vkn ?? '').trim() && (r.vkn ?? '').trim() === (e.fatura.vkn ?? '').trim();
      const noAyni = !!r.fis_no && r.fis_no.trim().toUpperCase() === (e.fatura.belgeNo ?? '').trim().toUpperCase();
      ciftler.push({ id: r.id, e, sira: [vknAyni ? 0 : 1, noAyni ? 0 : 1, Math.round(Math.abs(Math.abs(r.toplam_tutar) - e.fatura.tutar) * 100)] });
    }
  }
  ciftler.sort(
    (a, b) => a.sira[0] - b.sira[0] || a.sira[1] - b.sira[1] || a.sira[2] - b.sira[2] || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.e.k < b.e.k ? -1 : a.e.k > b.e.k ? 1 : 0),
  );
  const out = new Map<string, Eslesme>();
  const kullanilan = new Set<string>();
  for (const { id, e } of ciftler) {
    if (out.has(id) || kullanilan.has(e.k)) continue;
    kullanilan.add(e.k);
    out.set(id, { fatura: e.fatura, yon: e.yon });
  }
  return out;
}

/** İade fişi mi (tutarları eksi kaydedilir) */
export const iadeMi = (r: Pick<ReceiptRecord, 'toplam_tutar'>) => r.toplam_tutar < 0;
