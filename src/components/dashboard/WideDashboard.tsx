import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';

import { AnaSayfaUyarilari } from './AnaSayfaUyarilari';
import { CategorySection } from './CategorySection';
import { ExportSection } from './ExportSection';
import { InsightsSection } from './InsightsSection';
import { PeriodPicker } from './PeriodPicker';
import { SummaryCard } from './SummaryCard';
import { TrendChart } from '../TrendChart';
import { Column, Columns } from '../ui/Columns';
import { EmptyState } from '../ui/EmptyState';
import { ListRow, ListSection } from '../ui/List';
import { cokluFisEkle, useAnaSayfa } from '../../hooks/useAnaSayfa';
import { useBulkActions } from '../../hooks/useBulkActions';
import { useDrafts } from '../../hooks/useDrafts';
import { confirmDestructive, showActionSheet } from '../../lib/actionSheet';
import { showAlert } from '../../lib/alert';
import { errorMessage } from '../../lib/errors';
import { formatTL } from '../../lib/format';
import { haptics } from '../../lib/haptics';
import { periodRange } from '../../lib/period';
import { formatRunAt } from '../../lib/schedule';
import { receiptMatcher } from '../../lib/search';
import { SORT_OPTIONS, type SortKey, sortReceipts } from '../../lib/sort';
import { useMonthlyBudget } from '../../lib/budget';
import { tabular, type as t, useShadcnTheme, useTheme } from '../../lib/theme';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../web/Card';
import { WebButton } from '../web/Button';
import { WebInput } from '../web/Input';
import { WebPageHeader } from '../web/PageHeader';
import { ReceiptTable } from '../web/ReceiptTable';
import { showToast } from '../../lib/toast';
import { VERSION_LABEL } from '../../lib/version';
import { trashReady } from '../../services/supabase/schema';
import { type Kategori, type ReceiptRecord } from '../../types/receipt';

const PAGE = 25;

/** Geniş web penceresinde (≥1024) ana sayfa: iki sütunlu pano. Telefon düzeni app/(tabs)/(fisler)/index.tsx */
export function WideDashboard() {
  const theme = useTheme();
  const st = useShadcnTheme();
  const { ay, ozet, needsCategorySetup } = useAnaSayfa();
  const { summary: s, trend, loading, refresh, remove, period, label, showMonthly, showYearly, showAll, prev, next, goToMonth } = ay;
  const { insights, kategoriler } = ozet;
  const { drafts, processor } = useDrafts();
  const budget = useMonthlyBudget();
  const [visible, setVisible] = useState(PAGE);
  // Yenileme göstergesi yalnızca kullanıcı aşağı çektiğinde görünür; arka plan yenilemeleri
  // (ekrana her dönüşte) göstergeyi tetiklerse iOS sayfayı aşağı kaydırıp geri çıkarır.
  const [pulling, setPulling] = useState(false);
  const isMonth = period.mode === 'month';
  const offset = period.mode === 'all' ? 0 : period.offset;
  const range = periodRange(period);

  // Dönem değişince listeyi baştan göster (React'in önerdiği: efekt yerine render sırasında)
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Kategori | null>(null);
  const [sort, setSort] = useState<SortKey>('newest');
  const listKey = `${label}|${query}|${category}|${sort}`;
  const [shownKey, setShownKey] = useState(listKey);
  // Toplu düzenleme: seçim modu ve seçilen fişler (dönem/filtre değişince seçim temizlenir)
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  if (shownKey !== listKey) {
    setShownKey(listKey);
    setVisible(PAGE);
    setSelected(new Set());
  }
  const filtering = !!query.trim() || !!category;
  const fisler = s?.fisler;
  const filtered = useMemo(() => {
    const matches = receiptMatcher(query);
    return sortReceipts(fisler?.filter((r) => (!category || r.kategori === category) && matches(r)) ?? [], sort);
  }, [fisler, category, query, sort]);

  function chooseSort() {
    showActionSheet({
      title: 'Sırala',
      options: SORT_OPTIONS.map((o) => ({
        label: o.key === sort ? `✓ ${o.label}` : o.label,
        onPress: () => {
          haptics.select();
          setSort(o.key);
        },
      })),
    });
  }

  const readyDrafts = drafts.filter((d) => d.status === 'ready').length;
  const nextScheduled = drafts.find((d) => d.status === 'scheduled' && d.scheduled_for)?.scheduled_for;


  async function deleteReceipt(r: ReceiptRecord) {
    try {
      const result = await remove(r);
      haptics.success();
      showToast(result === 'trash' ? 'Fiş Son Silinenler’e taşındı' : 'Fiş silindi', 'info');
    } catch (e) {
      showAlert('Silinemedi', errorMessage(e));
    }
  }

  // Masaüstü tablodaki çöp kutusu simgesi: kaydırma hareketi olmadığından silmeden önce onay iste
  // (çöp kutusu tablosu kurulu değilse silme kalıcıdır — fiş ayrıntısındaki "Fişi Sil" ile aynı mesaj)
  async function confirmDeleteReceipt(r: ReceiptRecord) {
    const trash = (await trashReady()) === true;
    const message = trash
      ? 'Fiş Son Silinenler’e taşınacak; 30 gün içinde Ayarlar’dan geri alabilirsiniz.'
      : 'Bu fiş ve fotoğrafı kalıcı olarak silinecek.';
    confirmDestructive(r.firma_adi, message, 'Fişi Sil', () => void deleteReceipt(r));
  }

  const shown = filtered.slice(0, visible);
  // Seçim yalnızca ekranda görünen fişlerle sınırlı ("N fiş daha göster" arkasındakiler seçilmez)
  const visibleList = filtered.slice(0, visible);
  const selectedList = visibleList.filter((r) => selected.has(r.id));
  const allSelected = visibleList.length > 0 && selectedList.length === visibleList.length;

  function toggle(id: string) {
    haptics.select();
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelection() {
    setSelecting(false);
    setSelected(new Set());
  }

  const bulk = useBulkActions(selectedList, { onDone: exitSelection, refresh });

  const periodPicker = (
    <PeriodPicker
      period={period}
      label={label}
      onMode={(mode) => ({ month: showMonthly, year: showYearly, all: showAll })[mode]()}
      onPrev={prev}
      onNext={next}
    />
  );

  const alerts = <AnaSayfaUyarilari ay={ay} needsCategorySetup={needsCategorySetup} />;

  const summaryCard = (
    <SummaryCard
      {...ozet.kart}
      budget={isMonth ? budget : null}
      onBudgetPress={() => router.push('/budget')}
    />
  );

  const draftsRow = (drafts.length > 0 || processor.running) && (
    <ListSection>
      <ListRow
        icon={{ sf: 'square.stack.3d.up.fill', ion: 'layers', color: theme.purple }}
        title={processor.running ? `Taranıyor ${processor.done}/${processor.total}` : 'Taslaklar'}
        subtitle={readyDrafts ? `${readyDrafts} fiş incelemeye hazır` : nextScheduled ? `${formatRunAt(nextScheduled)} için planlı` : 'Taranmayı bekliyor'}
        value={String(drafts.length)}
        chevron
        onPress={() => router.push('/batch')}
      />
    </ListSection>
  );

  const empty = !!s && s.fisSayisi === 0;
  const emptyState = (
    <EmptyState
      icon={{ sf: 'doc.text.viewfinder', ion: 'scan-outline' }}
      title="Fiş Yok"
      message={
        range
          ? `${isMonth ? 'Bu ay' : 'Bu yıl'} tarihli bir fiş bulunmuyor. Taramak için üstteki düğmeyi kullanın.`
          : 'Henüz hiç fiş kaydetmediniz.'
      }
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: 20, paddingHorizontal: 8, paddingBottom: 40 }}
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
          <View style={{ maxWidth: 1200, width: '100%', alignSelf: 'center', paddingHorizontal: 16 }}>
            <WebPageHeader
              title="Fişler & Giderler"
              description="Fiş tarama, dönem harcamaları, kategori analizi ve muhasebe aktarımı."
              actions={
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <WebButton
                    variant="default"
                    icon={{ sf: 'camera.fill', ion: 'camera' }}
                    onPress={() => router.push('/camera')}>
                    Fiş Tara
                  </WebButton>
                  <WebButton
                    variant="secondary"
                    icon={{ sf: 'square.stack.3d.up', ion: 'albums-outline' }}
                    onPress={cokluFisEkle}>
                    Çoklu Fotoğraf
                  </WebButton>
                  <WebButton
                    variant="outline"
                    icon={{ sf: 'square.and.pencil', ion: 'create-outline' }}
                    onPress={() => router.push('/manual')}>
                    Elle Fiş Ekle
                  </WebButton>
                  {(drafts.length > 0 || processor.running) && (
                    <WebButton
                      variant="outline"
                      icon={{ sf: 'square.stack.3d.up.fill', ion: 'layers' }}
                      onPress={() => router.push('/batch')}>
                      Taslaklar ({drafts.length})
                    </WebButton>
                  )}
                </View>
              }
            />
          </View>

          <Columns>
            <Column flex={3}>
              {periodPicker}
              {alerts}
              {!s && loading ? (
                <ActivityIndicator style={{ marginTop: 48 }} />
              ) : (
                <>
                  {summaryCard}
                  {draftsRow}
                  {empty ? (
                    emptyState
                  ) : s ? (
                    <>
                      {trend && trend.some((p) => p.total > 0) && (
                        <Card style={{ marginHorizontal: 16, marginBottom: 20 }}>
                          <CardHeader>
                            <CardTitle>Son 12 Ay Harcama Trendi</CardTitle>
                            <CardDescription>Aylık toplam gider dağılımı ve geçmiş dönem karşılaştırması.</CardDescription>
                          </CardHeader>
                          <CardContent>
                            <TrendChart
                              key={`${period.mode}${offset}`}
                              data={trend}
                              currentOffset={isMonth ? offset : null}
                              onOpenMonth={goToMonth}
                            />
                          </CardContent>
                        </Card>
                      )}

                      <Card style={{ marginHorizontal: 16, marginBottom: 20 }}>
                        <CardHeader
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            flexWrap: 'wrap',
                          }}>
                          <View style={{ gap: 2 }}>
                            <CardTitle>Fiş Listesi</CardTitle>
                            <CardDescription>
                              {filtering ? `${filtered.length} / ${s.fisler.length} fiş filtrelendi` : `Toplam ${s.fisler.length} kayıtlı fiş`}
                            </CardDescription>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <WebInput
                              value={query}
                              onChangeText={setQuery}
                              onClear={() => setQuery('')}
                              placeholder="Firma, tutar, etiket ara..."
                              icon={{ sf: 'magnifyingglass', ion: 'search' }}
                              containerStyle={{ width: 200 }}
                            />
                            {s.fisler.length > 1 && (
                              <WebButton
                                variant="outline"
                                size="sm"
                                onPress={chooseSort}>
                                {SORT_OPTIONS.find((o) => o.key === sort)!.label}
                              </WebButton>
                            )}
                            <WebButton
                              variant={selecting ? 'secondary' : 'outline'}
                              size="sm"
                              onPress={() => (selecting ? exitSelection() : setSelecting(true))}>
                              {selecting ? 'Seçimi Bitir' : 'Çoklu Seç'}
                            </WebButton>
                          </View>
                        </CardHeader>
                        <CardContent style={{ paddingHorizontal: 0, paddingBottom: 0 }}>
                          {filtered.length === 0 ? (
                            <View style={{ padding: 32, alignItems: 'center' }}>
                              <Text style={{ fontSize: 13, color: st.mutedForeground }}>Aramanızla eşleşen fiş bulunamadı.</Text>
                            </View>
                          ) : (
                            <ReceiptTable
                              receipts={shown}
                              sort={sort}
                              onSort={setSort}
                              onOpen={(r) => router.push({ pathname: '/receipt/[id]', params: { id: r.id } })}
                              onDelete={(r) => void confirmDeleteReceipt(r)}
                              selected={selected}
                              onToggleSelect={toggle}
                              onToggleSelectAll={() => setSelected(allSelected ? new Set() : new Set(shown.map((r) => r.id)))}
                              selecting={selecting}
                            />
                          )}
                        </CardContent>
                        {filtered.length > visible && (
                          <CardFooter style={{ justifyContent: 'center', paddingVertical: 12 }}>
                            <WebButton variant="ghost" size="sm" onPress={() => setVisible((v) => v + PAGE)}>
                              Daha Fazla Göster ({filtered.length - visible} fiş)
                            </WebButton>
                          </CardFooter>
                        )}
                      </Card>
                    </>
                  ) : null}
                </>
              )}
            </Column>
            <Column flex={2}>
              {selecting ? (
                <Card style={{ marginHorizontal: 16, marginBottom: 20 }}>
                  <CardHeader>
                    <CardTitle>{selectedList.length} Fiş Seçildi</CardTitle>
                    <CardDescription>Seçili fişler için toplu eylem seçin.</CardDescription>
                  </CardHeader>
                  <CardContent style={{ gap: 8 }}>
                    <WebButton
                      variant="secondary"
                      icon={{ sf: 'tag', ion: 'pricetag-outline' }}
                      onPress={bulk.kategori}
                      disabled={!selectedList.length || bulk.busy}>
                      Kategori Değiştir
                    </WebButton>
                    <WebButton
                      variant="secondary"
                      icon={{ sf: 'paperplane', ion: 'paper-plane-outline' }}
                      onPress={bulk.gonderildi}
                      disabled={!selectedList.length || bulk.busy}>
                      Gönderildi Olarak İşaretle
                    </WebButton>
                    <WebButton
                      variant="secondary"
                      icon={{ sf: 'flag', ion: 'flag-outline' }}
                      onPress={bulk.isaretle}
                      disabled={!selectedList.length || bulk.busy}>
                      Faaliyet / KDV İşareti
                    </WebButton>
                    <WebButton
                      variant="destructive"
                      icon={{ sf: 'trash', ion: 'trash-outline' }}
                      onPress={bulk.sil}
                      disabled={!selectedList.length || bulk.busy}
                      loading={bulk.busy}>
                      Seçilenleri Sil ({selectedList.length})
                    </WebButton>
                  </CardContent>
                </Card>
              ) : null}

              <Card style={{ marginHorizontal: 16, marginBottom: 20 }}>
                <CardHeader>
                  <CardTitle>Hızlı Erişim</CardTitle>
                </CardHeader>
                <CardContent style={{ gap: 8 }}>
                  <WebButton
                    variant="outline"
                    icon={{ sf: 'doc.text.fill', ion: 'document-text' }}
                    onPress={() => router.push('/receipts')}
                    style={{ justifyContent: 'flex-start' }}>
                    Fişler
                  </WebButton>
                  <WebButton
                    variant="outline"
                    icon={{ sf: 'cart.fill', ion: 'cart' }}
                    onPress={() => router.push('/giderler')}
                    style={{ justifyContent: 'flex-start' }}>
                    Giderler
                  </WebButton>
                  <WebButton
                    variant="outline"
                    icon={{ sf: 'checklist', ion: 'checkbox' }}
                    onPress={() => router.push('/ay-kapanisi')}
                    style={{ justifyContent: 'flex-start' }}>
                    Ay Kapanışı
                  </WebButton>
                  <WebButton
                    variant="outline"
                    icon={{ sf: 'paperplane.fill', ion: 'paper-plane' }}
                    onPress={() => router.push('/gonderimler')}
                    style={{ justifyContent: 'flex-start' }}>
                    Gönderimler
                  </WebButton>
                  <WebButton
                    variant="outline"
                    icon={{ sf: 'building.2.fill', ion: 'business' }}
                    onPress={() => router.push('/firms')}
                    style={{ justifyContent: 'flex-start' }}>
                    Firmalar
                  </WebButton>
                </CardContent>
              </Card>

              {!empty && s && (
                <>
                  <InsightsSection items={insights} />
                  <Card style={{ marginHorizontal: 16, marginBottom: 20 }}>
                    <CardHeader>
                      <CardTitle>KDV Dağılımı</CardTitle>
                      <CardDescription>Dönem fişlerinin oranlarına göre KDV toplamları.</CardDescription>
                    </CardHeader>
                    <CardContent style={{ gap: 10 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 13, color: st.mutedForeground }}>%1 KDV</Text>
                        <Text style={[{ fontSize: 13, fontWeight: '600', color: st.cardForeground }, tabular]}>
                          {formatTL(s.kdv1)}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 13, color: st.mutedForeground }}>%10 KDV</Text>
                        <Text style={[{ fontSize: 13, fontWeight: '600', color: st.cardForeground }, tabular]}>
                          {formatTL(s.kdv10)}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 13, color: st.mutedForeground }}>%20 KDV</Text>
                        <Text style={[{ fontSize: 13, fontWeight: '600', color: st.cardForeground }, tabular]}>
                          {formatTL(s.kdv20)}
                        </Text>
                      </View>
                    </CardContent>
                  </Card>
                  <CategorySection items={kategoriler} selected={category} onSelect={setCategory} />
                  <ExportSection summary={s} label={label} range={range} />
                </>
              )}
            </Column>
          </Columns>
        <Text style={[t.caption1, { color: theme.tertiaryLabel, textAlign: 'center' }]}>
          Sürüm {VERSION_LABEL}
        </Text>
      </ScrollView>
    </View>
  );
}
