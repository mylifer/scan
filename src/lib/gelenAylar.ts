import { ayEkle } from './kdvAy';
import { oncekiGelenleriGetir } from './kdvYukle';

/**
 * Birden fazla ayın e-Faturaları (Giderler, bütçe, tahmini kâr). QNB yavaş olduğu için önce cihazda kayıtlı aylar
 * gösterilir; kapanmış ayların (iki aydan eski) kayıtlı sonucu yeniden sorulmaz.
 */
export interface AyFaturalari<F> {
  faturalar: F[];
  /** Ne QNB'den ne kayıttan alınabilen ya da listesi eksik olabilen aylar (yükleme sürerken henüz gelmeyenler dahil değildir) */
  eksikAylar: string[];
  yukleniyor: boolean;
}

export const bosAylar = <F>(yukleniyor = false): AyFaturalari<F> => ({ faturalar: [], eksikAylar: [], yukleniyor });

/** Bu kadar ay öncesine kadar kayıtlı sonuç olsa da yeniden sorulur */
const TAZE_AY = 2;

export async function aylariGetir<F>(
  aylar: readonly string[],
  simdikiAy: string,
  kaynak: { getir: (ay: string) => Promise<{ faturalar: F[]; uyari?: string }>; kayitli: (ay: string) => Promise<F[] | null> | F[] | null; qnbMs?: number },
  onDurum: (d: AyFaturalari<F>) => void,
): Promise<AyFaturalari<F>> {
  const eldeki = new Map<string, F[]>();
  await Promise.all(
    aylar.map(async (ay) => {
      const k = await kaynak.kayitli(ay);
      if (k) eldeki.set(ay, k);
    }),
  );
  const sorulacak = aylar.filter((ay) => !eldeki.has(ay) || ay > ayEkle(simdikiAy, -TAZE_AY));
  const topla = () => aylar.flatMap((ay) => eldeki.get(ay) ?? []);
  const eksik: string[] = [];
  if (sorulacak.length) onDurum({ faturalar: topla(), eksikAylar: [], yukleniyor: true });
  // İlk ay tek başına sorulur: QNB girişi hatalıysa aynı anda üç hatalı giriş yapılmasın
  const parcalar = [sorulacak.slice(0, 1)];
  for (let i = 1; i < sorulacak.length; i += 3) parcalar.push(sorulacak.slice(i, i + 3));
  for (const parca of parcalar) {
    if (!parca.length) continue;
    await Promise.all(
      parca.map(async (ay) => {
        const r = await oncekiGelenleriGetir<F>([ay], { getir: kaynak.getir, kayitli: kaynak.kayitli, qnbMs: kaynak.qnbMs });
        if (r.eksikAylar.length) eksik.push(ay);
        if (r.faturalar.length || !r.eksikAylar.length) eldeki.set(ay, r.faturalar);
      }),
    );
    onDurum({ faturalar: topla(), eksikAylar: [...eksik], yukleniyor: true });
  }
  const son = { faturalar: topla(), eksikAylar: eksik, yukleniyor: false };
  onDurum(son);
  return son;
}
