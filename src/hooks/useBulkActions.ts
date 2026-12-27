import { useState } from 'react';

import { confirmDestructive } from '../lib/actionSheet';
import { showAlert } from '../lib/alert';
import { showIsaretSheet } from '../lib/bulkIsaret';
import { showSentSheet } from '../lib/bulkSent';
import { showCategoryPicker } from '../lib/categoryPicker';
import { errorMessage } from '../lib/errors';
import { haptics } from '../lib/haptics';
import { categoryMeta } from '../lib/theme';
import { showToast } from '../lib/toast';
import { categoriesReady } from '../services/supabase/schema';
import { deleteReceipt, updateReceiptsCategory } from '../services/supabase/receiptsRepository';
import { ESKI_KATEGORILER, type ReceiptRecord } from '../types/receipt';

export interface BulkActions {
  busy: boolean;
  count: number;
  kategori: () => void;
  isaretle: () => void;
  gonderildi: () => void;
  sil: () => void;
}

/** Seçilen fişler için her ekranda aynı dört işlem: Kategori, İşaretle, Gönderildi, Sil */
export function useBulkActions(list: ReceiptRecord[], opts: { onDone: () => void; refresh: () => Promise<unknown> }): BulkActions {
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<string>) {
    setBusy(true);
    try {
      const message = await task();
      haptics.success();
      opts.onDone();
      await opts.refresh();
      showToast(message, 'info');
    } catch (e) {
      haptics.error();
      showAlert('İşlem tamamlanamadı', errorMessage(e));
      await opts.refresh();
    } finally {
      setBusy(false);
    }
  }

  function kategori() {
    const ids = list.map((r) => r.id);
    if (!ids.length) return;
    showCategoryPicker({
      title: `${ids.length} fişin kategorisi`,
      onSelect: async (k) => {
        if (!ESKI_KATEGORILER.includes(k) && (await categoriesReady()) === false) {
          showAlert('Kurulum gerekli', 'Bu kategoriyi kullanmak için önce ana sayfadaki "Veritabanını güncelle" adımını tamamlayın.');
          return;
        }
        await run(async () => `${await updateReceiptsCategory(ids, k)} fiş ${categoryMeta(k).label} yapıldı`);
      },
    });
  }

  function sil() {
    if (!list.length) return;
    confirmDestructive(`${list.length} Fiş`, 'Seçilen fişler silinecek. Çöp kutusu etkinse 30 gün içinde Ayarlar → Son Silinenler’den geri alabilirsiniz.', `${list.length} Fişi Sil`, () =>
      run(async () => {
        let trashed = 0;
        let deleted = 0;
        // Sırayla: biri başarısız olursa öncekiler silinmiş, sonrakiler dokunulmamış kalır
        for (const r of list) {
          if ((await deleteReceipt(r)) === 'trash') trashed++;
          else deleted++;
        }
        return trashed ? `${trashed + deleted} fiş Son Silinenler’e taşındı` : `${deleted} fiş silindi`;
      }),
    );
  }

  return { busy, count: list.length, kategori, isaretle: () => showIsaretSheet(list, run), gonderildi: () => showSentSheet(list, run), sil };
}
