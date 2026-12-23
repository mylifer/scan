import { aySonucu } from '../../lib/devredenKdv';
import { ayAraligi } from '../../lib/efaturaOzet';
import { ayEkle } from '../../lib/kdvAy';
import { FIS_TIMEOUT_MS, QNB_TIMEOUT_MS } from '../../lib/kdvYukle';
import { withTimeout } from '../../lib/retry';
import { getKdvReceipts } from '../supabase/receiptsRepository';
import { donemGetir, kaliciDonemOku, qnbDurum } from './donemCache';

/** Bir ayın devredensiz KDV sonucu (devreden KDV zinciri için); e-Faturaları alınamıyorsa null */
export function ayKdvSonucu(ay: string, haric: ReadonlySet<string>): Promise<number | null> {
  return aySonucu(
    ay,
    {
      fisler: (a) => withTimeout(getKdvReceipts({ from: `${a}-01`, to: `${ayEkle(a, 1)}-01` }), FIS_TIMEOUT_MS, 'Fiş sorgusu'),
      donem: async (yon, a) => {
        const { from, to } = ayAraligi(a);
        // QNB girişi başarısızsa hesap kilitlenmesin: yalnızca kayıtlı sonuç kullanılır
        if (!qnbDurum.loginFailed) {
          try {
            return (await withTimeout(donemGetir(yon, from, to), QNB_TIMEOUT_MS, 'QNB')).faturalar;
          } catch {
            // kayıtlı sonuca düşülür
          }
        }
        return (await kaliciDonemOku(yon, from))?.donem.faturalar ?? null;
      },
    },
    haric,
  );
}
