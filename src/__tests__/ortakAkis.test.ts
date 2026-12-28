import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { strFromU8, unzipSync } from 'fflate';

import { aylariGetir } from '../lib/gelenAylar';
import { bekleyenler, gonderimAni, gonderimDurumu, gonderimDonemi, gonderimGunu, gonderimGunuBilgisi, gonderimGunuHatasi, gonderimOzeti } from '../lib/gonderim';
import { fisKdvAyi, kdvAyHesapla } from '../lib/kdvAy';
import { donemKodu, donemOku } from '../lib/period';
import { sortReceipts } from '../lib/sort';
import { summarizeReceipts } from '../lib/summary';
import { buildAccountingPackageWith } from '../services/export/accountingPackage';
import { buildKdvOzeti } from '../services/export/kdvOzeti';
import { kalemAra, kalemKalibi, kalemNotu } from '../services/supabase/kalemArama';
import type { ReceiptRecord } from '../types/receipt';

const fis = (id: string, o: Partial<ReceiptRecord> = {}): ReceiptRecord => ({
  id, created_at: '2026-12-01T10:00:00Z', firma_adi: 'KIRTASİYE A.Ş.', tarih: '2026-11-10', toplam_tutar: 120, kdv_yuzde1: 0, kdv_yuzde10: 0, kdv_yuzde20: 20,
  toplam_kdv: 20, kategori: 'diğer', image_path: null, fis_no: null, vkn: null, notlar: null, etiketler: [], muhasebe_gonderildi_at: null, ...o,
});

describe('gönderim günü', () => {
  const now = new Date(2027, 0, 2, 9);
  it('geç işaretlenen fiş gerçek gönderim ayına göre KDV dönemine girer', () => {
    const at = gonderimAni('2026-12-30', now);
    assert.equal(at, '2026-12-30T09:00:00.000Z');
    assert.equal(fisKdvAyi(fis('a', { muhasebe_gonderildi_at: at }), '2027-01'), '2026-11');
    assert.equal(fisKdvAyi(fis('a', { muhasebe_gonderildi_at: gonderimAni('2027-01-02', now) }), '2027-01'), '2026-12');
    assert.equal(gonderimAni('2027-01-02', now), now.toISOString());
  });
  it('ileri gün, fişten önceki gün ve boş tarih kabul edilmez', () => {
    const l = [fis('a'), fis('b', { tarih: '2026-12-29' })];
    assert.equal(gonderimGunuHatasi('2026-12-30', l, '2027-01-02'), null);
    assert.match(gonderimGunuHatasi('2027-01-03', l, '2027-01-02')!, /ileri/);
    assert.match(gonderimGunuHatasi('2026-12-28', l, '2027-01-02')!, /^1 fişin tarihi bu günden sonra \(en yenisi 29\.12\.2026\)/);
    assert.match(gonderimGunuHatasi(null, l, '2027-01-02')!, /GG\.AA\.YYYY/);
  });
  it('seçici kayıtlı günle açılır, etkisi yazılır', () => {
    const l = [fis('a', { muhasebe_gonderildi_at: '2026-12-30T22:30:00Z' })];
    assert.equal(gonderimGunu(l, '2027-01-02'), '2026-12-31');
    assert.equal(gonderimGunu([...l, fis('b')], '2027-01-02'), '2027-01-02');
    assert.match(gonderimGunuBilgisi('2026-12-30', l), /Kasım 2026 dönemine.*Kayıtlı gönderim günü değişir/);
  });
});

describe('dönem kodu', () => {
  const now = new Date(2026, 11, 27);
  it('ekranlar arasında kayıpsız taşınır', () => {
    for (const p of [{ mode: 'all' }, { mode: 'month', offset: 0 }, { mode: 'month', offset: -13 }, { mode: 'year', offset: -1 }] as const) assert.deepEqual(donemOku(donemKodu(p, now), now), p);
    assert.equal(donemKodu({ mode: 'month', offset: -1 }, now), '2026-11');
  });
  it('bozuk ve gelecekteki dönem kabul edilmez', () => {
    for (const k of [undefined, '', '2026-13', 'abc', '2027-01', '2027']) assert.equal(donemOku(k, now), null);
  });
});

describe('ürün araması', () => {
  it('Türkçe harf ve büyük/küçük harf farkı gözetmez', () => {
    const re = (q: string) => new RegExp(kalemKalibi(q)!, 'i');
    assert.match('SİYAH TONER 85A', re('siyah toner'));
    assert.match('Kâğıt A4', re('KAGIT'));
    assert.match('ÇİKOLATA', re('cikolata'));
    assert.doesNotMatch('TON BALIĞI', re('toner'));
  });
  it('kısa, sayısal ve etiket aramaları ürünlere bakmaz; özel karakter kalıbı bozmaz', () => {
    for (const q of ['', 'to', '337,30', '#toner']) assert.equal(kalemKalibi(q), null);
    assert.match('SU (0.5L)', new RegExp(kalemKalibi('su (0.5')!, 'i'));
  });
  it('eşleşen fişleri verir, hata olursa boş döner', async () => {
    const istemci = (sonuc: unknown) => ({ from: () => ({ select: () => ({ filter: () => ({ limit: async () => sonuc }) }) }) });
    const e = await kalemAra(istemci({ data: [{ receipt_id: 'a', ad: 'TONER 85A' }, { receipt_id: 'a', ad: 'TONER 12A' }], error: null }), 'toner');
    assert.equal(kalemNotu(e, [{ id: 'a' }, { id: 'b' }]), '1 fiş, içindeki ürünlerden bulundu: TONER 85A, TONER 12A');
    assert.equal(kalemNotu(e, [{ id: 'b' }]), null);
    assert.equal((await kalemAra(istemci({ data: null, error: { message: 'x' } }), 'toner')).size, 0);
  });
});

describe('aylariGetir', () => {
  it('eski aylar kayıttan gelir, son aylar yeniden sorulur, alınamayan ay eksik sayılır', async () => {
    const sorulan: string[] = [];
    const r = await aylariGetir<string>(['2026-12', '2026-11', '2026-10', '2026-09', '2026-08'], '2026-12', {
      getir: async (ay) => {
        sorulan.push(ay);
        if (ay === '2026-08' || ay === '2026-11') throw new Error('QNB');
        return { faturalar: [`yeni ${ay}`] };
      },
      kayitli: (ay) => (['2026-10', '2026-11'].includes(ay) ? [`kayıt ${ay}`] : null),
    }, () => {});
    assert.deepEqual(sorulan.sort(), ['2026-08', '2026-09', '2026-11', '2026-12']);
    assert.deepEqual(r.faturalar, ['yeni 2026-12', 'kayıt 2026-11', 'kayıt 2026-10', 'yeni 2026-09']);
    assert.deepEqual(r.eksikAylar, ['2026-08']);
    assert.equal(r.yukleniyor, false);
  });
});

describe('muhasebeciye gönderme', () => {
  it('yalnızca bekleyenler, bu ay gönderilen geçen ay dönemine', () => {
    const l = [fis('a'), fis('b', { muhasebe_gonderildi_at: '2026-12-01T00:00:00Z' }), fis('c', { image_path: 'x' })];
    assert.deepEqual(bekleyenler(l).map((r) => r.id), ['a', 'c']);
    assert.deepEqual(gonderimOzeti(bekleyenler(l)), { adet: 2, toplam: 240, kdv: 40, fotografsiz: 1 });
    assert.equal(gonderimDonemi('2026-01'), '2025-12');
  });
  it('paket: fiş listesi + ekler; fiş yoksa yalnızca ekler', async () => {
    const paket = async (fisler: ReceiptRecord[]) => {
      const p: Uint8Array[] = [];
      await buildAccountingPackageWith(async () => new Uint8Array([1]), summarizeReceipts(fisler), 'x', 'Fisler.xlsx', (c) => p.push(c), undefined, [{ ad: 'KDV.xlsx', veri: new Uint8Array([1, 2]) }]);
      return Object.keys(unzipSync(new Uint8Array(Buffer.concat(p)))).sort();
    };
    assert.deepEqual(await paket([fis('a')]), ['Fisler.xlsx', 'KDV.xlsx']);
    assert.deepEqual(await paket([]), ['KDV.xlsx']);
  });
  it('KDV özeti devredeni düşer ve sonucu yazar', () => {
    const k = kdvAyHesapla([], [], [fis('a')], undefined, '2026-11', '2026-12');
    const xml = strFromU8(unzipSync(buildKdvOzeti('2026-11', k, { durum: 'var', tutar: 50, beyanAyi: '2026-10', hesaplanan: [] }))['xl/worksheets/sheet1.xml']!);
    assert.match(xml, /KDV Özeti - Kasım 2026/);
    assert.match(xml, /Sonraki döneme devreden KDV/);
    assert.match(xml, /<v>70<\/v>/);
  });
});

it('son eklenen sıralaması fiş tarihine değil eklenme zamanına bakar', () => {
  const l = [fis('eski', { tarih: '2026-12-20', created_at: '2026-12-01T00:00:00Z' }), fis('yeni', { tarih: '2026-01-01', created_at: '2026-12-02T00:00:00Z' })];
  assert.deepEqual(sortReceipts(l, 'added').map((r) => r.id), ['yeni', 'eski']);
});

describe('fiş detayındaki gönderim durumu', () => {
  it('gönderildiyse günü Türkiye saatiyle yazar, gönderilmediyse bunu söyler', () => {
    assert.equal(gonderimDurumu('2026-10-12T21:30:00Z'), 'Muhasebeciye gönderildi · 13 Ekim 2026');
    assert.equal(gonderimDurumu(null), 'Muhasebeciye gönderilmedi');
  });
});
