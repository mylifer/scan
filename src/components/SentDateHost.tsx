import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isoToTrDate, trDateToIso } from '../lib/format';
import { gonderimAni, gonderimGunu, gonderimGunuBilgisi, gonderimGunuHatasi } from '../lib/gonderim';
import { type SentDateRequest, subscribeSentDatePicker } from '../lib/sentDatePicker';
import { todayIso } from '../lib/taxCalendar';
import { type as t, useTheme } from '../lib/theme';
import { Button } from './ui/Button';
import { ListSection } from './ui/List';

/** Muhasebeciye gönderim günü: varsayılan bugün; iPhone'da takvim, diğerlerinde GG.AA.YYYY alanı */
export function SentDateHost() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [req, setReq] = useState<SentDateRequest | null>(null);
  const [metin, setMetin] = useState('');

  useEffect(
    () =>
      subscribeSentDatePicker((r) => {
        setMetin(isoToTrDate(gonderimGunu(r.fisler, todayIso())));
        setReq(r);
      }),
    [],
  );

  const bugun = todayIso();
  const gun = trDateToIso(metin);
  const hata = req ? gonderimGunuHatasi(gun, req.fisler, bugun) : null;
  const [y, a, d] = (gun ?? bugun).split('-').map(Number);
  const close = () => setReq(null);

  return (
    <Modal
      visible={!!req}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      transparent={Platform.OS !== 'ios'}
      onRequestClose={close}>
      <View style={[styles.sheet, { backgroundColor: theme.background, paddingTop: Platform.OS === 'ios' ? 0 : insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button">
            <Text style={[t.body, { color: theme.blue }]}>Vazgeç</Text>
          </Pressable>
          <Text style={[t.headline, { color: theme.label }]} numberOfLines={1}>
            Gönderim Günü
          </Text>
          <View style={{ width: 56 }} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <ListSection header={req?.title} footer={hata ?? (gun && req ? gonderimGunuBilgisi(gun, req.fisler) : undefined)}>
            <View style={styles.alan}>
              {Platform.OS === 'ios' ? (
                <DateTimePicker
                  value={new Date(y!, a! - 1, d!, 12)}
                  mode="date"
                  display="inline"
                  locale="tr-TR"
                  maximumDate={new Date()}
                  onChange={(_, secilen) => {
                    if (secilen) setMetin(isoToTrDate(todayIso(secilen)));
                  }}
                />
              ) : (
                <TextInput
                  value={metin}
                  onChangeText={setMetin}
                  placeholder="GG.AA.YYYY"
                  placeholderTextColor={theme.tertiaryLabel}
                  keyboardType="numbers-and-punctuation"
                  accessibilityLabel="Gönderim günü"
                  style={[t.body, { color: theme.label, paddingVertical: 11 }]}
                />
              )}
            </View>
          </ListSection>
          <View style={{ paddingHorizontal: 16 }}>
            <Button
              title="Bu Günle İşaretle"
              disabled={!gun || !!hata}
              onPress={() => {
                const r = req;
                close();
                if (gun) r?.onSelect(gonderimAni(gun));
              }}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, width: '100%', maxWidth: 700, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 56 },
  alan: { paddingHorizontal: 16 },
});
