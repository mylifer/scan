import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../supabase/client';
import { loadNotifications, NOTIFICATION_SUBTITLE } from './loadNotifications';

/**
 * Planlı tarama bildirimi. Telefon Expo bildirim servisine kayıtlıysa tarama bitince sunucu haber verir
 * (supabase/functions/planli-tarama). Kayıt yapılamazsa (izinli ama Apple bildirim anahtarı olmayan derleme,
 * bağlantı yok) planlanan saatten biraz sonrasına telefonda bir hatırlatma kurulur.
 */
export const PLANLI_TARAMA_KIND = 'planli-tarama';
const YEREL_ID = 'planli-tarama';
const TOKEN_KEY = 'push-token:v1';
/** Sunucunun okumayı bitirmesi için bırakılan süre */
const YEREL_PAY_MS = 20 * 60_000;
const KAYIT_SURE_MS = 10_000;

type Notifications = NonNullable<ReturnType<typeof loadNotifications>>;

async function cihaziKaydet(N: Notifications): Promise<boolean> {
  try {
    const token = await Promise.race([
      N.getExpoPushTokenAsync().then((t) => t.data),
      new Promise<null>((r) => setTimeout(() => r(null), KAYIT_SURE_MS)),
    ]);
    if (!token) return false;
    const { error } = await supabase.from('bildirim_cihazlari').upsert({ token, updated_at: new Date().toISOString() }, { onConflict: 'user_id,token' });
    if (error) return false;
    await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * @param sunucuda taramayı sunucu yapacak (yoksa uygulamanın açılması gerekir)
 * @returns false: bildirim izni yok ya da bildirim kurulamadı
 */
export async function planBildirimi(at: Date, sunucuda: boolean): Promise<boolean> {
  const N = loadNotifications();
  if (!N) return false;
  try {
    await planBildirimiIptal();
    if (!(await N.requestPermissionsAsync()).granted) return false;
    if (sunucuda && (await cihaziKaydet(N))) return true;
    await N.scheduleNotificationAsync({
      identifier: YEREL_ID,
      content: {
        title: 'Planlı tarama',
        subtitle: NOTIFICATION_SUBTITLE,
        body: sunucuda ? 'Fişleriniz okundu mu diye bakın; hazır olanları onaylayabilirsiniz.' : 'Fişlerinizin taranması için uygulamayı açın.',
        data: { kind: PLANLI_TARAMA_KIND },
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(at.getTime() + (sunucuda ? YEREL_PAY_MS : 0)) },
    });
    return true;
  } catch (e) {
    console.warn('Planlı tarama bildirimi kurulamadı', e);
    return false;
  }
}

export async function planBildirimiIptal(): Promise<void> {
  await loadNotifications()
    ?.cancelScheduledNotificationAsync(YEREL_ID)
    .catch(() => {});
}

/** Çıkış yapılırken: bu telefona artık o hesabın bildirimi gelmesin. Hata fırlatmaz. */
export async function bildirimCihaziniSil(): Promise<void> {
  try {
    await planBildirimiIptal();
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (!token) return;
    await supabase.from('bildirim_cihazlari').delete().eq('token', token);
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // çıkışı engellemesin
  }
}
