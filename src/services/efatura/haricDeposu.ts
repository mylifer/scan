import AsyncStorage from '@react-native-async-storage/async-storage';

import { HARIC_KEY, OLAGANDISI_DAHIL_KEY } from '../../lib/efaturaOzet';
import { haricBirlestir } from '../../lib/haricFaturalar';
import { type HaricKaydi, haricYaz, type UserExtras } from '../../lib/userExtras';
import { supabase } from '../supabase/client';
import { getUserExtras } from '../supabase/extrasRepository';
import { currentUserId } from '../supabase/receiptsRepository';

/** Telefonda saklı hariç listesi (internetsiz de geçerli); hiç kaydedilmediyse null */
export async function haricCihaz(): Promise<HaricKaydi | null> {
  try {
    const [liste, dahil] = await Promise.all([AsyncStorage.getItem(HARIC_KEY), AsyncStorage.getItem(OLAGANDISI_DAHIL_KEY)]);
    if (liste === null) return null;
    const v: unknown = JSON.parse(liste);
    return { ettnler: Array.isArray(v) ? v.map((e) => String(e).toLowerCase()) : [], dahil: dahil === '1' };
  } catch {
    return null;
  }
}

async function cihazaYaz(k: HaricKaydi): Promise<void> {
  try {
    await Promise.all([AsyncStorage.setItem(HARIC_KEY, JSON.stringify(k.ettnler)), AsyncStorage.setItem(OLAGANDISI_DAHIL_KEY, k.dahil ? '1' : '0')]);
  } catch {
    // depolama doluysa buluttaki kayıt geçerli kalır
  }
}

/** Geçerli kayıt: buluttaki, yoksa cihazdaki (ilk kez buluta taşınır). Hata fırlatmaz. */
export async function haricOku(): Promise<HaricKaydi> {
  const cihaz = await haricCihaz();
  let extras: UserExtras | null = null;
  try {
    extras = await getUserExtras();
  } catch {
    // bağlantı yok: cihazdaki kayıt kullanılır
  }
  const { kayit, buluta } = haricBirlestir(cihaz, extras);
  if (extras?.haric) await cihazaYaz(kayit);
  if (buluta) {
    try {
      await haricYaz(supabase, await currentUserId(), kayit);
    } catch {
      // sonraki açılışta yeniden denenir
    }
  }
  return kayit;
}

/** Cihaza ve buluta yazar; kurulum (012) yoksa ya da bağlantı koptuysa cihazda kalır */
export async function haricKaydet(kayit: HaricKaydi): Promise<void> {
  await cihazaYaz(kayit);
  try {
    await haricYaz(supabase, await currentUserId(), kayit);
  } catch {
    // web bir sonraki eşitlemede öğrenir
  }
}
