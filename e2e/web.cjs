// Web panelinin (web/, Next.js) uçtan uca duman testleri. Kullanım: npm run test:e2e:web
// Önce panel e2e ayarlarıyla web/out klasörüne derlenir (package.json betiği); arka uç sahtedir (mockBackend.cjs).
// Mobil uygulamanın testleri: run.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { unzipSync, strFromU8 } = require('fflate');

const { isoDate, receipt, installBackend } = require('./mockBackend.cjs');
const { startServer } = require('./server.cjs');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright bulunamadı. Kurulu bir Playwright için NODE_PATH ayarlayın (ör. NODE_PATH=$(npm root -g)).');
  process.exit(1);
}

const ROOT = path.resolve(__dirname, '..', 'web', 'out');
const PORT = 8798;
const APP = `http://localhost:${PORT}/scan/`;
const EXECUTABLE = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

async function open(browser, opts, yol = 'fisler/', viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, locale: 'tr-TR' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const backend = await installBackend(page, opts);
  await page.goto(APP + yol, { waitUntil: 'networkidle' });
  return { page, backend, errors, close: () => context.close() };
}

const gorunur = (page, metin) => page.getByText(metin).first().waitFor({ state: 'visible' });
const govde = (page) => page.locator('main').innerText();

const fisler = () => [
  receipt('a', 'MİGROS TİCARET A.Ş.', isoDate(0, 1), 337.3),
  receipt('b', 'OPET PETROLCÜLÜK A.Ş.', isoDate(0, 1), 1500, { kategori: 'akaryakıt' }),
];
// Her ay: kestiğim 1.000 KDV, gelen 300 KDV → ayın farkı 700
const efatura = (body) => {
  const kdv = body.yon === 'giden' ? 1000 : 300;
  const id = `${body.yon}${body.baslangic}`;
  return { body: { faturalar: [{ ettn: id, belgeNo: id, tarih: body.baslangic, unvan: 'ÖRNEK LTD. ŞTİ.', vkn: '1234567890', tutar: kdv * 6, paraBirimi: 'TRY', profil: 'TEMELFATURA', kdv, matrah: kdv * 5 }] } };
};

test('oturum yoksa giriş sayfası açılır', async (b) => {
  const { page, errors, close } = await open(b, { loggedOut: true });
  await page.locator('#email').waitFor();
  assert.equal(await page.getByText('Hesap oluştur').count(), 0);
  assert.deepEqual(errors, []);
  await close();
});

test('fişler listelenir ve aranır', async (b) => {
  const { page, errors, close } = await open(b, { receipts: fisler() });
  await gorunur(page, 'MİGROS TİCARET A.Ş.');
  await gorunur(page, 'OPET PETROLCÜLÜK A.Ş.');
  await page.getByRole('searchbox', { name: 'Fişlerde ara' }).fill('opet');
  await page.getByText('MİGROS TİCARET A.Ş.').first().waitFor({ state: 'hidden' });
  assert.ok((await govde(page)).includes('OPET PETROLCÜLÜK A.Ş.'));
  assert.deepEqual(errors, []);
  await close();
});

for (const [ad, viewport] of [['masaüstü', { width: 1280, height: 900 }], ['telefon', { width: 390, height: 844 }]]) {
  test(`bütün sayfalar hatasız açılır (${ad})`, async (b) => {
    const { page, errors, close } = await open(b, { receipts: fisler(), extras: [], efatura }, 'fisler/', viewport);
    const sayfalar = { efaturalar: 'ÖRNEK LTD. ŞTİ.', kdv: 'KDV Durumu', 'vergi-takvimi': 'KDV', firmalar: 'MİGROS', kategoriler: 'Kategori', butce: 'Bütçe Takibi', ayarlar: 'Ayarlar & Sistem' };
    for (const [yol, metin] of Object.entries(sayfalar)) {
      await page.goto(`${APP}${yol}/`, { waitUntil: 'networkidle' });
      await page.locator('main').getByText(metin).first().waitFor();
      assert.deepEqual(errors, [], yol);
      if (yol === 'vergi-takvimi') assert.ok(!/ba-?bs/i.test(await govde(page)), 'kaldırılan Ba-Bs formları görünmemeli');
    }
    await close();
  });
}

test('KDV: devreden tutar girilir, aradaki ay zincirlenir, kaldırılır', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [], extras: [], efatura }, 'kdv/');
  await gorunur(page, '₺700,00');
  await page.getByRole('button', { name: 'Devreden KDV Ekle' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Kaydet' }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Kaydet' }).isDisabled(), 'tutar yazılmadan kaydedilemez');
  await page.locator('#devreden-tutar').fill('5.000');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  // Geçen ay: 700 − 5.000 → 4.300 devreder; bu ay: 700 − 4.300 → 3.600 sonraki aya
  await gorunur(page, '₺3.600,00');
  let text = await govde(page);
  assert.ok(text.includes('−₺4.300,00'), text);
  assert.ok(text.includes('Sonraki Aya Devreden KDV'));
  assert.equal(backend.db.user_extras[0].kdv_devreden_ay, isoDate(-2, 1).slice(0, 7));
  await page.getByRole('button', { name: /beyannamesi: ₺5.000,00/ }).click();
  await page.getByRole('button', { name: 'Kaldır' }).click();
  await page.getByRole('button', { name: 'Devreden KDV Ekle' }).waitFor();
  text = await govde(page);
  assert.ok(text.includes('Tahmini Ödenecek KDV') && text.includes('₺700,00') && !text.includes('4.300,00'), text);
  assert.equal(backend.db.user_extras[0].kdv_devreden_ay, null);
  assert.deepEqual(errors, []);
  await close();
});

test('KDV: aradaki ayın e-Faturası alınamazsa devreden uydurulmaz', async (b) => {
  const oncekiAy = isoDate(-1, 1);
  const { page, close } = await open(b, {
    receipts: [],
    extras: [{ user_id: '11111111-1111-1111-1111-111111111111', kdv_devreden_ay: isoDate(-2, 1).slice(0, 7), kdv_devreden_tutar: 5000, son_yedek_at: null }],
    efatura: (body) => (body.baslangic === oncekiAy ? { status: 502, body: { code: 'qnb', message: 'QNB yanıt vermedi' } } : efatura(body)),
  }, 'kdv/');
  await page.getByText(/e-Faturaları alınamadığı için önceki dönemden devreden KDV hesaplanamadı/).waitFor({ timeout: 60_000 });
  const text = await govde(page);
  assert.ok(text.includes('₺700,00') && !text.includes('4.300,00'), text);
  await close();
});

test('KDV: eski fişler ayının adıyla, indirim süresi geçenler toplam dışında', async (b) => {
  const yil = new Date().getFullYear();
  const receipts = [receipt('eski', 'ESKİ FİŞ', `${yil - 3}-05-10`, 6000), receipt('gec', 'GEÇ FİŞ', isoDate(-3, 5), 600, { kdv_yuzde20: 100, toplam_kdv: 100 })];
  const { page, errors, close } = await open(b, { receipts, or: (r) => r, efatura: () => ({ body: { faturalar: [] } }) }, 'kdv/');
  await page.getByRole('button', { name: 'Önceki ay' }).click();
  await page.getByText(/tarihli fişler \(1\)/).waitFor();
  const text = await govde(page);
  assert.ok(text.includes("1 fişin KDV'si") && text.includes('indirim süresi'), text);
  assert.ok(text.includes('₺100,00'), text);
  assert.ok(!text.includes('Önceki Dönemden Devreden KDV'), 'kurulum yapılmadıysa devreden kartı yok');
  assert.deepEqual(errors, []);
  await close();
});

test('fiş işareti: toplu "KDV\'ye dahil değil" konur, süzülür, KDV hesabından çıkar', async (b) => {
  const receipts = [
    receipt('giyim', 'GİYİM MAĞAZASI', isoDate(-1, 5), 1200, { kdv_yuzde20: 200, toplam_kdv: 200, etiketler: ['faaliyet dışı'] }),
    receipt('yemek', 'YEMEK A.Ş.', isoDate(-1, 6), 600, { kdv_yuzde20: 100, toplam_kdv: 100 }),
  ];
  const { page, backend, errors, close } = await open(b, { receipts, or: (r) => r, efatura: () => ({ body: { faturalar: [] } }) });
  await gorunur(page, 'YEMEK A.Ş.');
  await page.getByRole('button', { name: 'İşaret', exact: true }).click();
  await page.getByRole('menuitemradio', { name: /Faaliyet dışı/ }).click();
  await page.keyboard.press('Escape');
  await page.getByText('YEMEK A.Ş.').first().waitFor({ state: 'hidden' });
  await page.getByRole('checkbox', { name: 'GİYİM MAĞAZASI seç' }).click({ force: true });
  await page.getByRole('button', { name: 'Faaliyet / KDV işareti' }).click();
  await page.getByRole('menuitem', { name: /^KDV'ye dahil değil/ }).click();
  await page.waitForTimeout(800);
  assert.deepEqual(backend.db.receipts.find((r) => r.id === 'giyim').etiketler, ['KDV dışı', 'faaliyet dışı'], 'önceki etiket korunmalı');
  assert.ok(!backend.db.receipts.find((r) => r.id === 'yemek').etiketler?.length, 'öbür fişe dokunulmamalı');
  await page.goto(`${APP}kdv/`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Önceki ay' }).click();
  await page.getByText(/işaretli 1 fişin KDV'si/).waitFor();
  const text = await govde(page);
  assert.ok(text.includes('₺200,00) sayılmadı') && text.includes('₺100,00'), text);
  assert.deepEqual(errors, []);
  await close();
});

test('yedek hatırlatması: yedek inince kaybolur', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: fisler(), extras: [] });
  await gorunur(page, 'Yedek alma zamanı');
  await page.getByRole('button', { name: 'Yedeklemeye Git' }).click();
  const [indirilen] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Yedek İndir/ }).click()]);
  const zip = unzipSync(new Uint8Array(fs.readFileSync(await indirilen.path())));
  const yedek = Object.keys(zip).find((n) => n.endsWith('.json'));
  assert.ok(strFromU8(zip[yedek]).includes('OPET PETROLCÜLÜK A.Ş.'));
  await gorunur(page, 'Son yedek: bugün alındı');
  assert.ok(backend.db.user_extras[0].son_yedek_at);
  await page.goto(`${APP}fisler/`, { waitUntil: 'networkidle' });
  await gorunur(page, 'OPET PETROLCÜLÜK A.Ş.');
  assert.equal(await page.getByText('Yedek alma zamanı').count(), 0);
  assert.deepEqual(errors, []);
  await close();
});

(async () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'index.html')), 'Önce derleyin: npm run test:e2e:web');
  const server = await startServer(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: EXECUTABLE });
  // E2E_ONLY=metin: yalnızca adında bu metin geçen testler
  const secilen = tests.filter((x) => !process.env.E2E_ONLY || x.name.includes(process.env.E2E_ONLY));
  let failed = 0;
  // Her test ayrı oturumda: üçü aynı anda koşar
  const sira = [...secilen];
  const isci = async () => {
    for (let t = sira.shift(); t; t = sira.shift()) {
      const started = Date.now();
      try {
        await t.fn(browser);
        console.log(`✔ ${t.name} (${Date.now() - started} ms)`);
      } catch (e) {
        failed++;
        console.log(`✖ ${t.name}\n  ${e.message.split('\n').join('\n  ')}`);
      }
    }
  };
  await Promise.all([isci(), isci(), isci()]);
  await browser.close();
  server.close();
  console.log(`\n${secilen.length - failed}/${secilen.length} geçti`);
  process.exit(failed ? 1 : 0);
})();
