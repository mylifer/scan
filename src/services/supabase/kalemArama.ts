import { normalizeForSearch } from '../../lib/search';
import { ITEMS_TABLE } from './receiptRows';

/** Ürün kalemlerinde arama: "toner" yazınca, içinde toner geçen fişler (mobil ve web ortak) */

/** Fiş kimliği → eşleşen ürün adları */
export type KalemEslesmeleri = ReadonlyMap<string, string[]>;

const HARF: Record<string, string> = { a: 'aâAÂ', c: 'cçCÇ', g: 'gğGĞ', i: 'iıİIî', o: 'oöOÖ', s: 'sşSŞ', u: 'uüûUÜÛ' };

/** Bu uzunluğun altındaki ya da yalnızca sayıdan oluşan aramalar ürünlerde aranmaz (her şeyle eşleşir) */
export const EN_KISA_KALEM = 3;

/** Türkçe harf ve büyük/küçük harf farkını yok sayan arama kalıbı; aranmayacaksa null */
export function kalemKalibi(query: string): string | null {
  const q = normalizeForSearch(query);
  if (q.length < EN_KISA_KALEM || !/\p{L}/u.test(q) || q.startsWith('#')) return null;
  return [...q].map((h) => (HARF[h] ? `[${HARF[h]}]` : /[\p{L}\p{N}]/u.test(h) ? h : h === ' ' ? '\\s+' : `\\${h}`)).join('');
}

interface Sorgu {
  from(t: string): {
    select(c: string): {
      filter(c: string, op: string, v: string): { limit(n: number): PromiseLike<{ data: { receipt_id: string; ad: string }[] | null; error: { message: string } | null }> };
    };
  };
}

/** Kurulum (009) yoksa ya da alınamazsa boş döner: arama diğer alanlarda sürer */
export async function kalemAra(client: { from(t: string): unknown }, query: string): Promise<KalemEslesmeleri> {
  const kalip = kalemKalibi(query);
  const out = new Map<string, string[]>();
  if (!kalip) return out;
  try {
    const { data, error } = await (client as unknown as Sorgu).from(ITEMS_TABLE).select('receipt_id,ad').filter('ad', 'imatch', kalip).limit(1000);
    if (error) return out;
    for (const r of data ?? []) {
      const l = out.get(r.receipt_id);
      if (l) l.push(r.ad);
      else out.set(r.receipt_id, [r.ad]);
    }
  } catch {
    // çevrimdışı
  }
  return out;
}

/** "3 fiş, içindeki ürünlerden bulundu: TONER 85A, …" */
export function kalemNotu(e: KalemEslesmeleri, gorunen: readonly { id: string }[]): string | null {
  const bulunan = gorunen.filter((r) => e.has(r.id));
  if (!bulunan.length) return null;
  const adlar = [...new Set(bulunan.flatMap((r) => e.get(r.id)!))];
  return `${bulunan.length} fiş, içindeki ürünlerden bulundu: ${adlar.slice(0, 3).join(', ')}${adlar.length > 3 ? '…' : ''}`;
}
