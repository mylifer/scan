import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { HeaderTextButton } from '../components/ui/HeaderButton';
import { FieldRow, ListRow, ListSection } from '../components/ui/List';
import { useSingleFlight } from '../hooks/useSingleFlight';
import { useUserExtras } from '../hooks/useUserExtras';
import { showActionSheet } from '../lib/actionSheet';
import { showAlert } from '../lib/alert';
import { ayAdiYil, beyanAySecenekleri } from '../lib/devredenKdv';
import { errorMessage } from '../lib/errors';
import { amountToInput, parseAmount } from '../lib/format';
import { haptics } from '../lib/haptics';
import { simdikiIstanbulAyi } from '../lib/kdvAy';
import { fontFamily, tabular, type as t, useTheme } from '../lib/theme';
import { showToast } from '../lib/toast';
import type { DevredenKayit } from '../lib/userExtras';
import { saveDevredenKdv } from '../services/supabase/extrasRepository';

/** Son KDV beyannamesindeki "sonraki döneme devreden KDV"; KDV sekmesi sonraki ayları buradan hesaplar. */
export default function DevredenKdvScreen() {
  const theme = useTheme();
  const runOnce = useSingleFlight();
  const extras = useUserExtras();
  const kayit = extras?.devreden ?? null;
  const aylar = beyanAySecenekleri(simdikiIstanbulAyi(), kayit?.ay);
  const [secilenAy, setSecilenAy] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const ay = secilenAy ?? kayit?.ay ?? aylar[1]!;
  const value = text ?? (kayit ? amountToInput(kayit.tutar) : '');

  async function kaydet(yeni: DevredenKayit | null) {
    await runOnce(async () => {
      try {
        await saveDevredenKdv(yeni);
        haptics.success();
        router.back();
        showToast(yeni ? 'Devreden KDV kaydedildi' : 'Devreden KDV kaldırıldı', yeni ? undefined : 'info');
      } catch (e) {
        haptics.error();
        showAlert('Kaydedilemedi', errorMessage(e));
      }
    });
  }

  function save() {
    if (!extras) return;
    if (!/\d/.test(value)) {
      haptics.error();
      showAlert('Tutar gerekli', 'Beyannamede devreden KDV yoksa 0 yazın.');
      return;
    }
    void kaydet({ ay, tutar: parseAmount(value) });
  }

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: 16 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderTextButton title="Vazgeç" onPress={() => router.back()} />,
          headerRight: () => <HeaderTextButton title="Kaydet" bold onPress={save} />,
        }}
      />
      {!extras ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <View>
          <ListSection footer="Son verilen KDV beyannamenizdeki “Sonraki Döneme Devreden KDV” satırını yazın; muhasebecinizden de öğrenebilirsiniz. Dönem, beyannamenin ait olduğu aydır (Kasım'da verilen beyanname Ekim dönemidir). Uygulama sonraki ayları bu tutardan başlayarak hesaplar.">
            <ListRow
              title="Beyanname dönemi"
              value={ayAdiYil(ay)}
              chevron
              onPress={() => showActionSheet({ title: 'Beyanname Dönemi', options: aylar.map((a) => ({ label: ayAdiYil(a), onPress: () => setSecilenAy(a) })) })}
            />
            <FieldRow label="Tutar (₺)">
              <TextInput
                value={value}
                onChangeText={setText}
                placeholder="0,00"
                placeholderTextColor={theme.tertiaryLabel}
                keyboardType="decimal-pad"
                accessibilityLabel="Devreden KDV tutarı"
                selectTextOnFocus
                onSubmitEditing={save}
                style={[t.body, tabular, styles.input, { color: theme.label }]}
              />
            </FieldRow>
          </ListSection>
          {kayit && (
            <ListSection>
              <ListRow title="Kaydı Kaldır" tone="destructive" onPress={() => void kaydet(null)} />
            </ListSection>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: { textAlign: 'right', alignSelf: 'stretch', minHeight: 44, fontFamily, ...Platform.select({ web: { outlineWidth: 0 } }) },
});
