import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { efaturaFaaliyetIstemi, faaliyetDurumu, faturaKararlariniAyikla, MAX_FAALIYET, temizFaaliyet } from '../../supabase/functions/_shared/faaliyet';
import { kalemSatirlari, satirdanKalem } from '../../supabase/functions/_shared/kalemler';
import { durumEtiketi, FAALIYET_DISI, FAALIYET_KISMEN, isaretFiltresineUyar, isaretGruplari, isaretiVar, isaretle, isaretli, isaretNotlari, kismenFaaliyetDisi } from '../lib/fisIsareti';
import { faaliyetYaz, extrasOku, okumaIcinFaaliyet } from '../lib/userExtras';
import { type EFatura } from '../services/efatura/qnbEfatura';
import { faaliyetDegistir, faturaIsaretNotu, isaretDeposuKur, OTURUM_SINIRI } from '../services/efatura/faturaIsaretleri';
import { EdgeFunctionVisionAdapter } from '../services/vision/EdgeFunctionVisionAdapter';
import { parseReceiptJson } from '../services/vision/parseReceiptJson';
import { receiptJsonSchema, receiptSystemPrompt } from '../services/vision/receiptPrompt';

const FAALIYET = '561101 Lokanta faaliyetleri';

describe('Faaliyet kontrolü: ortak kurallar', () => {
  it('faaliyet metni tek satıra iner, tırnaklar atılır, boşsa null', () => {
    assert.equal(temizFaaliyet('  561101\n "Lokanta"  faaliyetleri '), '561101 Lokanta faaliyetleri');
    assert.equal(temizFaaliyet('   '), null);
    assert.equal(temizFaaliyet(5), null);
    assert.equal(temizFaaliyet('a'.repeat(500))!.length, MAX_FAALIYET);
  });

  it('durum: tamamı, bir kısmı, hiçbiri; indirim ve küçük ek kalem sonucu bozmaz', () => {
    const k = (tutar: number, faaliyetDisi?: boolean) => ({ tutar, faaliyetDisi });
    assert.equal(faaliyetDurumu([k(100, true), k(1, false), k(-20, false)]), 'tam');
    assert.equal(faaliyetDurumu([k(100, true), k(50, false)]), 'kismi');
    assert.equal(faaliyetDurumu([k(100, false)], true), 'yok');
    assert.equal(faaliyetDurumu([k(100)]), 'yok');
    assert.equal(faaliyetDurumu([], true), 'tam');
    assert.equal(faaliyetDurumu([], false), 'yok');
  });

  it('istem ve şema yalnızca faaliyet varsa değişir', () => {
    assert.ok(!receiptSystemPrompt().includes('faaliyetDisi'));
    assert.ok(receiptSystemPrompt(undefined, FAALIYET).includes(`"${FAALIYET}"`));
    assert.ok(!JSON.stringify(receiptJsonSchema()).includes('faaliyetDisi'));
    const sema = receiptJsonSchema(undefined, FAALIYET);
    assert.ok((sema.required as readonly string[]).includes('faaliyetDisi'));
    assert.ok((sema.properties.kalemler.items.required as readonly string[]).includes('faaliyetDisi'));
  });
});

describe('Faaliyet kontrolü: fiş okuma', () => {
  const yanit = (kalemler: unknown[], faaliyetDisi?: boolean) =>
    parseReceiptJson(JSON.stringify({ firmaAdi: 'X', tarih: '01.12.2026', toplamTutar: 100, kategori: 'market', kalemler, ...(faaliyetDisi === undefined ? {} : { faaliyetDisi }) }));
  const k = (ad: string, tutar: number, faaliyetDisi?: boolean) => ({ ad, miktar: 1, tutar, ...(faaliyetDisi === undefined ? {} : { faaliyetDisi }) });

  it('etiket kalemlerden çıkar', () => {
    assert.deepEqual(yanit([k('GÖMLEK', 100, true)], true).etiketler, [FAALIYET_DISI]);
    assert.deepEqual(yanit([k('GÖMLEK', 60, true), k('PİL', 40, false)], false).etiketler, [FAALIYET_KISMEN]);
    assert.equal(yanit([k('PİL', 40, false)], true).etiketler, undefined);
    assert.deepEqual(yanit([], true).etiketler, [FAALIYET_DISI]);
    assert.equal(yanit([k('GÖMLEK', 100)]).etiketler, undefined);
  });

  it('sütun yalnızca kontrol yapıldıysa yazılır ve geri okunur', () => {
    assert.ok(!('faaliyet_disi' in kalemSatirlari('r', [{ ad: 'A', miktar: 1, tutar: 1 }], 'tarama')[0]!));
    const rows = kalemSatirlari('r', [{ ad: 'A', miktar: 1, tutar: 1, faaliyetDisi: true }, { ad: 'B', miktar: 1, tutar: 1 }], 'tarama') as Record<string, unknown>[];
    assert.deepEqual(rows.map((r) => r.faaliyet_disi), [true, null]);
    assert.equal(satirdanKalem(rows[0]!).faaliyetDisi, true);
    assert.ok(!('faaliyetDisi' in satirdanKalem(rows[1]!)));
  });

  it('sunucuya giden istekte faaliyet yazar', async () => {
    let govde: Record<string, unknown> = {};
    const a = new EdgeFunctionVisionAdapter(async (_ad, { body }) => {
      govde = body;
      return { data: { text: JSON.stringify({ firmaAdi: 'X', tarih: '01.12.2026', toplamTutar: 5, kalemler: [k('OYUNCAK', 5, true)], faaliyetDisi: true }) }, error: null };
    }, async () => FAALIYET);
    const d = await a.analyzeReceipt({ base64: 'eA==', mimeType: 'image/jpeg' });
    assert.ok(String(govde.system).includes(FAALIYET));
    assert.deepEqual(d.etiketler, [FAALIYET_DISI]);
  });

  it('faaliyet alınamazsa ya da gecikirse fiş kontrolsüz okunur', async () => {
    assert.equal(await okumaIcinFaaliyet(async () => { throw new Error('ağ'); }), null);
    assert.equal(await okumaIcinFaaliyet(() => new Promise(() => {}), 10), null);
    assert.equal(await okumaIcinFaaliyet(async () => null), null);
    assert.equal(await okumaIcinFaaliyet(async () => ({ devreden: null, sonYedekAt: null, faaliyet: FAALIYET })), FAALIYET);
  });
});

describe('Kısmen faaliyet dışı işareti', () => {
  const kismen = { id: '1', etiketler: [FAALIYET_KISMEN, 'x'] };
  it('süzgeçte görünür ama tam işaretli sayılmaz', () => {
    assert.equal(isaretli(kismen, FAALIYET_DISI), false);
    assert.equal(kismenFaaliyetDisi(kismen), true);
    assert.equal(isaretiVar(kismen, FAALIYET_DISI), true);
    assert.equal(isaretFiltresineUyar(kismen, FAALIYET_DISI), true);
    assert.equal(durumEtiketi('yok'), null);
  });
  it('faaliyet dışı açılınca ya da kaldırılınca silinir', () => {
    assert.deepEqual(isaretle(kismen.etiketler, FAALIYET_DISI, true), [FAALIYET_DISI, 'x']);
    assert.deepEqual(isaretGruplari([kismen], FAALIYET_DISI, false), [{ etiketler: ['x'], ids: ['1'] }]);
    assert.deepEqual(isaretGruplari([kismen], FAALIYET_DISI, true), [{ etiketler: [FAALIYET_DISI, 'x'], ids: ['1'] }]);
  });
  it('KDV notu', () => {
    assert.match(isaretNotlari({ faaliyetKismen: 2 }).join(), /2 fişte yalnızca bazı ürünler/);
  });
});

describe('Kayıtlı faaliyet', () => {
  const client = (yanitla: (sutunlar: string) => { data?: unknown; error?: unknown }, yazilan: Record<string, unknown>[] = []) => ({
    from: () => ({
      select: (s: string) => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null, ...yanitla(s) }) }) }),
      upsert: async (row: Record<string, unknown>) => (yazilan.push(row), { error: null }),
    }),
  });
  it('sütun yoksa (011 yapılmamış) diğer kayıtlar yine okunur', async () => {
    const v = await extrasOku(client((s) => (s.includes('faaliyet') ? { error: { code: '42703', message: 'yok' } } : { data: { son_yedek_at: '2026-12-01T00:00:00Z' } })), 'u');
    assert.equal(v?.sonYedekAt, '2026-12-01T00:00:00Z');
    assert.equal(v?.faaliyet, undefined);
  });
  it('yazarken yalnızca faaliyet gönderilir', async () => {
    const yazilan: Record<string, unknown>[] = [];
    await faaliyetYaz(client(() => ({}), yazilan), 'u', ` ${FAALIYET} `);
    await faaliyetYaz(client(() => ({}), yazilan), 'u', '');
    assert.deepEqual(yazilan.map((r) => r.faaliyet), [FAALIYET, null]);
    assert.ok(yazilan.every((r) => !('kdv_devreden_ay' in r) && !('son_yedek_at' in r)));
  });
});

describe('e-Fatura kararları', () => {
  const belgeler = [
    { ettn: 'e0', satici: 'A', kalemler: [{ ad: 'GÖMLEK', tutar: 100 }, { ad: 'KARGO', tutar: 5 }] },
    { ettn: 'e1', satici: 'B', kalemler: [{ ad: 'PİL', tutar: 50 }, { ad: 'OYUNCAK', tutar: 50 }] },
    { ettn: 'e2', satici: 'C', kalemler: [{ ad: 'KÂĞIT', tutar: 10 }] },
  ];
  it('istemde tutar gitmez', () => {
    assert.ok(!efaturaFaaliyetIstemi(belgeler).includes('100'));
  });
  it('doğrulanır: tam, kısmi, hiç; bilinmeyen no ve satırlar atılır, karar gelmeyen fatura çıkmaz', () => {
    const k = faturaKararlariniAyikla(
      { kararlar: [{ no: 0, faaliyetDisi: true, disiKalemler: [] }, { no: 1, faaliyetDisi: false, disiKalemler: [1, 7, 'x'] }, { no: 9, faaliyetDisi: true, disiKalemler: [] }, null] },
      belgeler,
    );
    assert.deepEqual(k, [
      { ettn: 'e0', faaliyetDisi: true, kalemler: [0, 1] },
      { ettn: 'e1', faaliyetDisi: false, kalemler: [1] },
    ]);
    assert.deepEqual(faturaKararlariniAyikla('bozuk', belgeler), []);
  });
});

describe('e-Fatura işaret deposu', () => {
  const fatura = (ettn: string, ek: Partial<EFatura> = {}) => ({ ettn, belgeNo: ettn, tarih: '2026-12-01', unvan: 'F', vkn: '1', tutar: 120, kdv: 20, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', ...ek }) as EFatura;

  function kur(opts: { satirlar?: Record<string, unknown>[]; tabloYok?: boolean; faaliyet?: string | null; kontrol?: (e: string[], n: number) => Promise<{ ettn: string; faaliyetDisi: boolean; kalemler: number[] }[]> } = {}) {
    const satirlar = opts.satirlar ?? [];
    const istekler: string[][] = [];
    let yazmaHatasi = 0;
    const client = {
      from: () => ({
        select: () => ({ in: async (_c: string, v: string[]) => (opts.tabloYok ? { data: null, error: { code: 'PGRST205', message: 'yok' } } : { data: satirlar.filter((r) => v.includes(String(r.ettn))), error: null }) }),
        upsert: async (rows: Record<string, unknown>[], o: { ignoreDuplicates?: boolean }) => {
          for (const r of rows) {
            const i = satirlar.findIndex((s) => s.ettn === r.ettn);
            if (i < 0) satirlar.push(r);
            else if (!o.ignoreDuplicates) satirlar[i] = r;
            else yazmaHatasi++;
          }
          return { error: null };
        },
        delete: () => ({
          eq: async (c: string, v: string) => {
            for (let i = satirlar.length - 1; i >= 0; i--) if (satirlar[i]![c] === v) satirlar.splice(i, 1);
            return { error: null };
          },
        }),
      }),
    };
    const depo = isaretDeposuKur({
      client,
      faaliyetGetir: async () => (opts.faaliyet === undefined ? FAALIYET : opts.faaliyet),
      kontrolEt: async (e) => {
        istekler.push(e);
        return opts.kontrol ? opts.kontrol(e, istekler.length) : e.map((ettn) => ({ ettn, faaliyetDisi: true, kalemler: [0] }));
      },
    });
    return { depo, satirlar, istekler, client, carpisma: () => yazmaHatasi };
  }

  it('yalnız bakılmamış faturalar parça parça sorulur ve saklanır; ikinci yüklemede sorulmaz', async () => {
    const s = kur({ satirlar: [{ ettn: 'e0', faaliyet_disi: false, kalemler: [], kaynak: 'elle' }] });
    const liste = Array.from({ length: 11 }, (_, i) => fatura(`E${i}`));
    await s.depo.yukle([...liste, fatura('iade', { tip: 'IADE' }), fatura('iptal', { iptal: true })]);
    assert.deepEqual(s.istekler.map((i) => i.length), [8, 2]);
    assert.equal(s.istekler[0]![0], 'E1', 'QNB özgün ETTN ile sorulur');
    assert.ok(!s.istekler.flat().includes('E0'));
    assert.equal(s.satirlar.length, 11);
    assert.equal(s.depo.durum().isaretler.get('e0')!.faaliyetDisi, false);
    assert.equal(s.depo.durum().kalan, 0);
    await s.depo.yukle(liste);
    assert.equal(s.istekler.length, 2);
    assert.match(faturaIsaretNotu(liste, s.depo.durum().isaretler)!, /^10 gelen e-Fatura faaliyet dışı görünüyor \(KDV ₺200,00\)/);
  });

  it('kurulum yoksa ya da faaliyet yazılmamışsa sorulmaz', async () => {
    const a = kur({ tabloYok: true });
    await a.depo.yukle([fatura('e1')]);
    assert.equal(a.depo.durum().hazir, false);
    const b = kur({ faaliyet: null });
    await b.depo.yukle([fatura('e1')]);
    assert.equal(b.depo.durum().hazir, true);
    assert.equal(a.istekler.length + b.istekler.length, 0);
    assert.equal(faturaIsaretNotu([fatura('e1')], b.depo.durum().isaretler), null);
  });

  it('hata olunca durur, aynı parçayı bu oturumda yeniden sormaz', async () => {
    const s = kur({ kontrol: async () => { throw new Error('kota'); } });
    const liste = Array.from({ length: 20 }, (_, i) => fatura(`e${i}`));
    await s.depo.yukle(liste);
    assert.equal(s.istekler.length, 1);
    assert.equal(s.depo.durum().hata, 'kota');
    await s.depo.yukle(liste);
    assert.ok(!s.istekler[1]!.some((e) => s.istekler[0]!.includes(e)));
  });

  it('QNB girişi reddedildiyse bir daha denenmez', async () => {
    const s = kur({ kontrol: async () => { throw Object.assign(new Error('giriş'), { loginFailed: true }); } });
    const liste = Array.from({ length: 20 }, (_, i) => fatura(`e${i}`));
    await s.depo.yukle(liste);
    await s.depo.yukle(liste);
    assert.equal(s.istekler.length, 1);
  });

  it('kontrol kapalıyken yalnızca kayıtlı işaretler okunur', async () => {
    const s = kur({ satirlar: [{ ettn: 'e1', faaliyet_disi: true, kalemler: [], kaynak: 'elle' }] });
    await s.depo.yukle([fatura('e1'), fatura('e2')], false);
    assert.equal(s.istekler.length, 0);
    assert.equal(s.depo.durum().isaretler.size, 1);
    await s.depo.yukle([fatura('e1'), fatura('e2')]);
    assert.deepEqual(s.istekler, [['e2']]);
  });

  it('oturum sınırı', async () => {
    const s = kur();
    await s.depo.yukle(Array.from({ length: OTURUM_SINIRI + 50 }, (_, i) => fatura(`e${i}`)));
    assert.equal(s.istekler.flat().length, OTURUM_SINIRI);
  });

  it('kontrol sürerken elle verilen karar korunur', async () => {
    const s = kur({ kontrol: async (e) => { await s.depo.degistir('E1', false); return e.map((ettn) => ({ ettn, faaliyetDisi: true, kalemler: [0] })); } });
    await s.depo.yukle([fatura('e1')]);
    assert.equal(s.carpisma(), 1);
    assert.deepEqual(s.depo.durum().isaretler.get('e1'), { faaliyetDisi: false, kalemler: [], kaynak: 'elle' });
    assert.equal(s.satirlar[0]!.kaynak, 'elle');
  });

  it('çıkışta süren kontrolün sonucu yazılmaz', async () => {
    const s = kur({ kontrol: async (e) => { s.depo.temizle(); return e.map((ettn) => ({ ettn, faaliyetDisi: true, kalemler: [0] })); } });
    await s.depo.yukle([fatura('e1')]);
    assert.equal(s.satirlar.length, 0);
    assert.equal(s.depo.durum().isaretler.size, 0);
  });

  it('faaliyet değişince otomatik kararlar silinir, elle verilen kalır, ekranlar yeniden yükler', async () => {
    const s = kur({ satirlar: [{ ettn: 'e1', faaliyet_disi: true, kalemler: [0], kaynak: 'otomatik' }, { ettn: 'e2', faaliyet_disi: true, kalemler: [], kaynak: 'elle' }] });
    await s.depo.yukle([fatura('e1'), fatura('e2')]);
    assert.equal(s.istekler.length, 0);
    const once = s.depo.durum().surum;
    await faaliyetDegistir(s.client, s.depo, async () => {});
    assert.equal(s.depo.durum().surum, once + 1);
    assert.deepEqual(s.satirlar.map((r) => r.ettn), ['e2']);
    await s.depo.yukle([fatura('e1'), fatura('e2')]);
    assert.deepEqual(s.istekler, [['e1']]);
  });
});
