import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, makeMutable, ReduceMotion, useAnimatedStyle, useReducedMotion, withDelay, withTiming } from 'react-native-reanimated';

import { ACILIS, ACILIS_RENK, acilisKaresi } from '../lib/acilis';
import { useTheme } from '../lib/theme';

/** Süreç başına tek saat: canlandırma yalnızca uygulama baştan açılırken oynar, geri dönüşlerde oynamaz. */
const saat = makeMutable(0);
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
      // Saniye sayan doğrusal saat; "Hareketi Azalt" açıkken de ilerler (o durumda simge kıpırdamaz)
      saat.value = withDelay(
        PAY * 1000,
        withTiming(ACILIS.bitis, { duration: ACILIS.bitis * 1000, easing: Easing.linear, reduceMotion: ReduceMotion.Never }),
        ReduceMotion.Never,
      );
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

  const zemin = useAnimatedStyle(() => ({ opacity: acilisKaresi(saat.value, duragan).zemin }));
  const gecis = useAnimatedStyle(() => ({ opacity: acilisKaresi(saat.value, duragan).gecis }));
  const logo = useAnimatedStyle(() => {
    const f = acilisKaresi(saat.value, duragan);
    return { opacity: f.logo, transform: [{ scale: f.buyume }] };
  });
  const halka = useAnimatedStyle(() => {
    const f = acilisKaresi(saat.value, duragan);
    return {
      opacity: f.halkaVar,
      transform: [{ translateX: ACILIS.halka.x * k * f.ayrilma }, { translateY: ACILIS.halka.y * k * f.ayrilma }, { scale: f.halkaBoyu }],
    };
  });
  const cizgi = useAnimatedStyle(() => {
    const f = acilisKaresi(saat.value, duragan);
    const kalinlik = ACILIS.cizgi * k * f.cizgiKalinligi;
    return { width: ACILIS.uzunluk * k * f.cizgiBoyu + kalinlik, height: kalinlik, borderRadius: kalinlik / 2 };
  });
  const nokta = useAnimatedStyle(() => {
    const f = acilisKaresi(saat.value, duragan);
    return {
      transform: [{ translateX: ACILIS.nokta.x * k * f.ayrilma }, { translateY: ACILIS.nokta.y * k * f.ayrilma }, { scale: f.noktaBoyu }],
    };
  });

  const halkaCap = (2 * ACILIS.halka.r + ACILIS.cizgi) * k;
  const noktaCap = 2 * ACILIS.nokta.r * k;
  return (
    <View
      style={styles.dolu}
      pointerEvents={aciliyor ? 'none' : 'auto'}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {!aciliyor && <StatusBar style="light" />}
      <Animated.View style={[styles.dolu, { backgroundColor: renk.duz }, zemin]}>
        <Animated.View style={[styles.dolu, { backgroundImage: `linear-gradient(180deg, ${renk.ust}, ${renk.alt})` }, gecis]} />
      </Animated.View>
      <Animated.View style={[styles.dolu, logo]}>
        <View style={styles.orta}>
          <Animated.View style={[styles.halka, { width: halkaCap, height: halkaCap, borderRadius: halkaCap / 2, borderWidth: ACILIS.cizgi * k }, halka]} />
        </View>
        <View style={[styles.orta, { transform: [{ rotate: `${ACILIS.egim}rad` }] }]}>
          <Animated.View style={[styles.cizgi, cizgi]} />
        </View>
        <View style={styles.orta}>
          <Animated.View style={[styles.nokta, { width: noktaCap, height: noktaCap, borderRadius: noktaCap / 2 }, nokta]} />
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
  cizgi: { backgroundColor: ACILIS_RENK.isaret },
  nokta: { backgroundColor: ACILIS_RENK.nokta },
});
