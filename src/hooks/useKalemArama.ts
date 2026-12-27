import { useEffect, useState } from 'react';

import { supabase } from '../services/supabase/client';
import { kalemAra, type KalemEslesmeleri, kalemKalibi } from '../services/supabase/kalemArama';

const BOS: KalemEslesmeleri = new Map();

/** Yazma durunca ürün kalemlerinde arar; sonuç yalnızca ait olduğu arama için döner */
export function useKalemArama(query: string): KalemEslesmeleri {
  const [v, setV] = useState<{ q: string; e: KalemEslesmeleri }>({ q: '', e: BOS });
  useEffect(() => {
    if (!kalemKalibi(query)) return;
    let iptal = false;
    const t = setTimeout(() => {
      void kalemAra(supabase, query).then((e) => {
        if (!iptal) setV({ q: query, e });
      });
    }, 350);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
  }, [query]);
  return v.q === query ? v.e : BOS;
}
