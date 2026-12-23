import { isaretleReceipts } from '../services/supabase/receiptsRepository';
import type { ReceiptRecord } from '../types/receipt';
import { showActionSheet } from './actionSheet';
import { FAALIYET_DISI, type FisIsareti, ISARET_ETIKETLERI, isaretiVar, isaretli, KDV_DISI } from './fisIsareti';

/** Seçilen fişler için "Faaliyet dışı" / "KDV'ye dahil değil" menüsü (ana sayfa ve Tüm Fişler ortak). */
export function showIsaretSheet(list: Pick<ReceiptRecord, 'id' | 'etiketler'>[], run: (task: () => Promise<string>) => void) {
  if (!list.length) return;
  const ids = list.map((r) => r.id);
  const secenekler = (isaret: FisIsareti) => {
    const ad = ISARET_ETIKETLERI[isaret];
    const var_ = list.filter((r) => isaretiVar(r, isaret)).length;
    const yok = list.filter((r) => !isaretli(r, isaret)).length;
    return [
      ...(yok ? [{ label: `${ad} (${yok})`, onPress: () => run(async () => `${await isaretleReceipts(ids, isaret, true)} fiş işaretlendi: ${ad}`) }] : []),
      ...(var_ ? [{ label: `Kaldır: ${ad} (${var_})`, onPress: () => run(async () => `${await isaretleReceipts(ids, isaret, false)} fişin işareti kaldırıldı`) }] : []),
    ];
  };
  showActionSheet({
    title: `${list.length} fiş`,
    message: `"${ISARET_ETIKETLERI[KDV_DISI]}" fişler harcamalarda kalır, KDV hesabına katılmaz. "${ISARET_ETIKETLERI[FAALIYET_DISI]}" yalnızca hatırlatmadır, hesabı değiştirmez.`,
    options: [...secenekler(KDV_DISI), ...secenekler(FAALIYET_DISI)],
  });
}
