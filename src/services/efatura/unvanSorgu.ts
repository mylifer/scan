import { cleanTaxId, isValidTaxId } from '../../lib/receiptExtras';
import { getResmiUnvan, type InvokeFn } from './qnbEfatura';

export interface UnvanSonucu {
  /** Resmi unvan; null: numara e-Fatura kayıtlarında yok */
  unvan: string | null;
  /** Yalnızca alıcı numarası sorulduysa ve karşılaştırılabiliyorsa */
  aliciBenim?: boolean;
}

/**
 * VKN/TCKN'nin resmi unvanını sorar; her numara oturumda bir kez sorulur. Yardımcı bilgidir: QNB kapalıysa,
 * hesabın yetkisi yoksa ya da numara geçersizse undefined döner, hata göstermez ve fiş kaydını etkilemez.
 */
export function unvanSorguKur(invoke: InvokeFn) {
  const bellek = new Map<string, Promise<UnvanSonucu | undefined>>();
  return (numara: string, aliciVkn?: string): Promise<UnvanSonucu | undefined> => {
    const vkn = cleanTaxId(numara);
    if (!isValidTaxId(vkn)) return Promise.resolve(undefined);
    const anahtar = `${vkn}:${aliciVkn ?? ''}`;
    const onceki = bellek.get(anahtar);
    if (onceki) return onceki;
    const p = getResmiUnvan(invoke, vkn, aliciVkn).catch(() => {
      bellek.delete(anahtar);
      return undefined;
    });
    bellek.set(anahtar, p);
    return p;
  };
}
