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

/** KDV ekranı beyan edilecek ayla açılır; testler ayı bu aydan başlayarak seçer */
async function kdvAyi(page, geri = 0) {
  const ileri = page.getByRole('button', { name: 'Sonraki ay' });
  await ileri.waitFor();
  while (await ileri.isEnabled()) await ileri.click();
  for (let i = 0; i < geri; i++) await page.getByRole('button', { name: 'Önceki ay' }).click();
}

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

/** Faaliyet kontrolü: iki gelen fatura (biri tümüyle, biri kısmen ilgisiz); islem'e göre yanıtlayan sahte QNB */
const faaliyetEfatura = (kontroller) => (body) => {
  const fatura = (ettn, unvan, kdv) => ({ ettn, belgeNo: ettn, tarih: body.baslangic, unvan, vkn: '1234567890', tutar: kdv * 6, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', kdv, matrah: kdv * 5 });
  if (body.islem === 'faaliyet') {
    kontroller.push(body);
    const karar = { gomlek: [true, [0]], karma: [false, [1]], kagit: [false, []] };
    return { body: { kararlar: body.ettnler.map((e) => ({ ettn: e, faaliyetDisi: karar[e.toLowerCase()][0], kalemler: karar[e.toLowerCase()][1] })) } };
  }
  if (body.islem === 'detay') {
    const kalem = (ad) => ({ ad, miktar: 1, birim: 'Adet', birimFiyat: 100, tutar: 100, kdvOrani: 20, kdvTutari: 20 });
    return { body: { detay: { belgeNo: body.ettn, tarih: '2026-12-01', tip: 'SATIS', profil: 'TEMELFATURA', saticiUnvan: 'SATICI A.Ş.', saticiVkn: '1', aliciUnvan: 'ALICI', aliciVkn: '2', paraBirimi: 'TRY', kalemler: [kalem('PİL'), kalem('OYUNCAK AYI')], kdvler: [{ oran: 20, matrah: 200, tutar: 40 }], araToplam: 200, iskonto: 0, kdvToplam: 40, odenecek: 240, notlar: [] } } };
  }
  return { body: { faturalar: body.yon === 'gelen' ? [fatura('GOMLEK', 'GÖMLEKÇİ A.Ş.', 200), fatura('KARMA', 'KARMA LTD. ŞTİ.', 40), fatura('KAGIT', 'KÂĞITÇI A.Ş.', 20)] : [] } };
};
const FAALIYET = '561101 Lokanta faaliyetleri';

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
    const sayfalar = { efaturalar: 'ÖRNEK LTD. ŞTİ.', kdv: 'KDV Durumu', 'vergi-takvimi': 'KDV', firmalar: 'MİGROS', kategoriler: 'Kategori', butce: 'Bütçe Takibi', giderler: 'ÖRNEK LTD. ŞTİ.', kar: 'Geçici Vergi Tahmini', 'ay-kapanisi': 'Devreden KDV girilmedi', ayarlar: 'Ayarlar & Sistem' };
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
  assert.ok(/Beyanname son günü/.test(await govde(page)), 'son güne kalan gün yazmalı');
  await kdvAyi(page);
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
  await kdvAyi(page);
  await page.getByText(/e-Faturaları alınamadığı için önceki dönemden devreden KDV hesaplanamadı/).waitFor({ timeout: 60_000 });
  const text = await govde(page);
  assert.ok(text.includes('₺700,00') && !text.includes('4.300,00'), text);
  await close();
});

test('KDV: eski fişler ayının adıyla, indirim süresi geçenler toplam dışında', async (b) => {
  const yil = new Date().getFullYear();
  const receipts = [receipt('eski', 'ESKİ FİŞ', `${yil - 3}-05-10`, 6000), receipt('gec', 'GEÇ FİŞ', isoDate(-3, 5), 600, { kdv_yuzde20: 100, toplam_kdv: 100 })];
  const { page, errors, close } = await open(b, { receipts, or: (r) => r, efatura: () => ({ body: { faturalar: [] } }) }, 'kdv/');
  await kdvAyi(page, 1);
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
  await page.getByRole('button', { name: 'İşaretle', exact: true }).click();
  await page.getByRole('menuitem', { name: /^KDV'ye dahil değil/ }).click();
  await page.waitForTimeout(800);
  assert.deepEqual(backend.db.receipts.find((r) => r.id === 'giyim').etiketler, ['KDV dışı', 'faaliyet dışı'], 'önceki etiket korunmalı');
  assert.ok(!backend.db.receipts.find((r) => r.id === 'yemek').etiketler?.length, 'öbür fişe dokunulmamalı');
  await page.goto(`${APP}kdv/`, { waitUntil: 'networkidle' });
  await kdvAyi(page, 1);
  await page.getByText(/işaretli 1 fişin KDV'si/).waitFor();
  const text = await govde(page);
  assert.ok(text.includes('₺200,00) sayılmadı') && text.includes('₺100,00'), text);
  assert.deepEqual(errors, []);
  await close();
});

test('resmi unvan: fiş formunda VKN yazılınca gösterilir ve firma adına aktarılır', async (b) => {
  const efatura = (body) => ({ body: body.islem === 'unvan' ? { unvan: 'ÖRNEK KIRTASİYE A.Ş.' } : { faturalar: [] } });
  const { page, errors, close } = await open(b, { receipts: [], efatura }, 'fisler/yeni/');
  await page.locator('#firmaAdi').fill('BAMBAŞKA LOKANTA');
  await page.locator('#vkn').fill('3900383669');
  await gorunur(page, /adına kayıtlı, firma adı ise farklı/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-unvan.png`, fullPage: true });
  await page.getByRole('button', { name: 'Firma adı yap' }).click();
  assert.equal(await page.locator('#firmaAdi').inputValue(), 'ÖRNEK KIRTASİYE A.Ş.');
  await gorunur(page, 'Resmi unvan: ÖRNEK KIRTASİYE A.Ş.');
  assert.deepEqual(errors, []);
  await close();
});

test('hatalı VKN fişin kaydını engellemez: silinir ve söylenir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] }, 'fisler/yeni/');
  await page.locator('#firmaAdi').fill('LOKANTA');
  await page.locator('#toplamTutar').fill('110');
  await page.locator('#kdvYuzde10').fill('10');
  await page.locator('#vkn').fill('3900383668');
  await gorunur(page, /VKN geçerli değil/);
  await page.getByRole('button', { name: 'Kaydet' }).first().click();
  await gorunur(page, /Fiş başarıyla kaydedildi · Hatalı VKN silindi/);
  assert.equal(backend.db.receipts[0].vkn ?? null, null);
  assert.deepEqual(errors, []);
  await close();
});

test('faaliyet: e-Faturalar kendiliğinden işaretlenir, süzülür; elle verilen karar kalıcı', async (b) => {
  const kontroller = [];
  const { page, backend, errors, close } = await open(b, { receipts: [], extras: [], tables: { efatura_isaretleri: [] }, efatura: faaliyetEfatura(kontroller) }, 'ayarlar/');
  await page.locator('#faaliyet').fill(FAALIYET);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-ayar.png`, fullPage: true });
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await gorunur(page, 'Faaliyetiniz kaydedildi.');
  assert.equal(backend.db.user_extras[0].faaliyet, FAALIYET);

  await page.goto(`${APP}efaturalar/`, { waitUntil: 'networkidle' });
  await gorunur(page, /1 gelen e-Fatura faaliyet dışı görünüyor \(KDV ₺200,00\), 1 faturada yalnızca bazı ürünler/);
  assert.equal(kontroller.length, 1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-efatura.png` });

  // Kısmen işaretli faturanın detayında ilgisiz satır belli olur
  await page.getByRole('row', { name: /KARMA LTD/ }).getByRole('button', { name: /detay/i }).click();
  await gorunur(page, 'OYUNCAK AYI');
  assert.equal(await page.getByRole('row').filter({ hasText: 'OYUNCAK AYI' }).getByText('Faaliyet dışı').count(), 1);
  assert.equal(await page.getByRole('row').filter({ hasText: 'PİL' }).getByText('Faaliyet dışı').count(), 0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-detay.png` });
  await page.getByRole('dialog').getByRole('switch').click({ force: true });
  await page.waitForTimeout(500);
  assert.equal(backend.db.efatura_isaretleri.find((r) => r.ettn === 'karma').kaynak, 'elle');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /Fatura Tipi/ }).click();
  await page.getByRole('option', { name: 'Faaliyet Dışı' }).click();
  await page.getByText('KÂĞITÇI A.Ş.').first().waitFor({ state: 'hidden' });
  await gorunur(page, 'KARMA LTD. ŞTİ.');

  // Yeniden açılınca kayıtlı kararlar okunur, yapay zekâya bir daha sorulmaz; KDV'de yalnızca not olarak görünür
  await page.goto(`${APP}kdv/`, { waitUntil: 'networkidle' });
  await gorunur(page, /2 gelen e-Fatura faaliyet dışı görünüyor \(KDV ₺240,00\)/);
  assert.equal(kontroller.length, 1);
  assert.ok((await govde(page)).includes('₺260,00'));
  assert.deepEqual(errors, []);
  await close();
});

test('faaliyet: fiş okunurken ilgisiz ürünler etiketlenir, etiket kaydetmeden kaldırılabilir', async (b) => {
  let istek = null;
  const analyze = (body) => {
    istek = body;
    return { firmaAdi: 'GİYİM MAĞAZASI', tarih: isoDate(0, 1).split('-').reverse().join('.'), toplamTutar: 120, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 20, kategori: 'giyim', faaliyetDisi: true, kalemler: [{ ad: 'GÖMLEK', miktar: 1, birim: 'ADET', birimFiyat: 120, tutar: 120, kdvOrani: 20, faaliyetDisi: true }] };
  };
  const { page, errors, close } = await open(b, { receipts: [], extras: [{ user_id: '11111111-1111-1111-1111-111111111111', faaliyet: FAALIYET }], analyze }, 'fisler/yeni/');
  await page.locator('input[type="file"]').first().setInputFiles(path.join(__dirname, 'fixtures', 'fis.jpg'));
  const etiket = page.locator('#etiketler');
  await page.waitForFunction(() => document.querySelector('#etiketler')?.value === 'faaliyet dışı');
  assert.ok(istek.system.includes(FAALIYET) && istek.schema.required.includes('faaliyetDisi'));
  await page.getByRole('switch', { name: /Faaliyet dışı/ }).click({ force: true });
  assert.equal(await etiket.inputValue(), '');
  assert.deepEqual(errors, []);
  await close();
});

test('giderler: gelen e-Fatura katılır, aynı alışveriş bir kez sayılır, firmanın kategorisi seçilir, bütçe aynı toplamı gösterir', async (b) => {
  const tarih = isoDate(0, 1);
  const f = (ettn, unvan, tutar, vkn) => ({ ettn, belgeNo: ettn, tarih, unvan, vkn, tutar, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', kdv: tutar / 6, matrah: (tutar * 5) / 6 });
  const gelen = (body) => ({ body: { faturalar: body.yon === 'gelen' && body.baslangic === tarih ? [f('E1', 'KÂĞITÇI A.Ş.', 2400, '1234567890'), f('E2', 'OPET PETROLCÜLÜK A.Ş.', 1500, '')] : [] } });
  const { page, backend, errors, close } = await open(b, { receipts: fisler(), extras: [], tables: { efatura_kategorileri: [] }, efatura: gelen }, 'giderler/');
  await gorunur(page, '₺4.237,30');
  await gorunur(page, '2 fiş + 1 e-Fatura');
  await gorunur(page, /1 alışverişin hem fişi hem e-Faturası var/);
  await page.getByRole('button', { name: 'KÂĞITÇI A.Ş. kategorisini değiştir' }).click();
  await page.getByRole('menuitem', { name: 'Ofis Gideri' }).click();
  await gorunur(page, 'KÂĞITÇI A.Ş. e-Faturaları: Ofis Gideri');
  assert.deepEqual(backend.db.efatura_kategorileri.map((r) => [r.satici, r.kategori]), [['1234567890', 'ofis gideri']]);
  await page.goto(`${APP}butce/`, { waitUntil: 'networkidle' });
  await gorunur(page, '₺4.237,30');
  await page.getByRole('row', { name: /Akaryakıt/ }).click();
  await page.waitForURL(/giderler\/\?donem=/);
  await gorunur(page, /1 gider · ₺1\.500,00/);
  assert.deepEqual(errors, []);
  await close();
});

test('muhasebeciye gönder: ay kapanışından tek pakette iner, işaretleme ancak onayla', async (b) => {
  const receipts = [receipt('x1', 'ÇİFT FİŞ', isoDate(-1, 10), 100, { fis_no: '7', vkn: '1' }), receipt('x2', 'ÇİFT FİŞ', isoDate(-1, 10), 100, { fis_no: '7', vkn: '1' })];
  const { page, backend, errors, close } = await open(b, { receipts, extras: [], or: (r) => r, efatura }, 'ay-kapanisi/');
  await gorunur(page, /fiş iki kez kaydedilmiş olabilir/);
  await gorunur(page, '2 fiş muhasebeciye gönderilmedi');
  await page.getByRole('row', { name: /iki kez kaydedilmiş/ }).getByRole('button', { name: 'Fişleri Gör' }).click();
  await page.getByRole('dialog').getByText('ÇİFT FİŞ').nth(1).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Muhasebeciye Gönder' }).click();
  await page.getByRole('checkbox', { name: 'ÇİFT FİŞ seç' }).first().click({ force: true });
  const [indirilen] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Paketi Hazırla ve İndir' }).click()]);
  const donem = isoDate(-1, 1).slice(0, 7);
  const adlar = Object.keys(unzipSync(new Uint8Array(fs.readFileSync(await indirilen.path()))));
  assert.ok(adlar.some((x) => /^Fisler_.*\.xlsx$/.test(x)), adlar.join());
  for (const x of [`e-Faturalar_Gelen_${donem}.xlsx`, `e-Faturalar_Giden_${donem}.xlsx`, `KDV_Ozeti_${donem}.xlsx`]) assert.ok(adlar.includes(x), adlar.join());
  assert.ok(backend.db.receipts.every((r) => !r.muhasebe_gonderildi_at), 'onaysız işaretlenmemeli');
  // Gün penceresinden vazgeçince soruya dönülür
  await page.getByRole('button', { name: 'Başka Bir Gün Gönderdim…' }).click();
  await page.getByRole('dialog').getByText('Gönderim Günü', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Vazgeç' }).click();
  await page.getByRole('button', { name: 'Evet, 1 Fişi İşaretle' }).click();
  await gorunur(page, '1 fiş gönderildi olarak işaretlendi');
  assert.equal(backend.db.receipts.filter((r) => r.muhasebe_gonderildi_at).length, 1);
  assert.deepEqual(errors, []);
  await close();
});

test('"Farklı Fiş, Kaydet" denince uyarı fişler sayfasında yeniden çıkmaz', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [receipt('a', 'LOKANTA', isoDate(0, 1), 110, { fis_no: '7' })], extras: [] }, 'fisler/yeni/');
  await page.locator('#firmaAdi').fill('LOKANTA');
  await page.locator('#tarih').fill(isoDate(0, 1).split('-').reverse().join('.'));
  await page.locator('#toplamTutar').fill('110');
  await page.locator('#kdvYuzde10').fill('10');
  await page.locator('#fisNo').fill('7');
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await page.getByRole('button', { name: 'Farklı Fiş, Kaydet' }).click();
  await gorunur(page, /Fiş başarıyla kaydedildi/);
  await page.getByRole('checkbox', { name: 'LOKANTA seç' }).nth(1).waitFor({ state: 'attached' });
  assert.equal(await page.getByText('Kontrol edilmesi gereken fişler').count(), 0);
  assert.equal(backend.db.receipts.filter((r) => r.etiketler?.includes('mükerrer değil')).length, 2);
  assert.deepEqual(errors, []);
  await close();
});

test('kontrol uyarısı: seçilenler "sorun değil" diye kapatılır, geri alınır, ay kapanışında da kapanır', async (b) => {
  const cift = (ad, tarih) => [1, 2].map((i) => receipt(`${ad}${i}`, ad, tarih, 100, { fis_no: '7' }));
  const receipts = [...cift('AAA', isoDate(-1, 10)), ...cift('BBB', isoDate(-1, 11)), receipt('v', 'VKNLİ', isoDate(-1, 12), 50, { vkn: '3900383668' })];
  const { page, backend, errors, close } = await open(b, { receipts, extras: [], or: (r) => r, efatura });
  const etiketli = (e) => backend.db.receipts.filter((r) => r.etiketler?.includes(e)).map((r) => r.id).sort();
  await gorunur(page, /2 grup fiş aynı tarih/);
  await page.getByRole('button', { name: 'Sorun Değil' }).click();
  const pencere = page.getByRole('dialog');
  await pencere.getByText(/^BBB/).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-sorundegil.png` });
  await pencere.getByRole('button', { name: 'Uyarıyı Kapat (2)' }).click();
  await gorunur(page, /1 grup fiş aynı tarih/);
  assert.deepEqual(etiketli('mükerrer değil'), ['AAA1', 'AAA2']);
  assert.deepEqual(etiketli('VKN kontrol edildi'), ['v']);
  await page.getByRole('button', { name: 'Geri Al' }).click();
  await gorunur(page, /2 grup fiş aynı tarih/);
  assert.deepEqual([...etiketli('mükerrer değil'), ...etiketli('VKN kontrol edildi')], []);
  // Ay kapanışında aynı karar verilir; fişler sayfasındaki uyarı da kapanır
  await page.goto(`${APP}ay-kapanisi/`, { waitUntil: 'networkidle' });
  await page.getByRole('row', { name: /iki kez kaydedilmiş/ }).getByRole('button', { name: 'Sorun Değil' }).click();
  await pencere.getByRole('button', { name: 'Uyarıyı Kapat (2)' }).click();
  await gorunur(page, 'Mükerrer fiş yok');
  await page.goto(`${APP}fisler/`, { waitUntil: 'networkidle' });
  await gorunur(page, /1 fişte VKN\/TCKN geçerli değil/);
  assert.equal(await page.getByText(/grup fiş aynı tarih/).count(), 0);
  assert.deepEqual(errors, []);
  await close();
});

test('gönderimler: ay ay listelenir, tıklanınca o ayın fişleri açılır', async (b) => {
  const ayAdi = (k) => new Date(`${isoDate(k, 15)}T12:00:00Z`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  const receipts = [
    receipt('g1', 'KASIM BİR', isoDate(-2, 5), 100, { muhasebe_gonderildi_at: `${isoDate(-1, 3)}T09:00:00Z` }),
    receipt('g2', 'KASIM İKİ', isoDate(-2, 6), 200, { muhasebe_gonderildi_at: `${isoDate(-1, 9)}T09:00:00Z` }),
    receipt('g3', 'EKİM FİŞİ', isoDate(-3, 6), 300, { muhasebe_gonderildi_at: `${isoDate(-2, 4)}T09:00:00Z` }),
    receipt('g4', 'BEKLEYEN', isoDate(0, 1), 400),
  ];
  const { page, errors, close } = await open(b, { receipts, extras: [] });
  await page.getByRole('link', { name: 'Gönderimler' }).click();
  const satir = page.getByRole('row', { name: `${ayAdi(-1)} Gönderimi` });
  await satir.getByText('₺300,00').waitFor();
  assert.equal(await page.getByRole('row', { name: / Gönderimi/ }).count(), 2);
  assert.match(await page.locator('header').first().innerText(), /Gönderimler/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-gonderimler.png` });
  await satir.click();
  await page.waitForURL(/gonderimler\/\?ay=/);
  await gorunur(page, 'KASIM BİR');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-gonderim.png` });
  const ic = await govde(page);
  assert.ok(ic.includes('KASIM İKİ') && !ic.includes('EKİM FİŞİ') && !ic.includes('BEKLEYEN'), ic);
  await page.getByRole('row', { name: /KASIM BİR/ }).click();
  await gorunur(page, /Muhasebeciye gönderildi ·/);
  assert.deepEqual(errors, []);
  await close();
});

test('gönderim günü: geç işaretlenen fişe gerçek gün verilir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [receipt('g', 'ESKİ FİRMA', isoDate(-2, 3), 100)], extras: [] });
  await page.getByRole('checkbox', { name: 'ESKİ FİRMA seç' }).click({ force: true });
  await page.getByRole('button', { name: 'Gönderildi', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Gönderim gününü seç' }).click();
  const pencere = page.getByRole('dialog');
  await pencere.getByText(/dönemine yazılır/).waitFor();
  await pencere.locator('[slot="previous"]').click();
  await pencere.getByRole('gridcell').getByText('15', { exact: true }).click();
  await pencere.getByRole('button', { name: 'Bu Günle İşaretle' }).click();
  await gorunur(page, '1 fiş gönderildi olarak işaretlendi');
  assert.equal(backend.db.receipts[0].muhasebe_gonderildi_at.slice(0, 10), isoDate(-1, 15));
  assert.deepEqual(errors, []);
  await close();
});

test('yeni fiş: birden fazla dosya sırayla okunur, kaydedince sıradaki açılır; telefon taslağı alınır', async (b) => {
  let n = 0;
  const tarih = isoDate(0, 1).split('-').reverse().join('.');
  const analyze = () => ({ firmaAdi: `FİRMA ${++n}`, tarih, toplamTutar: 100 * n, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 16.67 * n, kategori: 'market' });
  // FİRMA 2 için kullanıcı daha önce akaryakıt seçmiş
  const { page, backend, errors, close } = await open(b, { receipts: [receipt('e', 'FİRMA 2', isoDate(-2, 1), 50, { kategori: 'akaryakıt' })], extras: [], analyze }, 'fisler/yeni/');
  const foto = path.join(__dirname, 'fixtures', 'fis.jpg');
  await page.locator('input[type="file"]').setInputFiles([foto, foto]);
  await gorunur(page, 'Sıradaki Fişler (2)');
  await page.getByRole('button', { name: /^FİRMA 2/ }).first().waitFor();
  assert.equal(await page.locator('#firmaAdi').inputValue(), 'FİRMA 1');
  await page.getByRole('button', { name: 'Kaydet ve Sonrakine Geç' }).click();
  await page.waitForFunction(() => document.querySelector('#firmaAdi')?.value === 'FİRMA 2');
  // Dosya sürüklenip bırakılır: sıraya eklenir, açık form değişmez
  await page.evaluate((b64) => {
    const veri = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([veri], 'surukle.jpg', { type: 'image/jpeg' }));
    document.querySelector('#receipt-form').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, fs.readFileSync(foto).toString('base64'));
  await page.getByRole('button', { name: /^FİRMA 3/ }).first().waitFor();
  await page.getByRole('button', { name: 'Kaydet ve Sonrakine Geç' }).click();
  await page.waitForFunction(() => document.querySelector('#firmaAdi')?.value === 'FİRMA 3');
  await page.getByRole('button', { name: 'Kaydet, Yenisini Ekle' }).click();
  await page.waitForFunction(() => document.querySelector('#firmaAdi')?.value === '');
  const yeni = backend.db.receipts.filter((r) => r.id !== 'e').map((r) => [r.firma_adi, r.kategori]).sort();
  assert.deepEqual(yeni, [['FİRMA 1', 'market'], ['FİRMA 2', 'akaryakıt'], ['FİRMA 3', 'market']]);
  // Planlı taramada sunucunun okuduğu taslak
  const yol = Object.keys(Object.fromEntries(backend.storage))[0];
  backend.db.receipt_drafts.push({ id: 't1', created_at: isoDate(0, 1), image_path: yol, status: 'ready', scheduled_for: null, error: null, result: null, ham: JSON.stringify({ ...analyze(), firmaAdi: 'TELEFON FİŞİ' }) });
  await page.goto(`${APP}fisler/yeni/`, { waitUntil: 'networkidle' });
  await gorunur(page, 'Telefonunuzda onay bekleyen 1 fiş var');
  await page.getByRole('button', { name: 'Buraya Al' }).click();
  await page.waitForFunction(() => document.querySelector('#firmaAdi')?.value === 'TELEFON FİŞİ');
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await page.waitForURL(/fisler\/$/);
  await page.waitForTimeout(500);
  assert.ok(backend.db.receipts.some((r) => r.firma_adi === 'TELEFON FİŞİ'));
  assert.equal(backend.db.receipt_drafts.length, 0, 'kaydedilen taslak telefondan kalkmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('⌘K: fiş, ürün, firma ve e-Fatura aranır; toplu kategori', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: fisler(), extras: [], efatura, tables: { receipt_items: [{ id: 'k', receipt_id: 'a', ad: 'SİYAH TONER 85A' }] } }, 'efaturalar/');
  await gorunur(page, 'ÖRNEK LTD. ŞTİ.');
  const ara = page.getByRole('dialog').getByRole('searchbox');
  await page.keyboard.press('Control+k');
  await ara.fill('örnek');
  await page.getByRole('option', { name: /ÖRNEK LTD/ }).first().waitFor();
  await ara.fill('toner');
  await page.getByRole('option', { name: /MİGROS/ }).first().waitFor();
  await ara.fill('opet');
  await page.getByRole('option', { name: /OPET/ }).first().waitFor();
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/fisler\/detay\/\?id=b/);
  await gorunur(page, 'Muhasebeciye gönderilmedi');
  await page.goto(`${APP}fisler/?ara=toner`, { waitUntil: 'networkidle' });
  await gorunur(page, /içindeki ürünlerden bulundu: SİYAH TONER 85A/);
  await page.getByRole('checkbox', { name: 'MİGROS TİCARET A.Ş. seç' }).click({ force: true });
  await page.locator('main').getByRole('button', { name: 'Kategori', exact: true }).last().click();
  await page.getByRole('menuitem', { name: 'Ofis Gideri' }).click();
  await gorunur(page, '1 fiş Ofis Gideri yapıldı');
  assert.equal(backend.db.receipts.find((r) => r.id === 'a').kategori, 'ofis gideri');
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

test('kişisel kısım ve gönderilmiş fişi düzeltme: KDV yalnızca iş kısmından düşer, yeniden gönderim sorulur', async (b) => {
  const gonderim = `${isoDate(0, 1)}T09:00:00Z`;
  const kayit = receipt('a', 'KARMA MARKET', isoDate(0, 1), 230, { kdv_yuzde10: 10, kdv_yuzde20: 20, toplam_kdv: 30, muhasebe_gonderildi_at: gonderim });
  const items = [
    { id: 'k0', receipt_id: 'a', sira: 0, ad: 'DOSYA', miktar: 1, tutar: 120, kdv_orani: 20 },
    { id: 'k1', receipt_id: 'a', sira: 1, ad: 'ÇİKOLATA', miktar: 1, tutar: 55, kdv_orani: 10, faaliyet_disi: true },
    { id: 'k2', receipt_id: 'a', sira: 2, ad: 'ÇAY', miktar: 1, tutar: 55, kdv_orani: 10 },
  ];
  const { page, backend, errors, close } = await open(b, { receipts: [kayit], extras: [], or: (r, f) => (f.includes('muhasebe_gonderildi_at') ? r : []), tables: { receipt_items: items }, efatura: () => ({ body: { faturalar: [] } }) }, 'fisler/detay/?id=a');
  await gorunur(page, /Muhasebeciye gönderildi · 1 \S+ \d{4}/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-w-durum.png` });
  if (process.env.SHOT) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${process.env.SHOT}-w-durum-dar.png` });
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await page.locator('label', { hasText: 'Bir kısmı kişisel' }).click();
  await page.getByRole('button', { name: 'Faaliyet dışı görünenleri seç' }).click();
  assert.equal(await page.locator('#kisisel10').inputValue(), '55,00');
  await gorunur(page, /Kişisel kısım ₺55,00; bunun ₺5,00 KDV'si düşülmeyecek/);
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await gorunur(page, 'Bu fiş muhasebeciye gönderilmişti');
  assert.deepEqual(backend.db.receipts[0].kisisel, { t0: 0, t1: 0, t10: 55, t20: 0, kalemler: [1] });
  await page.getByRole('button', { name: 'İşareti Kaldır' }).click();
  await page.waitForURL(/fisler\/$/);
  assert.equal(backend.db.receipts[0].muhasebe_gonderildi_at, null);
  await gorunur(page, 'Bir kısmı kişisel');
  await page.goto(`${APP}kdv/`, { waitUntil: 'networkidle' });
  await kdvAyi(page);
  await gorunur(page, '₺25,00');
  await gorunur(page, /kişisel kısm/);
  assert.deepEqual(errors, []);
  await close();
});

test('iade fişi eksi kaydedilir; uyuşmayan KDV sorulmadan kaydedilmez', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [receipt('a', 'MAĞAZA', isoDate(0, 1), 240, { kdv_yuzde20: 40, toplam_kdv: 40 })], extras: [], or: (r, f) => (f.includes('muhasebe_gonderildi_at') ? r : []), efatura: () => ({ body: { faturalar: [] } }) }, 'fisler/yeni/');
  await page.locator('#firmaAdi').fill('MAĞAZA İADE');
  await page.locator('#tarih').fill(isoDate(0, 1).split('-').reverse().join('.'));
  await page.locator('#toplamTutar').fill('-120');
  await page.locator('#kdvYuzde20').fill('30');
  const kaydet = page.getByRole('button', { name: 'Kaydet', exact: true });
  await kaydet.click();
  await gorunur(page, /Toplam tutar eksi olamaz/);
  await page.locator('#toplamTutar').fill('120');
  await page.locator('label', { hasText: 'İade fişi' }).click();
  await kaydet.click();
  await gorunur(page, 'Tutarlar uyuşmuyor');
  await page.getByRole('button', { name: 'Düzelt' }).click();
  assert.equal(backend.db.receipts.length, 1);
  await page.locator('#kdvYuzde20').fill('20');
  await kaydet.click();
  await page.waitForURL(/fisler\/$/);
  const y = backend.db.receipts.find((r) => r.id !== 'a');
  assert.deepEqual([y.toplam_tutar, y.kdv_yuzde20], [-120, -20]);
  await gorunur(page, '-₺120,00');
  await page.goto(`${APP}kdv/`, { waitUntil: 'networkidle' });
  await kdvAyi(page);
  await gorunur(page, '₺20,00');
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
