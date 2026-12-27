import type { FisKalemi, KisiselKisim, ReceiptRecord } from '../types/receipt';
import { isaretli, KDV_DISI } from './fisIsareti';
import { KDV_PAYI } from './fisTutarlilik';
import { round2 } from './format';
import { type Dilim, DILIMLER, gercekOran, icindekiKdv, kdvninBrutu, type KdvTutarlari, kdvTutarlari } from './kdvOrani';

/**
 * Fişin kişisel kısmı: KDV dilimine göre KDV dahil tutarlar. Toplam giderde ve bütçede durur; KDV indirimine ve
 * tahmini kâra katılmaz. İade fişinde kişisel kısım yoktur.
 */
export type KisiselDilim = 0 | Dilim;
export const KISISEL_DILIMLER: readonly KisiselDilim[] = [20, 10, 1, 0];
export const kisiselAnahtar = (d: KisiselDilim) => `t${d}` as 't0' | 't1' | 't10' | 't20';

/** Tek dilimdeki yuvarlama payı: bu kadar fark "o dilimin tamamı" sayılır */
const KURUS = 0.0101;

const sayi = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? round2(v) : 0);

/** Veritabanından ya da yedekten gelen değeri doğrular; kişisel tutar yoksa null */
export function kisiselOku(v: unknown): KisiselKisim | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const k: KisiselKisim = { t0: sayi(o.t0), t1: sayi(o.t1), t10: sayi(o.t10), t20: sayi(o.t20) };
  if (!(k.t0 + k.t1 + k.t10 + k.t20)) return null;
  const kalemler = Array.isArray(o.kalemler) ? [...new Set(o.kalemler.filter((i): i is number => Number.isInteger(i) && (i as number) >= 0))].sort((a, b) => a - b) : [];
  return kalemler.length ? { ...k, kalemler } : k;
}

/** Bir dilimdeki kişisel tutarın KDV'si. Dilimin tamamı kişiselse fişteki KDV'nin aynısıdır (yuvarlama artığı kalmaz). */
export function kisiselDilimKdv(brut: number, dilimKdv: number, oran: number): number {
  if (!(brut > 0) || !(dilimKdv > 0)) return 0;
  const kdv = round2(icindekiKdv(brut, oran));
  return dilimKdv - kdv <= KURUS ? dilimKdv : kdv;
}

type KisiselliFis = Pick<ReceiptRecord, 'tarih' | 'toplam_tutar' | 'kdv_yuzde1' | 'kdv_yuzde10' | 'kdv_yuzde20'> & Partial<Pick<ReceiptRecord, 'kisisel'>>;

/** Fişin kişisel kısmının KDV dahil tutarı ve KDV'si (yoksa 0). Fişteki tutarları aşamaz. */
export function kisiselTutarlar(r: KisiselliFis): { tutar: number; kdv: number } {
  const k = r.kisisel;
  if (!k || r.toplam_tutar <= 0) return { tutar: 0, kdv: 0 };
  const dilimler = kdvTutarlari(r);
  const kdv = round2(DILIMLER.reduce((t, d) => t + kisiselDilimKdv(k[kisiselAnahtar(d)], dilimler[d], gercekOran(d, r.tarih)), 0));
  return { tutar: Math.min(r.toplam_tutar, round2(k.t0 + k.t1 + k.t10 + k.t20)), kdv };
}

/** Fişin indirilebilecek KDV'si: "KDV'ye dahil değil" işaretliyse 0, kişisel kısmı varsa onun KDV'si çıkarılmış hâli */
export function indirilecekFisKdv(r: KisiselliFis & Pick<ReceiptRecord, 'toplam_kdv'> & Partial<Pick<ReceiptRecord, 'etiketler'>>): number {
  if (isaretli(r, KDV_DISI)) return 0;
  return round2(r.toplam_kdv - kisiselTutarlar(r).kdv);
}

/** İşaretli ya da kişisel olduğu için KDV hesabına girmeyen tutar: özetlerdeki "KDV alacağı" bu kadar azdır */
export const kdvDisiToplam = (rows: readonly Parameters<typeof indirilecekFisKdv>[0][]) =>
  round2(rows.reduce((t, r) => t + (r.toplam_kdv - indirilecekFisKdv(r)), 0));

/** Dilimde kişisel olabilecek en büyük KDV dahil tutar (yuvarlama payıyla) */
export function dilimTavani(d: KisiselDilim, toplam: number, kdv: KdvTutarlari, tarih: string): number {
  const brut = (x: Dilim) => (kdv[x] ? kdvninBrutu(kdv[x], gercekOran(x, tarih)) : 0);
  if (d !== 0) return kdv[d] ? Math.min(toplam, round2(brut(d) + kdvninBrutu(KDV_PAYI[d], gercekOran(d, tarih)))) : 0;
  const kalan = toplam - DILIMLER.reduce((t, x) => t + brut(x), 0);
  const pay = 0.05 + DILIMLER.reduce((t, x) => t + (kdv[x] ? kdvninBrutu(KDV_PAYI[x], gercekOran(x, tarih)) : 0), 0);
  return Math.max(0, round2(kalan + pay));
}

/** Seçilen ürünlerin dilimlere göre toplamı; oransiz: KDV oranı okunamadığı için dilime yazılamayanlar */
export function kalemlerdenKisisel(kalemler: readonly FisKalemi[], secili: readonly number[], tarih: string): { tutarlar: KisiselKisim; oransiz: number } {
  const t: Record<'t0' | 't1' | 't10' | 't20', number> = { t0: 0, t1: 0, t10: 0, t20: 0 };
  let oransiz = 0;
  for (const i of secili) {
    const k = kalemler[i];
    if (!k) continue;
    const d = DILIMLER.find((x) => x === k.kdvOrani || gercekOran(x, tarih) === k.kdvOrani);
    if (!d) oransiz += 1;
    else t[kisiselAnahtar(d)] += k.tutar;
  }
  const y = (n: number) => Math.max(0, round2(n));
  return { tutarlar: { t0: 0, t1: y(t.t1), t10: y(t.t10), t20: y(t.t20), ...(secili.length ? { kalemler: [...secili].sort((a, b) => a - b) } : {}) }, oransiz };
}

/** Kayıtlı ürün seçimi hâlâ tutarlarla uyuşuyor mu (fotoğraf yeniden okunduysa ürünler değişmiş olabilir) */
export function gecerliSecim(k: KisiselKisim | null | undefined, kalemler: readonly FisKalemi[], tarih: string): number[] {
  if (!k?.kalemler?.length) return [];
  const { tutarlar } = kalemlerdenKisisel(kalemler, k.kalemler, tarih);
  return k.kalemler.every((i) => i < kalemler.length) && (['t1', 't10', 't20'] as const).every((a) => tutarlar[a] === k[a]) ? k.kalemler : [];
}
