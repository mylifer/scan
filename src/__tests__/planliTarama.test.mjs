// Sunucuda planlı tarama (planli-tarama fonksiyonu): sahte veritabanı, Gemini ve Expo bildirim servisiyle.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

let handler;
globalThis.Deno = {
  env: { get: (k) => ({ GEMINI_API_KEY: 'g', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 's' })[k] },
  serve: (h) => { handler = h; },
};
// Adres değişkenden verilir: Deno dosyası (.ts uzantılı içe aktarmalar) uygulamanın tür denetimine girmesin
await import(new URL('../../supabase/functions/planli-tarama/index.ts', import.meta.url).href);

const gercekFetch = globalThis.fetch;
const gercekBekle = globalThis.setTimeout;
let taslaklar, cihazlar, bildirimler, istekler, gemini;
const j = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers });
const uygun = (t, sp) => {
  for (const [k, v] of sp) {
    if (k === 'id' && v !== `eq.${t.id}`) return false;
    if (k === 'user_id' && v !== `eq.${t.user_id}`) return false;
    if (k === 'status' && v !== `eq.${t.status}`) return false;
    if ((k === 'istek' || k === 'ham') && t[k] == null) return false;
    if (k === 'scheduled_for' && !(t.scheduled_for && t.scheduled_for <= v.slice(4))) return false;
    if (k === 'or' && !(t.status === 'scheduled' || (t.status === 'processing' && t.islem_at < v.match(/lt\."([^"]+)"/)[1]))) return false;
  }
  return true;
};

beforeEach(() => {
  bildirimler = [];
  istekler = 0;
  cihazlar = [{ user_id: 'u1', token: 'ExponentPushToken[a]' }];
  gemini = () => ({ firmaAdi: 'X', toplamTutar: 1 });
  // İstekler arası bekleme testte geçilir
  globalThis.setTimeout = (f, ms, ...a) => gercekBekle(f, ms >= 1000 && ms <= 4000 ? 0 : ms, ...a);
  globalThis.fetch = async (u, init = {}) => {
    const url = new URL(u);
    const m = init.method ?? 'GET';
    if (url.host === 'exp.host') {
      const l = JSON.parse(init.body);
      bildirimler.push(...l);
      return j({ data: l.map((x) => (x.to.includes('silinmis') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok' })) });
    }
    if (url.host.startsWith('generativelanguage')) {
      const r = gemini(++istekler, JSON.parse(init.body));
      return r.status ? j({ error: { message: 'x' } }, r.status) : j({ candidates: [{ content: { parts: [{ text: JSON.stringify(r) }] } }] });
    }
    if (url.pathname.includes('/rpc/')) return j(JSON.parse(init.body).p_gizli === 'dogru');
    if (url.pathname.includes('/storage/')) return new Response(new Uint8Array([1, 2]));
    if (url.pathname.includes('bildirim_cihazlari')) {
      if (m === 'DELETE') cihazlar = cihazlar.filter((c) => `eq.${c.token}` !== url.searchParams.get('token'));
      return j(cihazlar.filter((c) => `eq.${c.user_id}` === url.searchParams.get('user_id')));
    }
    const l = taslaklar.filter((t) => uygun(t, url.searchParams));
    if (m === 'PATCH') l.forEach((t) => Object.assign(t, JSON.parse(init.body)));
    return j(l, 200, { 'content-range': `0-0/${l.length}` });
  };
});

const gecmis = (dk = 1) => new Date(Date.now() - dk * 60_000).toISOString();
const taslak = (id, x = {}) => ({ id, user_id: 'u1', image_path: `u1/drafts/${id}.jpg`, status: 'scheduled', scheduled_for: gecmis(), deneme: 0, islem_at: null, ham: null, istek: { system: 'kurallar', user: 'oku', schema: {} }, ...x });
const cagir = async (gizli = 'dogru') => {
  const r = await handler(new Request('https://f.test', { method: 'POST', headers: { 'x-kalem-cron': gizli }, body: '{}' }));
  return { status: r.status, body: await r.json() };
};

test('yanlış anahtar reddedilir', async () => {
  taslaklar = [taslak('a')];
  assert.equal((await cagir('yanlis')).status, 401);
  assert.equal(istekler, 0);
});

test('zamanı gelenler okunur, gelecektekiler ve uygulamanın okuyacakları beklenir, tek bildirim gider', async () => {
  cihazlar.push({ user_id: 'u1', token: 'ExponentPushToken[silinmis]' });
  taslaklar = [taslak('a'), taslak('b', { status: 'processing', islem_at: gecmis(20) }), taslak('c', { scheduled_for: new Date(Date.now() + 3600_000).toISOString() }), taslak('d', { istek: null }), taslak('e', { status: 'processing', islem_at: gecmis(1) })];
  const { body } = await cagir();
  assert.deepEqual(body, { okundu: 2, hata: 0, ertelendi: 0, bildirim: 1 });
  assert.deepEqual(taslaklar.map((t) => t.status), ['ready', 'ready', 'scheduled', 'scheduled', 'processing']);
  assert.ok(taslaklar[0].ham.includes('firmaAdi') && taslaklar[0].istek === null && taslaklar[0].scheduled_for === null);
  assert.equal(bildirimler[0].body, '2 fiş okundu, onayınızı bekliyor.');
  assert.deepEqual(bildirimler[0].data, { kind: 'planli-tarama' });
  assert.deepEqual(cihazlar.map((c) => c.token), ['ExponentPushToken[a]']);
});

test('kota dolunca kalanlar ertelenir, deneme hakkı yanmaz, boş bildirim gitmez', async () => {
  gemini = () => ({ status: 429 });
  taslaklar = [taslak('a'), taslak('b')];
  assert.deepEqual((await cagir()).body, { okundu: 0, hata: 0, ertelendi: 2, bildirim: 0 });
  assert.equal(istekler, 4, 'yalnızca ilk fişte dört model denenmeli');
  assert.ok(taslaklar.every((t) => t.status === 'scheduled' && t.deneme === 0 && t.scheduled_for > new Date().toISOString() && t.istek));
  assert.equal(bildirimler.length, 0);
});

test('okunamayan fiş üçüncü denemede bildirilir; başka kullanıcının fotoğrafı okunmaz', async () => {
  gemini = () => ({ status: 400 });
  taslaklar = [taslak('a'), taslak('b', { deneme: 2 }), taslak('c', { deneme: 2, image_path: 'u2/drafts/x.jpg' })];
  await cagir();
  assert.deepEqual(taslaklar.map((t) => [t.status, t.deneme]), [['scheduled', 1], ['failed', 3], ['failed', 3]]);
  assert.equal(istekler, 2);
  assert.equal(bildirimler.length, 0, 'yeniden denenecek fiş varken beklenir');
  taslaklar[0].deneme = 2;
  await cagir();
  assert.equal(bildirimler[0].body, '1 fiş okunamadı.');
});

test('temizlik', () => {
  globalThis.fetch = gercekFetch;
  globalThis.setTimeout = gercekBekle;
});
