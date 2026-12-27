import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { BulutDurumu } from '../../lib/icloudYedek';

/** modules/icloud-yedek: yalnızca 1.67.0 ve sonrası TestFlight sürümlerinde vardır */
interface ICloudYedekModulu {
  klasorSec(): Promise<string | null>;
  klasor(): Promise<string | null>;
  klasoruUnut(): Promise<void>;
  kaydet(kaynakUri: string, ad: string): Promise<void>;
  durumlar(adlar: string[]): Promise<Record<string, BulutDurumu>>;
  sil(ad: string): Promise<void>;
  ucretsizBaglanti(): Promise<boolean>;
}

function yukle(): ICloudYedekModulu | null {
  if (Platform.OS !== 'ios') return null;
  try {
    return requireOptionalNativeModule<ICloudYedekModulu>('ICloudYedek');
  } catch {
    return null;
  }
}

export const icloud = yukle();
