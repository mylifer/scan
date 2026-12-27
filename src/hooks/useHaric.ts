import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { ayniHaric, bosHaric, type HaricKaydi, haricKumesi } from '../lib/haricFaturalar';
import { haricCihaz, haricOku } from '../services/efatura/haricDeposu';

/** Hesaba katılmayan olağan dışı faturalar: önce telefondaki, ardından buluttaki (web ile ortak) kayıt */
export function useHaric(): ReadonlySet<string> {
  const [kayit, setKayit] = useState<HaricKaydi>(bosHaric);
  useFocusEffect(
    useCallback(() => {
      let iptal = false;
      const al = (k: HaricKaydi | null) => {
        if (k && !iptal) setKayit((o) => (ayniHaric(o, k) ? o : k));
      };
      void haricCihaz()
        .then(al)
        .then(haricOku)
        .then(al);
      return () => {
        iptal = true;
      };
    }, []),
  );
  return useMemo(() => haricKumesi(kayit), [kayit]);
}
