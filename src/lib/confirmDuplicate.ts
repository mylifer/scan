import { router } from 'expo-router';

import { findPossibleDuplicates } from '../services/supabase/receiptsRepository';
import type { ReceiptData } from '../types/receipt';
import { showActionSheet } from './actionSheet';
import { formatTL, isoToTrDate } from './format';

/**
 * Kayıtlı bir fişle çakışma kontrolü.
 * - Kesin mükerrer (aynı tarih, fiş no ve tutar; VKN'ler çelişmiyor): kaydedilmez, kayıtlı fiş açılabilir.
 * - Olası mükerrer (ör. fiş no yok, aynı tarih ve tutar): kullanıcıya sorulur.
 * @returns kaydetmeye devam edilecekse true
 */
export async function confirmIfDuplicate(data: ReceiptData, excludeId?: string): Promise<boolean> {
  const dups = await findPossibleDuplicates(data, excludeId);
  if (!dups.length) return true;
  const d = dups[0];
  const ozet = `${d.firma_adi} · ${isoToTrDate(d.tarih)} · ${formatTL(d.toplam_tutar)}`;
  return new Promise((resolve) => {
    let answered = false;
    const answer = (v: boolean) => {
      if (answered) return;
      answered = true;
      resolve(v);
    };
    if (d.mukerrer === 'kesin') {
      showActionSheet({
        title: 'Bu fiş zaten kayıtlı',
        message: `${ozet}${d.fis_no ? ` · Fiş no ${d.fis_no}` : ''} aynı fiş numarası ve tutarla kayıtlı. Aynı fiş iki kez kaydedilirse KDV'si iki kez düşülür.`,
        options: [
          {
            label: 'Kayıtlı Fişi Aç',
            onPress: () => {
              answer(false);
              router.push({ pathname: '/receipt/[id]', params: { id: d.id } });
            },
          },
        ],
        cancelLabel: 'Tamam',
        onCancel: () => answer(false),
      });
      return;
    }
    showActionSheet({
      title: 'Bu fiş zaten kayıtlı olabilir',
      message: `${ozet}${dups.length > 1 ? ` ve ${dups.length - 1} fiş daha` : ''} aynı tarih ve tutarla kayıtlı.`,
      options: [{ label: 'Yine de Kaydet', onPress: () => answer(true) }],
      onCancel: () => answer(false),
    });
  });
}
