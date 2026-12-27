import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import { ayKapanisi } from '../lib/ayKapanisi';
import { ayFarki, beyanDonemi, beyanDurumu } from '../lib/beyan';
import { faturaSiniriUyarisi } from '../lib/faturaSiniri';
import { araliktakiAylar, faturaKategorisi, giderKategorileri, giderleriBirlestir, giderNotu, ogrenilenKategoriler, saticiAnahtari } from '../lib/giderler';
import { haricBirlestir, haricKumesi } from '../lib/haricFaturalar';
import { kdvAyAyrintisi, kdvAyHesapla } from '../lib/kdvAy';
import { emptyForm, formWarnings } from '../lib/receiptForm';
import { aylikKar, ceyrekKarlari } from '../lib/tahminiKar';
import { extrasOku } from '../lib/userExtras';
import type { ReceiptRecord } from '../types/receipt';

let n = 0;
const fis = (p: Partial<ReceiptRecord>): ReceiptRecord => ({
  id: `f${++n}`, created_at: '2026-11-05T10:00:00Z', firma_adi: 'Migros', tarih: '2026-11-05', toplam_tutar: 120, kdv_yuzde1: 0, kdv_yuzde10: 0, kdv_yuzde20: 20,
  toplam_kdv: 20, kategori: 'market', image_path: null, fis_no: null, vkn: null, notlar: null, etiketler: [], muhasebe_gonderildi_at: null, ...p,
}) as ReceiptRecord;
const fatura = (p: Partial<EFatura>): EFatura => ({
  ettn: `E${++n}`, belgeNo: `B${n}`, tarih: '2026-11-10', unvan: 'TEDARİKÇİ A.Ş.', vkn: '1234567890', tutar: 1200, matrah: 1000, kdv: 200, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', ...p,
}) as EFatura;

describe('beyan dönemi', () => {
  it('son günü geçmemiş en eski ay seçilir', () => {
    assert.equal(beyanDonemi('2026-12-10'), '2026-11');
    assert.equal(beyanDonemi('2026-12-28'), '2026-11');
    assert.equal(beyanDonemi('2026-12-29'), '2026-12', "ayın 28'i geçince sıradaki dönem bu aydır");
    // 28 Kasım 2026 Cumartesi → 30 Kasım Pazartesi
    assert.equal(beyanDonemi('2026-11-30'), '2026-10');
    // 28 Şubat 2027 Pazar → 1 Mart Pazartesi: Mart'ta hâlâ Ocak dönemi
    assert.equal(beyanDonemi('2027-03-01'), '2027-01');
  });
  it('ay farkı ve geri sayım', () => {
    assert.equal(ayFarki('2026-11', '2026-12-27'), -1);
    assert.equal(ayFarki('2026-12', '2027-01-03'), -1);
    const d = beyanDurumu('2026-11', '2026-12-27');
    assert.equal(d.kalan, 1);
    assert.ok(d.yakin);
    assert.match(d.metin, /28 Aralık 2026 Pazartesi · 1 gün kaldı/);
    assert.match(beyanDurumu('2026-11', '2026-12-28').metin, /bugün son gün/);
    assert.match(beyanDurumu('2026-10', '2026-12-28').metin, /süresi doldu/);
  });
});

describe('fatura sınırı', () => {
  it('yalnızca bilinen yılda ve sınırın üzerinde uyarır; faturada uyarmaz', () => {
    assert.match(faturaSiniriUyarisi({ tarih: '2026-05-01', toplam: 12_500 })!, /muhasebecinize sorun/);
    assert.equal(faturaSiniriUyarisi({ tarih: '2026-05-01', toplam: 12_000 }), null);
    assert.equal(faturaSiniriUyarisi({ tarih: '2027-05-01', toplam: 90_000 }), null, 'tutarı bilinmeyen yıl için tahmin edilmez');
    assert.equal(faturaSiniriUyarisi({ tarih: '2026-05-01', toplam: 50_000, belgeNo: 'ABC2026000000123' }), null);
  });
  it('formda uyarı olarak çıkar', () => {
    const v = { ...emptyForm(), firmaAdi: 'X', tarih: '05.05.2026', toplamTutar: '15.000,00' };
    assert.ok(formWarnings(v, new Date('2026-05-06')).some((w) => w.includes('fatura sınırı')));
  });
});

describe('hariç faturalar', () => {
  const e = (haric: unknown) => ({ devreden: null, sonYedekAt: null, ...(haric === undefined ? {} : { haric }) }) as never;
  it('buluttaki kayıt geçerlidir; bulut boşsa cihazdaki taşınır; kurulum yoksa cihazdaki kalır', () => {
    const cihaz = { ettnler: ['a'], dahil: false };
    assert.deepEqual(haricBirlestir(cihaz, e({ ettnler: ['b'], dahil: true })), { kayit: { ettnler: ['b'], dahil: true }, buluta: false });
    assert.deepEqual(haricBirlestir(cihaz, e(null)), { kayit: cihaz, buluta: true });
    assert.deepEqual(haricBirlestir(cihaz, e(undefined)), { kayit: cihaz, buluta: false });
    assert.deepEqual(haricBirlestir(null, null).kayit, { ettnler: [], dahil: false });
  });
  it('"yine de say" seçilirse küme boştur', () => {
    assert.equal(haricKumesi({ ettnler: ['a'], dahil: true }).size, 0);
    assert.ok(haricKumesi({ ettnler: ['a'], dahil: false }).has('a'));
  });
  it('012 sütunları yoksa eski sütunlarla okunur', async () => {
    const denenen: string[] = [];
    const client = {
      from: () => ({
        select: (s: string) => {
          denenen.push(s);
          return { eq: () => ({ maybeSingle: async () => (s.includes('haric_faturalar') ? { data: null, error: { code: '42703', message: 'yok' } } : { data: { faaliyet: 'x' }, error: null }) }) };
        },
      }),
    };
    const v = await extrasOku(client, 'u');
    assert.equal(denenen.length, 2);
    assert.equal(v?.haric, undefined);
    assert.equal(v?.faaliyet, 'x');
  });
});

describe('KDV listeleri', () => {
  it('her tutar kendi listesinin toplamıdır', () => {
    const esFis = fis({ tarih: '2026-11-10', toplam_tutar: 1200, toplam_kdv: 200, vkn: '1234567890' });
    const eski = fis({ tarih: '2026-09-01', toplam_kdv: 7 });
    const disi = fis({ etiketler: ['KDV dışı'], toplam_kdv: 3 });
    const normal = fis({ toplam_kdv: 20 });
    const satis = fatura({ kdv: 500 });
    const olaganDisi = fatura({ ettn: 'BUYUK', kdv: 90_000 });
    const girdi = [[fatura({})], [satis, olaganDisi], [esFis, eski, disi, normal], new Set(['buyuk']), '2026-11', '2026-12'] as Parameters<typeof kdvAyHesapla>;
    const { ozet, listeler } = kdvAyAyrintisi(...girdi);
    assert.deepEqual(ozet, kdvAyHesapla(...girdi));
    assert.deepEqual(listeler.satis, [satis]);
    assert.deepEqual(listeler.haric, [olaganDisi]);
    assert.deepEqual(listeler.eslesen, [esFis]);
    assert.deepEqual(listeler.kdvDisi, [disi]);
    assert.deepEqual(listeler.fisler, { '2026-09': [eski], '2026-11': [normal] });
    assert.equal(ozet.fis.kdv, Object.values(listeler.fisler).flat().reduce((t, r) => t + r.toplam_kdv, 0));
  });
});

describe('ortak giderler', () => {
  it('aynı alışverişin fişi ve e-Faturası bir kez sayılır; iade, iptal, taslak ve döviz katılmaz', () => {
    const f1 = fis({ tarih: '2026-11-10', toplam_tutar: 1200.03, toplam_kdv: 200, kategori: 'ofis gideri' });
    const f2 = fis({});
    const l = giderleriBirlestir([f1, f2], [
      fatura({}),
      fatura({ tarih: '2026-11-11', tutar: 600, kdv: 100 }),
      fatura({ tip: 'IADE' }),
      fatura({ iptal: true }),
      fatura({ taslak: true }),
      fatura({ paraBirimi: 'USD' }),
    ]);
    assert.equal(l.toplam, 1920.03);
    assert.equal(l.eslesen, 1);
    assert.equal(l.faturaAdet, 1);
    assert.equal(l.dovizli, 1);
    assert.equal(l.giderler.find((g) => g.id === f1.id)?.fatura?.tutar, 1200);
    assert.match(giderNotu(l, 2)!, /2 ayın e-Faturaları tam alınamadı.*bir kez sayıldı.*1 dövizli/);
    assert.equal(giderNotu({ eslesen: 0, dovizli: 0 }, 0), null);
  });
  it('aynı gün ve tutarda iki alışveriş iki kez sayılır (bir fatura tek fişle eşleşir)', () => {
    const l = giderleriBirlestir([fis({ tarih: '2026-11-10', toplam_tutar: 1200 }), fis({ tarih: '2026-11-10', toplam_tutar: 1200 })], [fatura({})]);
    assert.equal(l.toplam, 2400);
  });
  it('kategori: kullanıcının seçimi → aynı satıcının fişi → diğer', () => {
    const og = ogrenilenKategoriler([
      { firma_adi: 'Tedarikçi A.Ş.', vkn: null, kategori: 'teknoloji' },
      { firma_adi: 'Tedarikçi A.Ş.', vkn: null, kategori: 'market' },
    ]);
    const f = fatura({});
    assert.equal(saticiAnahtari(f), '1234567890');
    assert.equal(faturaKategorisi(f, new Map(), og), 'teknoloji');
    assert.equal(faturaKategorisi(f, new Map([['1234567890', 'ofis gideri']]), og), 'ofis gideri');
    assert.equal(faturaKategorisi(fatura({ unvan: 'BAŞKA', vkn: '' }), new Map(), og), 'diğer');
    const l = giderleriBirlestir([fis({})], [f], new Map(), og);
    assert.deepEqual(giderKategorileri(l.giderler), [{ kategori: 'teknoloji', toplam: 1200, adet: 1 }, { kategori: 'market', toplam: 120, adet: 1 }]);
  });
  it('aralıktaki aylar yeniden eskiye, gelecek aylar yok', () => {
    assert.deepEqual(araliktakiAylar('2026-01-01', '2027-01-01', '2026-03'), ['2026-03', '2026-02', '2026-01']);
    assert.deepEqual(araliktakiAylar('2026-12-01', '2027-01-01', '2026-12'), ['2026-12']);
  });
});

describe('tahmini kâr', () => {
  const aylar = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
  it('KDV hariç hesaplar; iadeler, eşleşen fiş ve hariç fatura doğru işlenir', () => {
    const r = aylikKar(aylar, {
      giden: [fatura({ matrah: 10_000 }), fatura({ tip: 'IADE', matrah: 100 }), fatura({ ettn: 'X', matrah: 999_999 })],
      gelen: [fatura({}), fatura({ tip: 'IADE', matrah: 500 })],
      fisler: [fis({ tarih: '2026-11-10', toplam_tutar: 1200 }), fis({ etiketler: ['faaliyet dışı'] })],
      haric: new Set(['x']),
    });
    const kasim = r.aylar[10]!;
    assert.equal(kasim.gelir, 9500);
    assert.equal(kasim.gider, 1000 - 100 + 100);
    assert.equal(kasim.kar, 8500);
    assert.deepEqual(r.faaliyetDisi, { adet: 1, tutar: 100 });
  });
  it('geçici vergi biriken kârdan bulunur, önceki dönem düşülür; 4. dönemde yok', () => {
    const ay = (i: number, kar: number) => ({ ay: `2026-${String(i).padStart(2, '0')}`, gelir: Math.max(0, kar), gider: Math.max(0, -kar), kar });
    const c = ceyrekKarlari([ay(1, 1000), ay(4, -400), ay(7, 2000), ay(10, 5000)], 'sahis');
    assert.deepEqual(c.map((x) => x.vergi), [150, 0, 240, null]);
    assert.deepEqual(c.map((x) => x.birikenKar), [1000, 600, 2600, 7600]);
    assert.equal(ceyrekKarlari([ay(1, 1000)], 'sirket')[0]!.vergi, 250);
  });
});

describe('ay kapanışı', () => {
  it('yapılacakları sayar', () => {
    const { isler, kalan } = ayKapanisi({
      ay: '2026-11', taslak: 2, gelen: [], giden: [], efaturaTamam: true, devredenVar: false, simdikiAy: '2026-12',
      fisler: [fis({ fis_no: '7', vkn: '1111111111' }), fis({ fis_no: '7' }), fis({ toplam_tutar: 90, muhasebe_gonderildi_at: '2026-12-02T10:00:00Z' })],
    });
    const durum = Object.fromEntries(isler.map((i) => [i.anahtar, [i.adet, i.durum]]));
    assert.deepEqual(durum, {
      taslak: [2, 'bekliyor'], mukerrer: [1, 'bekliyor'], tutar: [1, 'bekliyor'], vkn: [1, 'bekliyor'], gonderilmemis: [2, 'bekliyor'], efatura: [0, 'tamam'], devreden: [1, 'bilgi'],
    });
    assert.equal(kalan, 5);
  });
  it('her şey tamamsa kalan sıfır', () => {
    const r = ayKapanisi({ ay: '2026-11', taslak: 0, gelen: [], giden: [], efaturaTamam: true, devredenVar: null, simdikiAy: '2026-12', fisler: [] });
    assert.equal(r.kalan, 0);
    assert.ok(r.isler.every((i) => i.durum === 'tamam'));
  });
});
