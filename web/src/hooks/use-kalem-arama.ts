"use client";

import { kalemAra, type KalemEslesmeleri, kalemKalibi } from "@shared/services/supabase/kalemArama";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const BOS: KalemEslesmeleri = new Map();

/** Yazılan sözcüğü fişlerin içindeki ürünlerde arar (yazma durunca) */
export function useKalemArama(query: string): KalemEslesmeleri {
  const kalip = kalemKalibi(query);
  const [d, setD] = useState<{ kalip: string; e: KalemEslesmeleri } | null>(null);
  useEffect(() => {
    if (!kalip) return;
    let iptal = false;
    const t = setTimeout(() => {
      void kalemAra(supabase, query).then((e) => {
        if (!iptal) setD({ kalip, e });
      });
    }, 300);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
    // Aynı kalıp aynı sonucu verir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kalip]);
  return kalip && d?.kalip === kalip ? d.e : BOS;
}
