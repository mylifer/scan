import { type DevredenKayit, devredenYaz, extrasOku, faaliyetYaz, okumaIcinFaaliyet, type UserExtras, yedekAlindiYaz } from '../../lib/userExtras';
import { faaliyetDegistir } from '../efatura/faturaIsaretleri';
import { faturaIsaretDeposu } from '../efatura/isaretDeposu';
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

/** Fiş okunurken ve e-Faturalar kontrol edilirken kullanılan faaliyet; yoksa ya da alınamazsa null */
export const getFaaliyet = (): Promise<string | null> => okumaIcinFaaliyet(getUserExtras);

/** Faaliyeti kaydeder; e-Faturaların otomatik işaretleri yeni faaliyete göre yeniden verilsin diye silinir */
export async function saveFaaliyet(faaliyet: string | null): Promise<void> {
  const uid = await currentUserId();
  await faaliyetDegistir(supabase, faturaIsaretDeposu, () => faaliyetYaz(supabase, uid, faaliyet));
}

/** Tam yedek alındı. Kurulum yoksa ya da bağlantı koptuysa sessizce geçilir (yedek dosyası zaten hazır); yazılamadıysa false. */
export async function markBackupDone(at = new Date()): Promise<boolean> {
  try {
    await yedekAlindiYaz(supabase, await currentUserId(), at);
    return true;
  } catch {
    // hatırlatma bir sonraki yedeğe kadar sürer
    return false;
  }
}
