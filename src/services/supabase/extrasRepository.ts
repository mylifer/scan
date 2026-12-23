import { type DevredenKayit, devredenYaz, extrasOku, type UserExtras, yedekAlindiYaz } from '../../lib/userExtras';
import { supabase } from './client';
import { currentUserId } from './receiptsRepository';

/** Kullanıcının devreden KDV kaydı ve son yedek tarihi; kurulum (010) yapılmadıysa null */
export async function getUserExtras(): Promise<UserExtras | null> {
  const uid = (await supabase.auth.getSession()).data.session?.user.id;
  return uid ? extrasOku(supabase, uid) : null;
}

export async function saveDevredenKdv(kayit: DevredenKayit | null): Promise<void> {
  await devredenYaz(supabase, await currentUserId(), kayit);
}

/** Tam yedek alındı. Kurulum yoksa ya da bağlantı koptuysa sessizce geçilir (yedek dosyası zaten hazır). */
export async function markBackupDone(): Promise<void> {
  try {
    await yedekAlindiYaz(supabase, await currentUserId());
  } catch {
    // hatırlatma bir sonraki yedeğe kadar sürer
  }
}
