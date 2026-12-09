import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { withRetry, withTimeout } from '../lib/retry';

describe('withRetry', () => {
  const noWait = async () => {};

  it('ilk denemede başarılıysa bir kez çağırır', async () => {
    let n = 0;
    assert.equal(await withRetry(async () => ++n, [10, 10], noWait), 1);
    assert.equal(n, 1);
  });

  it('geçici hatadan sonra başarılı olunca sonucu döner ve bekleme sürelerini kullanır', async () => {
    let n = 0;
    const waits: number[] = [];
    const r = await withRetry(
      async () => {
        if (++n < 3) throw new Error('Network request failed');
        return 'ok';
      },
      [2000, 5000],
      async (ms) => {
        waits.push(ms);
      },
    );
    assert.equal(r, 'ok');
    assert.deepEqual(waits, [2000, 5000]);
  });

  it('tüm denemeler başarısızsa son hatayı fırlatır', async () => {
    let n = 0;
    await assert.rejects(
      withRetry(
        async () => {
          throw new Error(`hata ${++n}`);
        },
        [1, 1],
        noWait,
      ),
      /hata 3/,
    );
  });
});

describe('withTimeout', () => {
  it('zamanında biten işlemin sonucunu döner', async () => {
    assert.equal(await withTimeout(Promise.resolve(5), 1000, 'İş'), 5);
  });

  it('askıda kalan işlemi açıklayıcı hatayla bitirir', async () => {
    await assert.rejects(withTimeout(new Promise(() => {}), 20, 'QNB e-Fatura'), /QNB e-Fatura 0 saniye içinde yanıt vermedi/);
  });
});

describe('withRetry shouldRetry', () => {
  it('yeniden denenmeyecek hatada beklemeden fırlatır; denenecek hatada tekrar dener', async () => {
    let calls = 0;
    const waits: number[] = [];
    const wait = async (ms: number) => void waits.push(ms);
    await assert.rejects(
      withRetry(async () => { calls++; throw new Error('kota'); }, [1, 2], wait, (e) => !String(e).includes('kota')),
      /kota/,
    );
    assert.equal(calls, 1);
    assert.deepEqual(waits, []);
    calls = 0;
    const v = await withRetry(async () => { if (++calls < 3) throw new Error('ağ'); return 'ok'; }, [1, 2], wait, () => true);
    assert.equal(v, 'ok');
    assert.deepEqual(waits, [1, 2]);
  });
});

