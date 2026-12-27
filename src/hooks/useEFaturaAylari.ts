import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { ayAraligi } from '../lib/efaturaOzet';
import { aylariGetir, type AyFaturalari, bosAylar } from '../lib/gelenAylar';
import { todayIso } from '../lib/taxCalendar';
import { donemGetirArkaPlan, kaliciDonemOku } from '../services/efatura/donemCache';
import type { EFatura, Yon } from '../services/efatura/qnbEfatura';

/** Verilen ayların (YYYY-MM) e-Faturaları; ekrana her dönüşte önbellekten tazelenir. `aylar` boşsa QNB'ye sorulmaz. */
export function useEFaturaAylari(yon: Yon, aylar: readonly string[]): AyFaturalari<EFatura> {
  const key = `${yon}:${aylar.join(',')}`;
  const [durum, setDurum] = useState<{ key: string; veri: AyFaturalari<EFatura> }>({ key: '', veri: bosAylar(true) });
  useFocusEffect(
    useCallback(() => {
      let iptal = false;
      const liste = key.slice(key.indexOf(':') + 1).split(',').filter(Boolean);
      if (!liste.length) return;
      void aylariGetir<EFatura>(
        liste,
        todayIso().slice(0, 7),
        {
          getir: (ay) => {
            const { from, to } = ayAraligi(ay);
            return donemGetirArkaPlan(yon, from, to);
          },
          kayitli: async (ay) => (await kaliciDonemOku(yon, `${ay}-01`))?.donem.faturalar ?? null,
        },
        (veri) => {
          if (!iptal) setDurum({ key, veri });
        },
      );
      return () => {
        iptal = true;
      };
    }, [key, yon]),
  );
  if (!aylar.length) return bosAylar();
  return durum.key === key ? durum.veri : bosAylar(true);
}
