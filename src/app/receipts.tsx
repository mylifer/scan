import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { SummaryCard } from '../components/dashboard/SummaryCard';
import { BulkBar } from '../components/BulkBar';
import { ReceiptList } from '../components/ReceiptList';
import { EmptyState } from '../components/ui/EmptyState';
import { HeaderTextButton } from '../components/ui/HeaderButton';
import { ListRow, ListSection } from '../components/ui/List';
import { SearchField } from '../components/ui/SearchField';
import { Toolbar, useToolbarHeight } from '../components/ui/Toolbar';
import { useAllReceipts } from '../hooks/useAllReceipts';
import { useBulkActions } from '../hooks/useBulkActions';
import { useKalemArama } from '../hooks/useKalemArama';
import { confirmDestructive, showActionSheet } from '../lib/actionSheet';
import { showAlert } from '../lib/alert';
import { errorMessage } from '../lib/errors';
import { FAALIYET_DISI, ISARET_ETIKETLERI, type IsaretFiltresi, isaretFiltresineUyar, isaretiVar, KDV_DISI } from '../lib/fisIsareti';
import { kdvDisiToplam } from '../lib/kisisel';
import { capitalizeTr, round2 } from '../lib/format';
import { haptics } from '../lib/haptics';
import { donemKodu, donemOku, periodLabel, periodRange } from '../lib/period';
import { receiptMatcher } from '../lib/search';
import { matchesSentFilter, sentFilterLabel, sentMonthGroups, type SentFilter } from '../lib/sentFilter';
import { SORT_OPTIONS, type SortKey, sortReceipts } from '../lib/sort';
import { categoryMeta, useTheme } from '../lib/theme';
import { showToast } from '../lib/toast';
import { kalemNotu } from '../services/supabase/kalemArama';
import { deleteReceipt } from '../services/supabase/receiptsRepository';
import { trashReady } from '../services/supabase/schema';
import type { Kategori, ReceiptRecord } from '../types/receipt';

/**
 * Uygulamanın tek fiş listesi: dönem, kategori, gönderim ve işaret süzgeçleri, firma/ürün araması, sıralama ve toplu işlemler.
 * Diğer ekranlar buraya süzülmüş hâliyle gelir: ?donem=2026-09 · ?sirala=added · ?kategori=market · ?gonderim=unsent
 */
export default function AllReceiptsScreen() {
  const theme = useTheme();
  const toolbarHeight = useToolbarHeight(1);
  const params = useLocalSearchParams<{ donem?: string; sirala?: string; kategori?: string; gonderim?: string }>();
  const { receipts, error, loading, refresh } = useAllReceipts();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>(params.sirala === 'added' ? 'added' : 'newest');
  const [pulling, setPulling] = useState(false);
  const [sentFilter, setSentFilter] = useState<SentFilter>(params.gonderim === 'unsent' ? 'unsent' : 'all');
  const [donem, setDonem] = useState(donemOku(params.donem) ?? ({ mode: 'all' } as const));
  const [kategori, setKategori] = useState<Kategori | null>((params.kategori as Kategori | undefined) ?? null);
  const kalemler = useKalemArama(query);
  const [isaretFiltresi, setIsaretFiltresi] = useState<IsaretFiltresi>('all');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const sentCount = useMemo(() => (receipts ?? []).filter((r) => r.muhasebe_gonderildi_at).length, [receipts]);
  const isaretSayisi = useMemo(
    () => ({
      [FAALIYET_DISI]: (receipts ?? []).filter((r) => isaretiVar(r, FAALIYET_DISI)).length,
      [KDV_DISI]: (receipts ?? []).filter((r) => isaretiVar(r, KDV_DISI)).length,
    }),
    [receipts],
  );
  const sentMonths = useMemo(() => sentMonthGroups(receipts ?? []), [receipts]);
  const donemdekiler = useMemo(() => {
    const aralik = periodRange(donem);
    return aralik ? (receipts ?? []).filter((r) => r.tarih >= aralik.from && r.tarih < aralik.to) : (receipts ?? []);
  }, [receipts, donem]);
  const filtered = useMemo(() => {
    const matches = receiptMatcher(query);
    return sortReceipts(donemdekiler.filter((r) => (!kategori || r.kategori === kategori) && matchesSentFilter(r, sentFilter) && isaretFiltresineUyar(r, isaretFiltresi) && (matches(r) || kalemler.has(r.id))), sort);
  }, [donemdekiler, kategori, query, kalemler, sort, sentFilter, isaretFiltresi]);
  const urunNotu = useMemo(() => kalemNotu(kalemler, filtered), [kalemler, filtered]);
  const totals = useMemo(
    () => ({
      total: round2(filtered.reduce((a, r) => a + r.toplam_tutar, 0)),
      kdv: round2(filtered.reduce((a, r) => a + r.toplam_kdv, 0)),
      kdvDisi: kdvDisiToplam(filtered),
    }),
    [filtered],
  );
  // "Tümünü Seç": arama/filtreye uyan bütün fişler (henüz "daha göster" ile açılmamış olanlar da)
  const selectedList = useMemo(() => filtered.filter((r) => selected.has(r.id)), [filtered, selected]);
  const allSelected = filtered.length > 0 && selectedList.length === filtered.length;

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

  /** Gönderim filtresi: tümü, bekleyenler, gönderilenler ya da "Kasım 2026'da gönderilenler" gibi bir ay */
  function chooseSentFilter() {
    const total = receipts?.length ?? 0;
    const opts: { key: SentFilter; label: string }[] = [
      { key: 'all', label: `Tümü (${total})` },
      { key: 'unsent', label: `Bekleyenler (${total - sentCount})` },
      { key: 'sent', label: `Tüm Gönderilenler (${sentCount})` },
      ...sentMonths.map((g) => ({ key: g.key as SentFilter, label: `${g.label} gönderilenler (${g.count})` })),
    ];
    showActionSheet({
      title: 'Muhasebe Gönderimi',
      message: 'Gönderim ayına göre süzün',
      options: opts.map((o) => ({
        label: o.key === sentFilter ? `✓ ${o.label}` : o.label,
        onPress: () => {
          haptics.select();
          setSentFilter(o.key);
        },
      })),
    });
  }

  function chooseIsaretFiltresi() {
    const opts: { key: IsaretFiltresi; label: string }[] = [
      { key: 'all', label: `Tümü (${receipts?.length ?? 0})` },
      { key: FAALIYET_DISI, label: `${ISARET_ETIKETLERI[FAALIYET_DISI]} (${isaretSayisi[FAALIYET_DISI]})` },
      { key: KDV_DISI, label: `${ISARET_ETIKETLERI[KDV_DISI]} (${isaretSayisi[KDV_DISI]})` },
    ];
    showActionSheet({
      title: 'Fiş İşareti',
      options: opts.map((o) => ({
        label: o.key === isaretFiltresi ? `✓ ${o.label}` : o.label,
        onPress: () => {
          haptics.select();
          setIsaretFiltresi(o.key);
        },
      })),
    });
  }

  /** Dönem: tümü, bu yıl / geçen yıl ve fişi olan aylar */
  function chooseDonem() {
    const aylar = [...new Set((receipts ?? []).map((r) => r.tarih.slice(0, 7)))].sort().reverse();
    const yillar = [...new Set(aylar.map((a) => a.slice(0, 4)))];
    const kodlar = ['hepsi', ...yillar, ...aylar.slice(0, 24)];
    showActionSheet({
      title: 'Dönem',
      options: kodlar.flatMap((kod) => {
        const p = donemOku(kod);
        if (!p) return [];
        const ad = capitalizeTr(periodLabel(p));
        return [
          {
            label: kod === donemKodu(donem) ? `✓ ${ad}` : ad,
            onPress: () => {
              haptics.select();
              setDonem(p);
            },
          },
        ];
      }),
    });
  }

  /** Dönemdeki fişlerin kategorileri */
  function chooseKategori() {
    const sayilar = new Map<Kategori, number>();
    for (const r of donemdekiler) sayilar.set(r.kategori, (sayilar.get(r.kategori) ?? 0) + 1);
    const opts: { k: Kategori | null; label: string }[] = [
      { k: null, label: `Tümü (${donemdekiler.length})` },
      ...[...sayilar].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, label: `${categoryMeta(k).label} (${n})` })),
    ];
    showActionSheet({
      title: 'Kategori',
      options: opts.map((o) => ({
        label: o.k === kategori ? `✓ ${o.label}` : o.label,
        onPress: () => {
          haptics.select();
          setKategori(o.k);
        },
      })),
    });
  }

  // Çöp kutusu tablosu kurulu değilse silme kalıcıdır; mesaj buna göre
  async function sil(r: ReceiptRecord) {
    const cop = (await trashReady()) === true;
    confirmDestructive(r.firma_adi, cop ? 'Fiş Son Silinenler’e taşınacak; 30 gün içinde Ayarlar’dan geri alabilirsiniz.' : 'Bu fiş ve fotoğrafı kalıcı olarak silinecek.', 'Fişi Sil', async () => {
      try {
        const sonuc = await deleteReceipt(r);
        haptics.success();
        showToast(sonuc === 'trash' ? 'Fiş Son Silinenler’e taşındı' : 'Fiş silindi', 'info');
        await refresh();
      } catch (e) {
        showAlert('Silinemedi', errorMessage(e));
      }
    });
  }

  const suzuluyor = donem.mode !== 'all' || !!kategori || sentFilter !== 'all' || isaretFiltresi !== 'all' || !!query.trim();
  function temizle() {
    setDonem({ mode: 'all' });
    setKategori(null);
    setSentFilter('all');
    setIsaretFiltresi('all');
    setQuery('');
  }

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

  if (!receipts && loading) return <ActivityIndicator style={{ marginTop: 48 }} />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen
        options={{
          headerLeft: selecting
            ? () => (
                <HeaderTextButton
                  title={allSelected ? 'Seçimi Kaldır' : `Tümünü Seç (${filtered.length})`}
                  onPress={() => setSelected(allSelected ? new Set() : new Set(filtered.map((r) => r.id)))}
                />
              )
            : undefined,
          headerRight: () =>
            selecting ? (
              <HeaderTextButton title="Bitti" bold onPress={exitSelection} />
            ) : receipts?.length ? (
              <HeaderTextButton title="Seç" onPress={() => setSelecting(true)} />
            ) : null,
        }}
      />
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: 16, paddingBottom: selecting ? toolbarHeight : 40 }}
        keyboardShouldPersistTaps="handled"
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
        {error && (
          <ListSection>
            <ListRow title={receipts ? 'Çevrimdışı · son veriler gösteriliyor' : 'Fişler alınamadı'} subtitle={error} tone="action" onPress={refresh} />
          </ListSection>
        )}
        {receipts && receipts.length === 0 ? (
          <EmptyState icon={{ sf: 'doc.text.viewfinder', ion: 'scan-outline' }} title="Fiş Yok" message="Henüz hiç fiş kaydetmediniz." />
        ) : (
          <>
            <SummaryCard baslik="FİŞ TOPLAMI" total={totals.total} kdv={totals.kdv} kdvDisi={totals.kdvDisi} count={filtered.length} compare={null} />
            <View style={{ marginHorizontal: 16, marginBottom: 16 }}>
              <SearchField value={query} onChangeText={setQuery} placeholder="Firma, ürün, tutar, etiket ya da not ara" />
            </View>
            <ListSection footer={urunNotu ?? undefined}>
              <ListRow title="Dönem" value={donem.mode === 'all' ? 'Tümü' : capitalizeTr(periodLabel(donem))} icon={{ sf: 'calendar', ion: 'calendar', color: theme.blue }} chevron onPress={chooseDonem} />
              <ListRow title="Kategori" value={kategori ? categoryMeta(kategori).label : 'Tümü'} icon={{ sf: 'tag.fill', ion: 'pricetag', color: theme.purple }} chevron onPress={chooseKategori} />
              {sentCount > 0 || sentFilter !== 'all' ? (
                <ListRow
                  title="Muhasebe Gönderimi"
                  subtitle={`${sentCount} fiş gönderildi · ${sentMonths.length} ay`}
                  value={sentFilterLabel(sentFilter)}
                  icon={{ sf: 'paperplane', ion: 'paper-plane-outline', color: theme.green }}
                  chevron
                  onPress={chooseSentFilter}
                />
              ) : null}
              {isaretSayisi[FAALIYET_DISI] + isaretSayisi[KDV_DISI] > 0 || isaretFiltresi !== 'all' ? (
                <ListRow
                  title="Fiş İşareti"
                  value={isaretFiltresi === 'all' ? 'Tümü' : ISARET_ETIKETLERI[isaretFiltresi]}
                  icon={{ sf: 'flag', ion: 'flag-outline', color: theme.orange }}
                  chevron
                  onPress={chooseIsaretFiltresi}
                />
              ) : null}
              {suzuluyor ? (
                <ListRow title="Süzgeçleri Temizle" tone="action" icon={{ sf: 'line.3.horizontal.decrease.circle.fill', ion: 'filter-circle', color: theme.blue }} onPress={temizle} />
              ) : null}
            </ListSection>
            {filtered.length === 0 ? (
              <ListSection>
                <ListRow title="Eşleşen fiş yok" disabled />
              </ListSection>
            ) : (
              <ReceiptList
                key={`${query}|${sort}|${sentFilter}|${isaretFiltresi}|${kategori}|${donemKodu(donem)}`}
                receipts={filtered}
                sort={sort}
                header={`Fişler · ${filtered.length}`}
                headerAction={{ label: SORT_OPTIONS.find((o) => o.key === sort)!.label, onPress: chooseSort, accessibilityLabel: 'Sıralamayı değiştir' }}
                onDelete={(r) => void sil(r)}
                selection={selecting ? { selected, toggle } : undefined}
              />
            )}
          </>
        )}
      </ScrollView>
      {selecting && (
        <Toolbar>
          <BulkBar bulk={bulk} />
        </Toolbar>
      )}
    </View>
  );
}
