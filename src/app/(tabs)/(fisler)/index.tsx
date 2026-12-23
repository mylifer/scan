import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Platform, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';

import { CategorySection } from '../../../components/dashboard/CategorySection';
import { ExportSection } from '../../../components/dashboard/ExportSection';
import { InsightsSection } from '../../../components/dashboard/InsightsSection';
import { PeriodPicker } from '../../../components/dashboard/PeriodPicker';
import { ReceiptRow, SwipeToDelete } from '../../../components/dashboard/ReceiptRow';
import { SummaryCard } from '../../../components/dashboard/SummaryCard';
import { TrendChart } from '../../../components/TrendChart';
import { Button } from '../../../components/ui/Button';
import { Column, Columns } from '../../../components/ui/Columns';
import { EmptyState } from '../../../components/ui/EmptyState';
import { HeaderIconButton, HeaderTextButton } from '../../../components/ui/HeaderButton';
import { ListRow, ListSection } from '../../../components/ui/List';
import { SearchField } from '../../../components/ui/SearchField';
import { Toolbar, useToolbarHeight } from '../../../components/ui/Toolbar';
import { useDrafts } from '../../../hooks/useDrafts';
import { useMonthlySummary } from '../../../hooks/useMonthlySummary';
import { useUserExtras } from '../../../hooks/useUserExtras';
import { confirmDestructive, showActionSheet } from '../../../lib/actionSheet';
import { showCategoryPicker } from '../../../lib/categoryPicker';
import { showIsaretSheet } from '../../../lib/bulkIsaret';
import { kdvDisiToplam } from '../../../lib/fisIsareti';
import { showSentSheet } from '../../../lib/bulkSent';
import { showAlert } from '../../../lib/alert';
import { errorMessage } from '../../../lib/errors';
import { formatTL } from '../../../lib/format';
import { haptics } from '../../../lib/haptics';
import { useWide } from '../../../lib/layout';
import { periodRange } from '../../../lib/period';
import { formatRunAt } from '../../../lib/schedule';
import { receiptMatcher } from '../../../lib/search';
import { monthlyInsights } from '../../../lib/insights';
import { groupByMonth, SORT_OPTIONS, type SortKey, sortReceipts } from '../../../lib/sort';
import { useMonthlyBudget } from '../../../lib/budget';
import { categoryMeta, tabular, type as t, useShadcnTheme, useTheme } from '../../../lib/theme';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../../../components/web/Card';
import { WebButton } from '../../../components/web/Button';
import { WebInput } from '../../../components/web/Input';
import { WebPageHeader } from '../../../components/web/PageHeader';
import { ReceiptTable } from '../../../components/web/ReceiptTable';
import { showToast } from '../../../lib/toast';
import { yedekGerekli, yedekMetni } from '../../../lib/userExtras';
import { compareWithPreviousMonth } from '../../../lib/trend';
import { VERSION_LABEL } from '../../../lib/version';
import { reloadApp, useWebUpdateAvailable } from '../../../lib/webUpdate';
import { enqueueDraftUpload, resumePendingUploads } from '../../../services/drafts/uploadQueue';
import { pickPhotos } from '../../../services/image/pickPhotos';
import { updateMonthlySummary } from '../../../services/reminders/monthlySummary';
import { monthOffset } from '../../../lib/monthlySummaryPlan';
import { categoriesReady, trashReady } from '../../../services/supabase/schema';
import { deleteReceipt as deleteReceiptRecord, purgeExpiredTrash, updateReceiptsCategory } from '../../../services/supabase/receiptsRepository';
import { ESKI_KATEGORILER, type Kategori, type ReceiptRecord } from '../../../types/receipt';

const PAGE = 25;

export default function DashboardScreen() {
  const theme = useTheme();
  const toolbarHeight = useToolbarHeight(1, true);
  const wide = useWide();
  const st = useShadcnTheme();
  const { summary: s, previousCategories, trend, loading, error, offlineSince, refresh, remove, period, label, showMonthly, showYearly, showAll, prev, next, goToMonth } =
    useMonthlySummary();
  const { drafts, processor } = useDrafts();
  const updateAvailable = useWebUpdateAvailable();
  const budget = useMonthlyBudget();
  const extras = useUserExtras();
  // Önceki oturumda (uygulama kapanınca) yüklenemeden kalan toplu çekim fotoğraflarını yüklemeye devam et
  useEffect(() => {
    // Süresi (30 gün) dolan silinmiş fişleri kalıcı olarak temizle
    purgeExpiredTrash();
    resumePendingUploads()
      .then((n) => {
        if (n) showToast(`Önceki çekimden kalan ${n} fotoğraf yükleniyor`, 'info', 3500);
      })
      .catch(() => {});
    // Bağlantı kopukluğu yüzünden yüklenemeyenler uygulama öne gelince yeniden denensin
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') resumePendingUploads().catch(() => {});
    });
    return () => sub.remove();
  }, []);
  // Yeni kategoriler için veritabanı kurulumu (003) yapılmadıysa üstte hatırlat
  const [needsCategorySetup, setNeedsCategorySetup] = useState(false);
  useEffect(() => {
    if (!s) return;
    categoriesReady().then((ready) => setNeedsCategorySetup(ready === false));
  }, [s]);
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
  // Yalnızca muhasebeciye henüz gönderilmemiş fişler
  const [unsentOnly, setUnsentOnly] = useState(false);
  const listKey = `${label}|${query}|${category}|${sort}|${unsentOnly}`;
  const [shownKey, setShownKey] = useState(listKey);
  // Toplu düzenleme: seçim modu ve seçilen fişler (dönem/filtre değişince seçim temizlenir)
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  if (shownKey !== listKey) {
    setShownKey(listKey);
    setVisible(PAGE);
    setSelected(new Set());
  }
  const filtering = !!query.trim() || !!category || unsentOnly;
  const fisler = s?.fisler;
  const sentCount = useMemo(() => fisler?.filter((r) => r.muhasebe_gonderildi_at).length ?? 0, [fisler]);
  const filtered = useMemo(() => {
    const matches = receiptMatcher(query);
    return sortReceipts(fisler?.filter((r) => (!category || r.kategori === category) && (!unsentOnly || !r.muhasebe_gonderildi_at) && matches(r)) ?? [], sort);
  }, [fisler, category, query, sort, unsentOnly]);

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

  const insights = useMemo(() => {
    if (!s || !isMonth) return [];
    const now = new Date();
    return monthlyInsights({
      fisler: s.fisler,
      toplamGider: s.toplamGider,
      toplamKdv: s.toplamKdv,
      previous: previousCategories,
      current: offset === 0 ? { day: now.getDate(), daysInMonth: new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() } : null,
    });
  }, [s, isMonth, offset, previousCategories]);

  // Aylık özet bildirimi bu ayın güncel rakamlarıyla yeniden kurulur (kapalıysa hiçbir şey yapmaz)
  const thisMonth = isMonth && offset === 0 ? s : null;
  useEffect(() => {
    if (thisMonth) updateMonthlySummary({ total: thisMonth.toplamGider, kdv: thisMonth.toplamKdv - kdvDisiToplam(thisMonth.fisler), count: thisMonth.fisSayisi });
  }, [thisMonth]);

  // Bildirimden gelindiyse (?ay=2026-09) o ayı aç
  const { ay } = useLocalSearchParams<{ ay?: string }>();
  useEffect(() => {
    if (!ay) return;
    const o = monthOffset(ay);
    if (o !== null) goToMonth(o);
    router.setParams({ ay: undefined });
  }, [ay, goToMonth]);

  /** Birden fazla fiş: arka arkaya çekim ya da galeriden çoklu seçim; okuma arka planda başlar */
  async function addFromGallery() {
    try {
      const photos = await pickPhotos();
      if (!photos.length) return;
      photos.forEach((p) => enqueueDraftUpload(p.uri, p.width, { scan: true }));
      showToast(`${photos.length} fiş okunuyor; hazır oldukça incelemeye gelecek`, 'info', 3500);
      router.push('/batch-review');
    } catch (e) {
      showAlert('Fotoğraflar seçilemedi', errorMessage(e));
    }
  }

  function addMultiple() {
    if (Platform.OS === 'web') {
      addFromGallery();
      return;
    }
    showActionSheet({
      title: 'Birden Fazla Fiş',
      message: 'Fişler arka planda okunur; siz bu sırada sonrakini ekleyebilirsiniz. Okunanları sırayla kontrol edip kaydedersiniz.',
      options: [
        { label: 'Arka Arkaya Çek', onPress: () => router.push('/camera') },
        { label: 'Galeriden Seç (en fazla 50)', onPress: addFromGallery },
      ],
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
  // Yıllık / tüm zamanlar görünümünde, tarihe göre sıralıyken fişleri aylara ayır
  const grouping = period.mode !== 'month' && (sort === 'newest' || sort === 'oldest');
  const grouped = useMemo(() => (grouping ? groupByMonth(filtered.slice(0, visible)) : null), [grouping, filtered, visible]);
  const monthTotals = useMemo(() => {
    const totals = new Map<string, { count: number; total: number }>();
    if (!grouping) return totals;
    for (const r of filtered) {
      const key = r.tarih.slice(0, 7);
      const m = totals.get(key) ?? { count: 0, total: 0 };
      m.count += 1;
      m.total += r.toplam_tutar;
      totals.set(key, m);
    }
    return totals;
  }, [filtered, grouping]);
  const categoryFooter = category
    ? `Yalnızca ${categoryMeta(category).label} kategorisi gösteriliyor. Kategoriye tekrar dokunarak filtreyi kaldırabilirsiniz.`
    : undefined;
  const controlRows = [
    ...(sentCount > 0 || unsentOnly
      ? [
          <ListRow
            key="unsent"
            title="Yalnızca Gönderilmemişler"
            subtitle={`${sentCount} fiş muhasebeciye gönderildi`}
            icon={{ sf: 'paperplane', ion: 'paper-plane-outline', color: theme.green }}
            accessory={<Switch value={unsentOnly} onValueChange={setUnsentOnly} accessibilityLabel="Yalnızca gönderilmemişler" />}
          />,
        ]
      : []),
    ...(filtering
      ? [
          <ListRow
            key="clear"
            title="Filtreyi Temizle"
            tone="action"
            icon={{ sf: 'line.3.horizontal.decrease.circle.fill', ion: 'filter-circle', color: theme.blue }}
            onPress={() => {
              setQuery('');
              setCategory(null);
              setUnsentOnly(false);
            }}
          />,
        ]
      : []),
    ...(filtering && filtered.length === 0 ? [<ListRow key="none" title="Eşleşen fiş yok" disabled />] : []),
    ...(filtering && filtered.length === 0 && period.mode !== 'all'
      ? [
          <ListRow
            key="all"
            title="Tüm Zamanlarda Ara"
            tone="action"
            icon={{ sf: 'magnifyingglass.circle.fill', ion: 'search-circle', color: theme.blue }}
            onPress={showAll}
          />,
        ]
      : []),
  ];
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

  async function bulk(run: () => Promise<string>) {
    setBulkBusy(true);
    try {
      const message = await run();
      haptics.success();
      exitSelection();
      await refresh();
      showToast(message, 'info');
    } catch (e) {
      showAlert('İşlem tamamlanamadı', errorMessage(e));
      await refresh();
    } finally {
      setBulkBusy(false);
    }
  }

  function bulkCategory() {
    const ids = selectedList.map((r) => r.id);
    if (!ids.length) return;
    showCategoryPicker({
      title: `${ids.length} fişin kategorisi`,
      onSelect: async (k) => {
        if (!ESKI_KATEGORILER.includes(k) && (await categoriesReady()) === false) {
          showAlert('Kurulum gerekli', 'Bu kategoriyi kullanmak için önce ana sayfadaki "Veritabanını güncelle" adımını tamamlayın.');
          return;
        }
        await bulk(async () => `${await updateReceiptsCategory(ids, k)} fiş ${categoryMeta(k).label} yapıldı`);
      },
    });
  }

  function bulkSent() {
    showSentSheet(selectedList, bulk);
  }

  function bulkDelete() {
    const list = selectedList;
    if (!list.length) return;
    confirmDestructive(`${list.length} Fiş`, 'Seçilen fişler silinecek. Çöp kutusu etkinse 30 gün içinde Ayarlar → Son Silinenler’den geri alabilirsiniz.', `${list.length} Fişi Sil`, () =>
      bulk(async () => {
        let trashed = 0;
        let deleted = 0;
        // Sırayla: biri başarısız olursa öncekiler silinmiş, sonrakiler dokunulmamış kalır
        for (const r of list) {
          if ((await deleteReceiptRecord(r)) === 'trash') trashed++;
          else deleted++;
        }
        return trashed ? `${trashed + deleted} fiş Son Silinenler’e taşındı` : `${deleted} fiş silindi`;
      }),
    );
  }

  const receiptRow = (r: ReceiptRecord) =>
    selecting ? (
      <ReceiptRow key={r.id} receipt={r} selected={selected.has(r.id)} onPress={() => toggle(r.id)} />
    ) : (
    <SwipeToDelete key={r.id} onDelete={() => void confirmDeleteReceipt(r)}>
      <ReceiptRow receipt={r} onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: r.id } })} />
    </SwipeToDelete>
    );
  const moreRow =
    filtered.length > visible ? <ListRow key="more" title={`${filtered.length - visible} fiş daha göster`} tone="action" onPress={() => setVisible((v) => v + PAGE)} /> : null;

  const periodPicker = (
    <PeriodPicker
      period={period}
      label={label}
      onMode={(mode) => ({ month: showMonthly, year: showYearly, all: showAll })[mode]()}
      onPrev={prev}
      onNext={next}
    />
  );

  const alerts = (
    <>
      {updateAvailable && (
        <ListSection>
          <ListRow
            title="Yeni sürüm hazır"
            subtitle="Güncellemek için dokunun"
            icon={{ sf: 'arrow.down.circle.fill', ion: 'arrow-down-circle', color: theme.blue }}
            onPress={reloadApp}
            chevron
          />
        </ListSection>
      )}

      {needsCategorySetup && (
        <ListSection>
          <ListRow
            title="Veritabanını güncelle"
            subtitle="Yeni kategoriler, fiş no, VKN, not ve etiketler"
            icon={{ sf: 'tag.fill', ion: 'pricetag', color: theme.purple }}
            onPress={() => router.push('/setup-categories')}
            chevron
          />
        </ListSection>
      )}

      {!!s?.fisler.length && yedekGerekli(extras) && (
        <ListSection>
          <ListRow
            title="Yedek alma zamanı"
            subtitle={extras?.sonYedekAt ? `Son yedek ${yedekMetni(extras)}` : 'Fişlerinizin yedeği henüz alınmadı'}
            icon={{ sf: 'icloud.and.arrow.up.fill', ion: 'cloud-upload', color: theme.blue }}
            onPress={() => router.navigate('/settings')}
            chevron
          />
        </ListSection>
      )}

      {error && (
        <ListSection>
          <ListRow
            title={offlineSince ? 'Çevrimdışı' : 'Veriler alınamadı'}
            subtitle={offlineSince ? `Son veriler · ${formatSavedAt(offlineSince)}` : error}
            icon={{ sf: 'wifi.exclamationmark', ion: 'cloud-offline', color: theme.orange }}
            onPress={refresh}
            chevron
          />
        </ListSection>
      )}
    </>
  );

  const summaryCard = (
    <SummaryCard
      total={s?.toplamGider ?? 0}
      kdv={s?.toplamKdv ?? 0}
      kdvDisi={kdvDisiToplam(s?.fisler ?? [])}
      count={s?.fisSayisi ?? 0}
      compare={isMonth ? compareWithPreviousMonth(trend, offset, s?.toplamGider ?? 0) : null}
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

  const navRows = (
    <ListSection>
      <ListRow title="Son Eklenenler" icon={{ sf: 'clock.fill', ion: 'time', color: theme.orange }} onPress={() => router.push('/recent')} chevron />
      <ListRow title="Tüm Fişler" icon={{ sf: 'doc.text.fill', ion: 'document-text', color: theme.blue }} onPress={() => router.push('/receipts')} chevron />
      <ListRow title="Firmalar" icon={{ sf: 'building.2.fill', ion: 'business', color: theme.indigo }} onPress={() => router.push('/firms')} chevron />
    </ListSection>
  );

  const empty = !!s && s.fisSayisi === 0;
  const emptyState = (
    <EmptyState
      icon={{ sf: 'doc.text.viewfinder', ion: 'scan-outline' }}
      title="Fiş Yok"
      message={
        range
          ? `${isMonth ? 'Bu ay' : 'Bu yıl'} tarihli bir fiş bulunmuyor. Taramak için ${wide ? 'sağdaki' : 'aşağıdaki'} düğmeyi kullanın.`
          : 'Henüz hiç fiş kaydetmediniz.'
      }
    />
  );

  const trendSection = trend && trend.some((p) => p.total > 0) && (
    <ListSection header="Son 12 Ay">
      <TrendChart key={`${period.mode}${offset}`} data={trend} currentOffset={isMonth ? offset : null} onOpenMonth={goToMonth} />
    </ListSection>
  );

  const kdvSection = s && (
    <ListSection header="KDV Dağılımı">
      <ListRow title="%1" value={formatTL(s.kdv1)} />
      <ListRow title="%10" value={formatTL(s.kdv10)} />
      <ListRow title="%20" value={formatTL(s.kdv20)} />
    </ListSection>
  );

  const receiptList = s && (
    <>
      {Platform.OS !== 'ios' && (
        <View style={{ marginHorizontal: 16, marginBottom: 12 }}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Firma, tutar, etiket ya da not ara" />
        </View>
      )}
      <ListSection
        header={filtering ? `Fişler · ${filtered.length} / ${s.fisler.length}` : `Fişler · ${s.fisler.length}`}
        headerAction={
          s.fisler.length > 1 ? { label: SORT_OPTIONS.find((o) => o.key === sort)!.label, onPress: chooseSort, accessibilityLabel: 'Sıralamayı değiştir' } : undefined
        }
        style={grouped && controlRows.length === 0 ? { marginBottom: 12 } : undefined}
        footer={grouped ? undefined : categoryFooter}>
        {[...controlRows, ...(grouped ? [] : shown.map(receiptRow)), ...(!grouped && moreRow ? [moreRow] : [])]}
      </ListSection>
      {grouped?.map((g, i) => {
        const m = monthTotals.get(g.key);
        const last = i === grouped.length - 1;
        return (
          <ListSection key={g.key} header={`${g.label} · ${m?.count ?? g.items.length} fiş · ${formatTL(m?.total ?? 0)}`} footer={last ? categoryFooter : undefined}>
            {[...g.items.map(receiptRow), ...(last && moreRow ? [moreRow] : [])]}
          </ListSection>
        );
      })}
    </>
  );

  // Fiş ekleme ya da seçim modundaki toplu işlem düğmeleri: telefonda alttaki araç çubuğunda, masaüstünde sağ sütunda
  const actions = selecting ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button
        title="Kategori"
        variant="gray"
        icon={{ sf: 'tag', ion: 'pricetag-outline' }}
        onPress={bulkCategory}
        disabled={!selectedList.length || bulkBusy}
        style={{ flex: 1, paddingHorizontal: 8 }}
      />
      <Button
        title="Gönderildi"
        variant="gray"
        icon={{ sf: 'paperplane', ion: 'paper-plane-outline' }}
        onPress={bulkSent}
        disabled={!selectedList.length || bulkBusy}
        style={{ flex: 1, paddingHorizontal: 8 }}
      />
      <Button
        title={selectedList.length ? `Sil (${selectedList.length})` : 'Sil'}
        tone="red"
        icon={{ sf: 'trash', ion: 'trash-outline' }}
        onPress={bulkDelete}
        loading={bulkBusy}
        disabled={!selectedList.length || bulkBusy}
        style={{ flex: 1, paddingHorizontal: 8 }}
      />
    </View>
  ) : (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button title="Elle" variant="gray" icon={{ sf: 'square.and.pencil', ion: 'create-outline' }} onPress={() => router.push('/manual')} style={{ paddingHorizontal: 16 }} />
      <Button title="Çoklu" variant="gray" icon={{ sf: 'square.stack.3d.up', ion: 'albums-outline' }} onPress={addMultiple} style={{ paddingHorizontal: 16 }} />
      <Button title="Fiş Tara" icon={{ sf: 'camera.fill', ion: 'camera' }} onPress={() => router.push('/camera')} style={{ flex: 1 }} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen
        options={{
          headerLeft: () =>
            selecting ? (
              <HeaderTextButton
                title={allSelected ? 'Seçimi Kaldır' : 'Tümünü Seç'}
                onPress={() => setSelected(allSelected ? new Set() : new Set(visibleList.map((r) => r.id)))}
              />
            ) : null,
          headerRight: () =>
            selecting ? (
              <HeaderTextButton title="Bitti" bold onPress={exitSelection} />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                {!!s?.fisler.length && <HeaderTextButton title="Seç" onPress={() => setSelecting(true)} />}
                <HeaderIconButton
                  icon={{ sf: 'square.stack.3d.up', ion: 'layers-outline' }}
                  onPress={() => router.push('/batch')}
                  badge={readyDrafts || undefined}
                  label="Toplu tarama"
                />
              </View>
            ),
          // iOS: büyük başlığın altında sistem arama çubuğu (Mail/Notlar gibi)
          ...(Platform.OS === 'ios'
            ? {
                headerSearchBarOptions: {
                  placeholder: 'Firma, tutar, etiket ya da not ara',
                  // iOS 26 arama çubuğunu varsayılan olarak alta taşıyor ve "Fiş Tara" çubuğunun üstüne biniyor;
                  // başlığın altında (klasik yerinde) sabit kalsın
                  placement: 'stacked' as const,
                  allowToolbarIntegration: false,
                  cancelButtonText: 'Vazgeç',
                  autoCapitalize: 'none' as const,
                  hideWhenScrolling: true,
                  obscureBackground: false,
                  // Koyu temada yazı siyah kalıyordu: renkler temadan
                  textColor: theme.label,
                  tintColor: theme.blue,
                  onChangeText: (e: { nativeEvent: { text: string } }) => setQuery(e.nativeEvent.text),
                  onCancelButtonPress: () => setQuery(''),
                },
              }
            : {}),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: wide ? 20 : 8, paddingHorizontal: wide ? 8 : 0, paddingBottom: wide ? 40 : toolbarHeight }}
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
        {wide && (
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
                    onPress={addMultiple}>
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
        )}

        {wide ? (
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
                      onPress={bulkCategory}
                      disabled={!selectedList.length || bulkBusy}>
                      Kategori Değiştir
                    </WebButton>
                    <WebButton
                      variant="secondary"
                      icon={{ sf: 'paperplane', ion: 'paper-plane-outline' }}
                      onPress={bulkSent}
                      disabled={!selectedList.length || bulkBusy}>
                      Gönderildi Olarak İşaretle
                    </WebButton>
                    <WebButton
                      variant="secondary"
                      icon={{ sf: 'flag', ion: 'flag-outline' }}
                      onPress={() => showIsaretSheet(selectedList, bulk)}
                      disabled={!selectedList.length || bulkBusy}>
                      Faaliyet / KDV İşareti
                    </WebButton>
                    <WebButton
                      variant="destructive"
                      icon={{ sf: 'trash', ion: 'trash-outline' }}
                      onPress={bulkDelete}
                      disabled={!selectedList.length || bulkBusy}
                      loading={bulkBusy}>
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
                    icon={{ sf: 'clock.fill', ion: 'time' }}
                    onPress={() => router.push('/recent')}
                    style={{ justifyContent: 'flex-start' }}>
                    Son Eklenenler
                  </WebButton>
                  <WebButton
                    variant="outline"
                    icon={{ sf: 'doc.text.fill', ion: 'document-text' }}
                    onPress={() => router.push('/receipts')}
                    style={{ justifyContent: 'flex-start' }}>
                    Tüm Fişler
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
                  <CategorySection items={s.kategoriToplamlari} selected={category} onSelect={setCategory} />
                  <ExportSection summary={s} label={label} range={range} />
                </>
              )}
            </Column>
          </Columns>
        ) : (
          <>
            {periodPicker}
            {alerts}
            {!s && loading ? (
              <ActivityIndicator style={{ marginTop: 48 }} />
            ) : (
              <>
                {summaryCard}
                {draftsRow}
                {navRows}
                {empty
                  ? emptyState
                  : s && (
                      <>
                        <InsightsSection items={insights} />
                        <ExportSection summary={s} label={label} range={range} />
                        {trendSection}
                        {kdvSection}
                        <CategorySection items={s.kategoriToplamlari} selected={category} onSelect={setCategory} />
                        {receiptList}
                      </>
                    )}
              </>
            )}
          </>
        )}

        <Text style={[t.caption1, { color: theme.tertiaryLabel, textAlign: 'center' }]}>
          Sürüm {VERSION_LABEL}
        </Text>
      </ScrollView>

      {wide ? null : <Toolbar inTab>{actions}</Toolbar>}
    </View>
  );
}

function formatSavedAt(ms: number) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `bugün ${time}` : `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} ${time}`;
}
