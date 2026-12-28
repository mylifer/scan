import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text } from 'react-native';

import { AyGezgini } from '../components/AyGezgini';
import { ListRow, ListSection } from '../components/ui/List';
import { useHaric } from '../hooks/useHaric';
import { useUserExtras } from '../hooks/useUserExtras';
import { showActionSheet } from '../lib/actionSheet';
import { showAlert } from '../lib/alert';
import { ayKapanisi, KAPANIS_LISTE_ADI, type KapanisAnahtari, type KapanisIsi } from '../lib/ayKapanisi';
import { beyanDonemi, beyanDurumu } from '../lib/beyan';
import { ayAdiYil } from '../lib/devredenKdv';
import { errorMessage } from '../lib/errors';
import { ayEkle } from '../lib/kdvAy';
import type { KdvDonemi } from '../lib/kdvDonemi';
import { fisListesi, kdvListeSec } from '../lib/kdvListe';
import { kontrolMaddeleri, type KontrolMaddesi, sorunDegilAciklamasi, sorunDegilYaz } from '../lib/kontrol';
import { todayIso } from '../lib/taxCalendar';
import { type as t, useTheme } from '../lib/theme';
import { showToast } from '../lib/toast';
import { kdvDonemiYukle } from '../services/efatura/kdvDonemi';
import { listDrafts } from '../services/supabase/draftsRepository';
import { isaretleReceipts } from '../services/supabase/receiptsRepository';

/** İşlem menüsünde tek tek gösterilen uyarı sayısı; fazlası için "Hepsi" ya da fişin kendisi */
const EN_COK_MADDE = 6;

const SIMGE: Record<KapanisAnahtari, { sf: string; ion: string }> = {
  taslak: { sf: 'square.stack.3d.up.fill', ion: 'layers' },
  mukerrer: { sf: 'doc.on.doc.fill', ion: 'copy' },
  tutar: { sf: 'plus.forwardslash.minus', ion: 'calculator' },
  vkn: { sf: 'number', ion: 'keypad' },
  gonderilmemis: { sf: 'paperplane.fill', ion: 'paper-plane' },
  efatura: { sf: 'doc.richtext.fill', ion: 'document-text' },
  devreden: { sf: 'arrow.uturn.forward', ion: 'arrow-redo' },
};

/** Ay kapanışı: beyannameden önce tamamlanacak işler tek listede */
export default function AyKapanisiScreen() {
  const theme = useTheme();
  const bugun = todayIso();
  const buAy = bugun.slice(0, 7);
  const [ay, setAy] = useState(() => beyanDonemi(bugun));
  const [veri, setVeri] = useState<{ ay: string; donem: KdvDonemi; taslak: number | null } | null>(null);
  const [hata, setHata] = useState<{ ay: string; mesaj: string } | null>(null);
  const [pulling, setPulling] = useState(false);
  const haric = useHaric();
  const extras = useUserExtras();

  const yukle = useCallback(async () => {
    try {
      const [donem, taslak] = await Promise.all([
        kdvDonemiYukle(ay),
        listDrafts()
          .then((d) => d.length)
          .catch(() => null),
      ]);
      setVeri({ ay, donem, taslak });
      setHata(null);
    } catch (e) {
      setHata({ ay, mesaj: errorMessage(e) });
    }
  }, [ay]);
  // Düzeltip dönünce liste güncellensin
  useFocusEffect(
    useCallback(() => {
      void yukle();
    }, [yukle]),
  );

  const v = veri?.ay === ay ? veri : null;
  const beyan = beyanDurumu(ay, bugun);
  const sonuc = v
    ? ayKapanisi({ ...v.donem, taslak: v.taslak, devredenVar: extras ? !!extras.devreden : null, haric, simdikiAy: buAy })
    : null;

  function ac(is: KapanisIsi) {
    if (is.anahtar === 'taslak') router.push('/batch');
    else if (is.anahtar === 'gonderilmemis') router.push('/gonder');
    else if (is.anahtar === 'devreden') router.push('/devreden-kdv');
    else if (is.anahtar === 'efatura') {
      if (is.durum === 'tamam') router.navigate('/efatura');
      else void yukle();
    } else if (is.anahtar === 'mukerrer' || is.anahtar === 'vkn') kontrolMenusu(is);
    else fisleriGor(is);
  }

  function fisleriGor(is: KapanisIsi) {
    kdvListeSec(fisListesi(KAPANIS_LISTE_ADI[is.anahtar] ?? is.baslik, is.fisler, is.aciklama));
    router.push('/kdv-liste');
  }

  /** Veri kontrolü: fişlere bakılır ya da uyarı "sorun değil" diye kapatılır */
  function kontrolMenusu(is: KapanisIsi) {
    const maddeler = kontrolMaddeleri(is.fisler).filter((m) => m.tur === is.anahtar);
    showActionSheet({
      title: is.baslik,
      message: sorunDegilAciklamasi(maddeler),
      options: [
        { label: 'Fişleri Gör', onPress: () => fisleriGor(is) },
        ...(maddeler.length === 1
          ? [{ label: 'Sorun Değil', onPress: () => void sorunDegil(maddeler) }]
          : [
              ...maddeler.slice(0, EN_COK_MADDE).map((m) => ({ label: `Sorun Değil: ${m.baslik}`, onPress: () => void sorunDegil([m]) })),
              { label: `Hepsi Sorun Değil (${maddeler.length})`, onPress: () => void sorunDegil(maddeler) },
            ]),
      ],
    });
  }

  async function sorunDegil(maddeler: KontrolMaddesi[]) {
    try {
      await sorunDegilYaz(maddeler, isaretleReceipts);
      showToast(`${maddeler.length} uyarı kapatıldı`);
    } catch (e) {
      showAlert('Kaydedilemedi', errorMessage(e));
    }
    await yukle();
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={async () => {
            setPulling(true);
            await yukle();
            setPulling(false);
          }}
        />
      }>
      <AyGezgini baslik={ayAdiYil(ay)} geri={() => setAy((a) => ayEkle(a, -1))} ileri={ay < buAy ? () => setAy((a) => ayEkle(a, 1)) : undefined} />
      <Text style={[t.footnote, { color: beyan.yakin ? theme.orange : theme.secondaryLabel, textAlign: 'center', marginHorizontal: 32, marginBottom: 14 }]}>{beyan.metin}</Text>
      {hata?.ay === ay && !v ? (
        <ListSection>
          <ListRow title="Bilgiler alınamadı" subtitle={hata.mesaj} tone="action" onPress={yukle} />
        </ListSection>
      ) : null}
      {!sonuc && hata?.ay !== ay ? <ActivityIndicator style={{ marginTop: 40 }} /> : null}
      {sonuc ? (
        <>
          <ListSection
            header={sonuc.kalan ? `${sonuc.kalan} iş kaldı` : 'Her şey tamam'}
            footer="Liste yalnızca hatırlatmadır; hiçbir fişi kendiliğinden değiştirmez. Taslak sayısı bütün aylar içindir.">
            {sonuc.isler.map((is) => {
              const tamam = is.durum === 'tamam';
              const liste = is.fisler.length > 0 || ['taslak', 'devreden', 'efatura'].includes(is.anahtar);
              return (
                <ListRow
                  key={is.anahtar}
                  title={is.baslik}
                  subtitle={is.aciklama || undefined}
                  cokSatir
                  icon={tamam ? { sf: 'checkmark', ion: 'checkmark', color: theme.green } : { ...SIMGE[is.anahtar], color: is.durum === 'bilgi' ? theme.indigo : theme.orange }}
                  chevron={!tamam && liste}
                  onPress={!tamam && liste ? () => ac(is) : undefined}
                />
              );
            })}
          </ListSection>
          <ListSection>
            <ListRow title="KDV Hesabını Gör" icon={{ sf: 'percent', ion: 'calculator', color: theme.teal }} chevron onPress={() => router.navigate('/kdv')} />
            <ListRow title="Muhasebeciye Gönder" icon={{ sf: 'paperplane.fill', ion: 'paper-plane', color: theme.blue }} chevron onPress={() => router.push('/gonder')} />
            <ListRow title="Önceki Gönderimler" icon={{ sf: 'tray.full.fill', ion: 'file-tray-full', color: theme.green }} chevron onPress={() => router.push('/gonderimler')} />
          </ListSection>
        </>
      ) : null}
    </ScrollView>
  );
}
