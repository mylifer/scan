import { router } from 'expo-router';

import { findPossibleDuplicates, getReceiptImageUrl, isaretleReceipts } from '../services/supabase/receiptsRepository';
import type { ReceiptData } from '../types/receipt';
import { showDuplicateCompare } from './duplicateCompare';
import { farkliFisYaz } from './kontrol';

/**
 * Kayıtlı bir fişle çakışma kontrolü. Aynı fiş olabilecek bir kayıt varsa (kesin: tarih + fiş no + tutar;
 * olası: tarih + tutar) iki fişin fotoğrafı yan yana gösterilir ve karar kullanıcıya bırakılır:
 * görsel olarak farklıysa farklı fiştir.
 * @param yeniFoto kaydedilmek üzere olan fişin fotoğrafı (yerel ya da imzalı adres); yoksa null
 * "Farklı Fiş, Kaydet" cevabı saklanır: `data` ve kayıtlı fiş "mükerrer değil" etiketini alır (bkz. farkliFisYaz).
 * @returns kaydetmeye devam edilecekse true
 */
export async function confirmIfDuplicate(data: ReceiptData, excludeId?: string, yeniFoto: string | null = null): Promise<boolean> {
  const dups = await findPossibleDuplicates(data, excludeId);
  if (!dups.length) return true;
  const d = dups[0]!;
  const kayitliFoto = d.image_path ? await getReceiptImageUrl(d.image_path, 600).catch(() => null) : null;
  const kaydet = await new Promise<boolean>((resolve) => {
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
  if (kaydet) await farkliFisYaz(data, dups, isaretleReceipts);
  return kaydet;
}
