import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { ReceiptRow } from '../../components/dashboard/ReceiptRow';
import { EmptyState } from '../../components/ui/EmptyState';
import { ListRow, ListSection } from '../../components/ui/List';
import { useAllReceipts } from '../../hooks/useAllReceipts';
import { formatTL } from '../../lib/format';
import { gonderimOzeti } from '../../lib/gonderim';
import { gonderimBasligi, gonderimler, gonderimOzetMetni, kdvDonemiMetni } from '../../lib/gonderimler';
import { useTheme } from '../../lib/theme';

/** Bir ayda muhasebeciye gönderilen fişler, gönderildikleri güne göre */
export default function GonderimScreen() {
  const theme = useTheme();
  const { ay } = useLocalSearchParams<{ ay: string }>();
  const { receipts, error, loading, refresh } = useAllReceipts();
  const g = useMemo(() => gonderimler(receipts ?? []).find((x) => x.ay === ay), [receipts, ay]);
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: gonderimBasligi(ay) }} />
      {!receipts && loading ? (
        <ActivityIndicator style={{ marginTop: 48 }} />
      ) : (
        <FlatList
          data={g?.gunler ?? []}
          keyExtractor={(x) => x.gun}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}
          ListHeaderComponent={
            <>
              {error ? (
                <ListSection>
                  <ListRow title={receipts ? 'Çevrimdışı · son veriler gösteriliyor' : 'Fişler alınamadı'} subtitle={error} tone="action" onPress={refresh} />
                </ListSection>
              ) : null}
              {g ? (
                <ListSection>
                  <ListRow cokSatir title={gonderimOzetMetni(g.ozet)} subtitle={kdvDonemiMetni(g)} icon={{ sf: 'paperplane.fill', ion: 'paper-plane', color: theme.green }} />
                </ListSection>
              ) : null}
            </>
          }
          ListEmptyComponent={receipts ? <EmptyState icon={{ sf: 'paperplane', ion: 'paper-plane-outline' }} title="Fiş Yok" message="Bu ay gönderildi olarak işaretli fiş kalmadı." /> : undefined}
          renderItem={({ item }) => (
            <ListSection header={`${item.baslik} · ${item.fisler.length} fiş · ${formatTL(gonderimOzeti(item.fisler).toplam)}`}>
              {item.fisler.map((r) => (
                <ReceiptRow key={r.id} receipt={r} onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: r.id } })} />
              ))}
            </ListSection>
          )}
        />
      )}
    </View>
  );
}
