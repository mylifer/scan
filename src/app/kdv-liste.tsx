import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { ReceiptRow } from '../components/dashboard/ReceiptRow';
import { EmptyState } from '../components/ui/EmptyState';
import { ListRow, ListSection } from '../components/ui/List';
import { formatTL, isoToTrDate, round2 } from '../lib/format';
import { listeBos, listeKdv, secilenKdvListe } from '../lib/kdvListe';
import { useTheme } from '../lib/theme';

/** KDV ekranında dokunulan tutarı oluşturan fişler ya da faturalar */
export default function KdvListeScreen() {
  const theme = useTheme();
  const [liste] = useState(secilenKdvListe);
  if (!liste || listeBos(liste)) {
    return <EmptyState icon={{ sf: 'list.bullet', ion: 'list' }} title="Liste Yok" message="KDV ekranına dönüp bir tutara dokunun." />;
  }
  const kdv = round2(liste.fisler.reduce((t, r) => t + listeKdv(liste, r), 0) + liste.faturalar.reduce((t, f) => t + (f.kdv ?? 0), 0));
  const adet = liste.fisler.length + liste.faturalar.length;
  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: liste.baslik }} />
      <ListSection header={`${adet} kayıt · KDV ${formatTL(kdv)}`} footer={liste.aciklama}>
        {liste.fisler.map((r) => (
          <ReceiptRow key={r.id} receipt={r} onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: r.id } })} />
        ))}
        {liste.faturalar.map((f) => (
          <ListRow
            key={f.ettn || f.belgeNo}
            title={f.unvan}
            subtitle={[isoToTrDate(f.tarih), f.belgeNo, typeof f.kdv === 'number' ? `KDV ${formatTL(f.kdv)}` : 'KDV bilgisi yok'].join(' · ')}
            value={formatTL(f.tutar)}
            chevron={!!f.ettn}
            onPress={
              f.ettn
                ? () => router.push({ pathname: '/efatura-detay', params: { yon: liste.yon, ettn: f.ettn, unvan: f.unvan, tur: f.tur ?? 'efatura', belgeNo: f.belgeNo } })
                : undefined
            }
          />
        ))}
      </ListSection>
    </ScrollView>
  );
}
