"use client";

import { aylariGetir, type AyFaturalari, bosAylar } from "@shared/lib/gelenAylar";
import { araliktakiAylar, type GiderListesi, giderleriBirlestir } from "@shared/lib/giderler";
import type { PeriodRange } from "@shared/lib/period";
import { todayIso } from "@shared/lib/taxCalendar";
import { giderKategorileriOku, type GiderKategorileri, giderKategorisiYaz } from "@shared/services/efatura/giderKategorileri";
import type { Kategori, ReceiptRecord } from "@shared/types/receipt";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ayOffset, fetchDonemArkaPlan, readPersistedDonem, type EFatura, type Yon } from "@/lib/efatura";
import { listReceipts } from "@/lib/receipts";
import { supabase } from "@/lib/supabase";

/** Verilen ayların (YYYY-MM) e-Faturaları. `aylar` boşsa QNB'ye sorulmaz. */
export function useEFaturaAylari(yon: Yon, aylar: readonly string[]): AyFaturalari<EFatura> {
  const key = `${yon}:${aylar.join(",")}`;
  const [durum, setDurum] = useState<{ key: string; veri: AyFaturalari<EFatura> }>({ key: "", veri: bosAylar(true) });
  useEffect(() => {
    let iptal = false;
    const liste = key.slice(key.indexOf(":") + 1).split(",").filter(Boolean);
    if (!liste.length) return;
    void aylariGetir<EFatura>(
      liste,
      todayIso().slice(0, 7),
      {
        getir: (ay) => fetchDonemArkaPlan(yon, ayOffset(ay)),
        kayitli: (ay) => readPersistedDonem(yon, ayOffset(ay))?.data.faturalar ?? null,
      },
      (veri) => {
        if (!iptal) setDurum({ key, veri });
      },
    );
    return () => {
      iptal = true;
    };
  }, [key, yon]);
  if (!aylar.length) return bosAylar();
  return durum.key === key ? durum.veri : bosAylar(true);
}

/** Aralıktaki fişler (`from` boşsa hepsi); aralık değişince önceki sonuç gösterilmez */
export function useFisler(from?: string, to?: string): { fisler: ReceiptRecord[] | null; hata: string | null; yenile: () => void } {
  const [tur, setTur] = useState(0);
  const key = `${from ?? ""}:${to ?? ""}`;
  const [d, setD] = useState<{ key: string; fisler: ReceiptRecord[] | null; hata: string | null }>({ key: "", fisler: null, hata: null });
  useEffect(() => {
    let iptal = false;
    listReceipts(from && to ? { from, to } : undefined).then(
      (fisler) => !iptal && setD({ key, fisler, hata: null }),
      (e: unknown) => !iptal && setD({ key, fisler: null, hata: e instanceof Error ? e.message : "Fişler alınamadı." }),
    );
    return () => {
      iptal = true;
    };
  }, [key, from, to, tur]);
  const guncel = d.key === key;
  return { fisler: guncel ? d.fisler : null, hata: guncel ? d.hata : null, yenile: useCallback(() => setTur((t) => t + 1), []) };
}

/** e-Faturaların satıcıya göre kategorileri; telefonla ortak (012 kurulumu) */
function useGiderKategorileri() {
  const [v, setV] = useState<GiderKategorileri>({ secilen: null, ogrenilen: new Map() });
  useEffect(() => {
    let iptal = false;
    void giderKategorileriOku(supabase).then((d) => !iptal && setV(d), () => {});
    return () => {
      iptal = true;
    };
  }, []);
  const kaydet = useCallback(async (satici: string, k: Kategori) => {
    const uid = (await supabase.auth.getSession()).data.session?.user.id;
    if (!uid) throw new Error("Oturum bulunamadı. Yeniden giriş yapın.");
    await giderKategorisiYaz(supabase, uid, satici, k);
    setV((e) => ({ ...e, secilen: new Map(e.secilen ?? []).set(satici, k) }));
  }, []);
  return { ...v, kaydet };
}

export interface DonemGiderleri {
  /** Fişler henüz gelmediyse null */
  liste: GiderListesi | null;
  hata: string | null;
  /** e-Faturaları alınamayan ay sayısı */
  eksik: number;
  yukleniyor: boolean;
  kategoriler: ReturnType<typeof useGiderKategorileri>;
}

/** Dönemin ortak giderleri: fişler + gelen e-Faturalar, aynı alışveriş bir kez */
export function useGiderler(range: Pick<PeriodRange, "from" | "to">): DonemGiderleri {
  const kategoriler = useGiderKategorileri();
  const { fisler, hata } = useFisler(range.from, range.to);
  const aylar = araliktakiAylar(range.from, range.to, todayIso().slice(0, 7));
  const gelen = useEFaturaAylari("gelen", aylar);
  // İade ettiğim alışlar (kestiğim iade faturaları) giderden düşülür
  const giden = useEFaturaAylari("giden", aylar);
  const { secilen, ogrenilen } = kategoriler;
  const liste = useMemo(
    () => (fisler ? giderleriBirlestir(fisler, gelen.faturalar, secilen ?? undefined, ogrenilen, giden.faturalar) : null),
    [fisler, gelen.faturalar, giden.faturalar, secilen, ogrenilen],
  );
  return { liste, hata, eksik: new Set([...gelen.eksikAylar, ...giden.eksikAylar]).size, yukleniyor: gelen.yukleniyor || giden.yukleniyor, kategoriler };
}
