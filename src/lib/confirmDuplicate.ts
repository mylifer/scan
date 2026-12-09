import { router } from 'expo-router';

import { findPossibleDuplicates, getReceiptImageUrl } from '../services/supabase/receiptsRepository';
import type { ReceiptData } from '../types/receipt';
import { showDuplicateCompare } from './duplicateCompare';

/**
 * Kayıtlı bir fişle çakışma kontrolü. Aynı fiş olabilecek bir kayıt varsa (kesin: tarih + fiş no + tutar;
 * olası: tarih + tutar) iki fişin fotoğrafı yan yana gösterilir ve karar kullanıcıya bırakılır:
 * görsel olarak farklıysa farklı fiştir.
 * @param yeniFoto kaydedilmek üzere olan fişin fotoğrafı (yerel ya da imzalı adres); yoksa null
 * @returns kaydetmeye devam edilecekse true
 */
export async function confirmIfDuplicate(data: ReceiptData, excludeId?: string, yeniFoto: string | null = null): Promise<boolean> {
  const dups = await findPossibleDuplicates(data, excludeId);
  if (!dups.length) return true;
  const d = dups[0]!;
  const kayitliFoto = d.image_path ? await getReceiptImageUrl(d.image_path, 600).catch(() => null) : null;
  return new Promise((resolve) => {
    showDuplicateCompare({
      kesin: d.mukerrer === 'kesin',
      kayitli: d,
      kayitliFoto,
      yeniFoto,
      digerSayisi: dups.length - 1,
      onAnswer: (cevap) => {
        resolve(cevap === 'kaydet');
        if (cevap === 'ac') router.push({ pathname: '/receipt/[id]', params: { id: d.id } });
      },
    });
  });
}
