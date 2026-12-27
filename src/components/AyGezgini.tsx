import { Pressable, StyleSheet, Text, View } from 'react-native';

import { haptics } from '../lib/haptics';
import { type as t, useTheme } from '../lib/theme';
import { Icon } from './ui/Icon';

/** "‹ Kasım 2026 ›": aylar (ya da yıllar) arasında gezinme */
export function AyGezgini({ baslik, geri, ileri, birim = 'ay' }: { baslik: string; geri?: () => void; ileri?: () => void; birim?: 'ay' | 'yıl' }) {
  const theme = useTheme();
  const dugme = (yon: 'left' | 'right', onPress?: () => void) => (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress?.();
      }}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${yon === 'left' ? 'Önceki' : 'Sonraki'} ${birim}`}
      hitSlop={8}
      style={({ pressed }) => [styles.dugme, { opacity: !onPress ? 0.25 : pressed ? 0.5 : 1 }]}>
      <Icon sf={`chevron.${yon}`} ion={yon === 'left' ? 'chevron-back' : 'chevron-forward'} size={16} color={theme.blue} weight="semibold" />
    </Pressable>
  );
  return (
    <View style={[styles.row, { backgroundColor: theme.card }]}>
      {dugme('left', geri)}
      <Text style={[t.headline, { color: theme.label }]}>{baslik}</Text>
      {dugme('right', ileri)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginHorizontal: 16, marginBottom: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  dugme: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
