// Eski fişlerin kalemlerini okuyan fonksiyon (kalem-doldur): fotoğraf yalnızca fiş sahibinin klasöründen okunur.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

let handler;
globalThis.Deno = {
  env: { get: (k) => ({ GEMINI_API_KEY: 'g', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 's' })[k] },
  serve: (h) => { handler = h; },
};
// Adres değişkenden verilir: Deno dosyası (.ts uzantılı içe aktarmalar) uygulamanın tür denetimine girmesin
await import(new URL('../../supabase/functions/kalem-doldur/index.ts', import.meta.url).href);

const gercekFetch = globalThis.fetch;
after(() => { globalThis.fetch = gercekFetch; });
const j = (b, headers = {}) => new Response(JSON.stringify(b), { headers });

test('başka klasördeki fotoğraf okunmaz, kendi fotoğrafı okunur', async () => {
  const fis = (id, image_path) => ({ id, user_id: 'u1', image_path, firma_adi: 'X', toplam_tutar: 10, kalem_deneme: 0, kalem_durumu: null });
  const fisler = [fis('a', 'u2/x.jpg'), fis('b', 'u1/../u2/x.jpg'), fis('c', 'u1/c.jpg')];
  const indirilen = [];
  const kalemler = [];
  globalThis.fetch = async (u, init = {}) => {
    const url = new URL(u);
    if (url.pathname === '/auth/v1/user') return j({ id: 'u1', role: 'authenticated' });
    if (url.host.startsWith('generativelanguage')) {
      return j({ candidates: [{ content: { parts: [{ text: JSON.stringify({ kalemler: [{ ad: 'ÇAY', miktar: 1, birim: 'ADET', birimFiyat: 10, tutar: 10, kdvOrani: 1 }] }) }] } }] });
    }
    if (url.pathname.includes('/storage/')) {
      indirilen.push(url.pathname.split('receipt-images/')[1]);
      return new Response(new Uint8Array([1]));
    }
    if (url.pathname.endsWith('/user_extras')) return j([]);
    if (url.pathname.endsWith('/receipt_items')) {
      if (init.method === 'POST') kalemler.push(...JSON.parse(init.body));
      return j([]);
    }
    const id = url.searchParams.get('id')?.slice(3);
    const l = id ? fisler.filter((f) => f.id === id) : fisler;
    if (init.method === 'PATCH') l.forEach((f) => Object.assign(f, JSON.parse(init.body)));
    return j(l, { 'content-range': '0-0/0' });
  };
  const r = await handler(new Request('https://f.test', { method: 'POST', headers: { authorization: 'Bearer eyX' }, body: JSON.stringify({ deneme: true }) }));
  assert.equal(r.status, 200);
  assert.deepEqual(indirilen, ['u1/c.jpg']);
  assert.deepEqual(fisler.map((f) => f.kalem_durumu), ['okunamadi', 'okunamadi', 'okundu']);
  assert.equal(kalemler.length, 1);
});
