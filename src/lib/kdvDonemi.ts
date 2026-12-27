import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';
import { devredenFisAylari } from './kdvAy';

/** Bir KDV döneminin bütün girdileri (ay kapanışı ve muhasebe paketi; mobil ve web ortak) */
export interface KdvDonemi {
  ay: string;
  fisler: ReceiptRecord[];
  gelen: EFatura[];
  giden: EFatura[];
  /** Geç gönderilen fişlerin kendi aylarındaki gelen e-Faturalar (aynı alışveriş iki kez sayılmasın) */
  onceki: EFatura[];
  /** Gelen ve giden listeler alınabildi mi */
  efaturaTamam: boolean;
}

export async function kdvDonemiGetir(
  ay: string,
  kaynak: {
    fisler: (ay: string) => Promise<ReceiptRecord[]>;
    /** Ayın e-Faturaları; ne QNB'den ne kayıttan alınabildiyse null */
    donem: (yon: 'gelen' | 'giden', ay: string) => Promise<EFatura[] | null>;
  },
): Promise<KdvDonemi> {
  const [fisler, gelen] = await Promise.all([kaynak.fisler(ay), kaynak.donem('gelen', ay)]);
  const giden = await kaynak.donem('giden', ay);
  const onceki: EFatura[] = [];
  for (const m of devredenFisAylari(fisler, ay)) onceki.push(...((await kaynak.donem('gelen', m)) ?? []));
  return { ay, fisler, gelen: gelen ?? [], giden: giden ?? [], onceki, efaturaTamam: !!gelen && !!giden };
}
