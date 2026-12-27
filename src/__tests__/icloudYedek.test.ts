import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BOS_DURUM,
  type BulutDurumu,
  durumlariIsle,
  durumOku,
  type ICloudYedekDurumu,
  icloudDosyaAdi,
  otomatikZamani,
  silinecekler,
  yedekIzi,
  yedekSorunu,
  type YedekKaydi,
} from '../lib/icloudYedek';
import type { ReceiptRecord } from '../types/receipt';

const simdi = new Date('2026-12-27T12:00:00Z');
const once = (gun: number) => new Date(simdi.getTime() - gun * 86_400_000).toISOString();
const kayit = (gun: number, ek: Partial<YedekKaydi> = {}): YedekKaydi => ({ ad: `y${gun}`, at: once(gun), iz: 'a', tam: true, bulut: 'yuklendi', ...ek });
const durum = (kayitlar: YedekKaydi[], ek: Partial<ICloudYedekDurumu> = {}): ICloudYedekDurumu => ({ otomatik: true, kayitlar, ...ek });
const fis = (id: string, toplam_tutar: number) => ({ id, toplam_tutar, firma_adi: 'X', etiketler: [] }) as unknown as ReceiptRecord;

describe('otomatik yedek zamanı', () => {
  it('kapalıyken hiç, açıkken ilk yedek hemen', () => {
    assert.equal(otomatikZamani(BOS_DURUM, simdi), 'hayir');
    assert.equal(otomatikZamani(durum([]), simdi), 'evet');
  });
  it('bir haftadan sonra değişiklik varsa, 28 günden sonra her durumda', () => {
    assert.equal(otomatikZamani(durum([kayit(6.9)]), simdi), 'hayir');
    assert.equal(otomatikZamani(durum([kayit(7)]), simdi), 'degistiyse');
    assert.equal(otomatikZamani(durum([kayit(28)]), simdi), 'evet');
  });
  it('başarısız denemeden sonra 6 saat bekler; saat geri alınmışsa takılmaz', () => {
    assert.equal(otomatikZamani(durum([], { sonDeneme: once(0.2) }), simdi), 'hayir');
    assert.equal(otomatikZamani(durum([], { sonDeneme: once(0.3) }), simdi), 'evet');
    assert.equal(otomatikZamani(durum([], { sonDeneme: once(-5) }), simdi), 'evet');
    assert.equal(otomatikZamani(durum([kayit(-5)]), simdi), 'evet');
  });
  it('yüklenmeyi bekleyen yedeğin üstüne yenisini yığmaz', () => {
    assert.equal(otomatikZamani(durum([kayit(20, { bulut: 'dolu' })]), simdi), 'hayir');
  });
  it('fotoğrafı eksik yedek tam yedeğin yerini tutmaz', () => {
    assert.equal(otomatikZamani(durum([kayit(1, { tam: false })]), simdi), 'evet');
  });
});

describe('eski yedeklerin silinmesi', () => {
  it('yüklendiği doğrulanmış son üç tam yedek kalır', () => {
    assert.deepEqual(silinecekler(durum([kayit(40), kayit(30), kayit(20), kayit(10), kayit(1)])), ['y40', 'y30']);
  });
  it('yeni yedek yüklenmeden eskilerden hiçbiri fazladan silinmez', () => {
    for (const bulut of ['bekliyor', 'dolu', 'hata', 'bilinmiyor'] as BulutDurumu[]) {
      assert.deepEqual(silinecekler(durum([kayit(30), kayit(20), kayit(10), kayit(0, { bulut })])), []);
    }
    assert.deepEqual(silinecekler(durum([kayit(3, { bulut: 'bekliyor' }), kayit(2, { tam: false })])), []);
  });
  it('eksik yedek, kendisinden yeni tam yedek yüklenince gider', () => {
    assert.deepEqual(silinecekler(durum([kayit(20), kayit(10, { tam: false }), kayit(5)])), ['y10']);
    assert.deepEqual(silinecekler(durum([kayit(20), kayit(10, { tam: false })])), []);
  });
});

describe('fişlerin parmak izi', () => {
  it('sıradan etkilenmez, her değişiklikte değişir', () => {
    const a = yedekIzi([fis('1', 10), fis('2', 20)]);
    assert.equal(yedekIzi([fis('2', 20), fis('1', 10)]), a);
    for (const f of [[fis('1', 10)], [fis('1', 10), fis('2', 20.01)], [fis('1', 20), fis('2', 10)], []]) assert.notEqual(yedekIzi(f), a);
  });
});

describe('kayıtlar ve uyarılar', () => {
  it('bozuk kayıt boş sayılır', () => {
    for (const m of [null, '', 'x', 'null', '5', '{"kayitlar":"a"}']) assert.deepEqual(durumOku(m), BOS_DURUM);
    const d = durum([kayit(1)], { eksikFoto: 2 });
    assert.deepEqual(durumOku(JSON.stringify(d)), d);
    assert.deepEqual(durumOku('{"otomatik":true,"kayitlar":[null,{"ad":"a","at":"x"}]}').kayitlar, []);
  });
  it('klasörden silinen yedek listeden düşer', () => {
    const d = durumlariIsle(durum([kayit(2), kayit(1, { bulut: 'bekliyor' })]), { y2: 'yok', y1: 'yuklendi' });
    assert.deepEqual(d.kayitlar.map((k) => [k.ad, k.bulut]), [['y1', 'yuklendi']]);
  });
  it('yalnızca gerçek sorun gösterilir', () => {
    assert.equal(yedekSorunu(durum([kayit(1)]), true, simdi), null);
    assert.equal(yedekSorunu(durum([kayit(1, { bulut: 'bekliyor' })]), true, simdi), null);
    assert.match(yedekSorunu(durum([kayit(2, { bulut: 'bekliyor' })]), true, simdi)!.baslik, /yüklenemedi/);
    assert.match(yedekSorunu(durum([kayit(0, { bulut: 'dolu' })]), true, simdi)!.baslik, /dolu/);
    assert.match(yedekSorunu(durum([kayit(3, { bulut: 'bilinmiyor' })]), true, simdi)!.baslik, /doğrulanamadı/);
    assert.match(yedekSorunu(durum([]), false, simdi)!.baslik, /ulaşılamıyor/);
    assert.match(yedekSorunu(durum([kayit(9)], { eksikFoto: 2 }), true, simdi)!.aciklama, /2 fotoğraf/);
  });
  it('aynı günün yedekleri ayrı adlar alır', () => {
    assert.equal(icloudDosyaAdi(new Date(2026, 11, 7, 9, 5, 3)), 'Fis_Yedek_2026-12-07_09-05-03.zip');
  });
});
