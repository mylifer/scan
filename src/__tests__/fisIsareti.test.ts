import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FAALIYET_DISI, isaretFiltresineUyar, isaretGruplari, isaretle, isaretli, isaretNotlari, KDV_DISI } from '../lib/fisIsareti';
import { kdvDisiToplam } from '../lib/kisisel';
import { kdvAyHesapla } from '../lib/kdvAy';
import { MAX_TAGS, parseTags, tagsToInput } from '../lib/receiptExtras';
import { summarizeReceipts } from '../lib/summary';
import { receiptsSheets } from '../services/export/receiptsWorkbook';
import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import type { ReceiptRecord } from '../types/receipt';

const fis = (id: string, toplam: number, kdv: number, etiketler: string[] = [], tarih = '2026-10-10') =>
  ({
    id, tarih, created_at: `${tarih}T10:00:00Z`, firma_adi: id, kategori: 'giyim', toplam_tutar: toplam, toplam_kdv: kdv, kdv_yuzde1: 0, kdv_yuzde10: kdv, kdv_yuzde20: 0,
    vkn: null, fis_no: null, notlar: null, image_path: null, etiketler, muhasebe_gonderildi_at: null,
  }) as ReceiptRecord;

describe('Fiş işaretleri', () => {
  it('ekler, kaldırır; diğer etiketlere dokunmaz ve yazım farkını gözetmez', () => {
    assert.deepEqual(isaretle(['proje x'], KDV_DISI, true), [KDV_DISI, 'proje x']);
    assert.deepEqual(isaretle(['kdv DIŞI', 'proje x'], KDV_DISI, true), [KDV_DISI, 'proje x']);
    assert.deepEqual(isaretle(['proje x', 'Faaliyet Dışı'], FAALIYET_DISI, false), ['proje x']);
    assert.equal(isaretli({ etiketler: ['KDV DIŞI'] }, KDV_DISI), true);
    assert.equal(isaretli({ etiketler: ['faaliyet dışı'] }, KDV_DISI), false);
    assert.equal(isaretli({}, KDV_DISI), false);
  });

  it('formdan ve yedekten geçince korunur, etiket sınırında bile düşmez', () => {
    const cok = Array.from({ length: MAX_TAGS }, (_, i) => `etiket ${i}`);
    assert.equal(isaretli({ etiketler: parseTags(tagsToInput(isaretle(cok, KDV_DISI, true))) }, KDV_DISI), true);
  });

  it('toplu işaretlemede yalnız değişecek fişleri, etiketleri aynı olanları birlikte yazar', () => {
    const rows = [{ id: '1', etiketler: [] }, { id: '2', etiketler: [] }, { id: '3', etiketler: ['a'] }, { id: '4', etiketler: [KDV_DISI] }];
    assert.deepEqual(isaretGruplari(rows, KDV_DISI, true), [{ etiketler: [KDV_DISI], ids: ['1', '2'] }, { etiketler: [KDV_DISI, 'a'], ids: ['3'] }]);
    assert.deepEqual(isaretGruplari(rows, KDV_DISI, false), [{ etiketler: [], ids: ['4'] }]);
  });

  it('KDV alacağından düşülecek toplam', () => {
    assert.equal(kdvDisiToplam([fis('a', 110, 10.1, [KDV_DISI]), fis('b', 110, 10.2, [KDV_DISI]), fis('c', 110, 10, [FAALIYET_DISI])]), 20.3);
  });

  it('filtre', () => {
    assert.equal(isaretFiltresineUyar({ etiketler: [] }, 'all'), true);
    assert.equal(isaretFiltresineUyar({ etiketler: [] }, KDV_DISI), false);
  });

  it('KDV: "KDV dışı" toplamdan çıkar, "faaliyet dışı" dahil kalır; ikisi de sayılır', () => {
    const k = kdvAyHesapla([], [], [fis('a', 1100, 100), fis('b', 550, 50, [KDV_DISI, FAALIYET_DISI]), fis('c', 220, 20, [FAALIYET_DISI])], new Set(), '2026-10', '2026-11');
    assert.equal(k.fis.kdv, 120);
    assert.equal(k.fis.adet, 2);
    assert.equal(k.dusulebilir, 120);
    assert.deepEqual(k.fis.kdvDisi, { kdv: 50, adet: 1 });
    assert.deepEqual(k.fis.faaliyetDisi, { kdv: 20, adet: 1 });
    assert.equal(isaretNotlari(k.fis).length, 2);
  });

  it("KDV: işaretli fişin e-Faturası varsa KDV'si faturanın içinden düşülür", () => {
    const f = { ettn: 'e1', belgeNo: 'e1', tarih: '2026-10-10', unvan: 'F', vkn: '1', tutar: 550, paraBirimi: 'TRY', profil: 'TEMELFATURA', kdv: 50 } as EFatura;
    const k = kdvAyHesapla([f], [], [fis('b', 550, 50, [KDV_DISI])], new Set(), '2026-10', '2026-11');
    assert.equal(k.fis.eslesen, 1);
    assert.equal('kdvDisi' in k.fis, false);
    assert.deepEqual(k.dahilDegil, { kdv: 50, adet: 1 });
    assert.equal(k.dusulebilir, 0);
  });

  it('işaret yoksa ek alan ve not yok', () => {
    const k = kdvAyHesapla([], [], [fis('a', 1100, 100)], new Set(), '2026-10', '2026-11');
    assert.equal('kdvDisi' in k.fis || 'faaliyetDisi' in k.fis, false);
    assert.deepEqual(isaretNotlari(k.fis), []);
  });

  it('Excel özeti: KDV alacağından düşer, işaret yoksa satır çıkmaz', () => {
    const ozet = (rows: ReceiptRecord[]) => JSON.stringify(receiptsSheets(summarizeReceipts(rows), 'Ekim').find((s) => s.name === 'Özet')!.rows);
    const isaretliOzet = ozet([fis('a', 1100, 100), fis('b', 550, 50, [KDV_DISI])]);
    assert.ok(isaretliOzet.includes("KDV'ye dahil değil (1 fiş)"));
    assert.match(isaretliOzet, /KDV alacağı[^\]]*"v":100/);
    assert.ok(!ozet([fis('a', 1100, 100)]).includes('dahil değil'));
  });
});
