import { MAX_FAALIYET, temizFaaliyet } from '../../supabase/functions/_shared/faaliyet';

export { MAX_FAALIYET };

/**
 * Kullanıcıya özel küçük kayıtlar (user_extras, 010–012 kurulumları); mobil ve web ortak kullanır:
 * son KDV beyannamesinden devreden tutar, son indirilen yedeğin tarihi, kullanıcının faaliyeti ve
 * toplamlardan hariç tutulan olağan dışı faturalar.
 */

type Sonuc<T> = PromiseLike<{ data: T; error: { code?: string; message: string } | null }>;
interface Sorgu {
  from(table: string): {
    select(columns: string): { eq(column: string, value: string): { maybeSingle(): Sonuc<Record<string, unknown> | null> } };
    upsert(row: Record<string, unknown>, options: { onConflict: string }): Sonuc<unknown>;
  };
}
/** Supabase istemcisi; mobil ve web farklı supabase-js kopyası kullandığı için yalnızca `from` aranır */
export interface ExtrasIstemcisi {
  from(table: string): unknown;
}
const sorgu = (c: ExtrasIstemcisi) => c as unknown as Sorgu;

const TABLE = 'user_extras';
const tabloYok = (code?: string) => code === 'PGRST205' || code === '42P01';
const sutunYok = (code?: string) => code === '42703' || code === 'PGRST204';

/** Beyannamede "sonraki döneme devreden KDV": ay = beyannamenin dönemi (YYYY-MM) */
export interface DevredenKayit {
  ay: string;
  tutar: number;
}

export interface UserExtras {
  devreden: DevredenKayit | null;
  /** Son tam yedeğin indirildiği an (ISO) */
  sonYedekAt: string | null;
  /** Vergi levhasındaki faaliyet (kullanıcı yazar). null: yazılmamış; undefined: kurulum (011) yapılmamış */
  faaliyet?: string | null;
  /**
   * Toplamlardan hariç tutulan olağan dışı faturalar (bkz. lib/haricFaturalar). null: henüz kaydedilmemiş;
   * undefined: kurulum (012) yapılmamış
   */
  haric?: HaricKaydi | null;
}

/** ettnler: hariç tutulanlar (küçük harf); dahil: kullanıcı olağan dışı faturaları yine de saymak istedi */
export interface HaricKaydi {
  ettnler: string[];
  dahil: boolean;
}

const SUTUNLAR = 'kdv_devreden_ay,kdv_devreden_tutar,son_yedek_at';
/** Yeni kurulumdan eskiye: sütun yoksa bir öncekiyle okunur */
const SUTUN_KADEMELERI = [`${SUTUNLAR},faaliyet,haric_faturalar,olagandisi_dahil`, `${SUTUNLAR},faaliyet`, SUTUNLAR];

/** Kayıtları okur; kurulum (010) yapılmadıysa null. Ağ/sunucu hatasında hata fırlatır. */
export async function extrasOku(client: ExtrasIstemcisi, userId: string): Promise<UserExtras | null> {
  const oku = (sutunlar: string) => sorgu(client).from(TABLE).select(sutunlar).eq('user_id', userId).maybeSingle();
  let kademe = 0;
  let { data, error } = await oku(SUTUN_KADEMELERI[0]!);
  while (error && sutunYok(error.code) && kademe < SUTUN_KADEMELERI.length - 1) {
    kademe += 1;
    ({ data, error } = await oku(SUTUN_KADEMELERI[kademe]!));
  }
  if (error) {
    if (tabloYok(error.code)) return null;
    throw new Error(error.message);
  }
  const ay = data?.kdv_devreden_ay;
  const tutar = data?.kdv_devreden_tutar;
  return {
    devreden: typeof ay === 'string' && ay && tutar !== null && tutar !== undefined && Number.isFinite(Number(tutar)) ? { ay, tutar: Number(tutar) } : null,
    sonYedekAt: typeof data?.son_yedek_at === 'string' ? data.son_yedek_at : null,
    ...(kademe <= 1 ? { faaliyet: temizFaaliyet(data?.faaliyet) } : {}),
    ...(kademe === 0 ? { haric: haricKaydi(data?.haric_faturalar, data?.olagandisi_dahil) } : {}),
  };
}

function haricKaydi(ettnler: unknown, dahil: unknown): HaricKaydi | null {
  return Array.isArray(ettnler) ? { ettnler: ettnler.map((e) => String(e).toLowerCase()), dahil: dahil === true } : null;
}

async function yaz(client: ExtrasIstemcisi, userId: string, alanlar: Record<string, unknown>): Promise<void> {
  // Yalnızca verilen sütunlar yazılır; satırdaki diğer kayıt korunur
  const { error } = await sorgu(client)
    .from(TABLE)
    .upsert({ user_id: userId, ...alanlar, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw new Error(tabloYok(error.code) || sutunYok(error.code) ? 'Veritabanı güncellemesi henüz yapılmadı.' : error.message);
}

/** Devreden KDV kaydını yazar (null: kaldırır) */
export function devredenYaz(client: ExtrasIstemcisi, userId: string, kayit: DevredenKayit | null): Promise<void> {
  return yaz(client, userId, {
    kdv_devreden_ay: kayit?.ay ?? null,
    kdv_devreden_tutar: kayit ? Math.round(kayit.tutar * 100) / 100 : null,
  });
}

/** Faaliyeti yazar (boş: kaldırır, otomatik kontrol durur) */
export function faaliyetYaz(client: ExtrasIstemcisi, userId: string, faaliyet: string | null): Promise<void> {
  return yaz(client, userId, { faaliyet: temizFaaliyet(faaliyet) });
}

/** Hariç tutulan olağan dışı faturaları yazar (telefon ve web aynı KDV'yi göstersin) */
export function haricYaz(client: ExtrasIstemcisi, userId: string, kayit: HaricKaydi): Promise<void> {
  return yaz(client, userId, { haric_faturalar: kayit.ettnler.map((e) => e.toLowerCase()), olagandisi_dahil: kayit.dahil });
}

/** Fiş okunurken faaliyet en çok bu kadar beklenir; gelmezse fiş kontrolsüz okunur */
const FAALIYET_BEKLEME_MS = 4000;

/** Fiş okumadan hemen önce faaliyeti getirir; kurulum yoksa, yazılmamışsa ya da alınamazsa null (okuma durmaz) */
export async function okumaIcinFaaliyet(oku: () => Promise<UserExtras | null>, beklemeMs = FAALIYET_BEKLEME_MS): Promise<string | null> {
  let zaman: ReturnType<typeof setTimeout> | undefined;
  try {
    const sure = new Promise<null>((r) => {
      zaman = setTimeout(() => r(null), beklemeMs);
    });
    return (await Promise.race([oku(), sure]))?.faaliyet ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(zaman);
  }
}

/** Tam yedek indirildi: tarihini kaydeder */
export function yedekAlindiYaz(client: ExtrasIstemcisi, userId: string, at = new Date()): Promise<void> {
  return yaz(client, userId, { son_yedek_at: at.toISOString() });
}

/** Bu kadar gündür yedek alınmadıysa hatırlatılır */
export const YEDEK_HATIRLATMA_GUN = 30;

/** Son yedekten bu yana geçen tam gün; hiç yedek yoksa null */
export function yedekGunu(sonYedekAt: string | null, now = new Date()): number | null {
  const t = sonYedekAt ? Date.parse(sonYedekAt) : NaN;
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / 86_400_000)) : null;
}

/** Yedek hatırlatılsın mı: hiç alınmamış ya da süresi geçmiş (kurulum yoksa bilinmez, hatırlatılmaz) */
export function yedekGerekli(extras: UserExtras | null, now = new Date()): boolean {
  if (!extras) return false;
  const gun = yedekGunu(extras.sonYedekAt, now);
  return gun === null || gun >= YEDEK_HATIRLATMA_GUN;
}

/** "Son yedek" satırında gösterilecek metin */
export function yedekMetni(extras: UserExtras | null, now = new Date()): string | null {
  if (!extras) return null;
  const gun = yedekGunu(extras.sonYedekAt, now);
  if (gun === null) return 'Henüz alınmadı';
  return gun === 0 ? 'Bugün alındı' : `${gun} gün önce alındı`;
}
