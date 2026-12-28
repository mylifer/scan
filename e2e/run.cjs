// Uçtan uca (tarayıcı) duman testleri. Kullanım: npm run test:e2e
// Önce web sürümü e2e ayarlarıyla dist-e2e/ klasörüne derlenir (package.json betiği), sonra bu dosya
// sahte Supabase/Gemini ile ana akışları dener. Playwright gerekir (NODE_PATH ile ya da kurulu olarak).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { unzipSync, strFromU8 } = require('fflate');

const { isoDate, receipt, installBackend, session } = require('./mockBackend.cjs');
const { startServer } = require('./server.cjs');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright bulunamadı. Kurulu bir Playwright için NODE_PATH ayarlayın (ör. NODE_PATH=$(npm root -g)).');
  process.exit(1);
}

const ROOT = path.resolve(__dirname, '..', 'dist-e2e');
const [PARCA, PARCA_SAYISI] = (process.env.E2E_PARCA || '1/1').split('/').map(Number);
const PORT = 8799 + PARCA;
const APP = `http://localhost:${PORT}/scan/`;
const PHOTO = fs.readFileSync(path.join(__dirname, 'fixtures', 'fis.jpg'));
const EXECUTABLE = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

async function open(browser, opts, urlSuffix = '', viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const backend = await installBackend(page, { photo: PHOTO, ...opts });
  await page.goto(APP + urlSuffix, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  return { page, backend, errors, close: () => context.close() };
}

// Ana sayfa bu ayla açılır. Fiş listesi, toplu işlemler ve arama "Fişler" ekranında: bu ayın fişleriyle açılır
async function ayinFisleri(page) {
  await page.getByText('Dönemin Fişleri', { exact: true }).click();
  await page.waitForTimeout(1200);
}
/** Arkadaki ekranlar da DOM'da durur: yalnızca görünen metin */
const gorunen = (page) => page.evaluate(() => document.body.innerText);
const ARAMA = 'Firma, ürün, tutar, etiket ya da not ara';

const thisMonth = () => [
  receipt('a', 'MİGROS TİCARET A.Ş.', isoDate(0, 1), 337.3, { image_path: 'u/a.jpg' }),
  receipt('b', 'OPET PETROLCÜLÜK A.Ş.', isoDate(0, 1), 1500, { kategori: 'akaryakıt', image_path: 'u/b.jpg' }),
  receipt('c', 'KÖFTECİ YUSUF', isoDate(-1, 10), 420, { kategori: 'restoran' }),
  receipt('d', 'ESKİ AY FİRMASI', isoDate(-2, 5), 77),
];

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

test('ana sayfa: bu ayın toplamı, yapılacaklar ve son eklenen 5 fiş; dönemin fişleri tek listede', async (b) => {
  const { page, errors, close } = await open(b, { receipts: thisMonth() });
  let text = await gorunen(page);
  assert.ok(text.includes('1.837,30'), 'bu ayın toplamı 1.837,30 olmalı');
  assert.ok(text.includes('YAPILACAKLAR') && text.includes('4 fiş henüz gönderilmedi') && text.includes('Kapanışı'), text);
  assert.ok(text.includes('SON EKLENENLER') && text.includes('KÖFTECİ YUSUF'), 'son eklenenler bütün aylardan');
  assert.ok(!text.includes('ÖNE ÇIKANLAR') && !text.includes('SON 12 AY'), 'grafik ve dökümler Raporlar ekranında');
  await ayinFisleri(page);
  text = await gorunen(page);
  assert.ok(text.includes('MİGROS TİCARET A.Ş.') && text.includes('OPET PETROLCÜLÜK A.Ş.'), 'bu ayın fişleri görünmeli');
  assert.ok(!text.includes('KÖFTECİ YUSUF'), 'geçen ayın fişi görünmemeli');
  await page.getByText('Süzgeçleri Temizle').click();
  await page.waitForTimeout(400);
  assert.ok((await gorunen(page)).includes('KÖFTECİ YUSUF'), 'süzgeç kalkınca bütün fişler');
  assert.deepEqual(errors, []);
  await close();
});

test('raporlar: önceki ayla kategori kıyası, kategoriye dokununca giderler süzülür', async (b) => {
  const { page, errors, close } = await open(b, { receipts: thisMonth() });
  await page.getByText('Raporlar', { exact: true }).click();
  await page.waitForTimeout(1500);
  let text = await gorunen(page);
  assert.ok(text.includes('ÖNE ÇIKANLAR'), 'özet bölümü görünmeli');
  assert.ok(text.includes('Akaryakıt harcaması geçen ay yoktu'), 'yeni kategori söylenmeli');
  assert.ok(!text.includes('En çok harcama'), 'her firmanın tek fişi varken firma cümlesi yok');
  await page.getByText('Akaryakıt', { exact: true }).last().click();
  await page.waitForTimeout(1500);
  text = await gorunen(page);
  assert.ok(text.includes('1 GİDER · ₺1.500,00'), text);
  assert.deepEqual(errors, []);
  await close();
});

test('giderler: gelen e-Faturalar katılır, aynı alışveriş bir kez sayılır, firmanın kategorisi seçilir', async (b) => {
  const bugun = isoDate(0, 1);
  const f = (ettn, unvan, tutar, vkn) => ({ ettn, belgeNo: ettn, tarih: bugun, unvan, vkn, tutar, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', kdv: tutar / 6, matrah: (tutar * 5) / 6 });
  const efatura = (body) => ({ body: { faturalar: body.yon === 'gelen' && body.baslangic.slice(0, 7) === bugun.slice(0, 7) ? [f('E1', 'KÂĞITÇI A.Ş.', 2400, '1234567890'), f('E2', 'OPET PETROLCÜLÜK A.Ş.', 1500, '')] : [] } });
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth(), extras: [], tables: { efatura_kategorileri: [] }, efatura });
  let text = await gorunen(page);
  // 1.837,30 fiş + 2.400 fatura; OPET faturası fişiyle aynı alışveriş
  assert.ok(text.includes('₺4.237,30') && text.includes('2 fiş + 1 e-Fatura'), text);
  await page.getByText('Giderler', { exact: true }).click();
  await page.waitForTimeout(1500);
  text = await gorunen(page);
  assert.ok(text.includes('3 GİDER · ₺4.237,30') && text.includes('bir kez sayıldı'), text);
  await page.getByText('KÂĞITÇI A.Ş.').last().click();
  await page.getByText('Kategorisini Değiştir').click();
  await page.waitForTimeout(400);
  await page.getByText('Ofis Gideri', { exact: true }).last().click();
  await page.waitForTimeout(800);
  assert.deepEqual(backend.db.efatura_kategorileri.map((r) => [r.satici, r.kategori]), [['1234567890', 'ofis gideri']]);
  assert.ok((await gorunen(page)).includes('e-Fatura · Ofis Gideri'), 'liste hemen güncellenmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('ay kapanışı: bekleyen işler listelenir; tahmini kâr hesaplanır', async (b) => {
  const ay = isoDate(-1, 10);
  const efatura = (body) => ({ body: { faturalar: [{ ettn: body.yon + body.baslangic, belgeNo: 'X', tarih: body.baslangic, unvan: 'X', vkn: '1', tutar: body.yon === 'giden' ? 1200 : 600, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', kdv: body.yon === 'giden' ? 200 : 100, matrah: body.yon === 'giden' ? 1000 : 500 }] } });
  const cift = [receipt('x1', 'ÇİFT FİŞ', ay, 100, { fis_no: '7', vkn: '1' }), receipt('x2', 'ÇİFT FİŞ', ay, 100, { fis_no: '7', vkn: '1' })];
  const { page, backend, errors, close } = await open(b, { receipts: cift, extras: [], efatura, or: (r) => r }, 'ay-kapanisi');
  const text = await gorunen(page);
  assert.ok(/fiş iki kez kaydedilmiş olabilir/.test(text) && text.includes('2 fiş muhasebeciye gönderilmedi') && text.includes('Devreden KDV girilmedi'), text);
  await page.getByText(/iki kez kaydedilmiş/).click();
  await page.getByText('Fişleri Gör', { exact: true }).click();
  await page.waitForTimeout(800);
  assert.equal(await page.getByText('ÇİFT FİŞ').filter({ visible: true }).count(), 2, 'mükerrer olabilecek iki fiş');
  // Sorun değil: uyarı kapanır, karar fişlerde saklanır
  await page.goBack();
  await page.waitForTimeout(800);
  await page.getByText(/iki kez kaydedilmiş/).click();
  await page.waitForTimeout(400);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-m-sorundegil.png` });
  await page.getByText('Sorun Değil', { exact: true }).click();
  await page.waitForTimeout(1500);
  assert.match(await gorunen(page), /Mükerrer fiş yok/);
  assert.ok(backend.db.receipts.every((r) => r.etiketler.includes('mükerrer değil')));
  await page.goto(`${APP}kar`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const n = new Date().getMonth() + 1;
  const fisAyi = ay.slice(0, 4) === isoDate(0, 1).slice(0, 4) ? 2 * (100 - 16.67) : 0;
  const kar = (n * 500 - fisAyi).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  assert.ok((await gorunen(page)).includes(`₺${kar}`), `${kar} bekleniyor`);
  assert.deepEqual(errors, []);
  await close();
});

test('muhasebeciye gönder: seçilenler, e-Faturalar ve KDV özeti tek pakette; işaretleme ancak onayla', async (b) => {
  const efatura = (body) => ({ body: { faturalar: [{ ettn: body.yon + body.baslangic, belgeNo: 'X', tarih: body.baslangic, unvan: 'X', vkn: '1', tutar: 600, paraBirimi: 'TRY', profil: 'TEMELFATURA', tip: 'SATIS', kdv: 100, matrah: 500 }] } });
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth(), extras: [], efatura });
  await page.getByText('Muhasebeciye Gönder', { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByText('ESKİ AY FİRMASI').last().click(); // seçimden çıkar
  const hazirla = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByText('Paketi Hazırla ve Paylaş').click()]);
    return d;
  };
  let d = await hazirla();
  const donem = isoDate(-1, 1).slice(0, 7);
  const dosyalar = Object.keys(unzipSync(new Uint8Array(fs.readFileSync(await d.path()))));
  assert.ok(dosyalar.some((x) => /^Fisler_.*\.xlsx$/.test(x)) && dosyalar.filter((x) => x.startsWith('Fotograflar/')).length === 2, dosyalar.join());
  for (const x of [`e-Faturalar_Gelen_${donem}.xlsx`, `e-Faturalar_Giden_${donem}.xlsx`, `KDV_Ozeti_${donem}.xlsx`]) assert.ok(dosyalar.includes(x), x);
  await page.getByText('Henüz Göndermedim').click();
  await page.waitForTimeout(500);
  assert.ok(backend.db.receipts.every((r) => !r.muhasebe_gonderildi_at), 'onaysız işaretlenmemeli');
  d = await hazirla();
  // seçilen gün kaydedilir (en yeni fişin gününden önce olamaz)
  const gun = [isoDate(-1, 28), ...backend.db.receipts.map((r) => r.tarih)].sort().pop();
  await page.getByText('Başka Bir Gün Gönderdim…').click();
  await page.getByLabel('Gönderim günü').fill(gun.split('-').reverse().join('.'));
  await page.getByText('Bu Günle İşaretle', { exact: true }).click();
  await page.waitForTimeout(1500);
  assert.ok(backend.db.receipts.filter((r) => r.muhasebe_gonderildi_at).every((r) => r.muhasebe_gonderildi_at.slice(0, 10) === gun), 'seçilen gün kaydedilmeli');
  assert.deepEqual(backend.db.receipts.filter((r) => !r.muhasebe_gonderildi_at).map((r) => r.id), ['d'], 'yalnızca seçilenler işaretlenmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('bildirimden gelen ?ay= bağlantısı o ayın özetini açar', async (b) => {
  const prev = isoDate(-1, 10).slice(0, 7);
  const { page, errors, close } = await open(b, { receipts: thisMonth() }, `?ay=${prev}`);
  const text = await gorunen(page);
  assert.ok(text.includes('₺420,00') && !text.includes('1.837,30'), 'geçen ayın toplamı görünmeli');
  assert.ok(!page.url().includes('ay='), 'parametre temizlenmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('hızlı ay geçişinde geç dönen eski istek listeyi ezmez', async (b) => {
  const lastMonthFrom = isoDate(-1, 1);
  const { page, errors, close } = await open(b, {
    receipts: thisMonth(),
    delay: (url) => (url.searchParams.getAll('tarih').includes(`gte.${lastMonthFrom}`) ? 2500 : 0),
  });
  await page.getByLabel('Önceki ay').click();
  await page.waitForTimeout(500);
  await page.getByLabel('Önceki ay').click();
  await page.waitForTimeout(3500);
  const text = await gorunen(page);
  assert.ok(text.includes('₺77,00') && !text.includes('Geçen ay ₺77,00'), 'geç dönen geçen ay isteği iki ay önceki toplamı ezmemeli');
  assert.deepEqual(errors, []);
  await close();
});

test('arama: firma adı ve fişin içindeki ürünler', async (b) => {
  const { page, errors, close } = await open(b, { receipts: thisMonth(), tables: { receipt_items: [{ id: 'k', receipt_id: 'b', ad: 'SİYAH TONER 85A' }, { id: 'k2', receipt_id: 'a', ad: 'SÜT' }] } });
  await page.getByLabel('Fişlerde ara').click();
  await page.waitForTimeout(1200);
  const ara = page.getByPlaceholder(ARAMA);
  const firma = (ad) => page.getByText(ad).filter({ visible: true }).count();
  await ara.fill('köfte');
  await page.waitForTimeout(400);
  assert.equal(await firma('KÖFTECİ YUSUF'), 1);
  assert.equal(await firma('MİGROS TİCARET A.Ş.'), 0);
  await ara.fill('siyah toner');
  await page.getByText(/içindeki ürünlerden bulundu: SİYAH TONER 85A/).waitFor({ timeout: 5000 });
  assert.equal(await firma('OPET PETROLCÜLÜK A.Ş.'), 1, 'ürünü içeren fiş bulunmalı');
  assert.equal(await firma('KÖFTECİ YUSUF'), 0);
  assert.deepEqual(errors, []);
  await close();
});

test('elle fiş ekleme: kaydetmeden çıkış sorulur, kaydedince sorulmaz', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] });
  await page.getByText('Elle', { exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator('input[placeholder="Firma adı"]').fill('TEST LTD');
  await page.getByText('Vazgeç', { exact: true }).first().click();
  await page.waitForTimeout(600);
  assert.equal(await page.getByText('Kaydetmeden Çık').count(), 1, 'kaydedilmemiş değişiklik sorusu çıkmalı');
  await page.getByText('Vazgeç', { exact: true }).last().click();
  await page.waitForTimeout(400);
  await page.locator('input[placeholder="0,00"]').nth(0).fill('1.250');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  const saved = backend.db.receipts.find((r) => r.firma_adi === 'TEST LTD');
  assert.ok(saved, 'fiş kaydedilmeli');
  assert.equal(saved.toplam_tutar, 1250, '"1.250" bin iki yüz elli okunmalı');
  assert.equal(await page.getByText('Kaydetmeden Çık').count(), 0);
  assert.deepEqual(errors, []);
  await close();
});

test('ek alanlar ve yeni kategori: fiş no, VKN, etiket, not kaydedilir; seçicide kategori eklenir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] });
  await page.getByText('Elle', { exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator('input[placeholder="Firma adı"]').fill('KIRTASİYE DÜNYASI');
  await page.locator('input[placeholder="0,00"]').nth(0).fill('120');
  await page.locator('input[placeholder="0,00"]').nth(3).fill('20');
  await page.locator('input[placeholder="ör. 0045"]').fill('0045');
  await page.locator('input[placeholder="10 ya da 11 hane"]').fill('3900383668');
  await page.waitForTimeout(300);
  assert.ok((await page.getByText('VKN geçerli değil', { exact: false }).count()) >= 1, 'kontrol hanesi uyarısı');
  await page.locator('input[placeholder="10 ya da 11 hane"]').fill('3900383669');
  await page.locator('input[placeholder="ör. X projesi, müşteri yemeği"]').fill('Proje A, #müşteri');
  await page.locator('textarea[placeholder="Not ekleyin"]').fill('Toplantı için');
  // Kategori seçicide arayıp yeni kategori ekle
  await page.getByText('Kategori', { exact: true }).first().click();
  await page.waitForTimeout(500);
  await page.locator('input[placeholder="Ara ya da yeni kategori yaz"]').fill('Kırtasiye');
  await page.waitForTimeout(300);
  await page.getByText('“Kırtasiye” Kategorisini Ekle').click();
  await page.waitForTimeout(1000);
  assert.equal(backend.db.receipt_categories.length, 1, 'kategori veritabanına eklenmeli');
  assert.equal(backend.db.receipt_categories[0].ad, 'Kırtasiye');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  const saved = backend.db.receipts.find((r) => r.firma_adi === 'KIRTASİYE DÜNYASI');
  assert.ok(saved, 'fiş kaydedilmeli');
  assert.equal(saved.kategori, 'Kırtasiye');
  assert.equal(saved.fis_no, '0045');
  assert.equal(saved.vkn, '3900383669');
  assert.deepEqual(saved.etiketler, ['Proje A', 'müşteri']);
  assert.equal(saved.notlar, 'Toplantı için');
  // Ana sayfada etiketle aranabilir (sayfa yeniden açılır; sahte veritabanı korunur)
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.getByLabel('Fişlerde ara').click();
  await page.waitForTimeout(1200);
  await page.getByPlaceholder(ARAMA).fill('#proje');
  await page.waitForTimeout(500);
  assert.ok((await page.getByText('KIRTASİYE DÜNYASI').count()) >= 1, 'etiketle bulunmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('resmi unvan: VKN yazılınca gösterilir, firma adı farklıysa uyarır ve tek dokunuşla değişir', async (b) => {
  const sorulan = [];
  const efatura = (body) => {
    if (body.islem !== 'unvan') return { body: { faturalar: [] } };
    sorulan.push(body.vkn);
    return { body: { unvan: 'ÖRNEK KIRTASİYE SANAYİ VE TİCARET A.Ş.' } };
  };
  const { page, errors, close } = await open(b, { receipts: [], efatura });
  await page.getByText('Elle', { exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator('input[placeholder="Firma adı"]').fill('BAMBAŞKA LOKANTA');
  await page.locator('input[placeholder="10 ya da 11 hane"]').fill('3900383668');
  await page.waitForTimeout(400);
  assert.deepEqual(sorulan, [], 'hatalı numara sorulmaz');
  await page.locator('input[placeholder="10 ya da 11 hane"]').fill('3900383669');
  await page.getByText(/adına kayıtlı, firma adı ise farklı/).waitFor();
  if (process.env.SHOT) { await page.getByText('Firma adı yap').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT}-unvan.png` }); }
  await page.getByText('Firma adı yap').click();
  assert.equal(await page.locator('input[placeholder="Firma adı"]').inputValue(), 'ÖRNEK KIRTASİYE SANAYİ VE TİCARET A.Ş.');
  await page.getByText('Resmi unvan: ÖRNEK KIRTASİYE', { exact: false }).waitFor();
  assert.equal(await page.getByText('Firma adı yap').count(), 0);
  assert.deepEqual(sorulan, ['3900383669']);
  assert.deepEqual(errors, []);
  await close();
});

test('kaydetmeden çıkma: onay sorulur, vazgeçilir ya da çıkılır; kaydedince ana sayfa açılır', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] });
  const elle = async () => {
    await page.getByText('Elle', { exact: true }).click();
    await page.waitForTimeout(800);
    await page.locator('input[placeholder="Firma adı"]').fill('YARIM KALAN');
    await page.waitForTimeout(200);
  };
  await elle();
  await page.evaluate(() => history.back());
  await page.getByText('Kaydetmeden Çık', { exact: true }).waitFor({ timeout: 5000 });
  await page.getByText('Vazgeç', { exact: true }).last().click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('input[placeholder="Firma adı"]').inputValue(), 'YARIM KALAN', 'vazgeçince form durmalı');
  await page.evaluate(() => history.back());
  await page.getByText('Kaydetmeden Çık', { exact: true }).last().click({ timeout: 5000 });
  await page.waitForTimeout(1000);
  assert.match(await gorunen(page), /Dönemin Fişleri/, 'çıkınca ana sayfa görünmeli');
  assert.equal(backend.db.receipts.length, 0);
  // Kaydedince onay sorulmadan ana sayfaya dönülür (ekran boş kalmaz)
  await elle();
  await page.locator('input[placeholder="0,00"]').nth(0).fill('120');
  await page.locator('input[placeholder="0,00"]').nth(3).fill('20');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  assert.equal(backend.db.receipts.length, 1);
  assert.match(await gorunen(page), /Dönemin Fişleri/, 'kaydedince ana sayfa görünmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('gönderimler: ay ay listelenir, içindeki fişler gönderim gününe göre görünür', async (b) => {
  const ayAdi = (k) => new Date(`${isoDate(k, 15)}T12:00:00Z`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  const receipts = [
    receipt('g1', 'KASIM BİR', isoDate(-2, 5), 100, { muhasebe_gonderildi_at: `${isoDate(-1, 3)}T09:00:00Z` }),
    receipt('g2', 'KASIM İKİ', isoDate(-2, 6), 200, { muhasebe_gonderildi_at: `${isoDate(-1, 9)}T09:00:00Z` }),
    receipt('g3', 'EKİM FİŞİ', isoDate(-3, 6), 300, { muhasebe_gonderildi_at: `${isoDate(-2, 4)}T09:00:00Z` }),
    receipt('g4', 'BEKLEYEN', isoDate(0, 1), 400),
  ];
  const { page, errors, close } = await open(b, { receipts });
  await page.getByText('Gönderimler', { exact: true }).click();
  await page.waitForTimeout(1000);
  const liste = await gorunen(page);
  assert.ok(liste.indexOf(`${ayAdi(-1)} Gönderimi`) >= 0 && liste.indexOf(`${ayAdi(-1)} Gönderimi`) < liste.indexOf(`${ayAdi(-2)} Gönderimi`), liste);
  assert.match(liste, /2 fiş · ₺300,00/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-m-gonderimler.png` });
  await page.getByText(`${ayAdi(-1)} Gönderimi`, { exact: true }).click();
  await page.waitForTimeout(1000);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-m-gonderim.png` });
  const ic = await gorunen(page);
  assert.ok(ic.includes('KASIM BİR') && ic.includes('KASIM İKİ') && !ic.includes('EKİM FİŞİ') && !ic.includes('BEKLEYEN'), ic);
  await page.getByText('KASIM BİR').filter({ visible: true }).click();
  await page.waitForTimeout(1000);
  assert.match(await gorunen(page), /Muhasebeciye gönderildi/);
  assert.deepEqual(errors, []);
  await close();
});

test('mükerrer: aynı tarih, fiş no ve tutarlı fişte fotoğraflar karşılaştırılır, karar kullanıcının; hatalı VKN silinir, kaydı engellemez', async (b) => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const receipts = [receipt('m1', 'ROSE MARINE', today, 3000, { fis_no: '0046', vkn: '3900383669' })];
  const { page, backend, errors, close } = await open(b, { receipts });
  await page.getByText('Elle', { exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator('input[placeholder="Firma adı"]').fill('AZAK TURZ.');
  await page.locator('input[placeholder="0,00"]').nth(0).fill('3000');
  await page.locator('input[placeholder="0,00"]').nth(2).fill('272,73');
  await page.locator('input[placeholder="ör. 0045"]').fill('46');
  // Hatalı VKN uyarı gösterir ama kaydı durdurmaz: silinir, VKN'siz devam edilir.
  // Fiş no + tutar aynı → iki fişin fotoğrafı yan yana, karar kullanıcının
  await page.locator('input[placeholder="10 ya da 11 hane"]').fill('3900383668');
  await page.waitForTimeout(300);
  assert.ok((await page.getByText('VKN geçerli değil', { exact: false }).count()) >= 1, 'kontrol hanesi uyarısı');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  assert.ok((await page.getByText('Bu fiş daha önce kaydedilmiş olabilir', { exact: true }).count()) >= 1, 'karşılaştırma penceresi');
  assert.ok((await page.getByText('Kayıtlı fiş', { exact: true }).count()) >= 1, 'kayıtlı fişin fotoğrafı gösterilmeli');
  await page.getByText('Aynı Fiş, Kaydetme', { exact: true }).click();
  await page.waitForTimeout(500);
  assert.equal(backend.db.receipts.length, 1, 'aynı fiş denince kaydedilmemeli');
  // Fotoğraflar farklıysa farklı fiştir: kullanıcı kaydeder
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  await page.getByText('Farklı Fiş, Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  const saved = backend.db.receipts.find((r) => r.firma_adi === 'AZAK TURZ.');
  assert.ok(saved, 'farklı fiş denince kaydedilmeli');
  assert.equal(saved.vkn ?? null, null, 'hatalı VKN kaydedilmemeli');
  assert.ok(backend.db.receipts.every((r) => r.etiketler?.includes('mükerrer değil')), 'cevap saklanmalı, uyarı yeniden çıkmasın');
  assert.ok((await page.getByText('Hatalı VKN silindi', { exact: false }).count()) >= 1, 'VKN silindiği söylenmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('kategoriler: kendi kategorisini yeniden adlandırınca fişleri de taşınır', async (b) => {
  const receipts = [receipt('k1', 'A KIRTASİYE', isoDate(0, 1), 50, { kategori: 'Kırtasiye' })];
  const { page, backend, errors, close } = await open(b, { receipts, categories: ['Kırtasiye'] });
  await page.getByRole('tab', { name: /Ayarlar/ }).click();
  await page.waitForTimeout(800);
  await page.getByText('Kategoriler', { exact: true }).click();
  await page.waitForTimeout(1000);
  assert.ok((await page.getByText('Sağlık', { exact: true }).count()) >= 1, 'yeni hazır kategoriler listede');
  // Ana sayfanın kategori bölümü de yığında açık kalır: Kategoriler ekranındaki satır sonuncusudur
  await page.getByText('Kırtasiye', { exact: true }).last().click();
  await page.waitForTimeout(400);
  await page.getByText('Yeniden Adlandır', { exact: true }).click();
  await page.waitForTimeout(400);
  await page.locator('input[value="Kırtasiye"]').fill('Ofis Malzemesi');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  assert.equal(backend.db.receipt_categories[0].ad, 'Ofis Malzemesi');
  assert.equal(backend.db.receipts[0].kategori, 'Ofis Malzemesi', 'fiş yeni ada taşınmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('aylık bütçe: "15.000" on beş bin olarak kaydedilir', async (b) => {
  const { page, close } = await open(b, { receipts: thisMonth() });
  await page.getByRole('tab', { name: /Ayarlar/ }).click();
  await page.waitForTimeout(800);
  await page.getByText('Aylık Bütçe').click();
  await page.waitForTimeout(800);
  await page.keyboard.type('15.000');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(800);
  // Ayarlar modalı ve arkadaki ana sayfa (bütçe çubuğu) aynı tutarı gösterir
  assert.ok((await page.getByText('₺15.000,00').count()) >= 1, '₺15.000,00 görünmeli');
  assert.equal(await page.getByText('₺15,00', { exact: true }).count(), 0, '15 TL olarak kaydedilmemeli');
  await close();
});

test('vergi takvimi: önümüzdeki son günler, muhtasar isteğe bağlı', async (b) => {
  const { page, errors, close } = await open(b, { receipts: thisMonth() });
  await page.getByRole('tab', { name: /Ayarlar/ }).click();
  await page.waitForTimeout(800);
  await page.getByText('Vergi Takvimi').click();
  await page.waitForTimeout(800);
  const text = await page.locator('body').innerText();
  assert.ok(text.includes('KDV beyannamesi ve ödemesi'), 'KDV son günleri görünmeli');
  assert.ok(text.includes('Geçici vergi beyannamesi ve ödemesi'), 'geçici vergi görünmeli');
  assert.ok(text.includes('VUK 18'), 'tatil kayması açıklaması görünmeli');
  assert.equal(await page.getByText('Muhtasar ve prim hizmet beyannamesi').count(), 0, 'muhtasar varsayılan gizli');
  await page.getByRole('switch').click();
  await page.waitForTimeout(400);
  assert.ok((await page.getByText('Muhtasar ve prim hizmet beyannamesi').count()) >= 11, 'açılınca 12 ayın muhtasarı görünmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('KDV: son beyannameden devreden tutar girilir, aradaki ay zincirlenir', async (b) => {
  // Her ay: kestiğim 1.000 KDV, gelen 300 KDV → ayın farkı 700
  const fatura = (yon, tarih, kdv) => ({ ettn: `${yon}${tarih}`, belgeNo: `${yon}${tarih}`, tarih, unvan: 'X', vkn: '1', tutar: kdv * 6, paraBirimi: 'TRY', profil: 'TEMELFATURA', kdv, matrah: kdv * 5 });
  const efatura = (body) => ({ body: { faturalar: [fatura(body.yon, body.baslangic, body.yon === 'giden' ? 1000 : 300)] } });
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth(), extras: [], efatura });
  assert.ok((await page.locator('body').innerText()).includes('Yedek alma zamanı'), 'yedek hatırlatması');
  await page.getByRole('tab', { name: /KDV/ }).click();
  await page.waitForTimeout(1500);
  assert.ok((await page.locator('body').innerText()).includes('700,00'), 'devredensiz sonuç 700');
  // Ekran beyan edilecek ayla açılır; bu testte zincir için bu aya geçilir
  assert.ok(/Beyanname son günü .* (gün kaldı|bugün son gün)/.test(await page.locator('body').innerText()), 'son güne kalan gün');
  while (await page.getByLabel('Sonraki ay').last().isEnabled()) {
    await page.getByLabel('Sonraki ay').last().click();
    await page.waitForTimeout(800);
  }
  await page.getByText('Son beyannamenizdeki tutarı ekleyin').click();
  await page.waitForTimeout(800);
  await page.getByLabel('Devreden KDV tutarı').fill('5.000');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(2000);
  assert.equal(backend.db.user_extras[0].kdv_devreden_tutar, 5000);
  assert.equal(backend.db.user_extras[0].kdv_devreden_ay, isoDate(-2, 1).slice(0, 7), 'varsayılan dönem iki ay önce');
  const text = await page.locator('body').innerText();
  // Geçen ay: 700 − 5.000 → 4.300 devreder; bu ay: 700 − 4.300 → 3.600 sonraki aya
  assert.ok(text.includes('−₺4.300,00') && text.includes('₺3.600,00'), text);
  assert.deepEqual(errors, []);
  await close();
});

test('faaliyet: ayarlarda yazılır; okunan fiş ve gelen e-Faturalar kendiliğinden işaretlenir', async (b) => {
  const kontroller = [];
  const bugun = isoDate(0, 1).split('-').reverse().join('.');
  const { page, backend, errors, close } = await open(b, {
    receipts: [], extras: [], tables: { efatura_isaretleri: [], receipt_items: [] }, efatura: faaliyetEfatura(kontroller),
    gemini: () => ({ firmaAdi: 'KARMA MAĞAZA', tarih: bugun, toplamTutar: 100, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 16.67, kategori: 'market', faaliyetDisi: false,
      kalemler: [{ ad: 'GÖMLEK', miktar: 1, birim: 'ADET', birimFiyat: 60, tutar: 60, kdvOrani: 20, faaliyetDisi: true }, { ad: 'PİL', miktar: 1, birim: 'ADET', birimFiyat: 40, tutar: 40, kdvOrani: 20, faaliyetDisi: false }] }),
  });
  await page.getByRole('tab', { name: /Ayarlar/ }).click();
  await page.getByText('Faaliyetim', { exact: true }).click();
  await page.waitForTimeout(800);
  await page.getByRole('textbox', { name: 'Faaliyet' }).fill(FAALIYET);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-m-ayar.png` });
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  assert.equal(backend.db.user_extras[0].faaliyet, FAALIYET);

  // e-Faturalar: üç fatura tek istekte sorulur, sonuç saklanır
  await page.getByRole('tab', { name: /e-Faturalar/ }).click();
  await page.getByText(/1 gelen e-Fatura faaliyet dışı görünüyor/).waitFor({ timeout: 10_000 });
  assert.deepEqual(kontroller.map((k) => [k.ettnler, k.faaliyet]), [[['GOMLEK', 'KARMA', 'KAGIT'], FAALIYET]]);
  assert.equal(backend.db.efatura_isaretleri.length, 3);
  assert.equal(await page.getByText(/^Faaliyet dışı · /).count(), 1);
  assert.equal(await page.getByText(/^Kısmen faaliyet dışı · /).count(), 1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-m-efatura.png` });

  // KDV: not görünür, tutar değişmez
  await page.getByRole('tab', { name: /KDV/ }).click();
  await page.getByText(/1 gelen e-Fatura faaliyet dışı görünüyor \(KDV ₺200,00\)/).last().waitFor({ timeout: 10_000 });
  assert.ok((await page.locator('body').innerText()).includes('₺260,00'), 'gelen e-Fatura KDV\'si tam sayılmalı');

  // Fiş okuma: kısmen etiketi formda görünür, kalem işaretiyle kaydedilir
  await page.getByRole('tab', { name: /Ana Sayfa/ }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Çoklu', { exact: true }).click()]);
  await chooser.setFiles([path.join(__dirname, 'fixtures', 'fis.jpg')]);
  await page.locator('input[value="kısmen faaliyet dışı"]').waitFor({ timeout: 20_000 });
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1800);
  assert.deepEqual(backend.db.receipts[0].etiketler, ['kısmen faaliyet dışı']);
  assert.deepEqual(backend.db.receipt_items.map((k) => k.faaliyet_disi), [true, false]);
  await page.getByText(/ · Kısmen faaliyet dışı · fiş /).first().waitFor({ timeout: 10_000 });
  await page.getByText('KARMA MAĞAZA').first().click();
  await page.getByText(/Faaliyet dışı görünen 1 kalemin toplamı ₺60,00/).waitFor({ timeout: 10_000 });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-m-fis.png`, fullPage: true });
  assert.deepEqual(errors, []);
  await close();
});

test('giriş ekranında yeni hesap açma yok', async (b) => {
  const { page, close } = await open(b, { loggedOut: true });
  const text = await page.locator('body').innerText();
  assert.ok(text.includes('Giriş Yap') && !text.includes('Hesap Oluştur'));
  await close();
});

test('e-faturalar: gelen/giden sekmeleri, özet; QNB giriş hatasında otomatik tekrar yok', async (b) => {
  const fatura = (belgeNo, unvan, tutar) => ({ ettn: belgeNo, belgeNo, tarih: isoDate(0, 1), unvan, vkn: '1234567890', tutar, paraBirimi: 'TRY', profil: 'TEMELFATURA' });
  const efatura = (body) =>
    body.yon === 'gelen'
      ? { body: { faturalar: [fatura('A1', 'ÖRNEK GIDA A.Ş.', 1753.14), fatura('A2', 'İKİNCİ LTD. ŞTİ.', 129)] } }
      : { status: 502, body: { code: 'qnb_login', message: 'QNB girişi başarısız: username.pwd.mismatch' } };
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth(), efatura });
  await page.getByRole('tab', { name: /e-Faturalar/ }).click();
  await page.waitForTimeout(1200);
  let text = await page.locator('body').innerText();
  assert.ok(text.includes('ÖRNEK GIDA A.Ş.') && text.includes('İKİNCİ LTD. ŞTİ.'), 'gelen faturalar görünmeli');
  assert.ok(text.includes('1.882,14'), 'toplam 1.882,14 olmalı');
  const gelen = backend.log.find((l) => l.startsWith('EFATURA gelen'));
  assert.match(gelen ?? '', /^EFATURA gelen \d{4}-\d{2}-01 \d{4}-\d{2}-\d{2}$/, 'bu ayın ilk ve son günü sorulmalı');
  await page.getByText('Giden', { exact: true }).click();
  await page.waitForTimeout(1000);
  text = await page.locator('body').innerText();
  assert.ok(text.includes('QNB girişi başarısız'), 'giriş hatası gösterilmeli');
  // Önceki aya geçmek QNB'ye yeniden sormamalı (hesap kilitlenmesin)
  // Fişler sekmesi de arkada açık kalır (onun da "Önceki ay" düğmesi var); e-Faturalar sonra açıldığı için sonuncusu
  await page.getByLabel('Önceki ay').last().click();
  await page.waitForTimeout(800);
  assert.equal(backend.log.filter((l) => l.startsWith('EFATURA giden')).length, 1, 'giriş hatasından sonra otomatik istek atılmamalı');
  assert.ok((await page.locator('body').innerText()).includes('elle tekrar deneyin'));
  assert.deepEqual(errors, []);
  await close();
});

test('masaüstü pano: kenar menüsü, iki sütun, e-Fatura tablosu sütuna göre sıralanır', async (b) => {
  const fatura = (belgeNo, unvan, tutar) => ({ ettn: belgeNo, belgeNo, tarih: isoDate(0, 1), unvan, vkn: '1', tutar, paraBirimi: 'TRY', profil: 'TEMELFATURA', kdv: tutar / 6, matrah: (tutar * 5) / 6 });
  const efatura = () => ({ body: { faturalar: [fatura('A1', 'KÜÇÜK LTD.', 120), fatura('A2', 'BÜYÜK A.Ş.', 9000), fatura('A3', 'ORTA A.Ş.', 600)] } });
  const { page, errors, close } = await open(b, { receipts: thisMonth(), efatura }, '', { width: 1440, height: 900 });
  // Alt sekme çubuğu yerine soldaki menü; fiş ekleme düğmeleri sayfa başlığında (alt araç çubuğu yok)
  const menu = page.getByRole('tablist');
  assert.equal(await menu.getByRole('tab').count(), 4, 'menüde dört sekme');
  for (const l of ['Fiş Tara', 'Çoklu Fotoğraf', 'Elle Fiş Ekle']) assert.equal(await page.getByText(l, { exact: true }).count(), 1, `başlıkta ${l} düğmesi`);
  assert.ok((await page.getByText('MİGROS TİCARET A.Ş.').count()) >= 1, 'fiş listesi görünmeli');
  await page.getByRole('tab', { name: /e-Faturalar/ }).click();
  await page.waitForTimeout(1500);
  assert.ok((await page.getByText('MATRAH', { exact: false }).count()) >= 1, 'tablo başlıkları görünmeli');
  const sira = async () => {
    const t = await page.locator('body').innerText();
    return ['KÜÇÜK LTD.', 'BÜYÜK A.Ş.', 'ORTA A.Ş.'].sort((x, y) => t.lastIndexOf(x) - t.lastIndexOf(y));
  };
  await page.getByLabel('Tutar sütununa göre sırala').click();
  await page.waitForTimeout(400);
  assert.deepEqual(await sira(), ['BÜYÜK A.Ş.', 'ORTA A.Ş.', 'KÜÇÜK LTD.'], 'tutar: büyükten küçüğe');
  await page.getByLabel('Tutar sütununa göre sırala').click();
  await page.waitForTimeout(400);
  assert.deepEqual(await sira(), ['KÜÇÜK LTD.', 'ORTA A.Ş.', 'BÜYÜK A.Ş.'], 'ikinci tıklama: küçükten büyüğe');
  assert.deepEqual(errors, []);
  await close();
});

test('firma adları: farklı yazımlar tek ada birleştirilir', async (b) => {
  const { page, backend, errors, close } = await open(b, {
    receipts: [
      ...thisMonth(),
      receipt('m2', 'Migros', isoDate(0, 1), 50),
      receipt('m3', 'MIGROS', isoDate(-1, 3), 60),
    ],
  });
  await page.getByRole('tab', { name: /Ayarlar/ }).click();
  await page.waitForTimeout(800);
  await page.getByText('Firma Adlarını Birleştir').click();
  await page.waitForTimeout(1200);
  assert.ok((await page.getByText('1 firmada farklı yazım bulundu').count()) === 1);
  await page.getByText('Birleştir (2 fiş)').click();
  await page.waitForTimeout(1500);
  const names = new Set(backend.db.receipts.filter((r) => r.id.startsWith('m') || r.id === 'a').map((r) => r.firma_adi));
  assert.deepEqual([...names], ['MİGROS TİCARET A.Ş.'], 'hepsi tek ad olmalı');
  assert.ok((await page.getByText('Birleştirilecek Firma Yok').count()) === 1, 'liste boşalmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('çöp kutusu: silinen fiş Son Silinenler’e gider, fotoğrafı korunur, geri alınır', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth(), schema: 5 });
  await page.getByText('OPET PETROLCÜLÜK A.Ş.').click();
  await page.waitForTimeout(1200);
  await page.getByText('Fişi Sil').first().click();
  await page.waitForTimeout(500);
  assert.ok((await page.getByText(/30 gün içinde Ayarlar’dan geri alabilirsiniz/).count()) === 1, 'onayda geri alınabilir denmeli');
  await page.getByText('Fişi Sil').last().click();
  await page.waitForTimeout(1500);
  assert.ok(!backend.db.receipts.some((r) => r.id === 'b'), 'fiş listeden çıkmalı');
  assert.equal(backend.db.receipt_trash.length, 1, 'çöp kutusuna taşınmalı');
  assert.ok(!backend.log.some((l) => l.startsWith('STORAGE DELETE')), 'fotoğraf silinmemeli');

  await page.getByRole('tab', { name: /Ayarlar/ }).click();
  await page.waitForTimeout(800);
  await page.getByText('Son Silinenler', { exact: true }).click();
  await page.waitForTimeout(1200);
  assert.ok((await page.getByText(/30 gün kaldı/).count()) === 1);
  await page.getByText('OPET PETROLCÜLÜK A.Ş.').click();
  await page.waitForTimeout(400);
  await page.getByText('Geri Al', { exact: true }).click();
  await page.waitForTimeout(1500);
  const back = backend.db.receipts.find((r) => r.id === 'b');
  assert.ok(back, 'fiş geri gelmeli');
  assert.equal(back.image_path, 'u/b.jpg', 'fotoğraf bağlantısı korunmalı');
  assert.equal(backend.db.receipt_trash.length, 0);
  assert.ok((await page.getByText('Son Silinen Yok').count()) === 1);

  // Kalıcı silme: fotoğrafı başka fiş kullanmıyorsa o da silinir
  backend.db.receipt_trash.push({ id: 'z', deleted_at: new Date().toISOString(), receipt: { ...thisMonth()[0], id: 'z', image_path: 'u/z.jpg' } });
  backend.db.receipt_trash.push({ id: 'y', deleted_at: new Date().toISOString(), receipt: { ...thisMonth()[0], id: 'y', image_path: 'u/b.jpg' } });
  await page.goBack();
  await page.waitForTimeout(600);
  await page.getByText('Son Silinenler', { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByText('Tümünü Sil').click();
  await page.waitForTimeout(300);
  await page.getByText('Tümünü Kalıcı Olarak Sil').click();
  await page.waitForTimeout(1500);
  assert.equal(backend.db.receipt_trash.length, 0);
  assert.ok(backend.log.includes('STORAGE DELETE 1'), `yalnızca sahipsiz fotoğraf silinmeli: ${backend.log.filter((l) => l.startsWith('STORAGE')).join(',')}`);
  assert.deepEqual(errors, []);
  await close();
});

test('toplu düzenleme: seçilen fişlerin kategorisi değişir, toplu silinir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth(), schema: 5 });
  await ayinFisleri(page);
  await page.getByText('Seç', { exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText('MİGROS TİCARET A.Ş.').last().click();
  await page.getByText('OPET PETROLCÜLÜK A.Ş.').last().click();
  assert.ok((await page.getByText('2 fiş seçildi').count()) === 1, 'seçim sayısı');
  assert.deepEqual(await Promise.all(['Kategori', 'İşaretle', 'Gönderildi', 'Sil'].map((ad) => page.getByRole('button', { name: ad, exact: true }).count())), [1, 1, 1, 1], 'dört toplu işlem');
  await page.getByRole('button', { name: 'Kategori', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText('Ofis Gideri', { exact: true }).last().click();
  await page.waitForTimeout(1500);
  const cats = backend.db.receipts.filter((r) => r.id === 'a' || r.id === 'b').map((r) => r.kategori);
  assert.deepEqual(cats, ['ofis gideri', 'ofis gideri']);
  assert.ok((await page.getByText('2 fiş Ofis Gideri yapıldı').count()) >= 1);

  await page.getByText('Seç', { exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText('Tümünü Seç (2)').click();
  await page.getByRole('button', { name: 'Sil', exact: true }).last().click();
  await page.waitForTimeout(300);
  await page.getByText('2 Fişi Sil').click();
  await page.waitForTimeout(2000);
  assert.equal(backend.db.receipts.filter((r) => r.id === 'a' || r.id === 'b').length, 0, 'bu ayın fişleri silinmeli');
  assert.equal(backend.db.receipt_trash.length, 2, 'çöp kutusuna gitmeli');
  assert.equal(backend.db.receipts.length, 2, 'diğer ayların fişlerine dokunulmamalı');
  assert.deepEqual(errors, []);
  await close();
});

test('masaüstü fiş tablosu: çöp simgesi onay ister, Seçimi Bitir seçimi temizler', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth(), schema: 5 }, '', { width: 1440, height: 900 });
  // Çöp simgesi onay sorar; vazgeçince fiş silinmez
  await page.getByLabel('OPET PETROLCÜLÜK A.Ş. fişini sil').click();
  await page.waitForTimeout(500);
  assert.equal(await page.getByText(/30 gün içinde Ayarlar’dan geri alabilirsiniz/).count(), 1, 'onayda geri alınabilir denmeli');
  await page.getByText('Vazgeç', { exact: true }).last().click();
  await page.waitForTimeout(500);
  assert.ok(backend.db.receipts.some((r) => r.id === 'b'), 'vazgeçince fiş silinmemeli');
  await page.getByLabel('OPET PETROLCÜLÜK A.Ş. fişini sil').click();
  await page.waitForTimeout(500);
  await page.getByText('Fişi Sil', { exact: true }).last().click();
  await page.waitForTimeout(1500);
  assert.ok(!backend.db.receipts.some((r) => r.id === 'b'), 'onaylayınca fiş silinmeli');
  assert.equal(backend.db.receipt_trash.length, 1, 'çöp kutusuna taşınmalı');
  // Seçimi Bitir eski seçimi bırakmaz: yeniden Çoklu Seç'e girince hiçbir fiş seçili değil
  await page.getByText('Çoklu Seç', { exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText('MİGROS TİCARET A.Ş.').first().click();
  await page.waitForTimeout(300);
  assert.equal(await page.getByText('1 Fiş Seçildi').count(), 1, 'bir fiş seçilmeli');
  await page.getByText('Seçimi Bitir', { exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText('Çoklu Seç', { exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.getByText('0 Fiş Seçildi').count(), 1, 'önceki seçim temizlenmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('mobil: kaydırarak silme onay ister, vazgeçince fiş kalır', async (b) => {
  const context = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const backend = await installBackend(page, { photo: PHOTO, receipts: thisMonth(), schema: 5 });
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const close = () => context.close();
  await ayinFisleri(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipeOpen = async () => {
    const row = page.getByText('MİGROS TİCARET A.Ş.').last();
    await row.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const box = await row.boundingBox();
    const y = box.y + box.height / 2;
    await touch('touchStart', 330, y);
    for (let i = 1; i <= 20; i++) {
      await touch('touchMove', 330 - i * 9, y);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd', 150, y);
    await page.waitForTimeout(600);
    if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT });
    await page.getByLabel('Sil', { exact: true }).first().click();
    await page.waitForTimeout(500);
  };
  await swipeOpen();
  assert.equal(await page.getByText(/30 gün içinde Ayarlar’dan geri alabilirsiniz/).count(), 1, 'kaydırıp Sil deyince onay sorulmalı');
  await page.getByText('Vazgeç', { exact: true }).last().click();
  await page.waitForTimeout(500);
  assert.ok(backend.db.receipts.some((r) => r.id === 'a'), 'vazgeçince fiş silinmemeli');
  await swipeOpen();
  await page.getByText('Fişi Sil', { exact: true }).last().click();
  await page.waitForTimeout(1500);
  assert.ok(!backend.db.receipts.some((r) => r.id === 'a'), 'onaylayınca fiş silinmeli');
  assert.equal(backend.db.receipt_trash.length, 1, 'çöp kutusuna taşınmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('masaüstü fiş tablosu: çöp kutusu kurulu değilse kalıcı silme uyarısı', async (b) => {
  const { page, backend, close } = await open(b, { receipts: thisMonth(), schema: 0 }, '', { width: 1440, height: 900 });
  await page.getByLabel('OPET PETROLCÜLÜK A.Ş. fişini sil').click();
  await page.waitForTimeout(500);
  assert.equal(await page.getByText('Bu fiş ve fotoğrafı kalıcı olarak silinecek.').count(), 1, 'kalıcı silme uyarısı');
  await page.getByText('Vazgeç', { exact: true }).last().click();
  await page.waitForTimeout(500);
  assert.ok(backend.db.receipts.some((r) => r.id === 'b'), 'vazgeçince fiş silinmemeli');
  await close();
});

test('muhasebeciye gönderildi: toplu ve tek tek işaretlenir, dışa aktarımda hariç tutulur', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth() });
  const monthIds = backend.db.receipts.filter((r) => r.tarih.slice(0, 7) === isoDate(0, 1).slice(0, 7)).map((r) => r.id);
  await ayinFisleri(page);
  await page.getByText('Seç', { exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText(`Tümünü Seç (${monthIds.length})`).click();
  await page.getByRole('button', { name: 'Gönderildi', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText(`Muhasebeciye Gönderildi (${monthIds.length})`).click();
  await page.waitForTimeout(1500);
  const sent = backend.db.receipts.filter((r) => monthIds.includes(r.id));
  assert.ok(sent.every((r) => r.muhasebe_gonderildi_at), 'bu ayın fişleri işaretlenmeli');
  assert.ok(backend.db.receipts.filter((r) => !monthIds.includes(r.id)).every((r) => !r.muhasebe_gonderildi_at), 'diğer aylara dokunulmamalı');
  // Dışa aktarım (Raporlar): varsayılan olarak gönderilenler hariç → aktarılacak fiş kalmaz
  await page.goBack();
  await page.waitForTimeout(1000);
  await page.getByText('Raporlar', { exact: true }).click();
  await page.waitForTimeout(1500);
  assert.ok((await page.getByText('Gönderilenleri Hariç Tut').count()) >= 1, 'hariç tut anahtarı görünmeli');
  assert.ok((await page.getByText('bütün fişleri', { exact: false }).count()) >= 1, 'hepsi gönderildi uyarısı');
  await page.goBack();
  await page.waitForTimeout(1000);
  // Tek fişin işaretini detaydan kaldır
  await page.getByText('MİGROS TİCARET A.Ş.').last().click();
  await page.waitForTimeout(1200);
  assert.match(await gorunen(page), /Muhasebeciye gönderildi\s+\d+ \S+ \d{4}/, 'durum ve gün detayın üstünde yazmalı');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-m-durum.png` });
  await page.getByLabel('Muhasebeciye gönderildi', { exact: true }).click();
  await page.waitForTimeout(1200);
  assert.match(await gorunen(page), /Muhasebeciye gönderilmedi/, 'işaret kalkınca durum da değişmeli');
  assert.equal(backend.db.receipts.find((r) => r.firma_adi === 'MİGROS TİCARET A.Ş.').muhasebe_gonderildi_at, null, 'işaret kaldırılmalı');
  // Geç işaretlenen fiş: gerçek gönderim günü seçilir; ileri gün kabul edilmez
  await page.getByText('Başka Bir Gün Gönderildi', { exact: true }).click();
  const gunAlani = page.getByLabel('Gönderim günü');
  await gunAlani.fill('01.01.2099');
  assert.ok((await page.getByText(/ileri bir tarih olamaz/).count()) >= 1);
  const migros = backend.db.receipts.find((r) => r.firma_adi === 'MİGROS TİCARET A.Ş.');
  await gunAlani.fill(migros.tarih.split('-').reverse().join('.'));
  await page.getByText('Bu Günle İşaretle', { exact: true }).click();
  await page.waitForTimeout(1200);
  assert.equal(migros.muhasebe_gonderildi_at.slice(0, 10), migros.tarih);
  assert.deepEqual(errors, []);
  await close();
});

test('fiş işareti: detaydan ve toplu konur, etiketler korunur, süzülür', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth() });
  const migros = () => backend.db.receipts.find((r) => r.firma_adi === 'MİGROS TİCARET A.Ş.');
  migros().etiketler = ['proje x'];
  await page.getByText('Tüm Fişler', { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByText('MİGROS TİCARET A.Ş.').last().click();
  await page.waitForTimeout(1200);
  await page.getByLabel("KDV'ye dahil değil", { exact: true }).click();
  await page.waitForTimeout(1000);
  assert.deepEqual(migros().etiketler, ['KDV dışı', 'proje x']);
  assert.equal(await page.getByPlaceholder('ör. X projesi, müşteri yemeği').inputValue(), 'KDV dışı, proje x', 'form da güncellenmeli (Kaydet geri almasın)');
  await page.goBack();
  await page.waitForTimeout(1200);
  await page.getByText('Seç', { exact: true }).last().click();
  await page.waitForTimeout(300);
  await page.getByText(`Tümünü Seç (${backend.db.receipts.length})`).click();
  await page.getByRole('button', { name: 'İşaretle', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText(`Faaliyet dışı (${backend.db.receipts.length})`).click();
  await page.waitForTimeout(1500);
  assert.ok(backend.db.receipts.every((r) => r.etiketler.includes('faaliyet dışı')), 'hepsi işaretlenmeli');
  assert.deepEqual(migros().etiketler, ['faaliyet dışı', 'KDV dışı', 'proje x']);
  await page.getByText('Fiş İşareti').click();
  await page.waitForTimeout(300);
  await page.getByText("KDV'ye dahil değil (1)").click();
  await page.waitForTimeout(500);
  // Arkadaki ana sayfa da DOM'da durur: yalnızca görünen satırlara bakılır
  assert.equal(await page.getByText('ESKİ AY FİRMASI').filter({ visible: true }).count(), 0, 'yalnız işaretli fiş kalmalı');
  assert.ok((await page.getByText('MİGROS TİCARET A.Ş.').count()) >= 1);
  assert.deepEqual(errors, []);
  await close();
});

test('tüm fişler: hepsi seçilip muhasebeciye gönderildi olarak işaretlenir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: thisMonth() });
  await page.getByText('Tüm Fişler', { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByText('Seç', { exact: true }).last().click();
  await page.waitForTimeout(300);
  await page.getByText(`Tümünü Seç (${backend.db.receipts.length})`).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Gönderildi', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByText(`Muhasebeciye Gönderildi (${backend.db.receipts.length})`).click();
  await page.waitForTimeout(1500);
  assert.ok(backend.db.receipts.every((r) => r.muhasebe_gonderildi_at), 'bütün fişler (farklı aylar dahil) işaretlenmeli');
  assert.ok((await page.getByText('Muhasebe Gönderimi').count()) >= 1, 'filtre görünmeli');
  // Gönderim filtresi: bekleyen fiş kalmadı, bu ay gönderilenler hepsini gösterir
  await page.getByText('Muhasebe Gönderimi').click();
  await page.waitForTimeout(300);
  await page.getByText('Bekleyenler (0)').click();
  await page.waitForTimeout(400);
  assert.ok((await page.getByText('Eşleşen fiş yok').count()) >= 1, 'bekleyen fiş olmamalı');
  await page.getByText('Muhasebe Gönderimi').click();
  await page.waitForTimeout(300);
  await page.getByText(`gönderilenler (${backend.db.receipts.length})`, { exact: false }).last().click();
  await page.waitForTimeout(400);
  assert.ok((await page.getByText('ESKİ AY FİRMASI').count()) >= 1, 'gönderim ayına göre süzülünce fişler görünmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('tüm fişler, firmalar ve firma detayı', async (b) => {
  const { page, errors, close } = await open(b, {
    receipts: [
      ...thisMonth(),
      receipt('m2', 'Migros ', isoDate(-3, 4), 62.7, { kdv_yuzde10: 5.7, toplam_kdv: 5.7, kdv_yuzde20: 0 }),
      receipt('p1', 'ŞOK %25 İNDİRİM', isoDate(0, 1), 10),
    ],
  });
  await page.getByText('Tüm Fişler', { exact: true }).click();
  await page.waitForTimeout(1200);
  let text = await page.locator('body').innerText();
  for (const f of ['MİGROS TİCARET A.Ş.', 'OPET PETROLCÜLÜK A.Ş.', 'KÖFTECİ YUSUF', 'ESKİ AY FİRMASI']) assert.ok(text.includes(f), `${f} görünmeli`);
  assert.ok(text.includes('2.407,00'), 'tüm zamanların toplamı');
  await page.getByPlaceholder(ARAMA).last().fill('köfteci');
  await page.waitForTimeout(300);
  text = await page.locator('body').innerText();
  assert.ok(text.includes('KÖFTECİ YUSUF') && !text.includes('OPET PETROLCÜLÜK A.Ş.'), 'arama süzmeli');
  await page.goBack();
  await page.waitForTimeout(800);

  await page.getByText('Raporlar', { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByText('Firmalar', { exact: true }).click();
  await page.waitForTimeout(1200);
  text = await page.locator('body').innerText();
  assert.ok(text.includes('FİRMALAR · 6') || text.includes('FİRMALAR · 5'), text.slice(0, 300));
  // "%25" içeren ad da doğru firmayı açar (yönlendirici parametreyi iki kez çözüyordu)
  await page.getByRole('button', { name: /ŞOK %25 İNDİRİM 1 fiş/ }).click();
  await page.waitForTimeout(1200);
  assert.ok((await page.getByText('Ortalama Fiş').count()) >= 1, '%25 içeren firma açılmalı');
  await page.goBack();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /OPET PETROLCÜLÜK A\.Ş\. 1 fiş/ }).click();
  await page.waitForTimeout(1200);
  text = await page.locator('body').innerText();
  assert.ok(text.includes('Ortalama Fiş') && text.includes('₺1.500,00'), 'firma özeti');
  assert.ok(text.includes('TOPLAM KDV') || text.includes('Toplam KDV'), 'KDV dağılımı');
  assert.ok(text.includes('1 fiş'), 'fiş sayısı');
  // Firmanın fişine dokununca fiş detayı açılır
  await page.getByText('OPET PETROLCÜLÜK A.Ş.', { exact: true }).last().click();
  await page.waitForTimeout(1200);
  assert.ok((await page.getByText('Fişi Sil').count()) >= 1, 'fiş detayı açılmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('son eklenenler: eklenme sırasına göre (fiş tarihine göre değil)', async (b) => {
  const { page, errors, close } = await open(b, {
    receipts: [...thisMonth(), receipt('late', 'GEÇ GİRİLEN ESKİ FİŞ', isoDate(-2, 3), 99, { created_at: new Date().toISOString() })],
  });
  const rows = await page.getByRole('button', { name: /· fiş / }).allInnerTexts();
  assert.ok(rows[0].includes('GEÇ GİRİLEN ESKİ FİŞ'), `ilk satır en son eklenen olmalı: ${rows[0]}`);
  assert.ok(rows[0].includes('Bugün'), rows[0]);
  assert.equal(rows.length, 5);
  await page.getByText('Tüm Fişler', { exact: true }).click();
  await page.waitForTimeout(1200);
  const text = await gorunen(page);
  assert.ok(text.includes('Son Eklenen') && text.indexOf('GEÇ GİRİLEN') < text.indexOf('MİGROS'), 'tam liste de eklenme sırasında açılır');
  assert.deepEqual(errors, []);
  await close();
});

test('çoklu: galeriden birden fazla fiş seçilir, okunur ve sırayla kaydedilir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] });
  const photo = path.join(__dirname, 'fixtures', 'fis.jpg');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Çoklu', { exact: true }).click()]);
  await chooser.setFiles([photo, photo]);
  // Okuma arka planda; ilk fiş hazır olunca form açılır
  for (let i = 0; i < 2; i++) {
    await page.getByText('Kaydet', { exact: true }).click({ timeout: 20000 });
    await page.waitForTimeout(1500);
  }
  assert.equal(backend.db.receipts.length, 2, '2 fiş kaydedilmeli');
  assert.equal(backend.geminiCalls, 2);
  assert.deepEqual(errors, []);
  await close();
});

test('muhasebe paketi geçerli bir ZIP üretir (Excel + fotoğraflar)', async (b) => {
  const { page, errors, close } = await open(b, { receipts: thisMonth() });
  await page.getByText('Raporlar', { exact: true }).click();
  await page.waitForTimeout(1500);
  const row = page.getByText('Muhasebe Paketi (ZIP)');
  await row.scrollIntoViewIfNeeded();
  const [download] = await Promise.all([page.waitForEvent('download'), row.click()]);
  const file = await download.path();
  const entries = unzipSync(fs.readFileSync(file));
  const names = Object.keys(entries);
  assert.equal(names.filter((n) => n.endsWith('.xlsx')).length, 1, 'bir Excel olmalı');
  assert.equal(names.filter((n) => n.startsWith('Fotograflar/')).length, 2, 'iki fotoğraf olmalı');
  const xlsx = unzipSync(entries[names.find((n) => n.endsWith('.xlsx'))]);
  assert.ok(strFromU8(xlsx['xl/workbook.xml']).includes('Fişler'));
  assert.deepEqual(errors, []);
  await close();
});

test('tam yedek: tüm fişler + fotoğraflar → başka hesaba geri yükleme, var olanlar atlanır', async (b) => {
  const a = await open(b, { receipts: thisMonth() });
  await a.page.getByRole('tab', { name: /Ayarlar/ }).click();
  await a.page.waitForTimeout(800);
  const [download] = await Promise.all([a.page.waitForEvent('download'), a.page.getByText('Tam Yedek Al').click()]);
  // İndirilen dosya bağlam kapanınca silinir; ikinci hesap için kalıcı bir kopya
  const zipPath = path.join(require('node:os').tmpdir(), `e2e-yedek-${Date.now()}.zip`);
  await download.saveAs(zipPath);
  const entries = unzipSync(fs.readFileSync(zipPath));
  const manifest = JSON.parse(strFromU8(entries['yedek.json']));
  assert.equal(manifest.receipts.length, 4, 'tüm zamanların 4 fişi');
  assert.equal(Object.keys(entries).filter((n) => n.startsWith('fotograflar/')).length, 2, 'iki fotoğraf');
  assert.deepEqual(a.errors, []);
  await a.close();

  // Başka bir hesap: fişlerden biri zaten var
  const c = await open(b, { receipts: [thisMonth()[1]] });
  const dialogs = [];
  c.page.on('dialog', (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await c.page.getByRole('tab', { name: /Ayarlar/ }).click();
  await c.page.waitForTimeout(800);
  const [chooser] = await Promise.all([c.page.waitForEvent('filechooser'), c.page.getByText('Yedekten Geri Yükle').click()]);
  await chooser.setFiles(zipPath);
  await c.page.waitForTimeout(1200);
  assert.ok((await c.page.getByText('zaten olan 1 fiş atlanacak').count()) === 1, 'onayda atlanacak fiş sayısı');
  await c.page.getByText('3 Fişi Ekle').click();
  await c.page.waitForTimeout(2000);
  assert.equal(c.backend.db.receipts.length, 4, '3 fiş eklenmeli');
  const migros = c.backend.db.receipts.find((r) => r.firma_adi === 'MİGROS TİCARET A.Ş.');
  assert.ok(migros.image_path && c.backend.storage.has(migros.image_path), 'fotoğraf yeni hesaba yüklenmeli');
  assert.ok((await c.page.getByText('3 fiş geri yüklendi').count()) >= 1, 'başarı bildirimi');

  // Aynı yedek tekrar: eklenecek fiş yok
  const [again] = await Promise.all([c.page.waitForEvent('filechooser'), c.page.getByText('Yedekten Geri Yükle').click()]);
  await again.setFiles(zipPath);
  await c.page.waitForTimeout(1200);
  assert.ok(dialogs.some((m) => m.includes('Eklenecek fiş yok')), dialogs.join(' | '));
  assert.equal(c.backend.db.receipts.length, 4);
  assert.deepEqual(c.errors, []);
  await c.close();
  fs.rmSync(zipPath, { force: true });
});

test('toplu tarama: galeriden 3 fotoğraf → tara → incele → kaydet', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] });
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(1000);
  const photo = path.join(__dirname, 'fixtures', 'fis.jpg');
  await page.locator('input[multiple]').setInputFiles([photo, photo, photo]);
  await page.waitForTimeout(4000);
  assert.equal(backend.db.receipt_drafts.length, 3, '3 taslak oluşmalı');
  await page.getByText(/Şimdi Tara/).click();
  await page.waitForTimeout(12000); // istekler arası 4 sn bekleme
  assert.equal(backend.geminiCalls, 3);
  await page.getByText(/İncele ve Kaydet/).click();
  await page.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) {
    await page.getByText('Kaydet', { exact: true }).click();
    await page.waitForTimeout(2000);
  }
  assert.equal(backend.db.receipts.length, 3, '3 fiş kaydedilmeli');
  assert.equal(backend.db.receipt_drafts.length, 0, 'taslaklar silinmeli');
  assert.deepEqual(errors, []);
  await close();
});

test('toplu tarama: okunurken yarıda kalan taslak dönüp durmaz; tekrar taranır ya da silinebilir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] });
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(1000);
  const photo = path.join(__dirname, 'fixtures', 'fis.jpg');
  await page.locator('input[multiple]').setInputFiles([photo, photo]);
  await page.waitForTimeout(3000);
  assert.equal(backend.db.receipt_drafts.length, 2);
  // Uygulama okuma sırasında kapanmış gibi: taslak veritabanında "processing" kalır
  backend.db.receipt_drafts[0].status = 'processing';
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(1500);
  assert.ok((await page.getByText('Şimdi Tara (2)').count()) >= 1, 'yarıda kalan taslak taranabilir sayılmalı');
  await page.getByText('Tüm Taslakları Sil', { exact: true }).click();
  await page.waitForTimeout(400);
  assert.ok((await page.getByText('2 taslak fotoğraf kalıcı olarak silinecek.').count()) >= 1, 'Tümünü Sil yarıda kalanı da kapsamalı');
  await page.getByText('Vazgeç', { exact: true }).last().click();
  await page.waitForTimeout(400);
  await page.getByText(/Şimdi Tara/).click();
  await page.waitForTimeout(8000);
  assert.equal(backend.geminiCalls, 2, 'yarıda kalan taslak da okunmalı');
  assert.ok(backend.db.receipt_drafts.every((d) => d.status === 'ready'));
  assert.deepEqual(errors, []);
  await close();
});

test('planlı tarama: sunucuya planlanır, uygulama aynı fişi okumaz, sunucunun okuduğu incelenip kaydedilir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [receipt('e', 'SUNUCU MARKET', isoDate(-1, 3), 10, { kategori: 'akaryakıt' })] });
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(1000);
  const photo = path.join(__dirname, 'fixtures', 'fis.jpg');
  await page.locator('input[multiple]').setInputFiles([photo, photo]);
  await page.waitForTimeout(4000);
  await page.getByText('Planla', { exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByText(/\(önerilen\)/).first().click();
  await page.waitForTimeout(1200);
  const [d1, d2] = backend.db.receipt_drafts;
  assert.ok([d1, d2].every((d) => d.status === 'scheduled' && d.istek.system.length > 200 && d.istek.schema), 'okuma isteği taslağa yazılmalı');
  // Biri sunucuda okunmuş; öbürünün saati yeni gelmiş (sunucu alacak: uygulama okumaz)
  const cevap = { firmaAdi: 'SUNUCU MARKET', tarih: isoDate(0, 1).split('-').reverse().join('.'), toplamTutar: 240, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 40, kategori: 'market' };
  Object.assign(d1, { status: 'ready', ham: JSON.stringify(cevap), istek: null, scheduled_for: null });
  Object.assign(d2, { sunucuda: 'oku', scheduled_for: new Date(Date.now() - 60_000).toISOString() });
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(1500);
  assert.equal(backend.geminiCalls, 0);
  assert.ok((await page.getByText(/Uygulamayı açmanız gerekmez/).count()) >= 1);
  assert.equal(d1.result.kategori, 'akaryakıt', 'kategori hafızası uygulanmalı');
  assert.equal(d1.ham, null);
  await page.getByText(/İncele ve Kaydet/).click();
  await page.waitForTimeout(1500);
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(2000);
  assert.ok(backend.db.receipts.some((r) => r.firma_adi === 'SUNUCU MARKET' && r.toplam_tutar === 240));
  // Sunucu uzun süre okumadıysa uygulama devralır
  d2.scheduled_for = new Date(Date.now() - 60 * 60_000).toISOString();
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(4000);
  assert.equal(backend.geminiCalls, 1);
  assert.equal(d2.status, 'ready');
  assert.equal(d2.istek, null);
  assert.deepEqual(errors, []);
  await close();
});

test('okuma sürerken inceleme: hazır olan fişler sıraya eklenir, sonuncuya kadar beklenir', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [] });
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(1000);
  const photo = path.join(__dirname, 'fixtures', 'fis.jpg');
  await page.locator('input[multiple]').setInputFiles([photo, photo, photo]);
  await page.waitForTimeout(4000);
  await page.getByText(/Şimdi Tara/).click();
  // İlk fiş okununca (istekler arası 4 sn) hemen incelemeye geç
  await page.getByText(/İncele ve Kaydet/).click({ timeout: 8000 });
  await page.waitForTimeout(1200);
  assert.ok(backend.geminiCalls < 3, 'diğerleri hâlâ okunuyor olmalı');
  await page.getByText('Kaydet', { exact: true }).click();
  await page.waitForTimeout(1500);
  // Sıradaki fiş okunurken bekleme ekranı ya da yeni gelen fiş görünür; hepsi gelene kadar kaydetmeye devam
  for (let i = 0; i < 2; i++) {
    await page.getByText('Kaydet', { exact: true }).click({ timeout: 15000 });
    await page.waitForTimeout(1500);
  }
  assert.equal(backend.db.receipts.length, 3, '3 fiş kaydedilmeli');
  assert.equal(backend.geminiCalls, 3);
  assert.deepEqual(errors, []);
  await close();
});

test('emin olunamayan alan turuncu işaretlenir, düzeltince işaret kalkar', async (b) => {
  const { page, errors, close } = await open(b, {
    receipts: [],
    gemini: () => ({ firmaAdi: 'SİLİK FİRMA', tarih: isoDate(0, 2).split('-').reverse().join('.'), toplamTutar: 100, kdvYuzde1: 0, kdvYuzde10: 0, kdvYuzde20: 16.67, kategori: 'market', eminOlunmayanlar: ['toplamTutar'] }),
  });
  await page.getByLabel('Toplu tarama').click();
  await page.waitForTimeout(1000);
  await page.locator('input[multiple]').setInputFiles([path.join(__dirname, 'fixtures', 'fis.jpg')]);
  await page.waitForTimeout(3000);
  await page.getByText(/Şimdi Tara/).click();
  await page.waitForTimeout(5000);
  await page.getByText(/İncele ve Kaydet/).click();
  await page.waitForTimeout(1500);
  assert.ok((await page.getByText(/Turuncu işaretli alan fişte net okunamadı/).count()) === 1, 'uyarı görünmeli');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  const amount = page.locator('input[value="100,00"]');
  await amount.fill('120,00');
  await page.waitForTimeout(300);
  assert.equal(await page.getByText(/Turuncu işaretli/).count(), 0, 'düzeltilince uyarı kalkmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('şifremi unuttum: sıfırlama e-postası web adresine yönlendirmeyle istenir', async (b) => {
  const { page, backend, close } = await open(b, { loggedOut: true });
  const dialogs = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.getByText('Şifremi Unuttum').click();
  await page.waitForTimeout(400);
  assert.ok(dialogs.some((m) => m.includes('E-posta gerekli')), 'e-posta boşken uyarmalı');
  await page.getByPlaceholder('E-posta').fill('kisi@ornek.com');
  await page.getByText('Şifremi Unuttum').click();
  await page.waitForTimeout(1000);
  assert.ok(backend.log.some((l) => l.startsWith('RECOVER kisi@ornek.com https://mylifer.github.io/scan/')), backend.log.join(' | '));
  assert.ok(dialogs.some((m) => m.includes('E-postanızı kontrol edin')));
  await close();
});

test('sıfırlama bağlantısı: yeni şifre ekranı → kaydet → uygulamaya giriş', async (b) => {
  const s = session();
  const hash = `#access_token=${s.access_token}&refresh_token=r&expires_in=3600&expires_at=${s.expires_at}&token_type=bearer&type=recovery`;
  const { page, backend, errors, close } = await open(b, { loggedOut: true, receipts: thisMonth() }, hash);
  assert.equal(await page.getByText('Yeni Şifre', { exact: true }).count(), 1, 'yeni şifre ekranı açılmalı');
  await page.getByPlaceholder('Yeni şifre', { exact: true }).fill('yeni-sifre-123');
  await page.getByPlaceholder('Yeni şifre (tekrar)').fill('yeni-sifre-123');
  await page.getByText('Şifreyi Kaydet').click();
  await page.waitForTimeout(1500);
  assert.ok(backend.log.includes('PASSWORD updated'), backend.log.join(' | '));
  assert.equal(await page.getByText('Yeni Şifre', { exact: true }).count(), 0, 'kaydedince ana sayfaya geçmeli');
  assert.ok((await page.getByText('MİGROS TİCARET A.Ş.').count()) > 0, 'ana sayfa açılmalı');
  assert.deepEqual(errors, []);
  await close();
});

test('süresi dolmuş sıfırlama bağlantısı anlaşılır uyarı verir', async (b) => {
  const dialogs = [];
  const context = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await installBackend(page, { loggedOut: true });
  await page.goto(`${APP}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  assert.ok(dialogs.some((m) => m.includes('Bağlantı geçersiz')), dialogs.join(' | '));
  assert.equal(await page.getByText('Giriş Yap').count() > 0, true, 'giriş ekranı açık kalmalı');
  await context.close();
});

test('KDV ekranı: eksik olabilecek e-Fatura listesi ve dövizli fatura sonucun üstünde uyarılır', async (b) => {
  const efatura = (body) => ({ body: { faturalar: body.yon === 'gelen' ? [{ ettn: `D${body.baslangic}`, belgeNo: 'D1', tarih: body.baslangic, unvan: 'DIŞ LTD', vkn: '1234567890', tutar: 1200, paraBirimi: 'USD', profil: 'TEMELFATURA', tip: 'SATIS', kdv: 200, matrah: 1000 }] : [], uyari: 'QNB 3 fatura sayıyor, listede 1 var.' } });
  const { page, errors, close } = await open(b, { receipts: thisMonth(), extras: [], efatura }, 'kdv');
  await page.getByText("Bu ayın KDV'si kesin değil").waitFor();
  const govde = await gorunen(page);
  assert.match(govde, /QNB 3 fatura sayıyor, listede 1 var/);
  assert.match(govde, /1 dövizli fatura hesaba katılmadı/);
  assert.deepEqual(errors, []);
  await close();
});

test('iade fişi ve kişisel kısım: eksi kaydedilir, uyuşmayan KDV sorulur, kişisel kısmın KDV’si düşülmez', async (b) => {
  const { page, backend, errors, close } = await open(b, { receipts: [], extras: [], or: (r, f) => (f.includes('muhasebe_gonderildi_at') ? r : []), efatura: () => ({ body: { faturalar: [] } }) }, 'manual');
  const tutar = (i) => page.locator('input[placeholder="0,00"]').nth(i);
  const kaydet = () => page.getByText('Kaydet', { exact: true }).click();
  await page.locator('input[placeholder="Firma adı"]').fill('MAĞAZA İADE');
  await tutar(0).fill('120');
  await tutar(3).fill('30');
  await page.getByLabel('İade fişi').click();
  await kaydet();
  await page.getByText('Tutarlar uyuşmuyor').waitFor();
  assert.equal(backend.db.receipts.length, 0, 'onaysız kaydedilmemeli');
  await page.getByText('Düzelt', { exact: true }).click();
  await page.waitForTimeout(400);
  await tutar(3).fill('20');
  await kaydet();
  await page.waitForTimeout(1500);
  assert.deepEqual([backend.db.receipts[0]?.toplam_tutar, backend.db.receipts[0]?.kdv_yuzde20], [-120, -20]);
  assert.equal('kisisel' in backend.db.receipts[0], false, 'dokunulmayan sütun gönderilmez');
  await page.goto(`${APP}manual`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.locator('input[placeholder="Firma adı"]').fill('KARMA MARKET');
  await tutar(0).fill('360');
  await tutar(3).fill('60');
  await page.getByLabel('Bir kısmı kişisel').click();
  await page.getByLabel("Kişisel tutar, %20 KDV'li").fill('60');
  await page.getByText(/Kişisel kısım ₺60,00; bunun ₺10,00 KDV'si düşülmeyecek/).waitFor();
  await kaydet();
  await page.waitForTimeout(1500);
  assert.equal(backend.db.receipts.find((r) => r.firma_adi === 'KARMA MARKET').kisisel.t20, 60);
  // 60 − 10 kişisel − 20 iade = 30
  await page.goto(`${APP}kdv`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const ileri = page.getByLabel('Sonraki ay').last();
  if (await ileri.isEnabled()) await ileri.click();
  await page.waitForTimeout(1500);
  const govde = await gorunen(page);
  assert.match(govde, /₺30,00/);
  assert.match(govde, /kişisel kısm/);
  assert.deepEqual(errors, []);
  await close();
});

(async () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'index.html')), 'Önce derleyin: npm run test:e2e');
  const server = await startServer(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: EXECUTABLE });
  let failed = 0;
  // E2E_ONLY=metin: yalnızca adında bu metin geçen testler. E2E_PARCA=1/3: testlerin üçte biri (parçalar aynı anda çalışabilir)
  const secilen = tests.filter((x, i) => (!process.env.E2E_ONLY || x.name.includes(process.env.E2E_ONLY)) && i % PARCA_SAYISI === PARCA - 1);
  for (const t of secilen) {
    const started = Date.now();
    try {
      await t.fn(browser);
      console.log(`✔ ${t.name} (${Date.now() - started} ms)`);
    } catch (e) {
      failed++;
      console.log(`✖ ${t.name}\n  ${e.message.split('\n').join('\n  ')}`);
    }
  }
  await browser.close();
  server.close();
  const ran = secilen.length;
  console.log(`\n${ran - failed}/${ran} geçti`);
  process.exit(failed ? 1 : 0);
})();
