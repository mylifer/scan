import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '../../../components/ui/Icon';
import { ListRow, ListSection } from '../../../components/ui/List';
import { useFaturaIsaretleri } from '../../../hooks/useFaturaIsaretleri';
import { useHaric } from '../../../hooks/useHaric';
import { useUserExtras } from '../../../hooks/useUserExtras';
import { ayFarki, beyanDonemi, beyanDurumu } from '../../../lib/beyan';
import { ayAdiYil, devredenHesapla, devredenNotu, type DevredenSonuc, netSonuc } from '../../../lib/devredenKdv';
import { ayAraligi as ayGunleri } from '../../../lib/efaturaOzet';
import { errorMessage } from '../../../lib/errors';
import { isaretNotlari } from '../../../lib/fisIsareti';
import { capitalizeTr, formatTL, monthRange } from '../../../lib/format';
import { haptics } from '../../../lib/haptics';
import { faturaListesi, fisListesi, KDV_KESIN_DEGIL, type KdvListe, kdvListeSec, kdvUyarilari, listeBos, sayilanFisler, SAYILMAYAN } from '../../../lib/kdvListe';
import { useWide } from '../../../lib/layout';
import { devredenFisAylari, devredenIadeAylari, kdvAyAyrintisi } from '../../../lib/kdvAy';
import { type FaturaYonu, oncekiFaturalariGetir } from '../../../lib/kdvDonemi';
import { todayIso } from '../../../lib/taxCalendar';
import { fontFamily, tabular, type as t, useShadcnTheme, useTheme } from '../../../lib/theme';
import { Badge } from '../../../components/web/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/web/Card';
import { WebButton } from '../../../components/web/Button';
import { WebPageHeader } from '../../../components/web/PageHeader';
import { ayKdvSonucu } from '../../../services/efatura/aySonucu';
import { donemGetir, kaliciDonemOku, qnbDurum } from '../../../services/efatura/donemCache';
import { faturaIsaretNotu } from '../../../services/efatura/faturaIsaretleri';
import { faturaIsaretDeposu } from '../../../services/efatura/isaretDeposu';
import { type EFatura, EFaturaError } from '../../../services/efatura/qnbEfatura';
import { getKdvReceipts } from '../../../services/supabase/receiptsRepository';
import { FIS_TIMEOUT_MS, kdvVerileriniGetir } from '../../../lib/kdvYukle';
import { withTimeout } from '../../../lib/retry';

/** Ayın ilk ve son günü (QNB'de bitiş dahil) ve fiş sorgusu için bir sonraki ayın ilk günü */
function ayAraligi(offset: number) {
  const r = monthRange(offset);
  const [y, m] = r.from.split('-').map(Number);
  const last = new Date(y!, m!, 0).getDate();
  return { from: r.from, to: `${r.from.slice(0, 8)}${String(last).padStart(2, '0')}`, sonraki: r.to, label: r.label };
}

/**
 * Ay ay KDV: giden faturalarda kestiğim, gelen faturalardan (ve fişlerden) düşebileceğim ve ikisinin farkı.
 * Renkler anlam taşımaz; her rakamın ne olduğu yanında yazar.
 */
export default function KdvScreen() {
  const theme = useTheme();
  const st = useShadcnTheme();
  const wide = useWide();
  // Beyan edilecek ayla açılır (genellikle geçen ay); bu ay henüz tamamlanmadı
  const [offset, setOffset] = useState(() => ayFarki(beyanDonemi(todayIso()), todayIso()));
  const [sonuclar, setSonuclar] = useState<Record<string, ReturnType<typeof kdvAyAyrintisi>>>({});
  /** Aya göre gelen e-Faturalar (faaliyet işareti notu için; toplamdan çıkarılanlar hariç) */
  const [gelenler, setGelenler] = useState<Record<string, EFatura[]>>({});
  const isaret = useFaturaIsaretleri();
  /** Aya göre: geç gönderilen fişlerin e-Faturaları alınamayan ayları */
  const [eslesmeEksik, setEslesmeEksik] = useState<Record<string, string[]>>({});
  /** Aya göre: QNB'nin "liste eksik olabilir" uyarıları */
  const [qnbUyarilari, setQnbUyarilari] = useState<Record<string, string[]>>({});
  const [hatalar, setHatalar] = useState<Record<string, { message: string; login: boolean }>>({});
  const [yukleniyor, setYukleniyor] = useState<string | null>(null);
  /**
   * Aya göre e-Fatura durumu: QNB'den güncelleniyor ya da alınamadı. `at`: gösterilen kayıtlı sonucun
   * zamanı (yoksa e-Fatura tutarları henüz eksiktir).
   */
  const [qnbNot, setQnbNot] = useState<Record<string, { durum: 'yukleniyor' | 'hata'; at: number | null; mesaj?: string }>>({});
  const haric = useHaric();

  // Önceki dönemden devreden KDV: son beyannamedeki tutardan başlar, aradaki aylar hesaplanarak bulunur
  const extras = useUserExtras();
  const [devredenler, setDevredenler] = useState<Record<string, DevredenSonuc>>({});
  const [yenileme, setYenileme] = useState(0);

  const ay = ayAraligi(offset);
  const kdv = sonuclar[ay.from]?.ozet;
  const uyarilar = kdv ? kdvUyarilari(kdv, { eksikEslesmeAylari: eslesmeEksik[ay.from], qnbUyarilari: qnbUyarilari[ay.from] }) : [];
  const listeler = sonuclar[ay.from]?.listeler;
  const hata = hatalar[ay.from];

  const yukle = useCallback(
    async (yenile: boolean) => {
      const a = ayAraligi(offset);
      setYukleniyor(a.from);
      const ayKodu = a.from.slice(0, 7);
      try {
        // 1) Hızlı: fişler + telefonda saklı son e-Fatura sonucu → ekran saniyeler içinde dolar
        const [fisler, kGelen, kGiden] = await Promise.all([
          withTimeout(getKdvReceipts({ from: a.from, to: a.sonraki }), FIS_TIMEOUT_MS, 'Fiş sorgusu'),
          kaliciDonemOku('gelen', a.from),
          kaliciDonemOku('giden', a.from),
        ]);
        const kayitliAt = kGelen && kGiden ? Math.min(kGelen.at, kGiden.at) : null;
        // Devreden fişler kendi aylarının e-Faturalarıyla eşleştirilir (aynı KDV iki kez indirilmesin)
        const kayitliOnceki = async (yon: FaturaYonu, m: string) => (await kaliciDonemOku(yon, `${m}-01`))?.donem.faturalar ?? null;
        const kayitlilar = async (yon: FaturaYonu, aylar: string[]) => (await Promise.all(aylar.map((m) => kayitliOnceki(yon, m)))).flatMap((x) => x ?? []);
        const [kOnceki, kOncekiGiden] = await Promise.all([kayitlilar('gelen', devredenFisAylari(fisler, ayKodu)), kayitlilar('giden', devredenIadeAylari(fisler, ayKodu))]);
        setSonuclar((s) => ({
          ...s,
          [a.from]: kdvAyAyrintisi(kGelen?.donem.faturalar ?? [], kGiden?.donem.faturalar ?? [], fisler, haric, ayKodu, undefined, kOnceki, kOncekiGiden),
        }));
        setHatalar(({ [a.from]: _, ...rest }) => rest);
        // QNB girişi daha önce başarısız olduysa (hesap kilitlenmesin) yalnızca canlı QNB sorgusu atlanır
        if (qnbDurum.loginFailed && !yenile) {
          setQnbNot((n) => ({
            ...n,
            [a.from]: { durum: 'hata', at: kayitliAt, mesaj: 'QNB girişi daha önce başarısız oldu. Bilgileri kontrol edip elle tekrar deneyin.' },
          }));
          return;
        }
        setQnbNot((n) => ({ ...n, [a.from]: { durum: 'yukleniyor', at: kayitliAt } }));

        // 2) Güncel e-Faturalar QNB'den (yavaş olabilir; süre sınırlı). Alınamayan taraf için kayıtlı sonuç kalır
        const [v, onceki] = await Promise.all([
          kdvVerileriniGetir({
            gelen: () => donemGetir('gelen', a.from, a.to, yenile),
            giden: () => donemGetir('giden', a.from, a.to, yenile),
            fisler: async () => fisler,
          }),
          oncekiFaturalariGetir(fisler, ayKodu, {
            getir: (yon, m) => {
              const g = ayGunleri(m);
              return donemGetir(yon, g.from, g.to);
            },
            kayitli: kayitliOnceki,
          }),
        ]);
        const gelen = v.gelenOk ? v.gelen : (kGelen?.donem.faturalar ?? []);
        const giden = v.gidenOk ? v.giden : (kGiden?.donem.faturalar ?? []);
        setSonuclar((s) => ({ ...s, [a.from]: kdvAyAyrintisi(gelen, giden, fisler, haric, ayKodu, undefined, onceki.gelen, onceki.giden) }));
        setQnbUyarilari((s) => ({ ...s, [a.from]: v.uyarilar }));
        setEslesmeEksik((s) => ({ ...s, [a.from]: onceki.eksikAylar }));
        const sayilan = gelen.filter((f) => !haric.has(f.ettn.toLowerCase()));
        setGelenler((s) => ({ ...s, [a.from]: sayilan }));
        void faturaIsaretDeposu.yukle(sayilan, v.gelenOk && !v.qnbHatasi);
        if (v.qnbHatasi) {
          if (v.qnbHatasi instanceof EFaturaError && v.qnbHatasi.loginFailed) qnbDurum.loginFailed = true;
          setQnbNot((n) => ({ ...n, [a.from]: { durum: 'hata', at: kayitliAt, mesaj: errorMessage(v.qnbHatasi) } }));
        } else {
          setQnbNot(({ [a.from]: _, ...rest }) => rest);
        }
      } catch (e) {
        setHatalar((h) => ({ ...h, [a.from]: { message: errorMessage(e), login: e instanceof EFaturaError && e.loginFailed } }));
      } finally {
        setYukleniyor((y) => (y === a.from ? null : y));
      }
    },
    [offset, haric],
  );

  // Ay değişince (ya da hariç listesi gelince) hesapla; veriler önbellekten gelir
  useEffect(() => {
    void yukle(false);
  }, [yukle]);

  const kayit = extras?.devreden ?? null;
  const devredenKey = `${ay.from}|${kayit ? `${kayit.ay}:${kayit.tutar}` : ''}`;
  const kayitAy = kayit?.ay;
  const kayitTutar = kayit?.tutar;
  useEffect(() => {
    let iptal = false;
    const k = kayitAy !== undefined && kayitTutar !== undefined ? { ay: kayitAy, tutar: kayitTutar } : null;
    void devredenHesapla(k, ay.from.slice(0, 7), (m) => ayKdvSonucu(m, haric)).then((d) => {
      if (!iptal) setDevredenler((s) => ({ ...s, [devredenKey]: d }));
    });
    return () => {
      iptal = true;
    };
  }, [devredenKey, ay.from, kayitAy, kayitTutar, haric, yenileme]);
  const devreden = extras ? devredenler[devredenKey] : undefined;
  const devredenTutar = devreden?.durum === 'var' ? devreden.tutar : 0;
  const sonuc = kdv ? netSonuc(kdv.sonuc, devredenTutar) : 0;
  const devredenAciklama = !extras
    ? 'Önceki dönemden devreden KDV bu hesapta yok.'
    : devreden
      ? devredenNotu(devreden)
      : 'Önceki dönemden devreden KDV hesaplanıyor…';
  const yenile = () => {
    setYenileme((n) => n + 1);
    return yukle(true);
  };

  const beyan = beyanDurumu(ay.from.slice(0, 7), todayIso());
  const listeAc = (l: KdvListe) => {
    haptics.select();
    kdvListeSec(l);
    router.push('/kdv-liste');
  };
  const ayAdi = capitalizeTr(ay.label.split(' ')[0] ?? '');

  const sonucMetni = kdv ? (sonuc >= 0 ? 'Bu ay ödenecek KDV' : 'Sonraki aya devreden KDV') : '';

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: wide ? 24 : 12, paddingHorizontal: wide ? 24 : 0, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={yenile} />}>
      {wide ? (
        <View style={{ maxWidth: 1200, width: '100%', alignSelf: 'center' }}>
          <WebPageHeader
            title="KDV Dengesi"
            description="Aylık hesaplanan, indirilecek KDV ve ödenecek / devreden vergi durumu."
            actions={
              <WebButton
                variant="outline"
                icon={{ sf: 'arrow.clockwise', ion: 'reload' }}
                onPress={yenile}>
                Yenile
              </WebButton>
            }
          />
        </View>
      ) : null}

      <View style={[styles.ayRow, wide && [styles.ayRowWide, { backgroundColor: st.card, borderColor: st.border }], { backgroundColor: wide ? st.card : theme.card }]}>
        <AyButon yon="left" label="Önceki ay" onPress={() => setOffset((o) => o - 1)} />
        <Text style={[wide ? styles.periodTextWide : t.headline, { color: wide ? st.cardForeground : theme.label }]}>{capitalizeTr(ay.label)}</Text>
        <AyButon yon="right" label="Sonraki ay" disabled={offset === 0} onPress={() => setOffset((o) => Math.min(0, o + 1))} />
      </View>

      <Text
        style={[
          wide ? styles.periodTextWide : t.footnote,
          { color: beyan.yakin ? theme.orange : theme.secondaryLabel, marginHorizontal: wide ? 0 : 32, marginBottom: 14, textAlign: wide ? 'left' : 'center' },
        ]}>
        {beyan.metin}
      </Text>

      {hata ? (
        <ListSection footer={hata.login ? `${hata.message}\n\nHesabınız kilitlenmesin diye otomatik olarak tekrar denenmez.` : hata.message}>
          <ListRow title={hata.login ? 'QNB girişi başarısız' : 'KDV hesaplanamadı'} subtitle="Tekrar denemek için dokunun" tone="action" onPress={() => yukle(true)} />
        </ListSection>
      ) : null}

      {!kdv && !hata ? <ActivityIndicator style={{ marginTop: 40 }} /> : null}

      {kdv && qnbNot[ay.from] ? <QnbDurumu not={qnbNot[ay.from]!} onRetry={yenile} /> : null}

      {uyarilar.length ? (
        <ListSection footer={uyarilar.join('\n\n')}>
          <ListRow title={KDV_KESIN_DEGIL} icon={{ sf: 'exclamationmark.triangle.fill', ion: 'warning', color: theme.orange }} />
        </ListSection>
      ) : null}

      {kdv ? (
        <View style={[styles.cards, wide && styles.cardsWide]}>
          <View
            style={[
              styles.sonuc,
              wide && [styles.kartWide, { backgroundColor: st.card, borderColor: st.border, borderWidth: 1 }],
              { backgroundColor: wide ? st.card : theme.label },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
              <Text style={[t.footnote, styles.kartBaslik, { color: wide ? st.mutedForeground : theme.background, opacity: wide ? 1 : 0.75 }]}>
                {sonucMetni.toLocaleUpperCase('tr-TR')}
              </Text>
              {wide && (
                <Badge variant={sonuc > 0 ? 'destructive' : 'success'}>
                  {sonuc > 0 ? 'Ödenecek' : 'Devreden'}
                </Badge>
              )}
            </View>
            <Text style={[styles.buyuk, tabular, { color: wide ? st.cardForeground : theme.background }]}>
              {formatTL(Math.abs(sonuc))}
            </Text>
            <View style={[styles.ayrinti, { borderTopColor: wide ? st.border : theme.background, opacity: wide ? 1 : 0.85 }]}>
              <View style={styles.satir}>
                <Text style={[t.subhead, { color: wide ? st.mutedForeground : theme.background }]}>Beyan edeceğim KDV</Text>
                <Text style={[t.subhead, tabular, { color: wide ? st.cardForeground : theme.background, fontWeight: '600' }]}>{formatTL(kdv.kestigim.beyan)}</Text>
              </View>
              <View style={styles.satir}>
                <Text style={[t.subhead, { color: wide ? st.mutedForeground : theme.background }]}>Düşebileceğim KDV</Text>
                <Text style={[t.subhead, tabular, { color: wide ? st.cardForeground : theme.background, fontWeight: '600' }]}>
                  {kdv.dusulebilir >= 0 ? `−${formatTL(kdv.dusulebilir)}` : formatTL(-kdv.dusulebilir)}
                </Text>
              </View>
              {devreden?.durum === 'var' ? (
                <View style={styles.satir}>
                  <Text style={[t.subhead, { flexShrink: 1, color: wide ? st.mutedForeground : theme.background }]}>Önceki dönemden devreden KDV</Text>
                  <Text style={[t.subhead, tabular, { color: wide ? st.cardForeground : theme.background, fontWeight: '600' }]}>
                    {devreden.tutar > 0 ? `−${formatTL(devreden.tutar)}` : formatTL(0)}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          <Kart
            onListe={listeAc}
            baslik="Kestiğim KDV"
            aciklama="Giden faturalarımda müşteriden aldığım"
            tutar={kdv.kestigim.faturada}
            satirlar={[
              { ad: `Faturada yazan (${kdv.kestigim.adet} fatura)`, tutar: kdv.kestigim.faturada, liste: faturaListesi('Kestiğim Faturalar', listeler!.satis, 'giden') },
              ...(kdv.kestigim.tevkifat ? [{ ad: 'Alıcının ödediği tevkifat', tutar: -kdv.kestigim.tevkifat, soluk: true }] : []),
              ...(kdv.kestigim.tevkifat ? [{ ad: 'Benim beyan edeceğim', tutar: kdv.kestigim.beyan, kalin: true }] : []),
            ]}
          />
          <Kart
            onListe={listeAc}
            baslik="Düşebileceğim KDV"
            aciklama="Gelen faturalarımda ve fişlerimde ödediğim"
            tutar={kdv.dusulebilir}
            satirlar={[
              { ad: `Gelen e-Faturalar (${kdv.gelenEfatura.adet})`, tutar: kdv.gelenEfatura.kdv, liste: faturaListesi('Gelen e-Faturalar', listeler!.gelen, 'gelen') },
              ...(kdv.fis.devredenler && kdv.fis.devredenler.length > 0
                ? [
                    { ad: `${ayAdi} Fişleri (${kdv.fis.buAyAdet ?? 0})`, tutar: kdv.fis.buAyKdv ?? 0, liste: sayilanFisler(`${ayAdi} Fişleri`, listeler!.fisler[ay.from.slice(0, 7)]) },
                    ...kdv.fis.devredenler.map((d) => ({
                      ad: `${d.etiket} (${d.adet})`,
                      tutar: d.kdv,
                      liste: sayilanFisler(d.etiket, listeler!.fisler[d.ay]),
                    })),
                  ]
                : [{ ad: `Taranan fişler (${kdv.fis.adet})`, tutar: kdv.fis.kdv, liste: sayilanFisler('Taranan Fişler', Object.values(listeler!.fisler).flat()) }]),
              ...(kdv.iade.adet ? [{ ad: `İade ettiğim alışlar (${kdv.iade.adet})`, tutar: -kdv.iade.kdv, liste: faturaListesi('İade Ettiğim Alışlar', listeler!.iade, 'giden') }] : []),
              ...(kdv.dahilDegil ? [{ ad: `Faturası olup indirmedikleriniz (${kdv.dahilDegil.adet})`, tutar: -kdv.dahilDegil.kdv, liste: fisListesi('Faturası Olup İndirmedikleriniz', listeler!.dahilDegil, SAYILMAYAN.dahilDegil) }] : []),
            ]}
            not={[
              kdv.fis.eslesen ? `${kdv.fis.eslesen} fiş bir e-Faturayla aynı alışveriş olduğu için iki kez sayılmadı.` : '',
              kdv.iade.adet ? 'Kestiğim iade faturalarının KDV\'si, o alışları daha önce indirdiğim için buradan düşüldü.' : '',
              kdv.fis.suresiGecen
                ? `${kdv.fis.suresiGecen.adet} fişin KDV'si (${formatTL(kdv.fis.suresiGecen.kdv)}) sayılmadı: indirim süresi fişin yılını izleyen yılın sonunda doluyor.`
                : '',
              ...isaretNotlari(kdv.fis),
              faturaIsaretNotu(gelenler[ay.from] ?? [], isaret.isaretler) ?? '',
              kdv.fis.adet ? 'Muhasebeciye gönderilen fişler gönderim ayından bir önceki aydan düşer; gönderilmeyenler bu ay gönderilecek varsayılır. Bu ay tarihli fişler kendi ayında kalır.' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          />
        </View>
      ) : null}
      {listeler && (listeler.eslesen.length || listeler.suresiGecen.length || listeler.kdvDisi.length || listeler.haric.length) ? (
        <ListSection header="Hesaba katılmayanlar">
          {listeler.eslesen.length ? (
            <ListRow title={`e-Faturası olan fişler (${listeler.eslesen.length})`} chevron onPress={() => listeAc(fisListesi('e-Faturası Olan Fişler', listeler.eslesen, SAYILMAYAN.eslesen))} />
          ) : null}
          {listeler.suresiGecen.length ? (
            <ListRow title={`Süresi dolan fişler (${listeler.suresiGecen.length})`} chevron onPress={() => listeAc(fisListesi('Süresi Dolan Fişler', listeler.suresiGecen, SAYILMAYAN.suresiGecen))} />
          ) : null}
          {listeler.kdvDisi.length ? (
            <ListRow title={`KDV'ye dahil etmedikleriniz (${listeler.kdvDisi.length})`} chevron onPress={() => listeAc(fisListesi("KDV'ye Dahil Olmayanlar", listeler.kdvDisi, SAYILMAYAN.kdvDisi))} />
          ) : null}
          {listeler.haric.length ? (
            <ListRow title={`Olağan dışı faturalar (${listeler.haric.length})`} subtitle="Tüm Aylar özetinden yine de saydırabilirsiniz" chevron onPress={() => listeAc(faturaListesi('Olağan Dışı Faturalar', listeler.haric, 'giden', SAYILMAYAN.haric))} />
          ) : null}
        </ListSection>
      ) : null}
      {kdv && yukleniyor === ay.from && !qnbNot[ay.from] ? <ActivityIndicator style={{ marginBottom: 20 }} /> : null}

      {wide ? (
        <Card style={{ marginHorizontal: 16, marginTop: 20, maxWidth: 1200, width: '100%', alignSelf: 'center' }}>
          <CardHeader>
            <CardTitle>Raporlar & Hızlı Erişim</CardTitle>
            <CardDescription>
              {devredenAciklama} Bilgi amaçlıdır; beyanname için muhasebecinize danışın.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              {extras ? (
                <WebButton
                  variant="outline"
                  icon={{ sf: 'arrow.uturn.forward', ion: 'arrow-redo' }}
                  onPress={() => router.push('/devreden-kdv')}>
                  Devreden KDV
                </WebButton>
              ) : null}
              <WebButton
                variant="outline"
                icon={{ sf: 'doc.richtext.fill', ion: 'document-text' }}
                onPress={() => router.navigate('/efatura')}>
                Faturaları Gör
              </WebButton>
              <WebButton
                variant="outline"
                icon={{ sf: 'chart.bar.xaxis', ion: 'stats-chart' }}
                onPress={() => router.push('/efatura-ozet')}>
                Tüm Aylar Özeti
              </WebButton>
              <WebButton
                variant="outline"
                icon={{ sf: 'calendar', ion: 'calendar' }}
                onPress={() => router.push('/tax-calendar')}>
                Vergi Takvimi
              </WebButton>
            </View>
          </CardContent>
        </Card>
      ) : (
        <ListSection footer={`${devredenAciklama} Bilgi amaçlıdır; beyanname için muhasebecinize danışın.`}>
          {extras ? (
            <ListRow
              title="Devreden KDV"
              subtitle={kayit ? `${ayAdiYil(kayit.ay)} beyannamesinden` : 'Son beyannamenizdeki tutarı ekleyin'}
              value={kayit ? formatTL(kayit.tutar) : undefined}
              icon={{ sf: 'arrow.uturn.forward', ion: 'arrow-redo', color: theme.green }}
              chevron
              onPress={() => router.push('/devreden-kdv')}
            />
          ) : null}
          <ListRow
            title="Faturaları Gör"
            icon={{ sf: 'doc.richtext.fill', ion: 'document-text', color: theme.blue }}
            chevron
            onPress={() => router.navigate('/efatura')}
          />
          <ListRow
            title="Tüm Aylar"
            subtitle="Başlangıçtan bugüne özet"
            icon={{ sf: 'chart.bar.xaxis', ion: 'stats-chart', color: theme.purple }}
            chevron
            onPress={() => router.push('/efatura-ozet')}
          />
          <ListRow title="Vergi Takvimi" icon={{ sf: 'calendar', ion: 'calendar', color: theme.red }} chevron onPress={() => router.push('/tax-calendar')} />
        </ListSection>
      )}
    </ScrollView>
  );
}

function Kart({
  baslik,
  aciklama,
  tutar,
  satirlar,
  not,
  onListe,
}: {
  baslik: string;
  aciklama: string;
  tutar: number;
  satirlar: { ad: string; tutar: number; soluk?: boolean; kalin?: boolean; liste?: KdvListe }[];
  not?: string;
  /** Tutarın arkasındaki fiş ya da faturaları açar */
  onListe: (l: KdvListe) => void;
}) {
  const theme = useTheme();
  const st = useShadcnTheme();
  const wide = useWide();
  return (
    <View
      style={[
        styles.kart,
        wide && [styles.kartWide, { backgroundColor: st.card, borderColor: st.border, borderWidth: 1 }],
        { backgroundColor: wide ? st.card : theme.card },
      ]}>
      <Text style={[t.footnote, styles.kartBaslik, { color: wide ? st.mutedForeground : theme.secondaryLabel }]}>
        {baslik.toLocaleUpperCase('tr-TR')}
      </Text>
      <Text style={[t.subhead, { color: wide ? st.mutedForeground : theme.secondaryLabel }]}>{aciklama}</Text>
      <Text style={[styles.buyuk, tabular, { color: wide ? st.cardForeground : theme.label }]}>{formatTL(tutar)}</Text>
      <View style={[styles.ayrinti, { borderTopColor: wide ? st.border : theme.separator }]}>
        {satirlar.map((s) => (
          <Pressable
            key={s.ad}
            disabled={!s.liste || listeBos(s.liste)}
            accessibilityRole={s.liste && !listeBos(s.liste) ? 'button' : undefined}
            accessibilityHint={s.liste && !listeBos(s.liste) ? 'Listeyi açar' : undefined}
            onPress={() => s.liste && onListe(s.liste)}
            style={({ pressed }) => [styles.satir, styles.dokun, pressed && { opacity: 0.5 }]}>
            <Text style={[t.subhead, { color: s.soluk ? (wide ? st.mutedForeground : theme.secondaryLabel) : wide ? st.cardForeground : theme.label, fontWeight: s.kalin ? '600' : '400', flexShrink: 1 }]}>
              {s.ad}
            </Text>
            <Text
              style={[
                t.subhead,
                tabular,
                {
                  color: s.soluk ? (wide ? st.mutedForeground : theme.secondaryLabel) : wide ? st.cardForeground : theme.label,
                  fontWeight: s.kalin ? '600' : '400',
                },
              ]}>
              {s.tutar < 0 ? `−${formatTL(-s.tutar)}` : formatTL(s.tutar)}
              {s.liste && !listeBos(s.liste) ? <Text style={{ color: wide ? st.mutedForeground : theme.tertiaryLabel }}>{'  ›'}</Text> : null}
            </Text>
          </Pressable>
        ))}
      </View>
      {not ? <Text style={[t.footnote, { color: wide ? st.mutedForeground : theme.secondaryLabel, marginTop: 4 }]}>{not}</Text> : null}
    </View>
  );
}

function AyButon({ yon, label, onPress, disabled }: { yon: 'left' | 'right'; label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useTheme();
  const st = useShadcnTheme();
  const wide = useWide();
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        {
          opacity: disabled ? 0.25 : pressed ? 0.5 : 1,
          width: 36,
          height: 36,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 6,
        },
        hovered && wide && { backgroundColor: st.muted },
      ]}>
      <Icon sf={`chevron.${yon}`} ion={yon === 'left' ? 'chevron-back' : 'chevron-forward'} size={16} color={wide ? st.cardForeground : theme.blue} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ayRowWide: { alignSelf: 'flex-start', width: 280, marginBottom: 20, borderWidth: 1, borderRadius: 8, paddingHorizontal: 4 },
  periodTextWide: { fontFamily, fontSize: 13, fontWeight: '600' },
  cardsWide: { flexDirection: 'row', alignItems: 'stretch', gap: 16, marginBottom: 28 },
  kartWide: { flex: 1, minWidth: 0, borderRadius: 8, padding: 18 },
  ayRow: { marginHorizontal: 16, marginBottom: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  cards: { marginHorizontal: 16, gap: 12, marginBottom: 20 },
  kart: { borderRadius: 14, padding: 16, gap: 4 },
  kartBaslik: { fontWeight: '600', letterSpacing: 0.3 },
  buyuk: { fontSize: 32, lineHeight: 38, fontWeight: '700' },
  ayrinti: { marginTop: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 6 },
  dokun: { minHeight: 32, alignItems: 'center' },
  satir: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  sonuc: { borderRadius: 14, padding: 16, gap: 4 },
});

function saatEtiketi(at: number): string {
  const d = new Date(at);
  const bugun = new Date().toDateString() === d.toDateString();
  const saat = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return bugun ? `bugün ${saat}` : `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} ${saat}`;
}

/** e-Faturalar QNB'den güncellenirken ya da alınamadığında KDV kartlarının üstünde gösterilir */
function QnbDurumu({ not, onRetry }: { not: { durum: 'yukleniyor' | 'hata'; at: number | null; mesaj?: string }; onRetry: () => void }) {
  const theme = useTheme();
  if (not.durum === 'yukleniyor') {
    return (
      <ListSection
        footer={
          not.at
            ? `Tutarlar ${saatEtiketi(not.at)} tarihli kayıtlı e-Fatura bilgileriyle gösteriliyor; güncel liste gelince yenilenir.`
            : 'İlk yükleme: tutarlar şimdilik yalnızca fişlerden. e-Faturalar gelince eklenir.'
        }>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 44 }}>
          <ActivityIndicator />
          <Text style={[t.body, { color: theme.label }]}>{"e-Faturalar QNB'den güncelleniyor…"}</Text>
        </View>
      </ListSection>
    );
  }
  return (
    <ListSection
      footer={`${not.mesaj ?? ''}\n\n${
        not.at
          ? `${saatEtiketi(not.at)} tarihli kayıtlı e-Fatura bilgileri gösteriliyor.`
          : 'KDV şimdilik yalnızca fişlerle hesaplandı; e-Fatura tutarları eksik.'
      }`}>
      <ListRow
        title="e-Faturalar güncellenemedi"
        subtitle="Tekrar denemek için dokunun"
        icon={{ sf: 'exclamationmark.triangle.fill', ion: 'warning', color: theme.orange }}
        tone="action"
        onPress={onRetry}
      />
    </ListSection>
  );
}
