import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import { kdvTutarsizligi, tutarsizlikMetni } from '../lib/fisTutarlilik';
import { eslestir } from '../lib/eslestirme';
import { FAALIYET_DISI, KDV_DISI } from '../lib/fisIsareti';
import { parseAmount, round2, tutarHatasi } from '../lib/format';
import { giderleriBirlestir } from '../lib/giderler';
import { ayEkle, gonderimAyi, kdvAyAyrintisi, kdvSuresiGecti } from '../lib/kdvAy';
import { kdvDonemiGetir, kdvFisleriGetir } from '../lib/kdvDonemi';
import { gercekOran } from '../lib/kdvOrani';
import { indirilecekFisKdv, kalemlerdenKisisel, kisiselOku, kisiselTutarlar } from '../lib/kisisel';
import { faaliyetDisiSecim, kalemSec, kisiselAlanlari, kisiselOzeti, kisiselYaz, seciliKalemler } from '../lib/kisiselForm';
import { emptyForm, fromFormValues, muhasebeyiEtkiler, toFormValues, tutarUyarisi, validateForm } from '../lib/receiptForm';
import { aylikKar } from '../lib/tahminiKar';
import { buildManifest, parseManifest } from '../lib/backupFormat';
import { parseReceiptJson } from '../services/vision/parseReceiptJson';
import { summarizeReceipts } from '../lib/summary';
import type { FisKalemi, ReceiptData, ReceiptRecord } from '../types/receipt';

let n = 0;
const fis = (p: Partial<ReceiptRecord>): ReceiptRecord => {
  const r = {
    id: `f${++n}`, created_at: '2026-11-05T10:00:00Z', firma_adi: 'Migros', tarih: '2026-11-05', toplam_tutar: 120, kdv_yuzde1: 0, kdv_yuzde10: 0, kdv_yuzde20: 20,
    kategori: 'market', image_path: null, fis_no: null, vkn: null, notlar: null, etiketler: [], muhasebe_gonderildi_at: null, ...p,
  } as ReceiptRecord;
  return { ...r, toplam_kdv: round2(r.kdv_yuzde1 + r.kdv_yuzde10 + r.kdv_yuzde20) };
};
const fatura = (p: Partial<EFatura>): EFatura =>
  ({ ettn: `E${++n}`, belgeNo: `B${n}`, tarih: '2026-11-05', unvan: 'F', vkn: '1234567890', tutar: 120, matrah: 100, kdv: 20, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', ...p }) as EFatura;

describe('tutar okuma ve yuvarlama', () => {
  it('eksi tutar artıyla aynı kuruşa yuvarlanır, -0 çıkmaz', () => {
    for (const x of [1.005, 2.675, 0.004, 1234.565, 0.1 + 0.2]) assert.equal(round2(-x) + round2(x), 0);
    assert.ok(Object.is(round2(-0.001), 0));
  });
  it('anlaşılmayan yazım sessizce kabul edilmez', () => {
    for (const s of ['', '0', '12', '12,5', '1.234,56', '1,234.56', '15.000', '₺ 45,00', '12,']) assert.equal(tutarHatasi(s), null, s);
    for (const s of ['1,250', '12a', '1.23.4', '1,2,3', '12.3456', '.']) assert.equal(tutarHatasi(s), 'anlasilmadi', s);
    assert.equal(tutarHatasi('-120'), 'eksi');
    // Kabul edilen her yazım tek anlamlı okunur
    assert.deepEqual(['12,5', '1.234,56', '1,234.56', '15.000', '0.500'].map(parseAmount), [12.5, 1234.56, 1234.56, 15000, 0.5]);
  });
});

describe('KDV ile toplam uyuşuyor mu', () => {
  it('sağlam fiş uyarı vermez; bozuk fişin yönü ve doğru dilimi bulunur', () => {
    assert.equal(kdvTutarsizligi('2026-01-01', 120, { 1: 0, 10: 0, 20: 20 }), null);
    assert.equal(kdvTutarsizligi('2023-05-01', 118, { 1: 0, 10: 0, 20: 18 }), null, 'eski oran %18');
    assert.equal(kdvTutarsizligi('2026-01-01', -120, { 1: 0, 10: 0, 20: -20 }), null, 'iade');
    assert.equal(kdvTutarsizligi('2026-01-01', 120, { 1: 0, 10: 0, 20: 25 })?.yon, 'fazla');
    const t = kdvTutarsizligi('2026-01-01', 1010, { 1: 0, 10: 10, 20: 0 })!;
    assert.deepEqual(t.oneri, { 1: 10, 10: 0, 20: 0 });
    assert.match(tutarsizlikMetni(t, 1010), /%1 için/);
  });
  it('kuruş yuvarlaması yanlış alarm vermez (rastgele fişler)', () => {
    const r = rastgele(7);
    for (let i = 0; i < 5000; i++) {
      let toplam = 0;
      const kdv = { 1: 0, 10: 0, 20: 0 };
      for (const d of [1, 10, 20] as const) {
        const brut = r() < 0.6 ? round2(r() * 3000) : 0;
        toplam = round2(toplam + brut);
        kdv[d] = round2((brut * d) / (100 + d));
      }
      if (toplam) assert.equal(kdvTutarsizligi('2026-01-01', toplam, kdv), null, `${toplam} ${JSON.stringify(kdv)}`);
    }
  });
});

describe('kişisel kısım', () => {
  it('yalnızca o kısmın KDV’si çıkar; dilimin tamamı kişiselse kuruşu kuruşuna sıfır kalır', () => {
    const r = fis({ toplam_tutar: 230, kdv_yuzde10: 10, kdv_yuzde20: 20, kisisel: { t0: 0, t1: 0, t10: 55, t20: 0 } });
    assert.deepEqual(kisiselTutarlar(r), { tutar: 55, kdv: 5 });
    assert.equal(indirilecekFisKdv(r), 25);
    assert.equal(indirilecekFisKdv({ ...r, etiketler: [KDV_DISI] }), 0);
    // 33,33'ün %20 KDV'si 5,555: kasa 5,55 ya da 5,56 yazabilir, ikisinde de artık kalmaz
    for (const kdv of [5.55, 5.56]) assert.equal(indirilecekFisKdv(fis({ toplam_tutar: 33.33, kdv_yuzde20: kdv, kisisel: { t0: 0, t1: 0, t10: 0, t20: 33.33 } })), 0);
  });
  it('bozuk kayıt hesaba girmez', () => {
    for (const v of [null, [], 'x', {}, { t20: -5 }, { t20: '5' }, { t20: NaN }]) assert.equal(kisiselOku(v), null);
  });
  const kalemler: FisKalemi[] = [
    { ad: 'Kalem', miktar: 1, tutar: 120, kdvOrani: 20 },
    { ad: 'Çikolata', miktar: 1, tutar: 11, kdvOrani: 10, faaliyetDisi: true },
    { ad: '?', miktar: 1, tutar: 9 },
  ] as FisKalemi[];
  const form = { ...emptyForm(), firmaAdi: 'X', tarih: '05.11.2026', toplamTutar: '140,00', kdvYuzde10: '1,00', kdvYuzde20: '20,00', kisisel: { t0: '', t1: '', t10: '', t20: '' } };
  it('formda ürün seçimi tutara yazılır; elle düzeltince seçim düşer', () => {
    assert.deepEqual(faaliyetDisiSecim(kalemler), [1]);
    const v = { ...form, kisisel: kalemSec(form, kalemler, [1]) };
    assert.deepEqual(v.kisisel, { t0: '', t1: '', t10: '11,00', t20: '', kalemler: [1] });
    assert.deepEqual(seciliKalemler(v, kalemler), [1]);
    assert.deepEqual(seciliKalemler(v, [kalemler[0]!]), [], 'ürünler değiştiyse eski seçim gösterilmez');
    assert.equal(kisiselYaz(v, 10, '5,00').kalemler, undefined);
    assert.deepEqual(kisiselAlanlari(v), [20, 10, 0]);
    assert.equal(kalemlerdenKisisel(kalemler, [0, 2], '2026-11-05').oransiz, 1);
    assert.deepEqual(validateForm(v), []);
    assert.deepEqual(fromFormValues(v).kisisel, { t0: 0, t1: 0, t10: 11, t20: 0, kalemler: [1] });
  });
  it('özet, tarih nasıl yazılırsa yazılsın o günün KDV oranını kullanır', () => {
    for (const t of ['01.12.2026', '27.12.2026']) assert.match(kisiselOzeti({ ...form, tarih: t, kisisel: { t0: '', t1: '', t10: '11,00', t20: '12,00' } }), /₺3,00 KDV/);
    for (const t of ['01.12.2026', '2026-12-01', '']) assert.equal(gercekOran(10, t), 10);
    for (const t of ['28.06.2023', '2023-06-28', '09.07.2023']) assert.equal(gercekOran(20, t), 18);
  });
  it('fişte olmayan ya da fişi aşan kişisel tutar kaydedilmez', () => {
    const k = (p: object) => validateForm({ ...form, kisisel: { t0: '', t1: '', t10: '', t20: '', ...p } });
    assert.match(k({ t1: '5' })[0]!, /%1 KDV yok/);
    assert.match(k({ t20: '139' })[0]!, /yaklaşık/);
    assert.match(k({ t20: '200' })[0]!, /toplamından büyük/);
    assert.match(k({ t20: '1,250' })[0]!, /anlaşılamadı/);
  });
  it('kapatılınca kayıttan silinir, hiç dokunulmadıysa sütun gönderilmez', () => {
    const d = fromFormValues({ ...form, kisisel: { t0: '', t1: '', t10: '11,00', t20: '' } });
    const v = toFormValues(d);
    assert.deepEqual(fromFormValues(v), fromFormValues(toFormValues(fromFormValues(v))));
    assert.equal(fromFormValues({ ...v, kisisel: undefined }).kisisel, null);
    assert.equal('kisisel' in fromFormValues({ ...form, kisisel: undefined }), false);
  });
});

describe('iade fişi', () => {
  const v = { ...emptyForm(), firmaAdi: 'X', tarih: '05.11.2026', toplamTutar: '120,00', kdvYuzde20: '20,00', iade: true };
  it('formda artı yazılır, eksi kaydedilir, geri açılınca aynıdır', () => {
    const d = fromFormValues(v);
    assert.deepEqual([d.toplamTutar, d.kdvYuzde20], [-120, -20]);
    assert.ok(Object.is(d.kdvYuzde1, 0));
    const geri = toFormValues(d);
    assert.deepEqual([geri.iade, geri.toplamTutar, geri.kdvYuzde20], [true, '120,00', '20,00']);
    assert.deepEqual(validateForm(v), []);
    assert.equal(tutarUyarisi(v), null);
    assert.match(validateForm({ ...v, iade: false, toplamTutar: '-120' })[0]!, /İade fişi/);
  });
  it('gideri ve düşülecek KDV’yi azaltır; iade faturası da kesildiyse bir kez sayılır', () => {
    const alis = fis({ toplam_tutar: 240, kdv_yuzde20: 40 });
    const iade = fis({ toplam_tutar: -120, kdv_yuzde20: -20 });
    const k = (giden: EFatura[]) => kdvAyAyrintisi([], giden, [alis, iade], new Set(), '2026-11', '2026-12').ozet.dusulebilir;
    assert.equal(k([]), 20);
    assert.equal(k([fatura({ tip: 'IADE' })]), 20);
    assert.equal(summarizeReceipts([alis, iade]).toplamGider, 120);
    assert.equal(giderleriBirlestir([alis, iade], [], undefined, undefined, [fatura({ tip: 'IADE' })]).toplam, 120);
    assert.equal(giderleriBirlestir([alis], [], undefined, undefined, [fatura({ tip: 'IADE' })]).toplam, 120);
  });
});

it('gönderilmiş fişte yalnızca muhasebeyi etkileyen düzeltme sorulur', () => {
  const d = fromFormValues({ ...emptyForm(), firmaAdi: 'X', tarih: '05.11.2026', toplamTutar: '120,00', kdvYuzde20: '20,00' }) as ReceiptData;
  assert.equal(muhasebeyiEtkiler(d, { ...d, notlar: 'not', firmaAdi: 'Y', etiketler: ['proje'] }), false);
  for (const p of [{ toplamTutar: 121 }, { kdvYuzde20: 19 }, { tarih: '2026-11-06' }, { fisNo: '9' }, { etiketler: [KDV_DISI] }, { kisisel: { t0: 0, t1: 0, t10: 0, t20: 12 } }])
    assert.equal(muhasebeyiEtkiler(d, { ...d, ...p } as ReceiptData), true, JSON.stringify(p));
});

/** Tekrarlanabilir rastgele sayı üreteci */
function rastgele(tohum: number) {
  let s = tohum;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** PostgREST `or` filtresini bellekteki fişlere uygular (kdvFisFiltresi'nin gerçekten yeterli fiş getirdiğini de sınar) */
function filtreUygula(or: string, fisler: ReceiptRecord[]): ReceiptRecord[] {
  const kollar = [...or.matchAll(/and\(([^()]*)\)/g)].map((m) => m[1]!.split(','));
  return fisler.filter((r) =>
    kollar.some((k) =>
      k.every((kosul) => {
        const [, alan, islem, deger] = kosul.match(/^(\w+)\.(gte|lt|is)\.(.+)$/)!;
        const v = r[alan as 'tarih' | 'muhasebe_gonderildi_at'];
        if (islem === 'is') return v === null;
        if (!v) return false;
        const [a, b] = alan === 'tarih' ? [Date.parse(v), Date.parse(deger!)] : [Date.parse(v), Date.parse(deger!)];
        return islem === 'gte' ? a >= b : a < b;
      }),
    ),
  );
}

describe('bağımsız hesapla karşılaştırma', () => {
  /**
   * Rastgele bir işletme: her alışverişin fişi, faturası ya da ikisi birden olabilir. Beklenen sonuç uygulamanın
   * kodunu kullanmadan, alışveriş alışveriş (hangi belgeden, hangi ayda, ne kadar) kuruş olarak toplanır.
   */
  const SIMDI = '2026-12';
  const aylar = Array.from({ length: 36 }, (_, i) => ayEkle(SIMDI, i - 35));
  function dunya(tohum: number) {
    const r = rastgele(tohum);
    const sec = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
    const fisler: ReceiptRecord[] = [];
    const faturalar = { gelen: [] as EFatura[], giden: [] as EFatura[] };
    const kdv = new Map<string, number>();
    const gider = new Map<string, number>();
    const kar = new Map<string, number>();
    const ekle = (m: Map<string, number>, ay: string, kurus: number) => m.set(ay, (m.get(ay) ?? 0) + kurus);
    const krs = (x: number) => Math.round(x * 100);
    for (let i = 0; i < 160; i++) {
      const ay = sec(aylar);
      const tarih = `${ay}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`;
      const iade = r() < 0.15;
      const isaret = iade ? -1 : 1;
      // Tutarlar birbirinden en az 1 TL ayrık: hangi fişin hangi faturayla eşleştiği tartışmasızdır
      const matrah20 = 100 + i * 10;
      const eski = tarih < '2023-07-10';
      const k20 = round2((matrah20 * (eski ? 18 : 20)) / 100);
      const k10 = r() < 0.4 ? 10 : 0;
      const brut10 = k10 ? (eski ? 135 : 110) : 0;
      const tutar = round2(matrah20 + k20 + brut10);
      const toplamKdv = round2(k20 + k10);
      const belge = sec(['fis', 'fatura', 'ikisi'] as const);
      const isaretler = [...(r() < 0.12 ? [KDV_DISI] : []), ...(r() < 0.1 ? [FAALIYET_DISI] : [])];
      const kisisel = !iade && k10 && r() < 0.4;
      const gecikme = sec([null, 0, 1, 1, 2, 5, 13, 25]);
      const gAy = gecikme === null ? null : ayEkle(ay, gecikme);
      const gonderim = gAy && gAy <= SIMDI ? `${gAy}-28T09:00:00Z` : null;
      if (belge !== 'fatura')
        fisler.push(
          fis({
            tarih, toplam_tutar: isaret * tutar, kdv_yuzde10: iade && k10 ? -k10 : k10, kdv_yuzde20: isaret * k20, etiketler: isaretler, muhasebe_gonderildi_at: gonderim,
            vkn: r() < 0.5 ? '1234567890' : null, ...(kisisel ? { kisisel: { t0: 0, t1: 0, t10: brut10, t20: 0 } } : {}),
          }),
        );
      if (belge !== 'fis') faturalar[iade ? 'giden' : 'gelen'].push(fatura({ tarih, tutar, kdv: toplamKdv, matrah: round2(tutar - toplamKdv), tip: iade ? 'IADE' : 'SATIS' }));

      // ---- beklenen ----
      const fisVar = belge !== 'fatura';
      const ozelKdv = fisVar && kisisel ? k10 : 0;
      const ozelTutar = fisVar && kisisel ? brut10 : 0;
      const inen = fisVar && isaretler.includes(KDV_DISI) ? 0 : toplamKdv - ozelKdv;
      let kdvAyi: string;
      if (belge !== 'fis') kdvAyi = ay;
      else {
        const g = gonderim ? gonderim.slice(0, 7) : SIMDI;
        const onceki = ayEkle(g, -1);
        kdvAyi = onceki < ay ? ay : onceki;
      }
      const suresiGecti = belge === 'fis' && !iade && Number(kdvAyi.slice(0, 4)) > Number(ay.slice(0, 4)) + 1;
      if (!suresiGecti) ekle(kdv, kdvAyi, isaret * krs(inen));
      ekle(gider, ay, isaret * krs(tutar));
      ekle(kar, ay, isaret * krs(tutar - toplamKdv - (ozelTutar - ozelKdv)));
    }
    return { fisler, faturalar, kdv, gider, kar };
  }

  const ayin = (l: EFatura[], ay: string) => l.filter((f) => f.tarih.startsWith(ay));

  it('KDV, giderler ve tahmini kâr 60 işletmede, her ay kuruşu kuruşuna aynı', async () => {
    for (let t = 1; t <= 60; t++) {
      const d = dunya(t);
      const tersFis = [...d.fisler].reverse();
      for (const ay of aylar) {
        const donem = await kdvDonemiGetir(ay, {
          fisler: (a) =>
            kdvFisleriGetir(a, { filtre: async (or) => filtreUygula(or, tersFis), gunler: async (g) => d.fisler.filter((f) => g.includes(f.tarih)) }, SIMDI),
          donem: async (yon, a) => ({ faturalar: ayin(d.faturalar[yon], a) }),
        });
        const { ozet, listeler } = kdvAyAyrintisi(donem.gelen, donem.giden, donem.fisler, new Set(), ay, SIMDI, donem.onceki.gelen, donem.onceki.giden);
        assert.equal(Math.round(ozet.dusulebilir * 100), d.kdv.get(ay) ?? 0, `KDV işletme ${t}, ${ay}`);
        // Tutara dokununca açılan listenin toplamı ekrandaki tutarla aynı
        const listeToplami = Object.values(listeler.fisler).flat().reduce((x, f) => x + indirilecekFisKdv(f), 0);
        assert.equal(round2(listeToplami), ozet.fis.kdv);
        const g = giderleriBirlestir(d.fisler.filter((f) => f.tarih.startsWith(ay)), donem.gelen, undefined, undefined, donem.giden);
        assert.equal(Math.round(g.toplam * 100), d.gider.get(ay) ?? 0, `gider işletme ${t}, ${ay}`);
      }
      const k = aylikKar(aylar, { giden: d.faturalar.giden, gelen: d.faturalar.gelen, fisler: d.fisler });
      for (const a of k.aylar) assert.equal(Math.round(a.gider * 100), d.kar.get(a.ay) ?? 0, `kâr işletme ${t}, ${a.ay}`);
    }
  });

  it('aynı gün aynı tutarlı alışverişlerde de her belge en çok bir kez eşleşir ve sıra sonucu değiştirmez', () => {
    const r = rastgele(99);
    for (let t = 0; t < 400; t++) {
      const fisler = Array.from({ length: 5 }, () => fis({ vkn: r() < 0.3 ? null : r() < 0.5 ? '1' : '2', kdv_yuzde20: 20 }));
      const gelen = Array.from({ length: 4 }, () => fatura({ vkn: r() < 0.5 ? '1' : '2' }));
      const oz = (m: ReturnType<typeof eslestir>) => [...m].map(([id, e]) => `${id}:${e.fatura.ettn}`).sort();
      const a = eslestir(fisler, gelen);
      assert.equal(new Set([...a.values()].map((e) => e.fatura.ettn)).size, a.size);
      assert.deepEqual(oz(a), oz(eslestir([...fisler].reverse(), [...gelen].reverse())));
      // Hiçbir şey kaybolmaz: toplam = fişler + eşleşmeyen faturalar
      assert.equal(giderleriBirlestir(fisler, gelen).toplam, (fisler.length + gelen.length - a.size) * 120);
    }
  });

  it('bir fişin KDV’si bütün ayların toplamında en çok bir kez yer alır', () => {
    const { fisler } = dunya(3);
    for (const f of fisler) {
      const adet = aylar.filter((ay) => Object.values(kdvAyAyrintisi([], [], [f], new Set(), ay, SIMDI).listeler.fisler).flat().length).length;
      const g = gonderimAyi(f) ?? SIMDI;
      const hedef = ayEkle(g, -1) < f.tarih.slice(0, 7) ? f.tarih.slice(0, 7) : ayEkle(g, -1);
      const sayilmaz = f.etiketler.includes(KDV_DISI) || (f.toplam_tutar > 0 && kdvSuresiGecti(f.tarih, hedef));
      assert.equal(adet, sayilmaz ? 0 : 1);
    }
  });
});

describe('yapay zekâ okuması ve yedek', () => {
  const ham = (p: object) => JSON.stringify({ firmaAdi: 'X', tarih: '05.11.2026', toplamTutar: 120, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 20, kategori: 'market', ...p });
  it('iade fişi eksi kaydedilir ve toplu onaya girmez; satışta tek eksi KDV iade sayılmaz', () => {
    for (const p of [{ iade: true }, { toplamTutar: -120, kdvYuzde20: -20 }]) {
      const d = parseReceiptJson(ham(p));
      assert.deepEqual([d.toplamTutar, d.kdvYuzde20], [-120, -20]);
      assert.ok(d.eminOlunmayanlar?.includes('toplamTutar'));
    }
    const d = parseReceiptJson(ham({ kdvYuzde20: -20, iade: false }));
    assert.deepEqual([d.toplamTutar, d.kdvYuzde20], [120, 20]);
  });
  it('yedekten iade ve kişisel kısım aynen döner; karışık işaretli kayıt reddedilir', () => {
    const rows = [
      fis({ id: 'a', toplam_tutar: -120, kdv_yuzde20: -20 }),
      fis({ id: 'b', kisisel: { t0: 0, t1: 0, t10: 0, t20: 60 } }),
    ];
    const yaz = (r: ReceiptRecord[]) => JSON.stringify(buildManifest(r, new Set(), '2026-12-27T00:00:00Z', '1'));
    const geri = parseManifest(yaz(rows)).receipts;
    assert.deepEqual(geri.map((r) => [r.toplam_tutar, r.kdv_yuzde20, r.kisisel?.t20 ?? null]), [[-120, -20, null], [120, 20, 60]]);
    assert.throws(() => parseManifest(yaz([fis({ kdv_yuzde20: -20 })])), /geçersiz/);
  });
});
