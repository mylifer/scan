import { aySonucu } from "@shared/lib/devredenKdv";
import { ayEkle } from "@shared/lib/kdvAy";
import { type KdvDonemi, kdvDonemiGetir } from "@shared/lib/kdvDonemi";
import { FIS_TIMEOUT_MS, QNB_TIMEOUT_MS } from "@shared/lib/kdvYukle";
import { withTimeout } from "@shared/lib/retry";
import { ayOffset, fetchDonemArkaPlan, readPersistedDonem, type EFatura, type Yon } from "@/lib/efatura";
import { listReceiptsForKdv } from "@/lib/receipts";

/** Ayın tarayıcıda kayıtlı gelen e-Faturaları */
export const kayitliGelen = (ay: string): EFatura[] | null => readPersistedDonem("gelen", ayOffset(ay))?.data.faturalar ?? null;

/** QNB yanıt vermezse tarayıcıdaki son kayıt; o da yoksa null */
async function donem(yon: Yon, ay: string): Promise<EFatura[] | null> {
  try {
    return (await withTimeout(fetchDonemArkaPlan(yon, ayOffset(ay)), QNB_TIMEOUT_MS, "QNB")).faturalar;
  } catch {
    return readPersistedDonem(yon, ayOffset(ay))?.data.faturalar ?? null;
  }
}

const kaynak = {
  fisler: (a: string) => withTimeout(listReceiptsForKdv({ from: `${a}-01`, to: `${ayEkle(a, 1)}-01` }), FIS_TIMEOUT_MS, "Fiş sorgusu"),
  donem,
};

/** Bir ayın devredensiz KDV sonucu (devreden KDV zinciri için); e-Faturaları alınamıyorsa null */
export const ayKdvSonucu = (ay: string, haric: ReadonlySet<string>): Promise<number | null> => aySonucu(ay, kaynak, haric);

/** Dönemin fişleri ve e-Faturaları (ay kapanışı, muhasebe paketi) */
export const kdvDonemiYukle = (ay: string): Promise<KdvDonemi> => kdvDonemiGetir(ay, kaynak);
