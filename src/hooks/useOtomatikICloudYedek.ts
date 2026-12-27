import { useEffect } from 'react';
import { AppState } from 'react-native';

import { icloudKullanici, icloudOtomatikDene } from '../services/backup/icloudYedek';
import { icloud } from '../services/backup/icloudModulu';

/** Açılış yükü bitsin diye beklenir */
const ILK_BEKLEME_MS = 15_000;
const ARALIK_MS = 3_600_000;

/** Giriş yapılmışken iCloud yedeğini takip eder: açılıştan biraz sonra ve öne gelince (en çok saatte bir) */
export function useOtomatikICloudYedek(userId: string): void {
  useEffect(() => {
    if (!icloud) return;
    void icloudKullanici(userId);
    if (!userId) return;
    let son = 0;
    const dene = () => {
      if (Date.now() - son < ARALIK_MS) return;
      son = Date.now();
      void icloudOtomatikDene();
    };
    const ilk = setTimeout(dene, ILK_BEKLEME_MS);
    const abone = AppState.addEventListener('change', (s) => {
      if (s === 'active') dene();
    });
    return () => {
      clearTimeout(ilk);
      abone.remove();
    };
  }, [userId]);
}
