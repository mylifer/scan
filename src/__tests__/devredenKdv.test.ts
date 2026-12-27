import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { EFatura } from '../../supabase/functions/qnb-efatura/soap';
import { aySonucu, devredenHesapla, devredenNotu, netSonuc, zincirAylari } from '../lib/devredenKdv';
import { devredenYaz, extrasOku, yedekGerekli, yedekMetni } from '../lib/userExtras';

const sonuclar = (m: Record<string, number | null>) => async (ay: string) => m[ay] ?? null;

describe('önceki dönemden devreden KDV', () => {
  it('beyannamenin hemen ardından gelen ayda tutar doğrudan kullanılır, ay sorgulanmaz', async () => {
    const d = await devredenHesapla({ ay: '2026-10', tutar: 5000 }, '2026-11', async () => assert.fail('sorgulanmamalı'));
    assert.deepEqual(d, { durum: 'var', tutar: 5000, beyanAyi: '2026-10', hesaplanan: [] });
    assert.equal(netSonuc(8000, 5000), 3000);
  });

  it('aradaki aylar zincirlenir: alacak büyür, borç devredeni eritir ve sıfırın altına inmez', async () => {
    const kayit = { ay: '2026-10', tutar: 5000 };
    const s = sonuclar({ '2026-11': -1000, '2026-12': 4000.25, '2027-01': 9000 });
    const tutar = async (hedef: string) => {
      const d = await devredenHesapla(kayit, hedef, s);
      return d.durum === 'var' ? d.tutar : d.durum;
    };
    assert.equal(await tutar('2026-12'), 6000);
    assert.equal(await tutar('2027-01'), 1999.75);
    assert.equal(await tutar('2027-02'), 0);
  });

  it('kayıt yoksa, hedef ay beyanname dönemiyse ya da daha eskiyse uygulanmaz', async () => {
    assert.deepEqual(await devredenHesapla(null, '2026-11', sonuclar({})), { durum: 'yok' });
    assert.deepEqual(await devredenHesapla({ ay: '2026-10', tutar: 1 }, '2026-10', sonuclar({})), { durum: 'yok' });
    assert.equal(zincirAylari('2026-10', '2026-09'), null);
    assert.deepEqual(zincirAylari('2026-11', '2027-02'), ['2026-12', '2027-01']);
  });

  it('ara ayın verisi alınamazsa tahmin yürütülmez; çok eski kayıt reddedilir', async () => {
    const kayit = { ay: '2026-08', tutar: 100 };
    assert.deepEqual(await devredenHesapla(kayit, '2026-11', sonuclar({ '2026-09': 10 })), { durum: 'eksik', ay: '2026-10' });
    assert.deepEqual(
      await devredenHesapla(kayit, '2026-10', async () => {
        throw new Error('ağ');
      }),
      { durum: 'eksik', ay: '2026-09' },
    );
    assert.deepEqual(await devredenHesapla({ ay: '2025-01', tutar: 1 }, '2026-11', sonuclar({})), { durum: 'eski', beyanAyi: '2025-01' });
    assert.match(devredenNotu({ durum: 'eksik', ay: '2026-10' }), /Ekim 2026/);
  });
});

describe('ara ayın sonucu', () => {
  const f = (ettn: string, kdv: number) => ({ ettn, belgeNo: ettn, tarih: '2026-10-05', unvan: 'x', vkn: '1', tutar: kdv * 6, paraBirimi: 'TRY', profil: '', kdv }) as EFatura;
  it('giden − gelen; listelerden biri alınamadıysa null', async () => {
    const donem = async (yon: 'gelen' | 'giden') => ({ faturalar: yon === 'gelen' ? [f('g', 300)] : [f('s', 1000)] });
    assert.deepEqual(await aySonucu('2026-10', { fisler: async () => [], donem }), { sonuc: 700 });
    assert.equal(await aySonucu('2026-10', { fisler: async () => [], donem: async (yon) => (yon === 'gelen' ? null : { faturalar: [] }) }), null);
    // Liste geldi ama QNB eksik olabileceğini söylüyor ya da bir faturanın KDV'si bilinmiyor: sonuç kesin değil diye işaretlenir
    const eksikli = async (yon: 'gelen' | 'giden') => ({ ...(await donem(yon)), ...(yon === 'gelen' ? { uyari: 'Eksik 1 fatura bulunamadı.' } : {}) });
    assert.deepEqual(await aySonucu('2026-10', { fisler: async () => [], donem: eksikli }), { sonuc: 700, belirsiz: true });
    const { kdv: _, ...kdvsiz } = f('k', 50);
    assert.deepEqual(await aySonucu('2026-10', { fisler: async () => [], donem: async (yon) => ({ faturalar: yon === 'giden' ? [f('s', 1000), kdvsiz] : [] }) }), { sonuc: 1000, belirsiz: true });
    const d = await devredenHesapla({ ay: '2026-09', tutar: 100 }, '2026-11', async () => ({ sonuc: -20, belirsiz: true }));
    assert.deepEqual(d, { durum: 'var', tutar: 120, beyanAyi: '2026-09', hesaplanan: ['2026-10'], belirsiz: ['2026-10'] });
    assert.match(devredenNotu(d), /Kesin değil: Ekim 2026/);
  });
});

describe('user_extras', () => {
  const client = (cevap: { data?: unknown; error?: unknown }, yazilan: Record<string, unknown>[] = []) => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: cevap.data ?? null, error: cevap.error ?? null }) }) }),
      upsert: async (row: Record<string, unknown>) => {
        yazilan.push(row);
        return { data: null, error: cevap.error ?? null };
      },
    }),
  });

  it('kurulum yoksa null, satır yoksa boş, varsa sayıya çevrilmiş kayıt', async () => {
    assert.equal(await extrasOku(client({ error: { code: 'PGRST205', message: 'yok' } }), 'u'), null);
    assert.deepEqual(await extrasOku(client({}), 'u'), { devreden: null, sonYedekAt: null, faaliyet: null, haric: null });
    const v = await extrasOku(client({ data: { kdv_devreden_ay: '2026-10', kdv_devreden_tutar: '0.00', son_yedek_at: null } }), 'u');
    assert.deepEqual(v?.devreden, { ay: '2026-10', tutar: 0 });
    await assert.rejects(extrasOku(client({ error: { message: 'ağ' } }), 'u'), /ağ/);
  });

  it('devreden yazarken yedek tarihine dokunmaz; kaldırınca iki alan birlikte boşalır', async () => {
    const yazilan: Record<string, unknown>[] = [];
    await devredenYaz(client({}, yazilan), 'u', { ay: '2026-10', tutar: 12.345 });
    await devredenYaz(client({}, yazilan), 'u', null);
    assert.ok(yazilan.every((r) => !('son_yedek_at' in r)));
    assert.equal(yazilan[0]!.kdv_devreden_tutar, 12.35);
    assert.deepEqual([yazilan[1]!.kdv_devreden_ay, yazilan[1]!.kdv_devreden_tutar], [null, null]);
  });

  it('yedek hatırlatması: hiç alınmamış ya da 30 günden eski', () => {
    const now = new Date('2026-12-23T10:00:00Z');
    const e = (sonYedekAt: string | null) => ({ devreden: null, sonYedekAt });
    assert.equal(yedekGerekli(null, now), false);
    assert.equal(yedekGerekli(e(null), now), true);
    assert.equal(yedekGerekli(e('2026-12-01T10:00:00Z'), now), false);
    assert.equal(yedekGerekli(e('2026-11-20T10:00:00Z'), now), true);
    assert.equal(yedekMetni(e('2026-12-21T09:00:00Z'), now), '2 gün önce alındı');
  });
});
