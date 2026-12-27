import type { ReceiptData, ReceiptDraft } from "@shared/types/receipt";
import { parseReceiptJson } from "@shared/services/vision/parseReceiptJson";
import { applyLearnedCategory, RECEIPT_IMAGES_BUCKET } from "@/lib/receipts";
import { supabase } from "@/lib/supabase";

/** Telefonun çoklu taramasında bekleyen fişler (receipt_drafts); webden de kontrol edilip kaydedilebilir */
const TABLE = "receipt_drafts";
/** Telefonda ya da sunucuda okunmakta olan ve ileri saate planlanan taslaklara webden dokunulmaz */
const ALINABILIR = ["ready", "pending", "failed"];

/** Onay bekleyen taslak sayısı; öğrenilemezse null */
export async function taslakSayisi(): Promise<number | null> {
  const { count, error } = await supabase.from(TABLE).select("id", { count: "exact", head: true });
  return error ? null : (count ?? null);
}

export async function alinabilirTaslaklar(): Promise<ReceiptDraft[]> {
  const { data, error } = await supabase.from(TABLE).select("*").in("status", ALINABILIR).order("created_at", { ascending: true });
  if (error) return [];
  // Sunucunun planlı taramada okuduğu, telefonun henüz açmadığı sonuçlar burada çözümlenir
  return Promise.all(
    ((data ?? []) as ReceiptDraft[]).map(async (d) => {
      if (d.result || !d.ham) return d;
      try {
        return { ...d, result: await applyLearnedCategory(parseReceiptJson(d.ham)) };
      } catch {
        return d;
      }
    }),
  );
}

export async function taslakDosyasi(d: Pick<ReceiptDraft, "image_path">): Promise<File> {
  const { data, error } = await supabase.storage.from(RECEIPT_IMAGES_BUCKET).download(d.image_path);
  if (error || !data) throw new Error("Taslağın fotoğrafı indirilemedi.");
  return new File([data], "taslak.jpg", { type: "image/jpeg" });
}

/** Okunan sonuç taslağa yazılır: telefon aynı fişi yeniden okumasın */
export async function taslakSonucYaz(id: string, result: ReceiptData): Promise<void> {
  await supabase.from(TABLE).update({ result, status: "ready", error: null }).eq("id", id);
}

/** Taslak hâlâ duruyor mu? (Bu arada telefonda kaydedilmiş ya da silinmiş olabilir) */
export async function taslakDuruyor(id: string): Promise<boolean> {
  const { data, error } = await supabase.from(TABLE).select("id").eq("id", id);
  if (error) throw new Error("Taslak kontrol edilemedi. Bağlantınızı denetleyip tekrar deneyin.");
  return !!data?.length;
}

export async function taslagiSil(d: Pick<ReceiptDraft, "id" | "image_path">): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq("id", d.id);
  if (!error) await supabase.storage.from(RECEIPT_IMAGES_BUCKET).remove([d.image_path]);
}
