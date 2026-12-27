import { ayAraligi } from '../../lib/efaturaOzet';
import { ayEkle } from '../../lib/kdvAy';
import { type KdvDonemi, kdvDonemiGetir } from '../../lib/kdvDonemi';
import { FIS_TIMEOUT_MS, QNB_TIMEOUT_MS } from '../../lib/kdvYukle';
import { withTimeout } from '../../lib/retry';
import { getKdvReceipts } from '../supabase/receiptsRepository';
import { donemGetirArkaPlan, kaliciDonemOku } from './donemCache';

/** Dönemin fişleri ve e-Faturaları; QNB yanıt vermezse telefondaki son kayıt kullanılır */
export function kdvDonemiYukle(ay: string): Promise<KdvDonemi> {
  return kdvDonemiGetir(ay, {
    fisler: (a) => withTimeout(getKdvReceipts({ from: `${a}-01`, to: `${ayEkle(a, 1)}-01` }), FIS_TIMEOUT_MS, 'Fiş sorgusu'),
    donem: async (yon, a) => {
      const { from, to } = ayAraligi(a);
      try {
        return (await withTimeout(donemGetirArkaPlan(yon, from, to), QNB_TIMEOUT_MS, 'QNB')).faturalar;
      } catch {
        return (await kaliciDonemOku(yon, from))?.donem.faturalar ?? null;
      }
    },
  });
}
