import type { ReceiptRecord } from '../types/receipt';

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };

/** "MİGROS Ticaret" → "migros ticaret": Türkçe büyük/küçük harf ve aksanlardan bağımsız karşılaştırma için */
export function normalizeForSearch(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşü]/g, (c) => TR[c] ?? c)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

type Searchable = Pick<ReceiptRecord, 'firma_adi' | 'toplam_tutar'> & Partial<Pick<ReceiptRecord, 'fis_no' | 'vkn' | 'notlar' | 'etiketler'>>;

/**
 * Sorgu için eşleştirici üretir: sorgu bir kez normalleştirilir, liste filtrelenirken her satırda tekrar edilmez.
 * Firma adında, notta, etiketlerde ("#proje" de olur), fiş no / VKN'de ya da tutarda (ör. "337" → ₺337,30) arar.
 * Boş sorgu her şeyle eşleşir.
 */
export function receiptMatcher(query: string): (r: Searchable) => boolean {
  const q = normalizeForSearch(query.replace(/^\s*#/, ''));
  if (!q) return () => true;
  // Tutar araması: "337", "337,3", "337.30", "1.500" gibi girdiler
  const digits = q.replace(/\s/g, '');
  const isAmount = /^[\d.,]+$/.test(digits);
  const typed = digits.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); // binlik noktalarını at
  return (r) => {
    if (normalizeForSearch(r.firma_adi).includes(q)) return true;
    if (r.notlar && normalizeForSearch(r.notlar).includes(q)) return true;
    if (r.etiketler?.some((t) => normalizeForSearch(t).includes(q))) return true;
    if (!isAmount) return false;
    // Fiş no ve VKN rakamla aranır (tutarla aynı girdi biçimi)
    if (/^\d{3,}$/.test(digits) && (r.fis_no?.includes(digits) || r.vkn?.includes(digits))) return true;
    const amount = Math.abs(r.toplam_tutar).toFixed(2); // "1500.00"
    return amount.startsWith(typed) || amount.replace('.', ',').startsWith(digits);
  };
}

export function matchesReceipt(r: Searchable, query: string): boolean {
  return receiptMatcher(query)(r);
}

const FIRM_NOISE = new Set(['a', 's', 'as', 'ao', 'ltd', 'sti', 'tic', 'ticaret', 'san', 'sanayi', 've', 'anonim', 'sirketi', 'limited', 'ith', 'ihr', 'paz', 'pazarlama']);

/** "MİGROS TİCARET A.Ş." ve "Migros Tic. AŞ" → "migros": şirket türü eklerinden bağımsız firma anahtarı */
export function firmKey(name: string): string {
  return normalizeForSearch(name)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter((w) => w && !FIRM_NOISE.has(w))
    .join(' ');
}

/**
 * Kullanıcının bu firma için daha önce seçtiği kategori (en yeni fiş; `rows` yeniden eskiye sıralı).
 * Yapay zekânın tahmini yerine kullanıcının kendi tercihi kullanılsın diye.
 */
export function learnedCategoryFor<K extends string>(rows: { firma_adi: string; kategori: K }[], firmaAdi: string): K | null {
  const key = firmKey(firmaAdi);
  if (!key) return null;
  return rows.find((r) => firmKey(r.firma_adi) === key)?.kategori ?? null;
}

/** Okunan fişe, aynı firmanın önceki fişinde kullanıcının seçtiği kategoriyi uygular (yapay zekâ tahmini yerine) */
export function kategoriyiUygula<K extends string, D extends { firmaAdi: string; kategori: K; eminOlunmayanlar?: string[] }>(
  data: D,
  rows: { firma_adi: string; kategori: K }[],
): { data: D; learned: boolean } {
  const kategori = learnedCategoryFor(rows, data.firmaAdi);
  if (!kategori || kategori === data.kategori) return { data, learned: false };
  // Kategori artık kullanıcının önceki seçiminden geliyor: "emin değilim" işareti kalkar
  const eminOlunmayanlar = data.eminOlunmayanlar?.filter((f) => f !== 'kategori');
  return { data: { ...data, kategori, eminOlunmayanlar: eminOlunmayanlar?.length ? eminOlunmayanlar : undefined }, learned: true };
}
