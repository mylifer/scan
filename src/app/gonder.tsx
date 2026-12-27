import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Switch, View } from 'react-native';

import { ReceiptRow } from '../components/dashboard/ReceiptRow';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { HeaderTextButton } from '../components/ui/HeaderButton';
import { ListRow, ListSection } from '../components/ui/List';
import { Toolbar, useToolbarHeight } from '../components/ui/Toolbar';
import { useAllReceipts } from '../hooks/useAllReceipts';
import { useHaric } from '../hooks/useHaric';
import { useUserExtras } from '../hooks/useUserExtras';
import { showActionSheet } from '../lib/actionSheet';
import { showAlert } from '../lib/alert';
import { ayAdiYil, devredenHesapla } from '../lib/devredenKdv';
import { errorMessage } from '../lib/errors';
import { formatTL, isoToTrDate } from '../lib/format';
import { bekleyenler, donemAciklamasi, gonderimDonemi, gonderimOzeti, paketAdi } from '../lib/gonderim';
import { haptics } from '../lib/haptics';
import { kdvAyHesapla } from '../lib/kdvAy';
import { showSentDatePicker } from '../lib/sentDatePicker';
import { summarizeReceipts } from '../lib/summary';
import { todayIso } from '../lib/taxCalendar';
import { useTheme } from '../lib/theme';
import { showToast } from '../lib/toast';
import { ayKdvSonucu } from '../services/efatura/aySonucu';
import { buildEFaturaWorkbook } from '../services/efatura/efaturaWorkbook';
import { kdvDonemiYukle } from '../services/efatura/kdvDonemi';
import type { PaketEki } from '../services/export/accountingPackage';
import { buildAccountingPackage } from '../services/export/exportPackage';
import { shareZipStream } from '../services/export/exportReceipts';
import { buildKdvOzeti } from '../services/export/kdvOzeti';
import { markReceiptsSent } from '../services/supabase/receiptsRepository';

/**
 * Muhasebeciye gönderme tek akışta: bekleyen fişler seçili gelir → paket hazırlanır → paylaşılır → "gönderdiniz mi" sorulur.
 * İşaretleme yalnızca kullanıcı "Evet" derse yapılır (paylaşım menüsü kapatılmış olabilir).
 */
export default function GonderScreen() {
  const theme = useTheme();
  const toolbarHeight = useToolbarHeight();
  const { receipts, error, loading, refresh } = useAllReceipts();
  const haric = useHaric();
  const extras = useUserExtras();
  const bugun = todayIso();
  const donem = gonderimDonemi(bugun.slice(0, 7));
  // Kapatılanlar tutulur: yeni eklenen bekleyen fiş de seçili gelir
  const [haricFisler, setHaricFisler] = useState<ReadonlySet<string>>(new Set());
  const [efatura, setEfatura] = useState(true);
  const [kdvOzeti, setKdvOzeti] = useState(true);
  const [durum, setDurum] = useState<string | null>(null);

  const bekleyen = useMemo(() => bekleyenler(receipts ?? []), [receipts]);
  const secili = useMemo(() => bekleyen.filter((r) => !haricFisler.has(r.id)), [bekleyen, haricFisler]);
  const o = gonderimOzeti(secili);
  const bos = !secili.length && !efatura && !kdvOzeti;

  function sec(id: string) {
    haptics.select();
    setHaricFisler((h) => {
      const y = new Set(h);
      if (y.has(id)) y.delete(id);
      else y.add(id);
      return y;
    });
  }

  async function gonder() {
    if (durum || bos) return;
    setDurum('Hazırlanıyor…');
    const ids = secili.map((r) => r.id);
    try {
      const ekler: PaketEki[] = [];
      let eksik = false;
      if (efatura || kdvOzeti) {
        setDurum('e-Faturalar alınıyor…');
        const d = await kdvDonemiYukle(donem);
        eksik = !d.efaturaTamam;
        if (efatura) {
          for (const [yon, liste] of [
            ['gelen', d.gelen],
            ['giden', d.giden],
          ] as const) {
            const gecerli = liste.filter((f) => !f.taslak);
            if (gecerli.length) ekler.push({ ad: `e-Faturalar_${yon === 'gelen' ? 'Gelen' : 'Giden'}_${donem}.xlsx`, veri: buildEFaturaWorkbook(gecerli, ayAdiYil(donem), yon) });
          }
        }
        if (kdvOzeti) {
          const devreden = extras?.devreden ? await devredenHesapla(extras.devreden, donem, (m) => ayKdvSonucu(m, haric)) : null;
          ekler.push({
            ad: `KDV_Ozeti_${donem}.xlsx`,
            veri: buildKdvOzeti(donem, kdvAyHesapla(d.gelen, d.giden, d.fisler, haric, donem, undefined, d.onceki.gelen, d.onceki.giden), devreden, eksik),
          });
        }
      }
      if (!ids.length && !ekler.length) {
        showAlert('Gönderilecek belge yok', eksik ? "e-Faturalar QNB'den alınamadı. Daha sonra tekrar deneyin." : `${ayAdiYil(donem)} için e-Fatura bulunmuyor.`);
        return;
      }
      const { failed } = await shareZipStream(paketAdi(bugun), (sink) =>
        buildAccountingPackage(
          summarizeReceipts(secili),
          `Gönderim ${isoToTrDate(bugun)}`,
          `Fisler_${bugun}.xlsx`,
          sink,
          (n, toplam) => setDurum(toplam ? `Fotoğraflar indiriliyor ${n}/${toplam}` : 'Paketleniyor…'),
          ekler,
        ),
      );
      haptics.success();
      if (failed) showToast(`${failed} fotoğraf indirilemedi; paket onlarsız oluşturuldu`, 'error', 4000);
      else if (eksik) showToast('e-Faturaların bir kısmı alınamadı; paket onlarsız oluşturuldu', 'error', 4000);
      if (!ids.length) return;
      const isaretle = async (at?: string) => {
        setDurum('İşaretleniyor…');
        try {
          showToast(`${await markReceiptsSent(ids, true, at)} fiş gönderildi olarak işaretlendi`, 'info');
          await refresh();
          if (router.canGoBack()) router.back();
        } catch (e) {
          showAlert('İşaretlenemedi', errorMessage(e));
        } finally {
          setDurum(null);
        }
      };
      showActionSheet({
        title: 'Muhasebecinize gönderdiniz mi?',
        message: `${Platform.OS === 'web' ? 'Paket indirildi. ' : ''}Gönderdiyseniz ${ids.length} fiş "gönderildi" olarak işaretlenir ve bir daha önünüze gelmez.`,
        options: [
          { label: `Evet, ${ids.length} Fişi İşaretle`, onPress: () => void isaretle() },
          { label: 'Başka Bir Gün Gönderdim…', onPress: () => showSentDatePicker({ title: `${ids.length} fiş`, fisler: secili, onSelect: (at) => void isaretle(at) }) },
        ],
        cancelLabel: 'Henüz Göndermedim',
      });
    } catch (e) {
      haptics.error();
      showAlert('Paket oluşturulamadı', errorMessage(e));
    } finally {
      setDurum(null);
    }
  }

  if (!receipts && loading) return <ActivityIndicator style={{ marginTop: 48 }} />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen
        options={{
          headerRight: () =>
            bekleyen.length > 1 ? (
              <HeaderTextButton title={secili.length ? 'Hiçbiri' : 'Tümü'} onPress={() => setHaricFisler(secili.length ? new Set(bekleyen.map((r) => r.id)) : new Set())} />
            ) : null,
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: 16, paddingBottom: toolbarHeight }}>
        {error ? (
          <ListSection>
            <ListRow title={receipts ? 'Çevrimdışı · son veriler gösteriliyor' : 'Fişler alınamadı'} subtitle={error} tone="action" onPress={refresh} />
          </ListSection>
        ) : null}
        <ListSection header="Pakete Eklenecekler" footer={`${donemAciklamasi(bugun.slice(0, 7))} Paket tek bir ZIP dosyasıdır: Excel listesi ve fiş fotoğrafları içindedir.`}>
          <ListRow cokSatir title={`${o.adet} fiş`} subtitle={`${formatTL(o.toplam)} · KDV ${formatTL(o.kdv)}${o.fotografsiz ? ` · ${o.fotografsiz} fişin fotoğrafı yok` : ''}`} icon={{ sf: 'doc.text.fill', ion: 'document-text', color: theme.blue }} />
          <ListRow
            title="e-Fatura Listeleri"
            subtitle={`${ayAdiYil(donem)}, gelen ve giden`}
            icon={{ sf: 'doc.richtext.fill', ion: 'document', color: theme.indigo }}
            accessory={<Switch value={efatura} onValueChange={setEfatura} accessibilityLabel="e-Fatura listelerini ekle" />}
          />
          <ListRow
            title="KDV Özeti"
            subtitle={`${ayAdiYil(donem)} hesabı`}
            icon={{ sf: 'percent', ion: 'calculator', color: theme.teal }}
            accessory={<Switch value={kdvOzeti} onValueChange={setKdvOzeti} accessibilityLabel="KDV özetini ekle" />}
          />
        </ListSection>
        {bekleyen.length ? (
          <ListSection header={`Gönderilmemiş fişler · ${secili.length} / ${bekleyen.length} seçili`}>
            {bekleyen.map((r) => (
              <ReceiptRow key={r.id} receipt={r} selected={!haricFisler.has(r.id)} onPress={() => sec(r.id)} />
            ))}
          </ListSection>
        ) : receipts ? (
          <EmptyState icon={{ sf: 'checkmark.circle', ion: 'checkmark-circle-outline' }} title="Bekleyen Fiş Yok" message="Bütün fişler muhasebeciye gönderildi olarak işaretli. İsterseniz yalnızca e-Faturaları ve KDV özetini gönderebilirsiniz." />
        ) : null}
      </ScrollView>
      <Toolbar>
        <Button title={durum ?? 'Paketi Hazırla ve Paylaş'} icon={{ sf: 'square.and.arrow.up', ion: 'share-outline' }} onPress={gonder} loading={!!durum} disabled={bos || !!durum} />
      </Toolbar>
    </View>
  );
}
