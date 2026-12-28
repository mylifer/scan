import { receiptImageName, round2, trDateToIso } from "@shared/lib/format";
import { ayEkle } from "@shared/lib/kdvAy";
import { kdvFisleriGetir } from "@shared/lib/kdvDonemi";
import { setCustomCategories } from "@shared/lib/categories";
import { type FisIsareti, isaretGruplari, type KontrolIsareti } from "@shared/lib/fisIsareti";
import { duplicateLevel } from "@shared/lib/receiptExtras";
import { kategoriyiUygula } from "@shared/lib/search";
import { chunks, extraColumns, kalemleriKaydet, kalemleriSifirla, toRecord } from "@shared/services/supabase/receiptRows";
import type { Kategori, ReceiptData, ReceiptRecord } from "@shared/types/receipt";
import { supabase } from "@/lib/supabase";

/*
 * Web fiş deposu: iOS'taki receiptsRepository ile aynı tablo, sütun ve Storage kovası;
 * satır dönüşümleri ortak saf modülden (receiptRows) gelir.
 */

const TABLE = "receipts";
const TRASH_TABLE = "receipt_trash";
export const RECEIPT_IMAGES_BUCKET = "receipt-images";
const PAGE_SIZE = 1000;
const TRASH_SCHEMA_VERSION = 5;

export type DateRange = { from: string; to: string };

/** Dönemdeki tüm fişler (sayfalanarak), fiş tarihine göre yeniden eskiye. */
export async function listReceipts(range?: DateRange): Promise<ReceiptRecord[]> {
  const rows: ReceiptRecord[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase.from(TABLE).select("*");
    if (range) query = query.gte("tarih", range.from).lt("tarih", range.to);
    const { data, error } = await query
      .order("tarih", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []).map(toRecord));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

/**
 * KDV hesabı için döneme ait fişler (kural: @shared/lib/kdvAy → fisKdvAyi).
 * Gönderilen fişler gönderim ayı − 1, gönderilmeyenler bulunulan ay − 1 dönemine düşer;
 * fiş tarihi daha yeniyse kendi ayında kalır.
 */
export async function listReceiptsForKdv(range: DateRange): Promise<ReceiptRecord[]> {
  const month = range.from.slice(0, 7);
  try {
    return await kdvFisleriGetir(month, {
      filtre: (or) => tumSayfalar((bas, son) => supabase.from(TABLE).select("*").or(or).order("tarih", { ascending: false }).order("created_at", { ascending: false }).order("id").range(bas, son)),
      gunler: async (gunler) => {
        const out: ReceiptRecord[] = [];
        for (const g of chunks(gunler)) out.push(...(await tumSayfalar((bas, son) => supabase.from(TABLE).select("*").in("tarih", g).order("id").range(bas, son))));
        return out;
      },
    });
  } catch (e) {
    console.warn("KDV fiş sorgusu hatası, fallback yapılıyor:", e);
    // Bu döneme düşen her fişin tarihi dönemin sonuna kadardır; döneme girmeyenleri hesap ayırır
    return listReceipts({ from: "2000-01-01", to: `${ayEkle(month, 1)}-01` });
  }
}

/** Bir sorgunun bütün satırları (sayfa sayfa) */
async function tumSayfalar(sorgu: (bas: number, son: number) => PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>): Promise<ReceiptRecord[]> {
  const rows: ReceiptRecord[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await sorgu(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []).map(toRecord));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export async function getReceipt(id: string): Promise<ReceiptRecord> {
  const { data, error } = await supabase.from(TABLE).select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  return toRecord(data);
}

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Oturum bulunamadı, lütfen tekrar giriş yapın.");
  return data.user.id;
}

async function uploadImage(tarih: string, firma: string, file: Blob): Promise<string> {
  const path = `${await currentUserId()}/${receiptImageName(tarih, firma)}.jpg`;
  const { error } = await supabase.storage
    .from(RECEIPT_IMAGES_BUCKET)
    .upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
  if (error) throw new Error(`Fotoğraf yüklenemedi: ${error.message}`);
  return path;
}

function dataColumns(data: ReceiptData) {
  const tarih = trDateToIso(data.tarih);
  if (!tarih) throw new Error("Tarih GG.AA.YYYY biçiminde olmalı.");
  return {
    firma_adi: data.firmaAdi.trim(),
    tarih,
    toplam_tutar: round2(data.toplamTutar),
    kdv_yuzde1: round2(data.kdvYuzde1),
    kdv_yuzde10: round2(data.kdvYuzde10),
    kdv_yuzde20: round2(data.kdvYuzde20),
    kategori: data.kategori,
    ...extraColumns(data),
  };
}

export type MukerrerFis = ReceiptRecord & { mukerrer: "kesin" | "olasi" };

/**
 * Aynı fiş olabilecek kayıtlar (mobildeki findPossibleDuplicates ile aynı kural, @shared/lib/receiptExtras → duplicateLevel).
 * Kesin eşleşmeler önce gelir. Sorgu başarısız olursa kaydı engellememek için boş döner.
 */
export async function findPossibleDuplicates(data: ReceiptData, excludeId?: string): Promise<MukerrerFis[]> {
  const tarih = trDateToIso(data.tarih);
  if (!tarih) return [];
  let query = supabase.from(TABLE).select("*").eq("tarih", tarih).order("created_at", { ascending: false }).limit(200);
  if (excludeId) query = query.neq("id", excludeId);
  const { data: rows, error } = await query;
  if (error) return [];
  const key = { toplam_tutar: data.toplamTutar, fis_no: data.fisNo, vkn: data.vkn };
  return (rows ?? [])
    .map(toRecord)
    .flatMap((r) => {
      const mukerrer = duplicateLevel(key, r);
      return mukerrer ? [{ ...r, mukerrer }] : [];
    })
    .sort((a, b) => (a.mukerrer === b.mukerrer ? 0 : a.mukerrer === "kesin" ? -1 : 1))
    .slice(0, 3);
}

/** Yeni fiş (isteğe bağlı fotoğrafla). */
export async function createReceipt(data: ReceiptData, photo?: File | null): Promise<ReceiptRecord> {
  const cols = dataColumns(data);
  const imagePath = photo ? await uploadImage(cols.tarih, cols.firma_adi, photo) : null;
  const { data: row, error } = await supabase.from(TABLE).insert({ ...cols, image_path: imagePath }).select().single();
  if (error) {
    if (imagePath) await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove([imagePath]);
    throw new Error(`Kayıt başarısız: ${error.message}`);
  }
  const record = toRecord(row);
  await kalemleriKaydet(supabase, record.id, data.kalemler);
  return record;
}

/** Fiş bilgilerini günceller; fotoğraf verilirse eskisinin yerine geçer. */
export async function updateReceipt(record: ReceiptRecord, data: ReceiptData, photo?: File | null): Promise<ReceiptRecord> {
  const cols = dataColumns(data);
  const imagePath = photo ? await uploadImage(cols.tarih, cols.firma_adi, photo) : undefined;
  const { data: row, error } = await supabase
    .from(TABLE)
    .update(imagePath ? { ...cols, image_path: imagePath } : cols)
    .eq("id", record.id)
    .select()
    .single();
  if (error) {
    if (imagePath) await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove([imagePath]);
    throw new Error(`Güncellenemedi: ${error.message}`);
  }
  if (imagePath && record.image_path) await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove([record.image_path]);
  // Yeni fotoğraf yeniden okunduysa onun kalemleri yazılır; okunmadıysa eski kalemler silinip sıraya alınır
  if (imagePath) {
    await kalemleriSifirla(supabase, record.id);
    await kalemleriKaydet(supabase, record.id, data.kalemler);
  }
  return toRecord(row);
}

let trashKnown: boolean | null = null;

/** Çöp kutusu (005) kurulu mu? Belirsizse null. */
async function trashReady(): Promise<boolean | null> {
  if (trashKnown) return true;
  const { data, error } = await supabase.rpc("receipt_schema_version");
  if (!error) return (trashKnown = (Number(data) || 0) >= TRASH_SCHEMA_VERSION);
  return error.code === "PGRST202" || /could not find the function/i.test(error.message) ? false : null;
}

/**
 * Fişi siler: çöp kutusu kuruluysa 30 gün geri alınabilir şekilde oraya taşır (fotoğraf saklanır),
 * değilse kalıcı siler. iOS'taki deleteReceipt ile aynı davranış.
 */
export async function deleteReceipt(id: string): Promise<"trash" | "deleted"> {
  const trash = await trashReady();
  if (trash === null) throw new Error("Silinemedi: bağlantı kurulamadı.");
  const current = await getReceipt(id);
  if (trash) {
    const { toplam_kdv: _generated, ...row } = current;
    void _generated;
    await supabase.from(TRASH_TABLE).delete().eq("id", id);
    const { error: trashError } = await supabase.from(TRASH_TABLE).insert({ id, receipt: row });
    if (trashError) throw new Error(`Silinemedi: ${trashError.message}`);
    const { error } = await supabase.from(TABLE).delete().eq("id", id);
    if (error) {
      await supabase.from(TRASH_TABLE).delete().eq("id", id);
      throw new Error(`Silinemedi: ${error.message}`);
    }
    return "trash";
  }
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) throw new Error(`Silinemedi: ${error.message}`);
  if (current.image_path) await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove([current.image_path]);
  return "deleted";
}

/** Seçilen fişlerin kategorisini değiştirir. @returns değişen fiş sayısı */
export async function updateReceiptsCategory(ids: string[], kategori: Kategori): Promise<number> {
  let changed = 0;
  for (const part of chunks(ids)) {
    const { data, error } = await supabase.from(TABLE).update({ kategori }).in("id", part).select("id");
    if (error) throw new Error(`Kategori değiştirilemedi: ${error.message}`);
    changed += data?.length ?? 0;
  }
  return changed;
}

/** Bu firmanın önceki fişinde seçilen kategoriyi kullanır; alınamazsa okunan kategori kalır */
export async function applyLearnedCategory(data: ReceiptData): Promise<ReceiptData> {
  try {
    const { data: rows, error } = await supabase.from(TABLE).select("firma_adi,kategori").order("tarih", { ascending: false }).limit(500);
    return error ? data : kategoriyiUygula(data, (rows ?? []) as { firma_adi: string; kategori: Kategori }[]).data;
  } catch {
    return data;
  }
}

/** Muhasebeciye gönderildi işareti (`sent` false: kaldırır). @returns değişen fiş sayısı */
export async function markReceiptsSent(ids: string[], sent: boolean, gun?: string): Promise<number> {
  const at = sent ? (gun ?? new Date().toISOString()) : null;
  let changed = 0;
  for (const part of chunks(ids)) {
    let query = supabase.from(TABLE).update({ muhasebe_gonderildi_at: at }).in("id", part);
    // Gün elle seçildiyse önceden işaretli fişlerin günü de düzeltilir
    if (!gun || !sent) query = sent ? query.is("muhasebe_gonderildi_at", null) : query.not("muhasebe_gonderildi_at", "is", null);
    const { data, error } = await query.select("id");
    if (error) throw new Error(`İşaretlenemedi: ${error.message}`);
    changed += data?.length ?? 0;
  }
  return changed;
}

/**
 * Fişlere "Faaliyet dışı" / "KDV'ye dahil değil" işaretini koyar ya da kaldırır (bkz. @shared/lib/fisIsareti).
 * Etiketler önce veritabanından okunur: ekrandaki liste eskiyse sonradan eklenen etiketler silinmesin.
 * @returns değişen fiş sayısı
 */
export async function isaretleReceipts(ids: string[], isaret: FisIsareti | KontrolIsareti, acik: boolean): Promise<number> {
  const rows: { id: string; etiketler: string[] }[] = [];
  for (const part of chunks(ids)) {
    const { data, error } = await supabase.from(TABLE).select("id,etiketler").in("id", part);
    if (error) throw new Error(`İşaretlenemedi: ${error.message}`);
    for (const r of data ?? []) rows.push({ id: String(r.id), etiketler: Array.isArray(r.etiketler) ? r.etiketler.map(String) : [] });
  }
  let changed = 0;
  for (const g of isaretGruplari(rows, isaret, acik)) {
    for (const part of chunks(g.ids)) {
      const { data, error } = await supabase.from(TABLE).update({ etiketler: g.etiketler }).in("id", part).select("id");
      if (error) throw new Error(`İşaretlenemedi: ${error.message}`);
      changed += data?.length ?? 0;
    }
  }
  return changed;
}

export async function getImageUrl(path: string, expiresInSec = 600): Promise<string | null> {
  const { data } = await supabase.storage.from(RECEIPT_IMAGES_BUCKET).createSignedUrl(path, expiresInSec);
  return data?.signedUrl ?? null;
}

export async function downloadBytes(path: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from(RECEIPT_IMAGES_BUCKET).download(path);
  if (error || !data) throw new Error(`Görsel indirilemedi: ${error?.message ?? ""}`);
  return new Uint8Array(await data.arrayBuffer());
}

/** Kullanıcının kendi kategorileri (receipt_categories); hata olursa yalnızca hazır kategoriler kalır. */
export async function loadCustomCategories(): Promise<void> {
  const { data, error } = await supabase.from("receipt_categories").select("ad").order("created_at").order("id");
  if (error) return;
  setCustomCategories((data ?? []).map((r) => String(r.ad ?? "")).filter(Boolean));
}
