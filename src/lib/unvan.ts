import type { GibQrData } from './gibQr';
import { normalizeForSearch } from './search';

/** Birçok firmada geçen, iki adın aynı firma olduğunu göstermeyen kelimeler */
const GENEL = new Set(
  ('san sanayi sanayii tic ticaret ltd sti limited sirketi anonim ortakligi ve ile ic dis ith ithalat ihr ihracat paz pazarlama hiz hizmetleri ' +
    'gida tur turizm ins insaat tekstil teks giyim otomotiv oto restoran restaurant rest cafe kafe isletme isletmeleri isletmecilik ' +
    'magaza magazacilik market marketler perakende urunleri urun subesi sube merkez avm org organizasyon yatirim yatirimlari turkiye turkey').split(' '),
);

const kelimeler = (s: string) =>
  normalizeForSearch(s)
    .split(/[^a-z0-9]+/)
    .filter((k) => k.length > 2 && !GENEL.has(k));

/**
 * Fişteki firma adı ile resmi unvan aynı firmayı gösteriyor olabilir mi? Ayırt edici bir kelime ortaksa evet
 * (biri diğerinin kısaltması olabilir: "MİGROS" / "MİGROS TİCARET A.Ş."). Ayırt edici kelime yoksa karar verilmez, evet sayılır.
 */
export function adBenziyor(firma: string, unvan: string): boolean {
  const a = kelimeler(firma);
  const b = kelimeler(unvan);
  if (!a.length || !b.length) return true;
  if (a.some((x) => b.some((y) => x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)))))) return true;
  // Bitişik/ayrı yazım: "CARREFOUR SA" / "CARREFOURSA"
  const [x, y] = [a.join(''), b.join('')];
  return Math.min(x.length, y.length) >= 5 && (x.includes(y) || y.includes(x));
}

export interface UnvanNotu {
  metin: string;
  /** Fişteki ad resmi unvana benzemiyor */
  uyari: boolean;
  /** "Firma adı olarak kullan" düğmesinin yazacağı ad (ad zaten aynıysa yok) */
  unvan?: string;
}

/** Formda VKN alanının altındaki açıklama. `unvan` null: numara e-Fatura kayıtlarında yok; undefined: sorulamadı (not yok) */
export function unvanNotu(firma: string, unvan: string | null | undefined): UnvanNotu | null {
  if (unvan === undefined) return null;
  if (unvan === null) return { metin: 'Bu numara e-Fatura kayıtlarında yok, resmi unvanı gösterilemiyor. Küçük işletmelerde bu normaldir.', uyari: false };
  const ayni = normalizeForSearch(firma) === normalizeForSearch(unvan);
  if (!firma.trim() || adBenziyor(firma, unvan)) return { metin: `Resmi unvan: ${unvan}`, uyari: false, ...(ayni ? {} : { unvan }) };
  return {
    metin: `Bu numara “${unvan}” adına kayıtlı, firma adı ise farklı. Dükkân adı olabilir; değilse numarayı fişle karşılaştırın.`,
    uyari: true,
    unvan,
  };
}

/** Alıcının kimliği yazılmadan kesilen faturalardaki numara (nihai tüketici) */
const KIMLIKSIZ_ALICI = '11111111111';

/** Karekoddaki alıcı kullanıcı değilse uyarı. `aliciBenim` undefined: bilinmiyor */
export function aliciUyarisi(aliciVkn: string | undefined, aliciBenim: boolean | undefined): string {
  if (aliciVkn === KIMLIKSIZ_ALICI) {
    return 'Dikkat: faturada alıcının vergi numarası yazmıyor (11111111111). Fatura firmanıza kesilmemiş görünüyor; KDV’sini kullanıp kullanamayacağınızı muhasebecinize sorun.';
  }
  if (aliciVkn && aliciBenim === false) {
    return 'Dikkat: faturadaki alıcı numarası sizin vergi numaranız değil. Fatura başkasına kesilmiş olabilir; kaydetmeden önce kontrol edin.';
  }
  return '';
}

/** Karekodla doldurulan formun üstündeki açıklama */
export function karekodAciklamasi(
  qr: Pick<GibQrData, 'paraBirimi' | 'aliciVkn'>,
  b: { kayitliFirma: boolean; unvan?: string | null; aliciBenim?: boolean },
): string {
  return [
    aliciUyarisi(qr.aliciVkn, b.aliciBenim),
    'Karekoddan dolduruldu.',
    b.kayitliFirma
      ? 'Firma adı ve kategori, bu VKN ile kaydettiğiniz önceki fişten alındı.'
      : b.unvan
        ? 'Firma adı, VKN’nin resmi e-Fatura kaydından alındı; kategoriyi seçin.'
        : 'Karekodda firma adı yok: faturadaki satıcı adını yazın.',
    qr.paraBirimi !== 'TRY' ? `Fatura ${qr.paraBirimi} cinsinden: tutarları TL’ye çevirip girin.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
