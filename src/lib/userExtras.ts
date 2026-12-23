/**
 * Kullanıcıya özel küçük kayıtlar (user_extras, 010 kurulumu); mobil ve web ortak kullanır:
 * son KDV beyannamesinden devreden tutar ve son indirilen yedeğin tarihi.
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

/** Beyannamede "sonraki döneme devreden KDV": ay = beyannamenin dönemi (YYYY-MM) */
export interface DevredenKayit {
  ay: string;
  tutar: number;
}

export interface UserExtras {
  devreden: DevredenKayit | null;
  /** Son tam yedeğin indirildiği an (ISO) */
  sonYedekAt: string | null;
}

/** Kayıtları okur; kurulum (010) yapılmadıysa null. Ağ/sunucu hatasında hata fırlatır. */
export async function extrasOku(client: ExtrasIstemcisi, userId: string): Promise<UserExtras | null> {
  const { data, error } = await sorgu(client)
    .from(TABLE)
    .select('kdv_devreden_ay,kdv_devreden_tutar,son_yedek_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    if (tabloYok(error.code)) return null;
    throw new Error(error.message);
  }
  const ay = data?.kdv_devreden_ay;
  const tutar = data?.kdv_devreden_tutar;
  return {
    devreden: typeof ay === 'string' && ay && tutar !== null && tutar !== undefined && Number.isFinite(Number(tutar)) ? { ay, tutar: Number(tutar) } : null,
    sonYedekAt: typeof data?.son_yedek_at === 'string' ? data.son_yedek_at : null,
  };
}

async function yaz(client: ExtrasIstemcisi, userId: string, alanlar: Record<string, unknown>): Promise<void> {
  // Yalnızca verilen sütunlar yazılır; satırdaki diğer kayıt korunur
  const { error } = await sorgu(client)
    .from(TABLE)
    .upsert({ user_id: userId, ...alanlar, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw new Error(tabloYok(error.code) ? 'Veritabanı güncellemesi henüz yapılmadı.' : error.message);
}

/** Devreden KDV kaydını yazar (null: kaldırır) */
export function devredenYaz(client: ExtrasIstemcisi, userId: string, kayit: DevredenKayit | null): Promise<void> {
  return yaz(client, userId, {
    kdv_devreden_ay: kayit?.ay ?? null,
    kdv_devreden_tutar: kayit ? Math.round(kayit.tutar * 100) / 100 : null,
  });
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
