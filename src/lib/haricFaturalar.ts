import type { HaricKaydi, UserExtras } from './userExtras';

/**
 * Olağan dışı yüksek tutarlı (yanlış kesilmiş olabilecek) giden faturalar toplamlardan hariç tutulur. Liste
 * e-Fatura özetinde belirlenir; telefon ve web aynı KDV'yi göstersin diye buluttaki kayıt (user_extras) geçerlidir.
 */
export type { HaricKaydi };

export const bosHaric = (): HaricKaydi => ({ ettnler: [], dahil: false });

/**
 * Cihazdaki ve buluttaki kaydı birleştirir. Bulutta kayıt varsa o geçerlidir; yoksa cihazdaki kayıt buluta taşınır
 * (`buluta`). Kurulum (012) yapılmadıysa ya da kayıt okunamadıysa cihazdaki kalır.
 */
export function haricBirlestir(cihaz: HaricKaydi | null, extras: UserExtras | null): { kayit: HaricKaydi; buluta: boolean } {
  if (extras?.haric) return { kayit: extras.haric, buluta: false };
  const kurulu = extras !== null && extras.haric !== undefined;
  return { kayit: cihaz ?? bosHaric(), buluta: kurulu && cihaz !== null };
}

/** Hesaba katılmayacak faturaların kümesi (kullanıcı "yine de say" dediyse boş) */
export const haricKumesi = (k: HaricKaydi | null | undefined): ReadonlySet<string> => new Set(k && !k.dahil ? k.ettnler : []);

export const ayniHaric = (a: HaricKaydi, b: HaricKaydi) => a.dahil === b.dahil && [...a.ettnler].sort().join() === [...b.ettnler].sort().join();

/** KDV ekranında gösterilecek not; hariç tutulan yoksa null */
export function haricNotu(adet: number): string | null {
  return adet ? `${adet} fatura olağan dışı yüksek tutarlı olduğu için hesaba katılmadı. e-Fatura özetinden yine de saydırabilirsiniz.` : null;
}
