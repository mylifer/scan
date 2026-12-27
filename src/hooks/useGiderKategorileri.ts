import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { Kategori } from '../types/receipt';
import { giderKategorileriOku, type GiderKategorileri, giderKategorisiYaz } from '../services/efatura/giderKategorileri';
import { supabase } from '../services/supabase/client';
import { currentUserId } from '../services/supabase/receiptsRepository';

const BOS: GiderKategorileri = { secilen: null, ogrenilen: new Map() };

/** e-Faturaların satıcıya göre kategorileri (webde değişmiş olabilir: ekrana her dönüşte okunur) */
export function useGiderKategorileri(): GiderKategorileri & { kaydet: (satici: string, k: Kategori) => Promise<void> } {
  const [v, setV] = useState<GiderKategorileri>(BOS);
  useFocusEffect(
    useCallback(() => {
      let iptal = false;
      void giderKategorileriOku(supabase).then((d) => {
        if (!iptal) setV(d);
      }, () => {});
      return () => {
        iptal = true;
      };
    }, []),
  );
  const kaydet = useCallback(async (satici: string, k: Kategori) => {
    await giderKategorisiYaz(supabase, await currentUserId(), satici, k);
    setV((e) => ({ ...e, secilen: new Map(e.secilen ?? []).set(satici, k) }));
  }, []);
  return { ...v, kaydet };
}
