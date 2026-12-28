import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';

import { AnaSayfaUyarilari } from '../../../components/dashboard/AnaSayfaUyarilari';
import { PeriodPicker } from '../../../components/dashboard/PeriodPicker';
import { ReceiptRow } from '../../../components/dashboard/ReceiptRow';
import { SummaryCard } from '../../../components/dashboard/SummaryCard';
import { WideDashboard } from '../../../components/dashboard/WideDashboard';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { HeaderIconButton } from '../../../components/ui/HeaderButton';
import { ListRow, ListSection } from '../../../components/ui/List';
import { Toolbar, useToolbarHeight } from '../../../components/ui/Toolbar';
import { cokluFisEkle, useAnaSayfa } from '../../../hooks/useAnaSayfa';
import { useDrafts } from '../../../hooks/useDrafts';
import { addedAtLabel } from '../../../lib/addedAt';
import { beyanDonemi, beyanDurumu } from '../../../lib/beyan';
import { useMonthlyBudget } from '../../../lib/budget';
import { ayAdiYil } from '../../../lib/devredenKdv';
import { useWide } from '../../../lib/layout';
import { donemKodu } from '../../../lib/period';
import { formatRunAt } from '../../../lib/schedule';
import { todayIso } from '../../../lib/taxCalendar';
import { type as t, useTheme } from '../../../lib/theme';
import { VERSION_LABEL } from '../../../lib/version';
import { bekleyenSayisi, getRecentReceipts } from '../../../services/supabase/receiptsRepository';
import type { ReceiptRecord } from '../../../types/receipt';

const SON_FIS = 5;

export default function AnaSayfaScreen() {
  return useWide() ? <WideDashboard /> : <AnaSayfa />;
}

/** Telefon ana sayfası: dönemin toplamı, yapılacaklar ve son eklenen 5 fiş. Grafik ve dökümler Raporlar'da. */
function AnaSayfa() {
  const theme = useTheme();
  const toolbarHeight = useToolbarHeight(1, true);
  const { ay, ozet, needsCategorySetup } = useAnaSayfa();
  const { summary: s, loading, refresh, period, label } = ay;
  const { drafts, processor } = useDrafts();
  const budget = useMonthlyBudget();
  // Yenileme göstergesi yalnızca kullanıcı aşağı çektiğinde görünür; arka plan yenilemeleri
  // (ekrana her dönüşte) göstergeyi tetiklerse iOS sayfayı aşağı kaydırıp geri çıkarır.
  const [pulling, setPulling] = useState(false);
  const [son, setSon] = useState<ReceiptRecord[] | null>(null);
  const [bekleyen, setBekleyen] = useState<number | null>(null);

  const digerleri = useCallback(async () => {
    const [r, b] = await Promise.all([getRecentReceipts(SON_FIS).catch(() => null), bekleyenSayisi().catch(() => null)]);
    // Çevrimdışıyken eldeki liste kalır
    if (r) setSon(r);
    if (b !== null) setBekleyen(b);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void digerleri();
    }, [digerleri]),
  );

  const donem = donemKodu(period);
  const readyDrafts = drafts.filter((d) => d.status === 'ready').length;
  const nextScheduled = drafts.find((d) => d.status === 'scheduled' && d.scheduled_for)?.scheduled_for;
  const bugun = todayIso();
  const beyanAyi = beyanDonemi(bugun);
  const beyan = beyanDurumu(beyanAyi, bugun);
  // Çevrimdışıyken son fişler alınamazsa dönemin eldeki fişlerinden gösterilir
  const sonFisler = son ?? [...(s?.fisler ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, SON_FIS);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
              <HeaderIconButton icon={{ sf: 'magnifyingglass', ion: 'search' }} onPress={() => router.push('/receipts')} label="Fişlerde ara" />
              <HeaderIconButton icon={{ sf: 'square.stack.3d.up', ion: 'layers-outline' }} onPress={() => router.push('/batch')} badge={readyDrafts || undefined} label="Toplu tarama" />
            </View>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: toolbarHeight }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={async () => {
              setPulling(true);
              await Promise.all([refresh(), digerleri()]);
              setPulling(false);
            }}
          />
        }>
        <PeriodPicker
          period={period}
          label={label}
          onMode={(mode) => ({ month: ay.showMonthly, year: ay.showYearly, all: ay.showAll })[mode]()}
          onPrev={ay.prev}
          onNext={ay.next}
        />
        <AnaSayfaUyarilari ay={ay} needsCategorySetup={needsCategorySetup} />
        {!s && loading ? (
          <ActivityIndicator style={{ marginTop: 48 }} />
        ) : (
          <>
            <SummaryCard {...ozet.kart} budget={period.mode === 'month' ? budget : null} onBudgetPress={() => router.push('/budget')} />

            <ListSection header="Yapılacaklar">
              {drafts.length > 0 || processor.running ? (
                <ListRow
                  icon={{ sf: 'square.stack.3d.up.fill', ion: 'layers', color: theme.purple }}
                  title={processor.running ? `Taranıyor ${processor.done}/${processor.total}` : 'Taslaklar'}
                  subtitle={readyDrafts ? `${readyDrafts} fiş incelemeye hazır` : nextScheduled ? `${formatRunAt(nextScheduled)} için planlı` : 'Taranmayı bekliyor'}
                  value={String(drafts.length)}
                  chevron
                  onPress={() => router.push('/batch')}
                />
              ) : null}
              {bekleyen ? (
                <ListRow
                  icon={{ sf: 'paperplane.fill', ion: 'paper-plane', color: theme.blue }}
                  title="Muhasebeciye Gönder"
                  subtitle={`${bekleyen} fiş henüz gönderilmedi`}
                  chevron
                  onPress={() => router.push('/gonder')}
                />
              ) : null}
              <ListRow
                icon={{ sf: 'checklist', ion: 'checkbox', color: beyan.yakin ? theme.orange : theme.teal }}
                title={`${ayAdiYil(beyanAyi)} Kapanışı`}
                subtitle={`KDV beyannamesi: ${beyan.kalan === 0 ? 'bugün son gün' : `${beyan.kalan} gün kaldı`}`}
                chevron
                onPress={() => router.push('/ay-kapanisi')}
              />
            </ListSection>

            <ListSection>
              <ListRow
                title="Dönemin Fişleri"
                value={String(s?.fisSayisi ?? 0)}
                icon={{ sf: 'doc.text.fill', ion: 'document-text', color: theme.blue }}
                chevron
                onPress={() => router.push({ pathname: '/receipts', params: { donem } })}
              />
              <ListRow
                title="Giderler"
                subtitle="Fişler ve gelen e-Faturalar birlikte"
                icon={{ sf: 'cart.fill', ion: 'cart', color: theme.green }}
                chevron
                onPress={() => router.push({ pathname: '/giderler', params: { donem } })}
              />
              <ListRow
                title="Gönderimler"
                subtitle="Muhasebeciye gönderilenler, ay ay"
                icon={{ sf: 'paperplane.fill', ion: 'paper-plane', color: theme.teal }}
                chevron
                onPress={() => router.push('/gonderimler')}
              />
              <ListRow
                title="Raporlar"
                subtitle="Grafik, kategoriler, tahmini kâr, dışa aktarma"
                icon={{ sf: 'chart.bar.fill', ion: 'bar-chart', color: theme.indigo }}
                chevron
                onPress={() => router.push({ pathname: '/raporlar', params: { donem } })}
              />
            </ListSection>

            {sonFisler.length ? (
              <ListSection header="Son Eklenenler" headerAction={{ label: 'Tüm Fişler', onPress: () => router.push({ pathname: '/receipts', params: { sirala: 'added' } }) }}>
                {sonFisler.map((r) => (
                  <ReceiptRow key={r.id} receipt={r} not={addedAtLabel(r.created_at)} onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: r.id } })} />
                ))}
              </ListSection>
            ) : s ? (
              <EmptyState icon={{ sf: 'doc.text.viewfinder', ion: 'scan-outline' }} title="Fiş Yok" message="Henüz hiç fiş kaydetmediniz. Taramak için aşağıdaki düğmeyi kullanın." />
            ) : null}
          </>
        )}
        <Text style={[t.caption1, { color: theme.tertiaryLabel, textAlign: 'center' }]}>Sürüm {VERSION_LABEL}</Text>
      </ScrollView>

      <Toolbar inTab>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Elle" variant="gray" icon={{ sf: 'square.and.pencil', ion: 'create-outline' }} onPress={() => router.push('/manual')} style={{ paddingHorizontal: 16 }} />
          <Button title="Çoklu" variant="gray" icon={{ sf: 'square.stack.3d.up', ion: 'albums-outline' }} onPress={cokluFisEkle} style={{ paddingHorizontal: 16 }} />
          <Button title="Fiş Tara" icon={{ sf: 'camera.fill', ion: 'camera' }} onPress={() => router.push('/camera')} style={{ flex: 1 }} />
        </View>
      </Toolbar>
    </View>
  );
}
