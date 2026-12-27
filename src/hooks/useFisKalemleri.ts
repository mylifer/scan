import { useEffect, useState } from 'react';

import { supabase } from '../services/supabase/client';
import { fisKalemleriniGetir } from '../services/supabase/receiptRows';
import type { FisKalemi } from '../types/receipt';

/** Kayıtlı fişin okunan ürün/hizmet satırları (yoksa ya da alınamadıysa boş) */
export function useFisKalemleri(receiptId: string | undefined): FisKalemi[] {
  const [kalemler, setKalemler] = useState<FisKalemi[]>([]);
  useEffect(() => {
    if (!receiptId) return;
    let iptal = false;
    void fisKalemleriniGetir(supabase, receiptId).then((k) => {
      if (!iptal) setKalemler(k);
    });
    return () => {
      iptal = true;
    };
  }, [receiptId]);
  return kalemler;
}
