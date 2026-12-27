import type { ReceiptData, ReceiptDraft } from '../../types/receipt';
import { parseReceiptJson } from '../vision/parseReceiptJson';
import { okumaIstegi } from '../vision/receiptPrompt';
import { supabase } from './client';
import { getFaaliyet } from './extrasRepository';
import { applyLearnedCategory, currentUserId, RECEIPT_IMAGES_BUCKET, uniqueName, uploadImage } from './receiptsRepository';
import { downloadToLocal } from './storageFiles';

const TABLE = 'receipt_drafts';

/** receipt_drafts tablosu henüz oluşturulmadıysa (002 migration çalıştırılmadıysa) fırlatılır. */
export class DraftsNotSetUpError extends Error {
  constructor() {
    super('Toplu tarama için veritabanı kurulumu gerekli (002_receipt_drafts.sql).');
    this.name = 'DraftsNotSetUpError';
  }
}

function check(error: { code?: string; message: string } | null) {
  if (!error) return;
  // 42P01: tablo yok · PGRST205: şema önbelleğinde tablo yok
  if (error.code === '42P01' || error.code === 'PGRST205') throw new DraftsNotSetUpError();
  throw new Error(error.message);
}

/** 42703/PGRST204: planlı taramanın sütunları yok (012 kurulumu yapılmamış) */
const sutunYok = (e: { code?: string } | null) => e?.code === '42703' || e?.code === 'PGRST204';

/** Uzun okuma isteği (istek) listeyle inmez; yalnızca var olup olmadığı alınır */
const SUTUNLAR = 'id,created_at,image_path,status,scheduled_for,result,error,ham,islem_at,sunucuda:istek->>user';

export async function listDrafts(): Promise<ReceiptDraft[]> {
  const sec = (sutunlar: string) => supabase.from(TABLE).select(sutunlar).order('created_at', { ascending: true });
  let { data, error } = await sec(SUTUNLAR);
  if (sutunYok(error)) ({ data, error } = await sec('*'));
  check(error);
  return Promise.all(((data ?? []) as unknown as ReceiptDraft[]).map(sunucuSonucunuCoz));
}

/** Sunucunun planlı taramada okuduğu metin, telefondaki okumayla aynı biçimde çözümlenip taslağa yazılır */
async function sunucuSonucunuCoz(d: ReceiptDraft): Promise<ReceiptDraft> {
  if (d.status !== 'ready' || d.result || !d.ham) return d;
  let patch: Pick<ReceiptDraft, 'status' | 'result' | 'error'>;
  try {
    const { data } = await applyLearnedCategory(parseReceiptJson(d.ham));
    patch = { status: 'ready', result: data, error: null };
  } catch {
    patch = { status: 'failed', result: null, error: 'Okunan bilgiler anlaşılamadı; fişi yeniden taratın.' };
  }
  // Yazılamazsa sonraki açılışta yeniden çözümlenir
  await supabase.from(TABLE).update({ ...patch, ham: null }).eq('id', d.id);
  return { ...d, ...patch, ham: null };
}

/** Hazırlanmış (küçültülmüş) yerel görseli yükler ve taslak kaydı oluşturur. */
export async function addDraft(localUri: string): Promise<ReceiptDraft> {
  const userId = await currentUserId();
  const path = await uploadImage(`${userId}/drafts/${uniqueName()}.jpg`, localUri);
  const { data, error } = await supabase.from(TABLE).insert({ image_path: path }).select().single();
  if (error) {
    await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove([path]);
    check(error);
  }
  return data as ReceiptDraft;
}

export async function updateDraft(
  id: string,
  patch: Partial<Pick<ReceiptDraft, 'status' | 'scheduled_for' | 'error'>> & { result?: ReceiptData | null },
): Promise<void> {
  const { error } = await supabase.from(TABLE).update(patch).eq('id', id);
  check(error);
}

/**
 * Taslakları planlar (at: null → planı iptal eder).
 * @returns true: o saatte sunucu okuyacak (uygulamayı açmak gerekmez); false: 012 kurulumu yok, uygulama açılınca okunur
 */
export async function scheduleDrafts(ids: string[], at: Date | null): Promise<boolean> {
  if (!ids.length) return false;
  const plan = at ? { status: 'scheduled', scheduled_for: at.toISOString() } : { status: 'pending', scheduled_for: null };
  const sunucu = at ? { istek: okumaIstegi(await getFaaliyet()), deneme: 0, ham: null, islem_at: null } : { istek: null };
  // İptal, sunucunun o sırada okumaya başladığı taslağa dokunmaz
  const yaz = (degerler: object) => {
    const q = supabase.from(TABLE).update(degerler).in('id', ids);
    return at ? q : q.eq('status', 'scheduled');
  };
  const { error } = await yaz({ ...plan, ...sunucu });
  if (!sutunYok(error)) {
    check(error);
    return !!at;
  }
  check((await yaz(plan)).error);
  return false;
}

/** Sunucunun okumadığı planlı taslakları uygulama devralır; yalnızca gerçekten devralınanlar döner (çift okuma olmaz) */
export async function claimDrafts(drafts: ReceiptDraft[]): Promise<ReceiptDraft[]> {
  const sunucudaki = drafts.filter((d) => d.sunucuda);
  if (!sunucudaki.length) return drafts;
  const { data, error } = await supabase
    .from(TABLE)
    .update({ status: 'pending', istek: null })
    .in(
      'id',
      sunucudaki.map((d) => d.id),
    )
    .eq('status', 'scheduled')
    .select('id');
  check(error);
  const alinan = new Set((data ?? []).map((r) => r.id as string));
  return drafts.filter((d) => !d.sunucuda || alinan.has(d.id));
}

export async function deleteDraft(draft: Pick<ReceiptDraft, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('id', draft.id);
  check(error);
  await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove([draft.image_path]);
}

/** Birden fazla taslağı (kayıt + görsel) tek seferde siler. */
export async function deleteDrafts(drafts: Pick<ReceiptDraft, 'id' | 'image_path'>[]): Promise<void> {
  if (!drafts.length) return;
  const { error } = await supabase
    .from(TABLE)
    .delete()
    .in(
      'id',
      drafts.map((d) => d.id),
    );
  check(error);
  await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove(drafts.map((d) => d.image_path));
}

/** Taslak görsellerini ekranda göstermek için geçici (1 saatlik) bağlantılar. */
export async function draftImageUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from(RECEIPT_IMAGES_BUCKET).createSignedUrls(paths, 3600);
  const map: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
  return map;
}

/** Taslak görselini indirip yerel bir URI döner (web: blob URL, iPhone: önbellek dosyası). */
export function downloadDraftImage(path: string): Promise<string> {
  return downloadToLocal(path);
}
