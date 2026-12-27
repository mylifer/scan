import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { BulkActions } from '../hooks/useBulkActions';
import { type as t, useTheme } from '../lib/theme';
import { Icon } from './ui/Icon';

/** Seçim modunun alt çubuğu: her listede aynı dört düğme */
export function BulkBar({ bulk }: { bulk: BulkActions }) {
  const theme = useTheme();
  const kapali = !bulk.count || bulk.busy;
  const dugmeler = [
    { ad: 'Kategori', sf: 'tag', ion: 'pricetag-outline', onPress: bulk.kategori, renk: theme.blue },
    { ad: 'İşaretle', sf: 'flag', ion: 'flag-outline', onPress: bulk.isaretle, renk: theme.blue },
    { ad: 'Gönderildi', sf: 'paperplane', ion: 'paper-plane-outline', onPress: bulk.gonderildi, renk: theme.blue },
    { ad: 'Sil', sf: 'trash', ion: 'trash-outline', onPress: bulk.sil, renk: theme.red },
  ];
  return (
    <View>
      <Text style={[t.footnote, { color: theme.secondaryLabel, textAlign: 'center' }]}>{bulk.count ? `${bulk.count} fiş seçildi` : 'Fiş seçin'}</Text>
      <View style={styles.row}>
        {dugmeler.map((d) => (
          <Pressable
            key={d.ad}
            onPress={d.onPress}
            disabled={kapali}
            accessibilityRole="button"
            accessibilityLabel={d.ad}
            style={({ pressed }) => [styles.dugme, { opacity: kapali ? 0.35 : pressed ? 0.5 : 1 }]}>
            {bulk.busy && d.ad === 'Gönderildi' ? <ActivityIndicator /> : <Icon sf={d.sf} ion={d.ion} size={22} color={d.renk} />}
            <Text style={[t.caption1, { color: d.renk }]} numberOfLines={1}>
              {d.ad}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  dugme: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 },
});
