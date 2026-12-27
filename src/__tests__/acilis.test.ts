import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { ACILIS, ACILIS_RENK, acilisKaresi } from '../lib/acilis';

describe('açılış canlandırması', () => {
  it('ilk kare telefonun duran açılış ekranıyla aynıdır: düz renk, işaret yok', () => {
    const f = acilisKaresi(0, false);
    assert.deepEqual([f.zemin, f.gecis, f.halkaVar, f.cizgiKalinligi, f.noktaBoyu], [1, 0, 0, 0, 0]);
  });

  it('uygulama görünmeye başlayana kadar zemin tam kapalıdır (kilitliyken içerik görünmesin)', () => {
    for (let t = 0; t <= ACILIS.gorunme; t += 0.02) assert.equal(acilisKaresi(t, false).zemin, 1);
  });

  it('görünmeden önce simge yerine oturur, sonunda hiçbir şey kalmaz', () => {
    const f = acilisKaresi(ACILIS.gorunme, false);
    for (const x of [f.ayrilma, f.cizgiBoyu, f.halkaBoyu, f.noktaBoyu]) assert.ok(Math.abs(x - 1) < 0.02, String(x));
    const son = acilisKaresi(ACILIS.bitis, false);
    assert.deepEqual([son.zemin, son.logo], [0, 0]);
  });

  it('"Hareketi Azalt" açıkken simge kıpırdamaz', () => {
    for (let t = 0; t <= ACILIS.bitis; t += 0.1) {
      const f = acilisKaresi(t, true);
      assert.deepEqual([f.ayrilma, f.cizgiBoyu, f.halkaBoyu, f.noktaBoyu, f.buyume], [1, 1, 1, 1, 1]);
    }
  });

  it('duran ekranın rengi app.json ile aynıdır', () => {
    const app = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
    const [, ayar] = app.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen');
    assert.equal(ayar.backgroundColor, ACILIS_RENK.acik.duz);
    assert.equal(ayar.dark.backgroundColor, ACILIS_RENK.koyu.duz);
  });
});
