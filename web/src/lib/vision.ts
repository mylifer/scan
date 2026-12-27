import {
  RECEIPT_USER_PROMPT,
  receiptJsonSchema,
  receiptSystemPrompt,
} from "@shared/services/vision/receiptPrompt";
import { parseReceiptJson } from "@shared/services/vision/parseReceiptJson";
import type { ReceiptData } from "@shared/types/receipt";
import { supabase } from "./supabase";
import { getFaaliyet } from "./user-extras";

export interface ScanResult {
  data: ReceiptData;
  file?: File;
  previewUrl?: string;
}

/** Dosyayı base64'e çevirir (data: prefix olmadan) */
export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result as string;
      const base64 = res.includes(",") ? res.split(",")[1] : res;
      resolve(base64);
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

/**
 * Fiş görselini (JPEG/PNG/PDF) yapay zeka ile okur.
 * Supabase Edge Function ("analyze-receipt") çağırır.
 */
export async function analyzeReceiptFile(file: File, signal?: AbortSignal): Promise<ReceiptData> {
  const mimeType = file.type === "application/pdf"
    ? "application/pdf"
    : file.type === "image/png"
      ? "image/png"
      : "image/jpeg";

  // Faaliyet kayıtlıysa aynı istekte kalemlerin faaliyetle ilişkisine de bakılır
  const [base64, faaliyet] = await Promise.all([fileToBase64(file), getFaaliyet()]);

  const { data, error } = await supabase.functions.invoke("analyze-receipt", {
    body: {
      image: base64,
      mimeType,
      system: receiptSystemPrompt(undefined, faaliyet),
      user: RECEIPT_USER_PROMPT,
      schema: receiptJsonSchema(undefined, faaliyet),
    },
    signal,
  });

  if (error) {
    if (signal?.aborted) throw error;
    const msg = error instanceof Error ? error.message : String(error);
    throw new Error(`Fiş yapay zeka ile okunamadı: ${msg}`);
  }

  if (!data?.text) {
    throw new Error("Yapay zeka analizinden boş yanıt döndü.");
  }

  return parseReceiptJson(data.text);
}

/** Fiş olarak okunabilen dosya: fotoğraf ya da PDF */
export const fisDosyasiMi = (f: File) => f.type.startsWith("image/") || f.type === "application/pdf";
