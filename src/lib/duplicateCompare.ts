import type { ReceiptRecord } from '../types/receipt';

/**
 * Mükerrer şüphesinde yeni fiş ile kayıtlı fişin fotoğrafları yan yana gösterilir; karar kullanıcıdadır
 * (görsel olarak farklıysa farklı fiştir). Pencereyi DuplicateCompareHost çizer.
 */
export interface DuplicateCompareRequest {
  /** Kesin: tarih + fiş no + tutar aynı; olası: yalnız tarih + tutar */
  kesin: boolean;
  kayitli: ReceiptRecord;
  kayitliFoto: string | null;
  yeniFoto: string | null;
  /** Aynı tarih ve tutarla kayıtlı başka fiş sayısı (gösterilen dışında) */
  digerSayisi: number;
  /** 'kaydet': farklı fiş; 'ac': kayıtlı fişi aç; 'vazgec': kaydetme */
  onAnswer: (cevap: 'kaydet' | 'ac' | 'vazgec') => void;
}

type Listener = (req: DuplicateCompareRequest | null) => void;
const listeners = new Set<Listener>();

export function showDuplicateCompare(req: DuplicateCompareRequest) {
  listeners.forEach((l) => l(req));
}

export function subscribeDuplicateCompare(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
