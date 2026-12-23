import { useEffect, useState } from 'react';

import { cleanTaxId } from '../lib/receiptExtras';
import { supabase } from '../services/supabase/client';
import { unvanSorguKur } from '../services/efatura/unvanSorgu';

export const resmiUnvanSor = unvanSorguKur((name, options) => supabase.functions.invoke(name, options));

/** Formdaki VKN'nin resmi unvanı; null: kayıt yok, undefined: henüz ya da hiç bilinmiyor */
export function useResmiUnvan(numara: string): string | null | undefined {
  const vkn = cleanTaxId(numara);
  const [sonuc, setSonuc] = useState<{ vkn: string; unvan: string | null }>();
  useEffect(() => {
    let alive = true;
    void resmiUnvanSor(vkn).then((r) => {
      if (alive && r) setSonuc({ vkn, unvan: r.unvan });
    });
    return () => {
      alive = false;
    };
  }, [vkn]);
  return sonuc?.vkn === vkn ? sonuc.unvan : undefined;
}
