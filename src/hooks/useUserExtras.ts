import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { UserExtras } from '../lib/userExtras';
import { getUserExtras } from '../services/supabase/extrasRepository';

/**
 * Devreden KDV kaydı ve son yedek tarihi; ekrana her dönüşte yeniden okunur (webde değişmiş olabilir).
 * null: henüz okunmadı, kurulum (010) yok ya da alınamadı; ilgili alanlar gösterilmez.
 */
export function useUserExtras(): UserExtras | null {
  const [extras, setExtras] = useState<UserExtras | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getUserExtras()
        .then((e) => alive && setExtras(e))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []),
  );
  return extras;
}
