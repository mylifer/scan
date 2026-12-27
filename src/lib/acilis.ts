/**
 * Açılış canlandırması "Noktadan yüzde": ekranda tek nokta belirir, içinden halka çıkar, çizgi iki yana uzar.
 * Buradaki işlevler yalnızca hesap yapar (saniye → konum/boy); çizim components/AcilisOrtusu.tsx içindedir.
 * Uzunluklar uygulama simgesinin 1024'lük ızgarasındadır, merkez 0,0 (assets/icon.svg).
 */
export const ACILIS = {
  /** Uygulama bu saniyede görünmeye başlar; dokunuşlar da bundan sonra geçer */
  gorunme: 1.12,
  bitis: 1.4,
  cizgi: 64,
  uzunluk: Math.hypot(424, 488),
  /** Çizginin yataya göre açısı */
  egim: Math.atan2(-488, 424),
  halka: { x: -180, y: -172, r: 104 },
  nokta: { x: 182, y: 172, r: 136 },
} as const;

/** Zemin renkleri. "duz", telefonun kendi açılış ekranının rengidir: app.json → expo-splash-screen ile aynı olmalı. */
export const ACILIS_RENK = {
  acik: { duz: '#6B48ED', ust: '#8C6BFF', alt: '#4A24DB' },
  koyu: { duz: '#1C172F', ust: '#2A2244', alt: '#0E0B19' },
  isaret: '#FFFFFF',
  nokta: '#FFB13D',
} as const;

function oran(t: number, a: number, b: number): number {
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
}

function yumusak(t: number, a: number, b: number): number {
  const x = oran(t, a, b);
  return x * x * x * (x * (6 * x - 15) + 10);
}

/** Sönümlü yay: 0'dan 1'e, hafifçe aşıp oturur */
function yay(t: number, hiz: number, sonum: number): number {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * hiz;
  const d = w * Math.sqrt(1 - sonum * sonum);
  return 1 - Math.exp(-sonum * w * t) * (Math.cos(d * t) + ((sonum * w) / d) * Math.sin(d * t));
}

/** t saniyesindeki kare. duragan: "Hareketi Azalt" açıkken simge yerinde durur, yalnızca belirir ve kaybolur. */
export function acilisKaresi(t: number, duragan: boolean) {
  const beliris = duragan ? 1 : yay(t, 2.6, 0.6);
  const ayrilma = duragan ? 1 : yay(t - 0.34, 1.8, 0.68);
  const uzama = duragan ? 1 : yumusak(t, 0.42, 0.84);
  const cikis = yumusak(t, 1.12, 1.4);
  const ac = Math.min(1, Math.max(0, ayrilma));
  return {
    /** Düz renkten geçişli zemine */
    gecis: oran(t, 0, 0.3),
    zemin: 1 - cikis,
    logo: (1 - oran(cikis, 0, 0.6)) * (duragan ? oran(t, 0, 0.2) : 1),
    buyume: duragan ? 1 : 1 + 0.06 * yumusak(t, 1.05, 1.4),
    ayrilma,
    halkaBoyu: 0.5 + 0.5 * ac,
    halkaVar: ayrilma > 0 ? 1 : 0,
    cizgiBoyu: uzama,
    cizgiKalinligi: uzama > 0.03 ? Math.min(1, 0.4 + uzama) : 0,
    noktaBoyu: (0.8 + 0.2 * ac) * Math.max(0, beliris),
  };
}

/** Canlandırmanın bütün kareleri (saniyede 60'tan sık): Animated.interpolate için */
export function acilisCizelgesi(duragan: boolean) {
  const adet = 100;
  const zaman = Array.from({ length: adet + 1 }, (_, i) => (ACILIS.bitis * i) / adet);
  return { zaman, kare: zaman.map((t) => acilisKaresi(t, duragan)) };
}
