import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { CategorySection } from '../components/dashboard/CategorySection';
import { PeriodPicker } from '../components/dashboard/PeriodPicker';
import { EmptyState } from '../components/ui/EmptyState';
import { ListRow, ListSection } from '../components/ui/List';
import { SearchField } from '../components/ui/SearchField';
import { useDonemOzeti } from '../hooks/useAnaSayfa';
import { useMonthlySummary } from '../hooks/useMonthlySummary';
import { showActionSheet } from '../lib/actionSheet';
import { showAlert } from '../lib/alert';
import { showCategoryPicker } from '../lib/categoryPicker';
import { errorMessage } from '../lib/errors';
import { formatTL, round2, shortTrDate } from '../lib/format';
import { type Gider, saticiAnahtari } from '../lib/giderler';
import { haptics } from '../lib/haptics';
import { donemOku } from '../lib/period';
import { receiptMatcher } from '../lib/search';
import { categoryMeta, useTheme } from '../lib/theme';
import { showToast } from '../lib/toast';
import type { Kategori } from '../types/receipt';

const SAYFA = 50;

/** Ortak giderler: fişler ve gelen e-Faturalar tek listede; aynı alışveriş bir kez sayılır */
export default function GiderlerScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ donem?: string; kategori?: string }>();
  const ay = useMonthlySummary(donemOku(params.donem) ?? undefined);
  const { summary: s, loading, error, refresh, period, label } = ay;
  const { gider, kategoriler, kart } = useDonemOzeti(ay);
  const [kategori, setKategori] = useState<Kategori | null>((params.kategori as Kategori | undefined) ?? null);
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(SAYFA);
  const [pulling, setPulling] = useState(false);
  const liste = gider.liste;

  const gosterilen = useMemo(() => {
    const uyar = receiptMatcher(query);
    return (liste?.giderler ?? []).filter(
      (g) => (!kategori || g.kategori === kategori) && uyar(g.fis ?? { firma_adi: g.firma, toplam_tutar: g.tutar, vkn: g.vkn, fis_no: g.fatura?.belgeNo ?? null, notlar: null, etiketler: [] }),
    );
  }, [liste, kategori, query]);
  const toplam = useMemo(() => round2(gosterilen.reduce((t, g) => t + g.tutar, 0)), [gosterilen]);

  function faturayiAc(g: Gider) {
    const f = g.fatura!;
    if (f.ettn) router.push({ pathname: '/efatura-detay', params: { yon: 'gelen', ettn: f.ettn, unvan: f.unvan, tur: f.tur ?? 'efatura', belgeNo: f.belgeNo } });
  }

  function kategoriSec(g: Gider) {
    showCategoryPicker({
      title: `${g.firma} faturalarının kategorisi`,
      onSelect: async (k) => {
        try {
          await gider.kategoriler.kaydet(saticiAnahtari(g.fatura!), k);
          haptics.success();
          showToast(`Bu firmanın e-Faturaları: ${categoryMeta(k).label}`, 'info');
        } catch (e) {
          showAlert('Kategori kaydedilemedi', errorMessage(e));
        }
      },
    });
  }

  function dokun(g: Gider) {
    if (g.kaynak === 'fis') {
      router.push({ pathname: '/receipt/[id]', params: { id: g.id } });
      return;
    }
    // Kategori kaydı için 012 kurulumu gerekir; yoksa doğrudan fatura açılır
    if (gider.kategoriler.secilen === null) {
      faturayiAc(g);
      return;
    }
    showActionSheet({
      title: g.firma,
      message: `${shortTrDate(g.tarih)} · ${formatTL(g.tutar)}`,
      options: [
        { label: 'Faturayı Aç', onPress: () => faturayiAc(g) },
        { label: 'Kategorisini Değiştir', onPress: () => kategoriSec(g) },
      ],
    });
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: 12, paddingBottom: 40 }}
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
      <PeriodPicker
        period={period}
        label={label}
        onMode={(mode) => ({ month: ay.showMonthly, year: ay.showYearly, all: ay.showAll })[mode]()}
        onPrev={ay.prev}
        onNext={ay.next}
      />
      {error ? (
        <ListSection>
          <ListRow title={s ? 'Çevrimdışı · son veriler gösteriliyor' : 'Giderler alınamadı'} subtitle={error} tone="action" onPress={refresh} />
        </ListSection>
      ) : null}
      {!liste && loading ? <ActivityIndicator style={{ marginTop: 48 }} /> : null}
      {liste ? (
        <>
          <ListSection footer={[kart.efatura.yukleniyor ? 'e-Faturalar yükleniyor; toplam değişebilir.' : '', kart.efatura.not ?? ''].filter(Boolean).join(' ') || undefined}>
            <ListRow title="Toplam Gider" value={formatTL(liste.toplam)} valueColor={theme.label} />
            <ListRow title="Fişler" value={String(liste.fisAdet)} />
            <ListRow title="Gelen e-Faturalar" value={gider.efaturali ? String(liste.faturaAdet) : 'dahil değil'} />
          </ListSection>
          {liste.giderler.length ? (
            <>
              <CategorySection items={kategoriler} selected={kategori} onSelect={setKategori} />
              <View style={{ marginHorizontal: 16, marginBottom: 16 }}>
                <SearchField value={query} onChangeText={setQuery} placeholder="Firma, tutar ya da belge no ara" />
              </View>
              <ListSection header={`${gosterilen.length} gider · ${formatTL(toplam)}`} footer="e-Faturaların kategorisi aynı firmanın fişlerinden bulunur. Faturaya dokunup değiştirirseniz o firmanın bütün faturalarına uygulanır.">
                {gosterilen.slice(0, visible).map((g) => {
                  const meta = categoryMeta(g.kategori);
                  return (
                    <ListRow
                      key={g.id}
                      icon={{ sf: meta.sf, ion: meta.ion, color: theme[meta.color] as string }}
                      title={g.firma}
                      subtitle={[shortTrDate(g.tarih), g.kaynak === 'efatura' ? 'e-Fatura' : g.fatura ? 'Fiş ve e-Fatura' : 'Fiş', meta.label].join(' · ')}
                      value={formatTL(g.tutar)}
                      valueColor={theme.label}
                      chevron
                      onPress={() => dokun(g)}
                    />
                  );
                })}
                {gosterilen.length > visible ? <ListRow key="daha" title={`${gosterilen.length - visible} gider daha göster`} tone="action" onPress={() => setVisible((v) => v + SAYFA)} /> : null}
                {!gosterilen.length ? <ListRow key="yok" title="Eşleşen gider yok" disabled /> : null}
              </ListSection>
            </>
          ) : gider.yukleniyor ? null : (
            <EmptyState icon={{ sf: 'cart', ion: 'cart-outline' }} title="Gider Yok" message="Bu dönemde fiş ya da gelen e-Fatura bulunmuyor." />
          )}
        </>
      ) : null}
    </ScrollView>
  );
}
