import { usePreventRemove } from 'expo-router/react-navigation';

import { confirmDestructive } from '../lib/actionSheet';

/**
 * Kaydedilmemiş değişiklik varken ekrandan çıkmadan önce sorar (geri düğmesi, kaydırarak kapatma).
 * Kaydettikten sonra programla çıkmadan hemen önce, dönen işlev (`allowLeave()`) çağrılır; aksi hâlde onay sorulurdu.
 *
 * Engellenen çıkış yalnızca `repeat()` ile sürdürülür: `navigation.dispatch(data.action)` engeli kaldırmadığı için
 * yeniden engellenir ve sonsuz döngüye girer (React #185, boş ekran).
 */
export function useConfirmLeave(dirty: boolean): () => void {
  return usePreventRemove(dirty, ({ repeat }) => {
    confirmDestructive('Değişiklikler kaydedilmedi', 'Çıkarsanız girdiğiniz bilgiler kaybolur.', 'Kaydetmeden Çık', repeat);
  });
}
