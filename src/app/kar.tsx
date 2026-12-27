import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { AyGezgini } from '../components/AyGezgini';
import { ListRow, ListSection } from '../components/ui/List';
import { useAllReceipts } from '../hooks/useAllReceipts';
import { useEFaturaAylari } from '../hooks/useEFaturaAylari';
import { useHaric } from '../hooks/useHaric';
import { showActionSheet } from '../lib/actionSheet';
import { ayAdiYil } from '../lib/devredenKdv';
import { formatTL, round2 } from '../lib/format';
import { araliktakiAylar } from '../lib/giderler';
import { useMukellef } from '../lib/mukellef';
import { aylikKar, ceyrekKarlari, GECICI_VERGI_ORANI, KAR_UYARISI } from '../lib/tahminiKar';
import { todayIso } from '../lib/taxCalendar';
import { tabular, type as t, useTheme } from '../lib/theme';

/** Tahmini kâr ve geçici vergi: yılın faturaları ve fişlerinden, yalnızca bilgi amaçlı */
export default function KarScreen() {
  const theme = useTheme();
  const simdikiAy = todayIso().slice(0, 7);
  const buYil = Number(simdikiAy.slice(0, 4));
  const [yil, setYil] = useState(buYil);
  const [mukellef, setMukellef] = useMukellef();
  const { receipts, error, refresh } = useAllReceipts();
  const haric = useHaric();
  const aylar = useMemo(() => araliktakiAylar(`${yil}-01-01`, `${yil + 1}-01-01`, simdikiAy), [yil, simdikiAy]);
  const giden = useEFaturaAylari('giden', aylar);
  const gelen = useEFaturaAylari('gelen', aylar);
  const yukleniyor = giden.yukleniyor || gelen.yukleniyor;
  const eksik = new Set([...giden.eksikAylar, ...gelen.eksikAylar]).size;
  const k = useMemo(
    () => (receipts ? aylikKar(aylar, { giden: giden.faturalar, gelen: gelen.faturalar, fisler: receipts, haric }) : null),
    [aylar, giden.faturalar, gelen.faturalar, receipts, haric],
  );
  const ceyrekler = k ? ceyrekKarlari(k.aylar, mukellef) : [];
  const toplam = (alan: 'gelir' | 'gider' | 'kar') => round2((k?.aylar ?? []).reduce((x, a) => x + a[alan], 0));
  const vergi = round2(ceyrekler.reduce((x, c) => x + (c.vergi ?? 0), 0));
  const oranAdi = (m: typeof mukellef) => `${m === 'sahis' ? 'Şahıs işletmesi' : 'Şirket'} (%${GECICI_VERGI_ORANI[m] * 100})`;

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}>
      <AyGezgini baslik={String(yil)} birim="yıl" geri={() => setYil((y) => y - 1)} ileri={yil < buYil ? () => setYil((y) => y + 1) : undefined} />
      {error && !receipts ? (
        <ListSection>
          <ListRow title="Fişler alınamadı" subtitle={error} tone="action" onPress={refresh} />
        </ListSection>
      ) : null}
      {!k ? (
        error ? null : <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <>
          <View style={{ backgroundColor: theme.card, marginHorizontal: 16, marginBottom: 20, borderRadius: 14, padding: 16, gap: 4 }}>
            <Text style={[t.footnote, { color: theme.secondaryLabel, fontWeight: '600' }]}>{toplam('kar') >= 0 ? 'TAHMİNİ KÂR' : 'TAHMİNİ ZARAR'}</Text>
            <Text style={[{ fontSize: 32, lineHeight: 38, fontWeight: '700', color: theme.label }, tabular]} adjustsFontSizeToFit numberOfLines={1}>
              {formatTL(Math.abs(toplam('kar')))}
            </Text>
            <Text style={[t.subhead, { color: theme.secondaryLabel }]}>KDV hariç gelir {formatTL(toplam('gelir'))} · gider {formatTL(toplam('gider'))}</Text>
            {yukleniyor ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <ActivityIndicator size="small" />
                <Text style={[t.footnote, { color: theme.secondaryLabel }]}>e-Faturalar yükleniyor; tutarlar değişecek.</Text>
              </View>
            ) : eksik ? (
              <Text style={[t.footnote, { color: theme.orange }]}>{eksik} ayın e-Faturaları alınamadı; sonuç eksik.</Text>
            ) : null}
          </View>
          <ListSection header="Geçici Vergi Tahmini" footer={KAR_UYARISI}>
            <ListRow
              title="İşletme türü"
              value={oranAdi(mukellef)}
              chevron
              onPress={() =>
                showActionSheet({
                  title: 'İşletme türü',
                  message: 'Geçici vergi oranı buna göre değişir.',
                  options: (['sahis', 'sirket'] as const).map((m) => ({ label: m === mukellef ? `✓ ${oranAdi(m)}` : oranAdi(m), onPress: () => setMukellef(m) })),
                })
              }
            />
            {ceyrekler.map((c) => (
              <ListRow
                key={c.ceyrek}
                title={c.ad}
                subtitle={`${c.kar >= 0 ? 'Kâr' : 'Zarar'} ${formatTL(Math.abs(c.kar))}`}
                value={c.vergi === null ? 'yıllık beyanda' : formatTL(c.vergi)}
                valueColor={c.vergi ? theme.label : undefined}
              />
            ))}
            {ceyrekler.length ? <ListRow title="Yıl Toplamı" value={formatTL(vergi)} valueColor={theme.label} /> : null}
          </ListSection>
          {k.faaliyetDisi.adet ? (
            <ListSection footer={`"Faaliyet dışı" işaretli ${k.faaliyetDisi.adet} fiş (${formatTL(k.faaliyetDisi.tutar)}) gidere dahil. Muhasebeciniz bunları gider yazmazsa kâr o kadar artar.`}>{null}</ListSection>
          ) : null}
          <ListSection header="Aylar" footer={k.dovizli ? `${k.dovizli} dövizli fatura hesaba katılmadı.` : undefined}>
            {k.aylar.map((a) => (
              <ListRow
                key={a.ay}
                title={ayAdiYil(a.ay)}
                cokSatir
                subtitle={`Gelir ${formatTL(a.gelir)} · Gider ${formatTL(a.gider)}`}
                value={a.kar < 0 ? `−${formatTL(-a.kar)}` : formatTL(a.kar)}
                valueColor={a.kar < 0 ? theme.red : theme.label}
              />
            ))}
          </ListSection>
        </>
      )}
    </ScrollView>
  );
}
