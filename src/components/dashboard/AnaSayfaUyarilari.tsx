import { router } from 'expo-router';

import type { useMonthlySummary } from '../../hooks/useMonthlySummary';
import { useUserExtras } from '../../hooks/useUserExtras';
import { useTheme } from '../../lib/theme';
import { yedekSorunu } from '../../lib/icloudYedek';
import { yedekGerekli, yedekMetni } from '../../lib/userExtras';
import { reloadApp, useWebUpdateAvailable } from '../../lib/webUpdate';
import { useICloudYedek } from '../../services/backup/icloudYedek';
import { ListRow, ListSection } from '../ui/List';

/** Ana sayfanın üstündeki uyarılar: yeni sürüm, veritabanı kurulumu, yedek zamanı, bağlantı hatası */
export function AnaSayfaUyarilari({ ay, needsCategorySetup }: { ay: ReturnType<typeof useMonthlySummary>; needsCategorySetup: boolean }) {
  const theme = useTheme();
  const updateAvailable = useWebUpdateAvailable();
  const extras = useUserExtras();
  const ic = useICloudYedek();
  const icloudSorunu = ic.klasor || !ic.klasorVar ? yedekSorunu(ic.durum, ic.klasorVar) : null;
  const { summary: s, error, offlineSince, refresh } = ay;
  return (
    <>
      {updateAvailable && (
        <ListSection>
          <ListRow
            title="Yeni sürüm hazır"
            subtitle="Güncellemek için dokunun"
            icon={{ sf: 'arrow.down.circle.fill', ion: 'arrow-down-circle', color: theme.blue }}
            onPress={reloadApp}
            chevron
          />
        </ListSection>
      )}

      {needsCategorySetup && (
        <ListSection>
          <ListRow
            title="Veritabanını güncelle"
            subtitle="Yeni kategoriler, fiş no, VKN, not ve etiketler"
            icon={{ sf: 'tag.fill', ion: 'pricetag', color: theme.purple }}
            onPress={() => router.push('/setup-categories')}
            chevron
          />
        </ListSection>
      )}

      {icloudSorunu && (
        <ListSection>
          <ListRow
            title={icloudSorunu.baslik}
            subtitle={icloudSorunu.aciklama}
            icon={{ sf: 'exclamationmark.icloud.fill', ion: 'cloud-offline', color: theme.orange }}
            onPress={() => router.navigate('/settings')}
            chevron
          />
        </ListSection>
      )}

      {!icloudSorunu && !!s?.fisler.length && yedekGerekli(extras) && (
        <ListSection>
          <ListRow
            title="Yedek alma zamanı"
            subtitle={extras?.sonYedekAt ? `Son yedek ${yedekMetni(extras)}` : 'Fişlerinizin yedeği henüz alınmadı'}
            icon={{ sf: 'icloud.and.arrow.up.fill', ion: 'cloud-upload', color: theme.blue }}
            onPress={() => router.navigate('/settings')}
            chevron
          />
        </ListSection>
      )}

      {error && (
        <ListSection>
          <ListRow
            title={offlineSince ? 'Çevrimdışı' : 'Veriler alınamadı'}
            subtitle={offlineSince ? `Son veriler · ${formatSavedAt(offlineSince)}` : error}
            icon={{ sf: 'wifi.exclamationmark', ion: 'cloud-offline', color: theme.orange }}
            onPress={refresh}
            chevron
          />
        </ListSection>
      )}
    </>
  );
}

function formatSavedAt(ms: number) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `bugün ${time}` : `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} ${time}`;
}
