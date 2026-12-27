import { ayAdiYil, type DevredenSonuc, netSonuc } from '../../lib/devredenKdv';
import type { KdvAy } from '../../lib/kdvAy';
import { buildXlsx, type Row } from '../../lib/xlsx';

/** Muhasebeciye giden tek sayfalık KDV özeti (KDV ekranındaki rakamlarla aynı hesap) */
export function buildKdvOzeti(ay: string, k: KdvAy, devreden: DevredenSonuc | null, eksikEFatura = false): Uint8Array {
  const devredenTutar = devreden?.durum === 'var' ? devreden.tutar : 0;
  const sonuc = netSonuc(k.sonuc, devredenTutar);
  const satir = (ad: string, tutar: number, adet: number | null = null, toplam = false): Row => [
    { v: ad, s: toplam ? 'totalLabel' : 'text' },
    { v: adet, s: toplam ? 'totalLabel' : 'text' },
    { v: tutar, s: toplam ? 'totalMoney' : 'money' },
  ];
  const notlar = [
    eksikEFatura ? "e-Faturaların bir kısmı QNB'den alınamadı; tutarlar eksik olabilir." : '',
    k.fis.eslesen ? `${k.fis.eslesen} fiş, e-Faturası da olduğu için bir kez sayıldı.` : '',
    k.fis.kdvDisi ? `KDV'ye dahil edilmeyen ${k.fis.kdvDisi.adet} fiş hesaba katılmadı.` : '',
    k.fis.suresiGecen ? `İndirim süresi dolan ${k.fis.suresiGecen.adet} fiş hesaba katılmadı.` : '',
    k.gelenEfatura.eksik ? `${k.gelenEfatura.eksik} gelen e-Faturanın KDV bilgisi yok.` : '',
    devreden?.durum === 'var' ? '' : 'Önceki dönemden devreden KDV bu özette yok.',
    'Fiş Tarayıcı uygulamasının hesabıdır; bilgi amaçlıdır.',
  ].filter(Boolean);
  const rows: (Row | undefined)[] = [
    [{ v: `KDV Özeti - ${ayAdiYil(ay)}`, s: 'title' }],
    undefined,
    [
      { v: 'Kalem', s: 'header' },
      { v: 'Belge', s: 'header' },
      { v: 'KDV', s: 'header' },
    ],
    satir('Kesilen faturalardaki KDV', k.kestigim.faturada, k.kestigim.adet),
    ...(k.kestigim.tevkifat ? [satir('Alıcının ödediği tevkifat', -k.kestigim.tevkifat)] : []),
    satir('Hesaplanan KDV', k.kestigim.beyan, null, true),
    satir('Gelen e-Faturalar', k.gelenEfatura.kdv, k.gelenEfatura.adet),
    satir('Fişler', k.fis.kdv, k.fis.adet),
    ...(k.iade.adet ? [satir('İade edilen alışlar', -k.iade.kdv, k.iade.adet)] : []),
    satir('İndirilecek KDV', k.dusulebilir, null, true),
    ...(devreden?.durum === 'var' ? [satir('Önceki dönemden devreden KDV', devreden.tutar)] : []),
    satir(sonuc >= 0 ? 'Ödenecek KDV' : 'Sonraki döneme devreden KDV', Math.abs(sonuc), null, true),
    undefined,
    ...notlar.map((n): Row => [{ v: n, s: 'muted' }]),
  ];
  return buildXlsx([{ name: 'KDV Özeti', rows, widths: [42, 10, 16] }]);
}
