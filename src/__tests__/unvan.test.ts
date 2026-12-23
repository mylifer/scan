import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { aliciAyniMi, parseUnvan, unvanRequest } from '../../supabase/functions/qnb-efatura/soap';
import { adBenziyor, aliciUyarisi, karekodAciklamasi, unvanNotu } from '../lib/unvan';
import type { InvokeFn } from '../services/efatura/qnbEfatura';
import { unvanSorguKur } from '../services/efatura/unvanSorgu';

const yanit = (ic: string) =>
  `<S:Envelope xmlns:S="http://schemas.xmlsoap.org/soap/envelope/"><S:Body><ns2:efaturaKullaniciBilgisiResponse xmlns:ns2="http://service.connector.uut.cs.com.tr/">${ic}</ns2:efaturaKullaniciBilgisiResponse></S:Body></S:Envelope>`;

describe('resmi unvan', () => {
  it('QNB yanıtından unvan; kayıt yoksa null', () => {
    assert.equal(parseUnvan(yanit('<return><etiket>urn:mail:pk@ornek.com</etiket><unvan>ÖRNEK  GIDA &amp; TİC. A.Ş.</unvan></return>')), 'ÖRNEK GIDA & TİC. A.Ş.');
    assert.equal(parseUnvan(yanit('')), null);
    assert.deepEqual(unvanRequest('3900383669'), { op: 'efaturaKullaniciBilgisi', params: { vergiTcKimlikNo: '3900383669' } });
  });

  it('alıcı yalnızca aynı tür numarayla karşılaştırılır (şahsın hem TCKN hem VKN’si olabilir)', () => {
    assert.equal(aliciAyniMi('3900383669', '3900383669'), true);
    assert.equal(aliciAyniMi('1234567890', '3900383669'), false);
    assert.equal(aliciAyniMi('12345678901', '3900383669'), undefined);
    assert.equal(aliciAyniMi(undefined, '3900383669'), undefined);
  });

  it('ad karşılaştırması: kısaltma, Türkçe harf ve genel kelimeler', () => {
    assert.ok(adBenziyor('MIGROS TICARET A.S. - MION', 'MİGROS TİCARET A.Ş.'));
    assert.ok(adBenziyor('CARREFOUR SA', 'CARREFOURSA CARREFOUR SABANCI TİCARET MERKEZİ A.Ş.'));
    assert.ok(!adBenziyor('ÖRNEK GIDA SAN. VE TİC. LTD. ŞTİ.', 'BAŞKA GIDA SANAYİ VE TİCARET LİMİTED ŞİRKETİ'), 'genel kelimeler sayılmaz');
    assert.ok(adBenziyor('GIDA TİC.', 'BAŞKA A.Ş.'), 'ayırt edici kelime yoksa uyarılmaz');
  });

  it('form notu', () => {
    assert.equal(unvanNotu('X', undefined), null);
    assert.equal(unvanNotu('X', null)!.uyari, false);
    assert.deepEqual(unvanNotu('örnek a.ş.', 'ÖRNEK A.Ş.'), { metin: 'Resmi unvan: ÖRNEK A.Ş.', uyari: false });
    assert.equal(unvanNotu('ÖRNEK', 'ÖRNEK A.Ş.')!.unvan, 'ÖRNEK A.Ş.');
    assert.equal(unvanNotu('', 'ÖRNEK A.Ş.')!.uyari, false);
    assert.equal(unvanNotu('BAŞKA', 'ÖRNEK A.Ş.')!.uyari, true);
  });

  it('karekod açıklaması: unvan ve alıcı uyarısı', () => {
    const qr = { paraBirimi: 'TRY', aliciVkn: '1234567890' };
    assert.match(karekodAciklamasi(qr, { kayitliFirma: false }), /satıcı adını yazın/);
    assert.match(karekodAciklamasi(qr, { kayitliFirma: false, unvan: 'ÖRNEK', aliciBenim: true }), /^Karekoddan dolduruldu\. Firma adı, VKN’nin resmi/);
    assert.match(karekodAciklamasi(qr, { kayitliFirma: true, aliciBenim: false }), /^Dikkat: faturadaki alıcı numarası sizin/);
    assert.equal(aliciUyarisi('1234567890', undefined), '', 'bilinmiyorsa uyarı yok');
    assert.match(aliciUyarisi('11111111111', undefined), /vergi numarası yazmıyor/);
  });

  it('sorgu: geçersiz numara sorulmaz, aynı numara bir kez sorulur, hata sessizdir ve sonra yeniden denenir', async () => {
    const istekler: Record<string, unknown>[] = [];
    let hata = true;
    const invoke: InvokeFn = async (_, { body }) => {
      istekler.push(body);
      return hata ? { data: null, error: new Error('yetki yok') } : { data: { unvan: 'ÖRNEK', aliciBenim: false }, error: null };
    };
    const sor = unvanSorguKur(invoke);
    assert.equal(await sor('3900383668'), undefined);
    assert.equal(istekler.length, 0);
    assert.equal(await sor('3900383669'), undefined);
    hata = false;
    assert.deepEqual(await sor('390 038 3669'), { unvan: 'ÖRNEK', aliciBenim: false });
    await sor('3900383669');
    assert.equal(istekler.length, 2);
    // Eski sunucu sürümü: beklenmeyen yanıt da sessiz
    assert.equal(await unvanSorguKur(async () => ({ data: { faturalar: [] }, error: null }))('3900383669'), undefined);
  });
});
