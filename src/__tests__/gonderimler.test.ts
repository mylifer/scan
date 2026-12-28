import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gonderimler, gonderimOzetMetni, kdvDonemiMetni } from '../lib/gonderimler';
import type { ReceiptRecord } from '../types/receipt';

const fis = (id: string, tarih: string, at: string | null, toplam = 120, kdv = 20) =>
  ({ id, tarih, firma_adi: id, toplam_tutar: toplam, toplam_kdv: kdv, muhasebe_gonderildi_at: at, image_path: null, etiketler: [] }) as unknown as ReceiptRecord;

describe('Gönderimler', () => {
  it('gönderildiği aya ve güne göre gruplar, yeniden eskiye; bekleyen fiş girmez', () => {
    const g = gonderimler([
      fis('a', '2026-10-05', '2026-11-03T09:00:00Z'),
      fis('b', '2026-10-20', '2026-11-03T15:00:00Z'),
      fis('c', '2026-11-02', '2026-11-20T09:00:00Z'),
      fis('iade', '2026-09-02', '2026-10-05T09:00:00Z', -60, -10),
      fis('d', '2026-09-01', '2026-10-05T09:00:00Z'),
      fis('bekleyen', '2026-11-01', null),
    ]);
    assert.deepEqual(g.map((x) => [x.baslik, x.gunler.map((y) => [y.baslik, y.fisler.map((r) => r.id)])]), [
      ['Kasım 2026 Gönderimi', [['20 Kasım 2026', ['c']], ['3 Kasım 2026', ['b', 'a']]]],
      ['Ekim 2026 Gönderimi', [['5 Ekim 2026', ['iade', 'd']]]],
    ]);
    // Kasım tarihli fiş kendi ayında kalır, Ekim fişleri Ekim'e düşer
    assert.equal(kdvDonemiMetni(g[0]!), 'KDV dönemi: Ekim 2026, Kasım 2026');
    assert.equal(gonderimOzetMetni(g[1]!.ozet), '2 fiş · ₺60,00 · KDV ₺10,00');
  });

  it('ay, Türkiye saatine göre belirlenir', () => {
    assert.equal(gonderimler([fis('a', '2026-10-05', '2026-10-31T21:30:00Z')])[0]!.ay, '2026-11');
  });
});
