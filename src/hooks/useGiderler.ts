import { useMemo } from 'react';

import { araliktakiAylar, type GiderListesi, giderleriBirlestir } from '../lib/giderler';
import { ayEkle } from '../lib/kdvAy';
import { type Period, periodRange } from '../lib/period';
import type { PeriodSummary } from '../lib/summary';
import { todayIso } from '../lib/taxCalendar';
import { useEFaturaAylari } from './useEFaturaAylari';
import { useGiderKategorileri } from './useGiderKategorileri';

export interface DonemGiderleri {
  /** Dönemin giderleri; fişler henüz gelmediyse null */
  liste: GiderListesi | null;
  /** Aylık görünümde önceki ayın giderleri (kapsamı bu aydan farklıysa null: yanlış kıyas yapılmasın) */
  onceki: GiderListesi | null;
  /** e-Faturaları alınamayan aylar */
  eksik: number;
  yukleniyor: boolean;
  /** Tüm zamanlarda e-Faturalar katılmaz (bütün geçmişi QNB'den istemek çok uzun sürer) */
  efaturali: boolean;
  kategoriler: ReturnType<typeof useGiderKategorileri>;
}

/** Dönemin ortak giderleri: fişler + gelen e-Faturalar, aynı alışveriş bir kez */
export function useGiderler(period: Period, summary: PeriodSummary | null, oncekiSummary: PeriodSummary | null = null): DonemGiderleri {
  const kategoriler = useGiderKategorileri();
  const range = periodRange(period);
  const simdikiAy = todayIso().slice(0, 7);
  const aylar = range ? araliktakiAylar(range.from, range.to, simdikiAy) : [];
  const oncekiAy = period.mode === 'month' && range ? [ayEkle(range.from.slice(0, 7), -1)] : [];
  const bu = useEFaturaAylari('gelen', aylar);
  const once = useEFaturaAylari('gelen', oncekiAy);
  const { secilen, ogrenilen } = kategoriler;
  const liste = useMemo(() => (summary ? giderleriBirlestir(summary.fisler, bu.faturalar, secilen ?? undefined, ogrenilen) : null), [summary, bu.faturalar, secilen, ogrenilen]);
  // Kıyas ancak iki ay aynı kapsamdaysa anlamlı: ikisinin de e-Faturaları var ya da ikisinin de yok
  const onceTamam = !!oncekiAy.length && !bu.yukleniyor && !once.yukleniyor && !!once.eksikAylar.length === !!bu.eksikAylar.length;
  const onceki = useMemo(
    () => (oncekiSummary && onceTamam ? giderleriBirlestir(oncekiSummary.fisler, once.faturalar, secilen ?? undefined, ogrenilen) : null),
    [oncekiSummary, onceTamam, once.faturalar, secilen, ogrenilen],
  );
  return { liste, onceki, eksik: bu.eksikAylar.length, yukleniyor: bu.yukleniyor, efaturali: !!range, kategoriler };
}
