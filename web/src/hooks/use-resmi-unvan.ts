"use client";

import { webInvoker } from "@/lib/efatura";
import { cleanTaxId } from "@shared/lib/receiptExtras";
import { unvanSorguKur } from "@shared/services/efatura/unvanSorgu";
import { useEffect, useState } from "react";

const resmiUnvanSor = unvanSorguKur(webInvoker);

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
