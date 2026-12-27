import { Platform } from 'react-native';

import type { ReceiptRecord } from '../types/receipt';

export interface SentDateRequest {
  title: string;
  fisler: Pick<ReceiptRecord, 'tarih' | 'muhasebe_gonderildi_at'>[];
  /** @param at seçilen günün kaydedilecek zamanı (bkz. gonderim.ts → gonderimAni) */
  onSelect: (at: string) => void;
}

type Listener = (req: SentDateRequest) => void;
const listeners = new Set<Listener>();

/** Gönderim günü seçme sayfasını açar (SentDateHost çizer) */
export function showSentDatePicker(req: SentDateRequest) {
  const ac = () => listeners.forEach((l) => l(req));
  // iOS, kapanmakta olan işlem menüsünün üstüne yeni sayfa açamayabilir
  if (Platform.OS === 'ios') setTimeout(ac, 400);
  else ac();
}

export function subscribeSentDatePicker(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
