import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type DuplicateCompareRequest, subscribeDuplicateCompare } from '../lib/duplicateCompare';
import { formatTL, isoToTrDate } from '../lib/format';
import { haptics } from '../lib/haptics';
import { type as t, useTheme } from '../lib/theme';
import { PhotoViewer } from './PhotoViewer';
import { Button } from './ui/Button';

/**
 * Mükerrer şüphesi: yeni fiş ile kayıtlı fişin fotoğrafları yan yana. Aynı fişse kaydedilmez,
 * görsel olarak farklıysa "Farklı Fiş, Kaydet" ile kaydedilir.
 */
export function DuplicateCompareHost() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [req, setReq] = useState<DuplicateCompareRequest | null>(null);
  const [buyuk, setBuyuk] = useState<string | null>(null);

  useEffect(() => subscribeDuplicateCompare(setReq), []);

  const answer = (cevap: 'kaydet' | 'ac' | 'vazgec') => {
    const r = req;
    setReq(null);
    r?.onAnswer(cevap);
  };

  const k = req?.kayitli;
  return (
    <Modal visible={!!req} transparent animationType="slide" onRequestClose={() => answer('vazgec')}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <ScrollView contentContainerStyle={{ gap: 14, padding: 16 }} bounces={false}>
            <Text style={[t.title3, { color: theme.label, fontWeight: '600' }]}>Bu fiş daha önce kaydedilmiş olabilir</Text>
            {k && (
              <Text style={[t.footnote, { color: theme.secondaryLabel }]}>
                {k.firma_adi} · {isoToTrDate(k.tarih)} · {formatTL(k.toplam_tutar)}
                {k.fis_no ? ` · Fiş no ${k.fis_no}` : ''}
                {req.kesin ? ' aynı fiş numarası ve tutarla kayıtlı.' : ' aynı tarih ve tutarla kayıtlı.'}
                {req.digerSayisi > 0 ? ` (${req.digerSayisi} benzer fiş daha var.)` : ''} Fotoğrafları karşılaştırın: aynı fişse
                kaydetmeyin, yoksa KDV’si iki kez düşülür.
              </Text>
            )}
            <View style={styles.row}>
              {[
                { etiket: 'Yeni fiş', uri: req?.yeniFoto ?? null },
                { etiket: 'Kayıtlı fiş', uri: req?.kayitliFoto ?? null },
              ].map(({ etiket, uri }) => (
                <View key={etiket} style={{ flex: 1, gap: 6 }}>
                  <Text style={[t.footnote, { color: theme.secondaryLabel, fontWeight: '600' }]}>{etiket}</Text>
                  <Pressable
                    accessibilityLabel={`${etiket} fotoğrafını büyüt`}
                    disabled={!uri}
                    onPress={() => {
                      haptics.tap();
                      setBuyuk(uri);
                    }}
                    style={[styles.photo, { backgroundColor: theme.dark ? '#111' : '#E5E5EA' }]}>
                    {uri ? (
                      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
                    ) : (
                      <Text style={[t.footnote, { color: theme.secondaryLabel, textAlign: 'center', padding: 8 }]}>Fotoğraf yok</Text>
                    )}
                  </Pressable>
                </View>
              ))}
            </View>
            <Button title="Farklı Fiş, Kaydet" onPress={() => answer('kaydet')} />
            <Button title="Kayıtlı Fişi Aç" variant="gray" onPress={() => answer('ac')} />
            <Button title="Aynı Fiş, Kaydetme" variant="plain" onPress={() => answer('vazgec')} />
          </ScrollView>
        </View>
      </View>
      <PhotoViewer uri={buyuk} visible={!!buyuk} onClose={() => setBuyuk(null)} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, maxHeight: '92%', width: '100%', maxWidth: 640, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  photo: { height: 300, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
