import { showActionSheet } from './actionSheet';
import { type ReceiptFormValues, tutarUyarisi } from './receiptForm';

/** KDV'leri toplamıyla uyuşmayan fiş kaydedilmeden önce sorulur; true ise kaydetmeye devam edilir */
export function confirmTutar(values: ReceiptFormValues): Promise<boolean> {
  const uyari = tutarUyarisi(values);
  if (!uyari) return Promise.resolve(true);
  return new Promise((resolve) => {
    showActionSheet({
      title: 'Tutarlar uyuşmuyor',
      message: uyari,
      options: [{ label: 'Yine de Kaydet', onPress: () => resolve(true) }],
      cancelLabel: 'Düzelt',
      onCancel: () => resolve(false),
    });
  });
}
