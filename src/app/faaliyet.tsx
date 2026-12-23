import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { HeaderTextButton } from '../components/ui/HeaderButton';
import { ListRow, ListSection } from '../components/ui/List';
import { useSingleFlight } from '../hooks/useSingleFlight';
import { useUserExtras } from '../hooks/useUserExtras';
import { showAlert } from '../lib/alert';
import { errorMessage } from '../lib/errors';
import { haptics } from '../lib/haptics';
import { fontFamily, type as t, useTheme } from '../lib/theme';
import { showToast } from '../lib/toast';
import { MAX_FAALIYET } from '../lib/userExtras';
import { saveFaaliyet } from '../services/supabase/extrasRepository';

/** Vergi levhasındaki faaliyet: fiş ve e-Faturalardaki ilgisiz alışlar buna göre kendiliğinden işaretlenir. */
export default function FaaliyetScreen() {
  const theme = useTheme();
  const runOnce = useSingleFlight();
  const extras = useUserExtras();
  const kayitli = extras?.faaliyet ?? '';
  const [text, setText] = useState<string | null>(null);
  const value = text ?? kayitli;

  async function kaydet(yeni: string | null) {
    await runOnce(async () => {
      try {
        await saveFaaliyet(yeni);
        haptics.success();
        router.back();
        showToast(yeni ? 'Faaliyetiniz kaydedildi' : 'Otomatik işaretleme kapatıldı', yeni ? undefined : 'info');
      } catch (e) {
        haptics.error();
        showAlert('Kaydedilemedi', errorMessage(e));
      }
    });
  }

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: 16 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderTextButton title="Vazgeç" onPress={() => router.back()} />,
          headerRight: () => <HeaderTextButton title="Kaydet" bold onPress={() => extras && void kaydet(value.trim() || null)} />,
        }}
      />
      {!extras ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <View>
          <ListSection
            header="Vergi levhanızdaki faaliyet"
            footer="Kodu ve adını levhada yazdığı gibi girin; birden fazlaysa virgülle ayırın. Yeni okunan fişlerde ve gelen e-Faturalarda bu faaliyetle ilişkilendirilemeyen ürünler kendiliğinden “faaliyet dışı” işaretlenir. İşaret yalnızca bilgidir, KDV hesabını değiştirmez; istediğiniz fişten ya da faturadan kaldırabilirsiniz. Son karar muhasebecinizindir.">
            <TextInput
              value={value}
              onChangeText={setText}
              placeholder="ör. 561101 Lokanta faaliyetleri"
              placeholderTextColor={theme.tertiaryLabel}
              accessibilityLabel="Faaliyet"
              maxLength={MAX_FAALIYET}
              multiline
              style={[t.body, styles.input, { color: theme.label }]}
            />
          </ListSection>
          {kayitli ? (
            <ListSection footer="Yeni fişler ve faturalar kontrol edilmez, e-Faturalardaki otomatik işaretler silinir. Fişlerinizdeki işaretler kalır.">
              <ListRow title="Otomatik İşaretlemeyi Kapat" tone="destructive" onPress={() => void kaydet(null)} />
            </ListSection>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: { paddingHorizontal: 16, paddingVertical: 12, minHeight: 72, textAlignVertical: 'top', fontFamily, ...Platform.select({ web: { outlineWidth: 0 } }) },
});
