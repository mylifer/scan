import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { ACILIS, ACILIS_RENK, acilisCizelgesi } from '../lib/acilis';
import { useTheme } from '../lib/theme';

/**
 * Süreç başına tek saat (saniye): canlandırma yalnızca uygulama baştan açılırken oynar, geri dönüşlerde oynamaz.
 * Bilerek React Native'in kendi Animated'ı kullanılır: Reanimated 4.7, uygulama soğuk açılırken ilk karede
 * henüz hazır olmayabiliyor ve yayın sürümünü çökertiyor (reanimated #11502).
 */
const saat = new Animated.Value(0);
let baslangic: number | null = null;
/** Telefonun duran açılış ekranından geçiş payı (sn) */
const PAY = 0.1;

const gecen = () => (baslangic === null ? 0 : (Date.now() - baslangic) / 1000 - PAY);

/**
 * Açılış canlandırması (simge "Yüzde", kullanıcı seçimi "Noktadan yüzde").
 * İki yerde durur: uygulamanın en üstünde ve kilit penceresinin içinde (o ayrı bir penceredir).
 * İkisi de aynı saate baktığı için biri ötekinin üstüne gelince canlandırma kaldığı yerden sürer.
 */
export function AcilisOrtusu() {
  const [bitti, setBitti] = useState(() => Platform.OS === 'web' || gecen() >= ACILIS.bitis);
  return bitti ? null : <Ortu onBitti={() => setBitti(true)} />;
}

function Ortu({ onBitti }: { onBitti: () => void }) {
  const { dark } = useTheme();
  const { width, height } = useWindowDimensions();
  const duragan = useReducedMotion();
  const [aciliyor, setAciliyor] = useState(false);
  const renk = dark ? ACILIS_RENK.koyu : ACILIS_RENK.acik;
  const k = 0.29 * Math.min(1.25, Math.min(width, height) / 393);

  useEffect(() => {
    if (baslangic === null) {
      baslangic = Date.now();
      Animated.timing(saat, {
        toValue: ACILIS.bitis,
        delay: PAY * 1000,
        duration: ACILIS.bitis * 1000,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }
    const kalan = (sn: number) => Math.max(0, (sn - gecen()) * 1000);
    const a = setTimeout(() => setAciliyor(true), kalan(ACILIS.gorunme));
    const b = setTimeout(onBitti, kalan(ACILIS.bitis + 0.1));
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // Yalnızca bir kez kurulur
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kareler önceden hesaplanır; canlandırmayı telefon kendi yürütür, uygulama yüklenirken takılmaz
  const [f] = useState(() => {
    const { zaman, kare } = acilisCizelgesi(duragan);
    const ara = (deger: (k: (typeof kare)[number]) => number) => saat.interpolate({ inputRange: zaman, outputRange: kare.map(deger), extrapolate: 'clamp' });
    const git = (x: number, y: number) => [{ translateX: ara((q) => x * q.ayrilma) }, { translateY: ara((q) => y * q.ayrilma) }];
    return {
      zemin: ara((q) => q.zemin),
      gecis: ara((q) => q.gecis),
      logo: ara((q) => q.logo),
      buyume: ara((q) => q.buyume),
      halkaVar: ara((q) => q.halkaVar),
      halka: [...git(ACILIS.halka.x * k, ACILIS.halka.y * k), { scale: ara((q) => q.halkaBoyu) }],
      nokta: [...git(ACILIS.nokta.x * k, ACILIS.nokta.y * k), { scale: ara((q) => q.noktaBoyu) }],
      // Çizgi = gövde + iki yuvarlak uç: yalnızca kaydırma ve ölçekle, uçlar ezilmeden uzar
      govde: [{ scaleX: ara((q) => q.cizgiBoyu) }, { scaleY: ara((q) => q.cizgiKalinligi) }],
      uc: (yon: 1 | -1) => [{ translateX: ara((q) => (yon * ACILIS.uzunluk * k * q.cizgiBoyu) / 2) }, { scale: ara((q) => q.cizgiKalinligi) }],
    };
  });

  const halkaCap = (2 * ACILIS.halka.r + ACILIS.cizgi) * k;
  const noktaCap = 2 * ACILIS.nokta.r * k;
  const kalinlik = ACILIS.cizgi * k;
  const uc = { width: kalinlik, height: kalinlik, borderRadius: kalinlik / 2 };
  return (
    <View
      style={styles.dolu}
      pointerEvents={aciliyor ? 'none' : 'auto'}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {!aciliyor && <StatusBar style="light" />}
      <Animated.View style={[styles.dolu, { backgroundColor: renk.duz, opacity: f.zemin }]}>
        <Animated.View style={[styles.dolu, { backgroundImage: `linear-gradient(180deg, ${renk.ust}, ${renk.alt})`, opacity: f.gecis }]} />
      </Animated.View>
      <Animated.View style={[styles.dolu, { opacity: f.logo, transform: [{ scale: f.buyume }] }]}>
        <View style={styles.orta}>
          <Animated.View style={[styles.halka, { width: halkaCap, height: halkaCap, borderRadius: halkaCap / 2, borderWidth: kalinlik, opacity: f.halkaVar, transform: f.halka }]} />
        </View>
        <View style={[styles.orta, { transform: [{ rotate: `${ACILIS.egim}rad` }] }]}>
          <Animated.View style={[styles.cizgi, { width: ACILIS.uzunluk * k, height: kalinlik, transform: f.govde }]} />
          <Animated.View style={[styles.cizgi, uc, { transform: f.uc(1) }]} />
          <Animated.View style={[styles.cizgi, uc, { transform: f.uc(-1) }]} />
        </View>
        <View style={styles.orta}>
          <Animated.View style={[styles.nokta, { width: noktaCap, height: noktaCap, borderRadius: noktaCap / 2, transform: f.nokta }]} />
        </View>
      </Animated.View>
    </View>
  );
}

const dolu = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;
const styles = StyleSheet.create({
  dolu,
  orta: { ...dolu, alignItems: 'center', justifyContent: 'center' },
  halka: { borderColor: ACILIS_RENK.isaret },
  cizgi: { position: 'absolute', backgroundColor: ACILIS_RENK.isaret },
  nokta: { backgroundColor: ACILIS_RENK.nokta },
});
