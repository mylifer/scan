import { round2 } from "@shared/lib/format";
import { trashCutoff, trashDaysLeft, trashLeftLabel, TRASH_DAYS } from "@shared/lib/trash";
import { doluEkSutunlar, toRecord } from "@shared/services/supabase/receiptRows";
import type { ReceiptRecord } from "@shared/types/receipt";
import { supabase } from "./supabase";

export { trashCutoff, trashDaysLeft, trashLeftLabel, TRASH_DAYS };

const TRASH_TABLE = "receipt_trash";
const RECEIPTS_TABLE = "receipts";
const BUCKET = "receipt-images";

export interface TrashItem {
  id: string;
  deleted_at: string;
  receipt: ReceiptRecord;
}

/** Silinmeden önceki satır; toplam KDV veritabanında hesaplanan bir sütun olduğu için saklanmaz, burada bulunur */
function copKaydi(raw: Record<string, unknown>): ReceiptRecord {
  const r = toRecord(raw);
  return { ...r, toplam_kdv: round2(r.kdv_yuzde1 + r.kdv_yuzde10 + r.kdv_yuzde20) };
}

/** Çöp kutusundaki fişleri çeker */
export async function listTrash(): Promise<TrashItem[]> {
  const { data, error } = await supabase
    .from(TRASH_TABLE)
    .select("*")
    .order("deleted_at", { ascending: false })
    .limit(500);

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return [];
    throw new Error(`Çöp kutusu yüklenemedi: ${error.message}`);
  }

  const rows = (data ?? []) as Array<{ id: unknown; deleted_at: unknown; receipt: unknown }>;
  return rows.map((r) => {
    const rec = (r.receipt ?? {}) as Record<string, unknown>;
    const record = copKaydi({ ...rec, id: r.id });
    return {
      id: String(r.id),
      deleted_at: String(r.deleted_at),
      receipt: record,
    };
  });
}

/** Fişi geri yükler */
export async function restoreFromTrash(item: TrashItem): Promise<void> {
  const r = item.receipt;
  const { error } = await supabase.from(RECEIPTS_TABLE).insert({
    id: r.id,
    created_at: r.created_at,
    firma_adi: r.firma_adi,
    tarih: r.tarih,
    toplam_tutar: r.toplam_tutar,
    kdv_yuzde1: r.kdv_yuzde1,
    kdv_yuzde10: r.kdv_yuzde10,
    kdv_yuzde20: r.kdv_yuzde20,
    kategori: r.kategori,
    image_path: r.image_path,
    ...doluEkSutunlar(r),
  });

  if (error && error.code !== "23505") {
    throw new Error(`Fiş geri yüklenemedi: ${error.message}`);
  }

  const { error: trashError } = await supabase.from(TRASH_TABLE).delete().eq("id", item.id);
  if (trashError) {
    throw new Error(`Fiş geri alındı ancak çöp kutusundan kaldırılamadı: ${trashError.message}`);
  }
}

/** Seçilen çöp kayıtlarını ve sahipsiz fotoğraflarını kalıcı olarak siler */
export async function purgeTrash(items: TrashItem[]): Promise<void> {
  if (!items.length) return;

  const ids = items.map((i) => i.id);
  const { data, error } = await supabase
    .from(TRASH_TABLE)
    .delete()
    .in("id", ids)
    .select("id, receipt");

  if (error) {
    throw new Error(`Kalıcı olarak silinemedi: ${error.message}`);
  }

  const deletedRows = (data ?? []) as Array<{ id: unknown; receipt: unknown }>;
  const paths = [
    ...new Set(
      deletedRows
        .map((r) => (r.receipt as { image_path?: unknown } | null)?.image_path)
        .filter((p): p is string => typeof p === "string" && !!p)
    ),
  ];

  if (!paths.length) return;

  // Fotoğraf başka bir canlı fişte kullanılıyor mu?
  const { data: live, error: liveError } = await supabase
    .from(RECEIPTS_TABLE)
    .select("image_path")
    .in("image_path", paths);

  if (liveError) return;

  const liveRows = (live ?? []) as Array<{ image_path: unknown }>;
  const used = new Set(liveRows.map((r) => String(r.image_path)));
  const orphans = paths.filter((p) => !used.has(p));
  if (orphans.length > 0) {
    await supabase.storage.from(BUCKET).remove(orphans);
  }
}
