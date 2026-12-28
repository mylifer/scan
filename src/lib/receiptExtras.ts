import { round2 } from './format';
import { normalizeForSearch } from './search';

/** Etiket sınırları (veritabanı kuralıyla aynı) */
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 30;
export const MAX_NOTE_LENGTH = 1000;
export const MAX_FIS_NO_LENGTH = 40;

/** "0045", "FİŞ NO: 0045" → "0045": boşluk ve "No:" gibi önekler atılır */
export function cleanFisNo(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/^\s*(f[iİı][sşŞ]\s*)?no\s*[:.]?\s*/i, '')
    .replace(/\s+/g, '')
    .slice(0, MAX_FIS_NO_LENGTH);
}

/** Fiş numaraları "0045" ile "45" aynı sayılır */
export function sameFisNo(a: string, b: string): boolean {
  const n = (s: string) => s.replace(/^0+(?=.)/, '').toLocaleUpperCase('tr-TR');
  return !!a && !!b && n(a) === n(b);
}

/** VKN/TCKN'deki boşluk, nokta, tire atılır; yalnızca rakamlar kalır */
export function cleanTaxId(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).replace(/\D/g, '');
}

/** 10 haneli vergi kimlik numarasının kontrol hanesi (Gelir İdaresi algoritması) */
export function isValidVkn(vkn: string): boolean {
  if (!/^\d{10}$/.test(vkn)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const tmp = (Number(vkn[i]) + 9 - i) % 10;
    let v = (tmp * 2 ** (9 - i)) % 9;
    if (tmp !== 0 && v === 0) v = 9;
    sum += v;
  }
  return (10 - (sum % 10)) % 10 === Number(vkn[9]);
}

/** 11 haneli TC kimlik numarasının kontrol haneleri */
export function isValidTckn(tckn: string): boolean {
  if (!/^[1-9]\d{10}$/.test(tckn)) return false;
  const d = [...tckn].map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const d10 = (((odd * 7 - even) % 10) + 10) % 10;
  const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return d[9] === d10 && d[10] === d11;
}

/** VKN (10 hane) ya da TCKN (11 hane) kontrol haneleri tutuyor mu */
export function isValidTaxId(digits: string): boolean {
  return digits.length === 10 ? isValidVkn(digits) : digits.length === 11 && isValidTckn(digits);
}

/** Kaydedilecek VKN/TCKN: geçerliyse rakamları, değilse boş (hatalı numara e-Fatura eşleştirmesini ve firma tanımayı bozar) */
export function gecerliVkn(value: unknown): string {
  const digits = cleanTaxId(value);
  return isValidTaxId(digits) ? digits : '';
}

/** Fişin kaydından sonraki mesajın eki: hatalı VKN sessizce silinmesin */
export const vknSilindiNotu = (value: string | undefined) => (value?.trim() && !gecerliVkn(value) ? ' · Hatalı VKN silindi' : '');

/** Formdaki VKN/TCKN için uyarı. Kaydı engellemez: geçersiz numara silinir, fiş VKN'siz kaydedilir (`gecerliVkn`). */
export function taxIdError(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (!/^[\d\s.-]+$/.test(v)) return 'VKN/TCKN yalnızca rakamlardan oluşmalı.';
  const digits = cleanTaxId(v);
  if (digits.length !== 10 && digits.length !== 11) return 'VKN 10, TCKN 11 haneli olmalı.';
  if (!isValidTaxId(digits)) {
    const ad = digits.length === 10 ? 'VKN' : 'TCKN';
    return `${ad} geçerli değil (kontrol hanesi tutmuyor). Düzeltmezseniz silinir, fiş ${ad} olmadan kaydedilir.`;
  }
  return null;
}

/**
 * "X projesi, #müşteri yemeği,  x projesi" → ["X projesi", "müşteri yemeği"]
 * Virgül ya da noktalı virgülle ayrılır; baştaki # atılır; tekrarlar (harf farkı gözetmeden) bir kez sayılır.
 */
export function parseTags(input: string | readonly string[]): string[] {
  const parts = typeof input === 'string' ? input.split(/[,;\n]/) : input;
  const out: string[] = [];
  for (const raw of parts) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH).trim();
    if (tag && !out.some((t) => normalizeForSearch(t) === normalizeForSearch(tag))) out.push(tag);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

/** Etiket listesini formdaki metne çevirir */
export const tagsToInput = (tags: readonly string[] | undefined) => (tags ?? []).join(', ');

/** Notu temizler (baş/son boşluk, uzunluk sınırı) */
export const cleanNote = (note: string | undefined) => (note ?? '').trim().slice(0, MAX_NOTE_LENGTH);

/** Mükerrer kontrolünde karşılaştırılan alanlar */
export interface DuplicateKey {
  toplam_tutar: number;
  fis_no?: string | null;
  vkn?: string | null;
}

/**
 * Aynı tarihli iki fiş aynı fiş mi?
 * - İkisinde de fiş no varsa: numaralar farklıysa ayrı fiş; aynıysa (VKN'ler farklı değilse) mükerrer.
 *   VKN ikisinde de varsa VKN'nin eşleşmesi yeter (tutar yanlış okunmuş olabilir); yoksa tutar da eşleşmeli.
 * - Fiş no yoksa: farklı VKN'ler ayrı firma demektir; aksi hâlde tutar eşitliğine bakılır (eski davranış).
 */
export function isLikelyDuplicate(a: DuplicateKey, b: DuplicateKey): boolean {
  return duplicateLevel(a, b) !== null;
}

/**
 * Aynı tarihli iki fişin mükerrerlik derecesi:
 * - `kesin`: fiş no ve tutar aynı, VKN'ler çelişmiyor (biri ya da ikisi boş olabilir). Kayıt engellenir.
 *   Tutar da aranır: aynı mağazanın farklı kasaları aynı gün aynı fiş numarasını verebilir.
 * - `olasi`: isLikelyDuplicate kuralına uyuyor ama kesin değil (ör. fiş no yok, yalnız tutar aynı). Uyarılır.
 * - `null`: ayrı fiş.
 */
export function duplicateLevel(a: DuplicateKey, b: DuplicateKey): 'kesin' | 'olasi' | null {
  const sameAmount = round2(a.toplam_tutar) === round2(b.toplam_tutar);
  const vknA = cleanTaxId(a.vkn ?? '');
  const vknB = cleanTaxId(b.vkn ?? '');
  const bothVkn = !!vknA && !!vknB;
  if (bothVkn && vknA !== vknB) return null;
  const fisA = a.fis_no ?? '';
  const fisB = b.fis_no ?? '';
  if (fisA && fisB) {
    if (!sameFisNo(fisA, fisB)) return null;
    if (sameAmount) return 'kesin';
    return bothVkn ? 'olasi' : null;
  }
  return sameAmount ? 'olasi' : null;
}

/** Kayıtlı fişlerdeki mükerrerlik grupları (aynı tarih + `kesin` eşleşme); her grupta en az 2 fiş, eskiden yeniye */
export function findDuplicateGroups<T extends DuplicateKey & { id: string; tarih: string; created_at?: string }>(rows: readonly T[]): T[][] {
  const byDate = new Map<string, T[]>();
  for (const r of rows) byDate.set(r.tarih, [...(byDate.get(r.tarih) ?? []), r]);
  const groups: T[][] = [];
  for (const list of byDate.values()) {
    const used = new Set<string>();
    const sorted = [...list].sort((x, y) => (x.created_at ?? '').localeCompare(y.created_at ?? ''));
    for (const r of sorted) {
      if (used.has(r.id)) continue;
      const group = [r, ...sorted.filter((o) => o.id !== r.id && !used.has(o.id) && duplicateLevel(r, o) === 'kesin')];
      if (group.length > 1) {
        group.forEach((g) => used.add(g.id));
        groups.push(group);
      }
    }
  }
  return groups;
}

/** Kayıtlı fişlerden VKN/TCKN'si kontrol hanesini tutmayanlar (boş VKN sorun sayılmaz) */
export function invalidTaxIdRows<T extends { vkn?: string | null }>(rows: readonly T[]): T[] {
  return rows.filter((r) => {
    const d = cleanTaxId(r.vkn ?? '');
    return !!d && !isValidTaxId(d);
  });
}
