"use client";

import type { HaricKaydi } from "@shared/lib/haricFaturalar";
import { haricYaz } from "@shared/lib/userExtras";
import { supabase } from "./supabase";

/** Olağan dışı faturalar yine de sayılsın mı? Telefon da aynı kaydı kullanır (012 kurulumu). */
export async function saveHaric(kayit: HaricKaydi): Promise<void> {
  const uid = (await supabase.auth.getSession()).data.session?.user.id;
  if (!uid) throw new Error("Oturum bulunamadı. Yeniden giriş yapın.");
  await haricYaz(supabase, uid, kayit);
}
