import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { digerEtiketler, isaretle, MUKERRER_DEGIL, VKN_ONAYLI } from '../lib/fisIsareti';
import { farkliFisYaz, kontrolMaddeleri, type KontrolMaddesi, sorunDegilAciklamasi, sorunDegilYaz } from '../lib/kontrol';
import { kdvAyHesapla } from '../lib/kdvAy';
import type { ReceiptData, ReceiptRecord } from '../types/receipt';

const fis = (id: string, p: Partial<ReceiptRecord> = {}) =>
  ({
    id, tarih: '2026-10-10', created_at: `2026-10-10T10:00:0${id.length}Z`, firma_adi: 'FİRMA', kategori: 'market', toplam_tutar: 120, toplam_kdv: 20, kdv_yuzde1: 0, kdv_yuzde10: 0,
    kdv_yuzde20: 20, vkn: null, fis_no: '7', notlar: null, image_path: null, etiketler: [], muhasebe_gonderildi_at: null, ...p,
  }) as ReceiptRecord;

/** Kararı bellekteki fişlere uygular */
async function uygula(rows: ReceiptRecord[], maddeler: KontrolMaddesi[], acik = true) {
  let son = rows;
  await sorunDegilYaz(
    maddeler,
    async (ids, isaret, a) => {
      son = son.map((r) => (ids.includes(r.id) ? { ...r, etiketler: isaretle(r.etiketler, isaret, a) } : r));
      return ids.length;
    },
    acik,
  );
  return son;
}

describe('Veri kontrolü: "Sorun Değil"', () => {
  const rows = [fis('a'), fis('b'), fis('v', { fis_no: '9', vkn: '3900383668', etiketler: ['proje'] })];

  it('uyarı kapanır, geri alınınca döner; başka etikete ve KDV hesabına dokunmaz', async () => {
    const m = kontrolMaddeleri(rows);
    assert.deepEqual(m.map((x) => [x.tur, x.fisler.map((r) => r.id)]), [['mukerrer', ['a', 'b']], ['vkn', ['v']]]);
    const kapali = await uygula(rows, m);
    assert.deepEqual(kontrolMaddeleri(kapali), []);
    assert.deepEqual(kapali.map((r) => r.etiketler), [[MUKERRER_DEGIL], [MUKERRER_DEGIL], [VKN_ONAYLI, 'proje']]);
    assert.deepEqual(digerEtiketler(kapali[2]!), ['proje']);
    assert.deepEqual(kdvAyHesapla([], [], kapali, new Set(), '2026-10', '2026-11'), kdvAyHesapla([], [], rows, new Set(), '2026-10', '2026-11'));
    assert.deepEqual(await uygula(kapali, m, false), rows);
  });

  it('yalnızca seçilen uyarı kapanır; aynı fişin üçüncü kaydı gelince uyarı geri döner', async () => {
    const [mukerrer] = kontrolMaddeleri(rows);
    const kapali = await uygula(rows, [mukerrer!]);
    assert.deepEqual(kontrolMaddeleri(kapali).map((x) => x.tur), ['vkn']);
    assert.deepEqual(kontrolMaddeleri([...kapali, fis('c')])[0]!.fisler.length, 3);
  });

  it('"Farklı Fiş, Kaydet" iki fişi de işaretler; birden çok kesin eşleşmede, olası eşleşmede ve hatada işaretlemez', async () => {
    const yazilan: string[] = [];
    const yaz = async (ids: string[]) => yazilan.push(...ids);
    const veri = (): ReceiptData => ({ firmaAdi: 'F', tarih: '10.10.2026', toplamTutar: 120, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 20, kategori: 'market', etiketler: ['proje'] });
    const kesin = (id: string) => ({ ...fis(id), mukerrer: 'kesin' as const });
    const olasi = { ...fis('o'), mukerrer: 'olasi' as const };
    const d = veri();
    await farkliFisYaz(d, [kesin('a'), olasi], yaz);
    assert.deepEqual([d.etiketler, yazilan], [[MUKERRER_DEGIL, 'proje'], ['a']]);
    for (const b of [[kesin('a'), kesin('b')], [olasi]]) {
      const x = veri();
      await farkliFisYaz(x, b, yaz);
      assert.deepEqual(x, veri());
    }
    const h = veri();
    await farkliFisYaz(h, [kesin('a')], () => Promise.reject(new Error('ağ')));
    assert.deepEqual(h, veri());
    assert.deepEqual(yazilan, ['a']);
  });

  it('mükerrerde KDV uyarısı yazılır, yalnız VKN varsa yazılmaz', () => {
    const m = kontrolMaddeleri(rows);
    assert.match(sorunDegilAciklamasi(m), /iki kez düşülür/);
    assert.doesNotMatch(sorunDegilAciklamasi(m.filter((x) => x.tur === 'vkn')), /iki kez/);
  });
});
