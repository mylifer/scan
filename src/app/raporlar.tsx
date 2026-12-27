import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView } from 'react-native';

import { CategorySection } from '../components/dashboard/CategorySection';
import { ExportSection } from '../components/dashboard/ExportSection';
import { InsightsSection } from '../components/dashboard/InsightsSection';
import { PeriodPicker } from '../components/dashboard/PeriodPicker';
import { TrendChart } from '../components/TrendChart';
import { EmptyState } from '../components/ui/EmptyState';
import { ListRow, ListSection } from '../components/ui/List';
import { useDonemOzeti } from '../hooks/useAnaSayfa';
import { useMonthlySummary } from '../hooks/useMonthlySummary';
import { formatTL } from '../lib/format';
import { donemKodu, donemOku, periodRange } from '../lib/period';
import { useTheme } from '../lib/theme';

/** Dönemin grafikleri ve dökümleri: öne çıkanlar, kategoriler, 12 aylık grafik, KDV dağılımı, dışa aktarma */
export default function RaporlarScreen() {
  const theme = useTheme();
  const { donem } = useLocalSearchParams<{ donem?: string }>();
  const ay = useMonthlySummary(donemOku(donem) ?? undefined);
  const { summary: s, trend, loading, error, refresh, period, label } = ay;
  const { insights, kategoriler, kart } = useDonemOzeti(ay);
  const [pulling, setPulling] = useState(false);
  const kod = donemKodu(period);

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: 12, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={async () => {
            setPulling(true);
            await refresh();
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
      {error ? (
        <ListSection>
          <ListRow title={s ? 'Çevrimdışı · son veriler gösteriliyor' : 'Veriler alınamadı'} subtitle={error} tone="action" onPress={refresh} />
        </ListSection>
      ) : null}
      {!s && loading ? <ActivityIndicator style={{ marginTop: 48 }} /> : null}
      {s ? (
        <>
          <ListSection footer={[kart.efatura.yukleniyor ? 'e-Faturalar yükleniyor; toplam değişebilir.' : '', kart.efatura.not ?? ''].filter(Boolean).join(' ') || undefined}>
            <ListRow title="Toplam Gider" subtitle={`${kart.count} fiş${kart.efatura.adet ? ` + ${kart.efatura.adet} e-Fatura` : ''}`} value={formatTL(kart.total)} chevron onPress={() => router.push({ pathname: '/giderler', params: { donem: kod } })} />
          </ListSection>
          <InsightsSection items={insights} />
          {kategoriler.length ? (
            <CategorySection items={kategoriler} selected={null} onSelect={(k) => router.push({ pathname: '/giderler', params: { donem: kod, ...(k ? { kategori: k } : {}) } })} />
          ) : (
            <EmptyState icon={{ sf: 'chart.bar', ion: 'bar-chart-outline' }} title="Gider Yok" message="Bu dönemde kayıtlı gider bulunmuyor." />
          )}
          {trend && trend.some((p) => p.total > 0) ? (
            <ListSection header="Son 12 Ay · Fişler">
              <TrendChart key={kod} data={trend} currentOffset={period.mode === 'month' ? period.offset : null} onOpenMonth={ay.goToMonth} />
            </ListSection>
          ) : null}
          {s.fisSayisi ? (
            <ListSection header="Fişlerdeki KDV">
              <ListRow title="%1" value={formatTL(s.kdv1)} />
              <ListRow title="%10" value={formatTL(s.kdv10)} />
              <ListRow title="%20" value={formatTL(s.kdv20)} />
            </ListSection>
          ) : null}
          <ListSection header="Diğer Raporlar">
            <ListRow title="Tahmini Kâr" subtitle="Gelir, gider ve geçici vergi" icon={{ sf: 'turkishlirasign.circle.fill', ion: 'trending-up', color: theme.green }} chevron onPress={() => router.push('/kar')} />
            <ListRow title="e-Fatura Özeti" subtitle="Başlangıçtan bugüne aylar" icon={{ sf: 'chart.bar.xaxis', ion: 'stats-chart', color: theme.purple }} chevron onPress={() => router.push('/efatura-ozet')} />
            <ListRow title="Firmalar" icon={{ sf: 'building.2.fill', ion: 'business', color: theme.indigo }} chevron onPress={() => router.push('/firms')} />
          </ListSection>
          {s.fisSayisi ? <ExportSection summary={s} label={label} range={periodRange(period)} /> : null}
        </>
      ) : null}
    </ScrollView>
  );
}
