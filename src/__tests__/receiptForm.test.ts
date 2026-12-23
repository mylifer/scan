import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyForm, formWarnings, fromFormValues, setFormField, toFormValues, validateForm } from '../lib/receiptForm';

const ok = { firmaAdi: 'A101', tarih: '14.09.2026', toplamTutar: 120, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 20, kategori: 'market' as const };

describe('form', () => {
  it('gidiş-dönüş dönüşümü veriyi korur', () => assert.deepEqual(fromFormValues(toFormValues(ok)), ok));
  it('geçerli formda hata yok', () => assert.deepEqual(validateForm(toFormValues(ok)), []));
  it('boş formda tarih bugündür ve kaydedilemez', () => {
    const f = emptyForm();
    assert.match(f.tarih, /^\d{2}\.\d{2}\.\d{4}$/);
    assert.ok(validateForm(f).length >= 2);
  });
  it('KDV toplamı tutarı aşarsa (TOPLAM/TOPKDV karışması) uyarır', () => {
    const errors = validateForm({ ...toFormValues(ok), toplamTutar: '20,00', kdvYuzde20: '120,00' });
    assert.ok(errors.some((e) => e.includes('TOPKDV')));
  });
  it('bozuk tarihi yakalar', () => assert.ok(validateForm({ ...toFormValues(ok), tarih: '32.13.2026' }).some((e) => e.includes('Tarih'))));
});

describe('uyarılar', () => {
  const today = new Date(2026, 8, 27);
  const base = toFormValues(ok); // 14.09.2026, 120 ₺, KDV 20 (%16,67 — sınırda)
  it('normal fişte uyarı yok', () => assert.deepEqual(formWarnings(base, today), []));
  it('ileri tarih', () => assert.ok(formWarnings({ ...base, tarih: '28.09.2026' }, today).some((w) => w.includes('ileri'))));
  it('bir yıldan eski', () => assert.ok(formWarnings({ ...base, tarih: '01.09.2025' }, today).some((w) => w.includes('bir yıldan'))));
  it('KDV indirim süresi dolmuş (izleyen yılın sonu geçmiş)', () => {
    const w = formWarnings({ ...base, tarih: '10.05.2024' }, today);
    assert.ok(w.some((x) => x.includes('indirim süresi')) && !w.some((x) => x.includes('bir yıldan')));
    // Ocak'ta bekleyen fiş Aralık dönemine girer: 2025 fişi Ocak 2027'de hâlâ indirilebilir
    assert.ok(!formWarnings({ ...base, tarih: '10.12.2025' }, new Date(2027, 0, 10)).some((x) => x.includes('indirim süresi')));
  });
  it('KDV oranı imkânsız', () => assert.ok(formWarnings({ ...base, kdvYuzde20: '30,00' }, today).some((w) => w.includes('%16,7'))));
  it('KDV hiç yok', () => assert.ok(formWarnings({ ...base, kdvYuzde20: '0,00' }, today).some((w) => w.includes('Hiç KDV'))));
});

describe('kategoriye göre KDV dilimi kontrolü', () => {
  const today = new Date(2026, 8, 27);
  const base = toFormValues(ok);
  it('akaryakıtta %10 dilimi uyarılır, %20 uyarılmaz', () => {
    assert.ok(!formWarnings({ ...base, kategori: 'akaryakıt' }, today).some((w) => w.includes('pek görülmez')));
    const w = formWarnings({ ...base, kategori: 'akaryakıt', kdvYuzde10: '5,00' }, today).find((x) => x.includes('pek görülmez'));
    assert.match(w!, /^Akaryakıt fişlerinde %10 KDV/);
  });
  it('restoranda %10 ve %20 normal, %1 uyarılır', () => {
    assert.ok(!formWarnings({ ...base, kategori: 'restoran', kdvYuzde10: '5,00' }, today).some((w) => w.includes('pek görülmez')));
    assert.ok(formWarnings({ ...base, kategori: 'restoran', kdvYuzde1: '1,00' }, today).some((w) => w.includes('%1 KDV pek görülmez')));
  });
  it('market gibi karışık kategoriler kontrol edilmez', () => {
    assert.ok(!formWarnings({ ...base, kategori: 'market', kdvYuzde1: '1,00', kdvYuzde10: '2,00' }, today).some((w) => w.includes('pek görülmez')));
  });
  it('iki alışılmadık dilim birlikte söylenir', () => {
    assert.ok(formWarnings({ ...base, kategori: 'iletişim', kdvYuzde1: '1,00', kdvYuzde10: '2,00' }, today).some((w) => w.includes('%1 ve %10')));
  });
});

describe('emin olunamayan alanlar', () => {
  it('forma taşınır, düzenlenen alanın işareti kalkar, kayda girmez', () => {
    const v = toFormValues({ ...ok, eminOlunmayanlar: ['tarih', 'toplamTutar'] });
    assert.deepEqual(v.belirsiz, ['tarih', 'toplamTutar']);
    const v2 = setFormField(v, 'toplamTutar', '130,00');
    assert.deepEqual(v2.belirsiz, ['tarih']);
    assert.deepEqual(v.belirsiz, ['tarih', 'toplamTutar'], 'önceki değer değişmez');
    const v3 = setFormField(v2, 'tarih', '15.09.2026');
    assert.equal('belirsiz' in v3, false);
    assert.equal('eminOlunmayanlar' in fromFormValues(v), false);
    assert.equal('belirsiz' in toFormValues(ok), false);
  });
});

describe('ek alanlar', () => {
  it('fiş no, VKN, not ve etiketler gidiş-dönüşte korunur; boşlar veriye eklenmez', () => {
    const full = { ...ok, fisNo: '0045', vkn: '3900383669', notlar: 'not', etiketler: ['a', 'b'] };
    assert.deepEqual(fromFormValues(toFormValues(full)), full);
    assert.equal(toFormValues(full).etiketler, 'a, b');
    const d = fromFormValues({ ...toFormValues(ok), fisNo: '  ', vkn: '', notlar: ' ', etiketler: ' , ' });
    assert.deepEqual(d, ok);
  });
  it('hatalı ya da kontrol hanesi tutmayan VKN kaydı engeller; VKN’siz fiş kaydedilir', () => {
    assert.ok(validateForm({ ...toFormValues(ok), vkn: '123' }).some((e) => e.includes('VKN')));
    assert.ok(validateForm({ ...toFormValues(ok), vkn: '3900383668' }).some((e) => e.includes('VKN geçerli değil')));
    assert.deepEqual(validateForm({ ...toFormValues(ok), vkn: '3900383669' }), []);
    assert.deepEqual(validateForm({ ...toFormValues(ok), vkn: '' }), []);
    assert.ok(formWarnings({ ...toFormValues(ok), vkn: '3900383668' }).some((w) => w.includes('VKN geçerli değil')));
    assert.ok(!formWarnings({ ...toFormValues(ok), vkn: '39003' }).some((w) => w.includes('VKN')));
  });
  it('kayıtlı fişin dokunulmamış hatalı VKN’si düzenlemeyi engellemez; değiştirilen VKN engellenir', () => {
    const v = { ...toFormValues(ok), vkn: '3900383668' };
    assert.deepEqual(validateForm(v, { kayitliVkn: '3900383668' }), []);
    assert.ok(formWarnings(v).some((w) => w.includes('VKN geçerli değil')), 'uyarı yine görünür');
    assert.ok(validateForm({ ...v, vkn: '3900383667' }, { kayitliVkn: '3900383668' }).some((e) => e.includes('VKN geçerli değil')));
    assert.ok(validateForm(v, { kayitliVkn: null }).some((e) => e.includes('VKN geçerli değil')));
  });
});
