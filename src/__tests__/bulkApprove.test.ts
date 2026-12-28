import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { approveAll, bulkSummary, type BulkItem } from '../lib/bulkApprove';
import { emptyForm, type ReceiptFormValues } from '../lib/receiptForm';

const form = (patch: Partial<ReceiptFormValues>): ReceiptFormValues => ({
  ...emptyForm(),
  firmaAdi: 'Migros',
  tarih: '15.10.2026',
  toplamTutar: '120,00',
  kdvYuzde20: '20,00',
  ...patch,
});

describe('Toplu onay', () => {
  it('sağlam fişleri kaydeder; hatalı, belirsiz, KDV’si uyuşmayan, mükerrer ve kaydedilemeyenleri incelemeye bırakır', async () => {
    const items: BulkItem[] = [
      { id: 'ok1', values: form({}) },
      { id: 'hatali', values: form({ firmaAdi: '' }) },
      { id: 'belirsiz', values: form({ belirsiz: ['toplamTutar'] }) },
      { id: 'mukerrer', values: form({ toplamTutar: '999,00', kdvYuzde20: '166,50' }) },
      { id: 'patlayan', values: form({ firmaAdi: 'Hata AŞ' }) },
      { id: 'uyusmayan', values: form({ kdvYuzde20: '10,00' }) },
      { id: 'kdvsiz', values: form({ kdvYuzde20: '' }) },
      { id: 'ok2', values: form({ firmaAdi: 'A101' }) },
    ];
    const saved: string[] = [];
    const progress: number[] = [];
    const r = await approveAll(
      items,
      {
        isDuplicate: async (d) => d.toplamTutar === 999,
        save: async (id) => {
          if (id === 'patlayan') throw new Error('ağ hatası');
          saved.push(id);
        },
      },
      (done) => progress.push(done),
    );
    assert.deepEqual(r.saved, ['ok1', 'ok2']);
    assert.deepEqual(saved, ['ok1', 'ok2']);
    assert.deepEqual(
      r.skipped.map((s) => `${s.id}:${s.reason}`),
      ['hatali:hata', 'belirsiz:belirsiz', 'mukerrer:mukerrer', 'patlayan:kaydedilemedi', 'uyusmayan:tutar', 'kdvsiz:tutar'],
    );
    assert.deepEqual(progress, [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(
      bulkSummary(r),
      '2 fiş kaydedildi. 6 fiş kontrol bekliyor (1 olası mükerrer, 1 eksik/hatalı bilgi, 1 emin olunamayan alan, 2 KDV kontrolü, 1 kaydedilemedi).',
    );
  });

  it('okunamayan VKN fişi bekletmez; emin olunamayan ama geçerli VKN incelemeye kalır', async () => {
    const vknler: (string | undefined)[] = [];
    const r = await approveAll(
      [
        { id: 'bos', values: form({ belirsiz: ['vkn'] }) },
        { id: 'hatali', values: form({ vkn: '3900383668' }) },
        { id: 'emin-degil', values: form({ vkn: '3900383669', belirsiz: ['vkn'] }) },
        { id: 'tarih', values: form({ belirsiz: ['tarih', 'vkn'] }) },
      ],
      { isDuplicate: async () => false, save: async (_, d) => void vknler.push(d.vkn) },
    );
    assert.deepEqual(r.saved, ['bos', 'hatali']);
    assert.deepEqual(vknler, [undefined, undefined]);
    assert.deepEqual(r.skipped.map((s) => s.id), ['emin-degil', 'tarih']);
  });

  it('hepsi sağlamsa yalnızca kaydedilen sayısını yazar', async () => {
    const r = await approveAll([{ id: 'a', values: form({}) }], { isDuplicate: async () => false, save: async () => {} });
    assert.equal(bulkSummary(r), '1 fiş kaydedildi.');
  });
});
