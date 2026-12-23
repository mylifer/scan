"use client";

import { type DevredenKayit, devredenYaz, extrasOku, faaliyetYaz, okumaIcinFaaliyet, type UserExtras, yedekAlindiYaz } from "@shared/lib/userExtras";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

async function kullaniciId(): Promise<string | null> {
  return (await supabase.auth.getSession()).data.session?.user.id ?? null;
}

export async function saveDevredenKdv(kayit: DevredenKayit | null): Promise<void> {
  const uid = await kullaniciId();
  if (!uid) throw new Error("Oturum bulunamadı. Yeniden giriş yapın.");
  await devredenYaz(supabase, uid, kayit);
}

/** Fiş okunurken ve e-Faturalar kontrol edilirken kullanılan faaliyet; yoksa ya da alınamazsa null */
export function getFaaliyet(): Promise<string | null> {
  return okumaIcinFaaliyet(async () => {
    const uid = await kullaniciId();
    return uid ? extrasOku(supabase, uid) : null;
  });
}

/** Faaliyeti yazar; ekranlar bunu e-Fatura işaretlerini de yenileyen saveFaaliyet (fatura-isaretleri) ile çağırır */
export async function writeFaaliyet(faaliyet: string | null): Promise<void> {
  const uid = await kullaniciId();
  if (!uid) throw new Error("Oturum bulunamadı. Yeniden giriş yapın.");
  await faaliyetYaz(supabase, uid, faaliyet);
}

/** Tam yedek indirildi. Kurulum (010) yoksa ya da bağlantı koptuysa sessizce geçilir (dosya zaten indi). */
export async function markBackupDone(): Promise<void> {
  try {
    const uid = await kullaniciId();
    if (uid) await yedekAlindiYaz(supabase, uid);
  } catch {
    // hatırlatma bir sonraki yedeğe kadar sürer
  }
}

/** Devreden KDV kaydı ve son yedek tarihi. null: henüz okunmadı, kurulum (010) yok ya da alınamadı. */
export function useUserExtras(): { extras: UserExtras | null; reload: () => Promise<void> } {
  const [extras, setExtras] = useState<UserExtras | null>(null);
  const reload = useCallback(async () => {
    try {
      const uid = await kullaniciId();
      if (uid) setExtras(await extrasOku(supabase, uid));
    } catch {
      // bağlantı sorunu: ilgili alanlar gösterilmez, bir sonraki açılışta yeniden denenir
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  return { extras, reload };
}
