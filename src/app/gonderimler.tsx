import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, ScrollView } from 'react-native';

import { EmptyState } from '../components/ui/EmptyState';
import { ListRow, ListSection } from '../components/ui/List';
import { useAllReceipts } from '../hooks/useAllReceipts';
import { GONDERIM_YOK, gonderimler, gonderimOzetMetni, kdvDonemiMetni } from '../lib/gonderimler';
import { useTheme } from '../lib/theme';

/** Muhasebeciye yapılan gönderimler, ay ay */
export default function GonderimlerScreen() {
  const theme = useTheme();
  const { receipts, error, loading, refresh } = useAllReceipts();
  const liste = useMemo(() => gonderimler(receipts ?? []), [receipts]);
  if (!receipts && loading) return <ActivityIndicator style={{ marginTop: 48 }} />;
  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}>
      {error ? (
        <ListSection>
          <ListRow title={receipts ? 'Çevrimdışı · son veriler gösteriliyor' : 'Fişler alınamadı'} subtitle={error} tone="action" onPress={refresh} />
        </ListSection>
      ) : null}
      {liste.length ? (
        <ListSection footer="Fişlerin gönderildi işaretindeki güne göre listelenir.">
          {liste.map((g) => (
            <ListRow
              key={g.ay}
              cokSatir
              title={g.baslik}
              subtitle={`${gonderimOzetMetni(g.ozet)}\n${kdvDonemiMetni(g)}`}
              icon={{ sf: 'paperplane.fill', ion: 'paper-plane', color: theme.green }}
              chevron
              onPress={() => router.push({ pathname: '/gonderim/[ay]', params: { ay: g.ay } })}
            />
          ))}
        </ListSection>
      ) : receipts ? (
        <EmptyState icon={{ sf: 'paperplane', ion: 'paper-plane-outline' }} title="Gönderim Yok" message={GONDERIM_YOK} />
      ) : null}
    </ScrollView>
  );
}
