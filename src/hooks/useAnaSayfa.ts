import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { showActionSheet } from '../lib/actionSheet';
import { showAlert } from '../lib/alert';
import { errorMessage } from '../lib/errors';
import { kdvDisiToplam } from '../lib/fisIsareti';
import { giderKategorileri, giderNotu } from '../lib/giderler';
import { type Insight, monthlyInsights } from '../lib/insights';
import { monthOffset } from '../lib/monthlySummaryPlan';
import { showToast } from '../lib/toast';
import { compareTotals } from '../lib/trend';
import { enqueueDraftUpload, resumePendingUploads } from '../services/drafts/uploadQueue';
import { pickPhotos } from '../services/image/pickPhotos';
import { updateMonthlySummary } from '../services/reminders/monthlySummary';
import { purgeExpiredTrash } from '../services/supabase/receiptsRepository';
import { categoriesReady } from '../services/supabase/schema';
import type { Kategori } from '../types/receipt';
import { useGiderler } from './useGiderler';
import { useMonthlySummary } from './useMonthlySummary';

/** Dönemin özeti: fişler + gelen e-Faturalar birleşik toplam, kıyas, kategoriler, öne çıkanlar */
export function useDonemOzeti(ay: ReturnType<typeof useMonthlySummary>) {
  const { summary: s, previousSummary, period } = ay;
  const g = useGiderler(period, s, previousSummary);
  const offset = period.mode === 'all' ? 0 : period.offset;
  const isMonth = period.mode === 'month';
  const liste = g.liste;
  const onceki = g.onceki;
  const kategoriler = useMemo(() => (liste ? giderKategorileri(liste.giderler) : []), [liste]);
  const insights: Insight[] = useMemo(() => {
    if (!liste || !isMonth) return [];
    const now = new Date();
    return monthlyInsights({
      fisler: liste.giderler.map((x) => ({ firma_adi: x.firma, tarih: x.tarih, toplam_tutar: x.tutar, toplam_kdv: x.kdv, kategori: x.kategori })),
      toplamGider: liste.toplam,
      toplamKdv: liste.kdv,
      previous: onceki ? giderKategorileri(onceki.giderler).map((k): { kategori: Kategori; toplam: number } => k) : null,
      current: offset === 0 ? { day: now.getDate(), daysInMonth: new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() } : null,
      birim: liste.faturaAdet ? 'gider' : 'fiş',
    });
  }, [liste, onceki, isMonth, offset]);
  return {
    gider: g,
    kategoriler,
    insights,
    kart: {
      total: liste?.toplam ?? 0,
      kdv: liste?.kdv ?? 0,
      fisKdv: s?.toplamKdv ?? 0,
      kdvDisi: kdvDisiToplam(s?.fisler ?? []),
      count: s?.fisSayisi ?? 0,
      compare: isMonth && onceki && liste ? compareTotals(onceki.toplam, offset, liste.toplam) : null,
      efatura: {
        adet: liste?.faturaAdet ?? 0,
        yukleniyor: g.yukleniyor,
        not: !g.efaturali ? 'Yalnızca fişler. e-Faturalar aylık ve yıllık görünümde katılır.' : liste ? giderNotu(liste, g.eksik) : null,
      },
    },
  };
}

/** Ana sayfanın açılış işleri: yarım kalan yüklemeler, çöp temizliği, kurulum uyarısı, aylık bildirim, ?ay= bağlantısı */
export function useAnaSayfa() {
  const ay = useMonthlySummary();
  const ozet = useDonemOzeti(ay);
  const { summary: s, period, goToMonth } = ay;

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

  // Aylık özet bildirimi bu ayın güncel rakamlarıyla yeniden kurulur (kapalıysa hiçbir şey yapmaz)
  const buAy = period.mode === 'month' && period.offset === 0 ? s : null;
  const toplam = ozet.gider.yukleniyor ? null : ozet.kart.total;
  useEffect(() => {
    if (buAy && toplam !== null) updateMonthlySummary({ total: toplam, kdv: buAy.toplamKdv - kdvDisiToplam(buAy.fisler), count: buAy.fisSayisi });
  }, [buAy, toplam]);

  // Bildirimden gelindiyse (?ay=2026-09) o ayı aç
  const { ay: ayParam } = useLocalSearchParams<{ ay?: string }>();
  useEffect(() => {
    if (!ayParam) return;
    const o = monthOffset(ayParam);
    if (o !== null) goToMonth(o);
    router.setParams({ ay: undefined });
  }, [ayParam, goToMonth]);

  return { ay, ozet, needsCategorySetup };
}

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

/** Birden fazla fiş: arka arkaya çekim ya da galeriden çoklu seçim; okuma arka planda başlar */
export function cokluFisEkle() {
  if (Platform.OS === 'web') {
    void addFromGallery();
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
