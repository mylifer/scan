// iCloud yedeği uçtan uca, sahte iCloud ile: yedek yalnızca yüklendiği doğrulanınca "alındı" sayılır.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';

const yok = (ad) => new URL(`../${ad}`, import.meta.url).href;
const depo = new Map();
const klasor = new Map(); // ad → iCloud durumu
let secili, klasorHatasi, yeniDurum, wifi, eksikFoto, fisler, bildirilen, sunucuYedek, onbellek, yazmaHatasi;
mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2026-12-27T12:00:00Z') });

mock.module('@react-native-async-storage/async-storage', {
  defaultExport: { getItem: async (k) => depo.get(k) ?? null, setItem: async (k, v) => void depo.set(k, v) },
});
mock.module('react', { namedExports: { useSyncExternalStore: (_, oku) => oku() } });
mock.module('react-native', { namedExports: { AppState: { addEventListener: () => ({ remove() {} }) } } });
mock.module('expo-file-system', { namedExports: { Paths: { cache: { list: () => [] } } } });
mock.module(yok('services/backup/icloudModulu.ts'), {
  namedExports: {
    icloud: {
      klasorSec: async () => (secili = 'Yedekler'),
      klasor: async () => {
        if (klasorHatasi) throw new Error('yok');
        return secili;
      },
      kaydet: async (_uri, ad) => {
        if (yazmaHatasi) throw new Error('yazılamadı');
        klasor.set(ad, yeniDurum);
      },
      durumlar: async (adlar) => Object.fromEntries(adlar.map((a) => [a, klasor.get(a) ?? 'yok'])),
      sil: async (ad) => void klasor.delete(ad),
      ucretsizBaglanti: async () => wifi,
    },
  },
});
mock.module(yok('services/export/exportReceipts.ts'), {
  namedExports: {
    writeStreamToCache: async (ad, build) => {
      onbellek.add(ad);
      return { file: { uri: `file:///${ad}`, exists: true, delete: () => onbellek.delete(ad) }, result: await build(() => {}) };
    },
  },
});
const { yedekIzi } = await import('../lib/icloudYedek.ts');
mock.module(yok('services/backup/backup.ts'), {
  namedExports: { createBackup: async () => ({ receipts: fisler.length, photos: 0, failedPhotos: eksikFoto, iz: yedekIzi(fisler) }) },
});
mock.module(yok('services/supabase/receiptsRepository.ts'), { namedExports: { getSummary: async () => ({ fisler }) } });
mock.module(yok('services/supabase/extrasRepository.ts'), {
  namedExports: { getUserExtras: async () => ({ sonYedekAt: sunucuYedek }), markBackupDone: async (at) => (bildirilen.push(at.toISOString()), true) },
});

const s = await import('../services/backup/icloudYedek.ts');
const g = () => s.useICloudYedek();
const gunGec = (n) => mock.timers.setTime(Date.now() + n * 86_400_000);
let sira = 0;

beforeEach(async () => {
  klasor.clear();
  [secili, klasorHatasi, yeniDurum, wifi, eksikFoto, fisler, bildirilen, sunucuYedek, onbellek, yazmaHatasi] =
    ['Yedekler', false, 'yuklendi', true, 0, [{ id: '1', toplam_tutar: 10 }], [], null, new Set(), false];
  await s.icloudKullanici(`u${++sira}`);
  await s.icloudKlasorSec();
});

test('elle yedek: yüklenince alındı sayılır, geçici dosya silinir', async () => {
  const { bulut } = await s.icloudYedekAl();
  assert.equal(bulut, 'yuklendi');
  assert.equal(klasor.size, 1);
  assert.equal(bildirilen.length, 1);
  assert.equal(onbellek.size, 0);
  await s.icloudKontrol();
  assert.equal(bildirilen.length, 1, 'tarih bir kez yazılır');
});

test('iCloud doluysa alındı sayılmaz; yer açılınca sayılır', async () => {
  yeniDurum = 'dolu';
  assert.equal((await s.icloudYedekAl()).bulut, 'dolu');
  assert.equal(bildirilen.length, 0);
  for (const k of klasor.keys()) klasor.set(k, 'yuklendi');
  await s.icloudKontrol();
  assert.equal(bildirilen.length, 1);
});

test('fotoğrafı eksik yedek: elle konur ama alındı sayılmaz; otomatikte konmaz ve bildirilir', async () => {
  eksikFoto = 2;
  await s.icloudYedekAl();
  assert.equal(klasor.size, 1);
  assert.equal(bildirilen.length, 0);
  await s.icloudOtomatikDene();
  assert.equal(klasor.size, 1);
  assert.equal(g().durum.eksikFoto, 2);
  assert.equal(onbellek.size, 0);
  eksikFoto = 0;
  gunGec(1);
  await s.icloudOtomatikDene();
  assert.equal(g().durum.eksikFoto, undefined);
  assert.equal(bildirilen.length, 1);
  assert.equal(klasor.size, 1, 'eksik yedek gider, tam olan kalır');
});

test('otomatik: haftada bir, yalnızca değişiklik varsa; son üç yedek kalır', async () => {
  await s.icloudOtomatikDene();
  assert.equal(klasor.size, 1);
  gunGec(8);
  await s.icloudOtomatikDene();
  assert.equal(klasor.size, 1, 'değişiklik yok');
  for (let i = 0; i < 5; i++) {
    fisler = [...fisler, { id: `f${i}`, toplam_tutar: i }];
    gunGec(8);
    await s.icloudOtomatikDene();
  }
  assert.equal(klasor.size, 3);
  assert.equal(g().durum.kayitlar.length, 3);
  assert.equal(bildirilen.length, 6);
});

test('klasördeki başka dosyalara dokunulmaz', async () => {
  klasor.set('Fis_Yedek_2020-01-01.zip', 'yuklendi');
  for (let i = 0; i < 5; i++) {
    gunGec(1);
    await s.icloudYedekAl();
  }
  assert.ok(klasor.has('Fis_Yedek_2020-01-01.zip'));
  assert.equal(klasor.size, 4);
});

test('mobil veride, boş hesapta, kapalıyken ve klasör yokken otomatik yedek alınmaz', async () => {
  wifi = false;
  await s.icloudOtomatikDene();
  wifi = true;
  const eski = fisler;
  fisler = [];
  await s.icloudOtomatikDene();
  fisler = eski;
  klasorHatasi = true;
  await s.icloudOtomatikDene();
  assert.equal(g().klasorVar, false);
  klasorHatasi = false;
  await s.icloudOtomatikAyarla(false);
  await s.icloudOtomatikDene();
  assert.equal(klasor.size, 0);
  await s.icloudOtomatikAyarla(true);
  await s.icloudOtomatikDene();
  assert.equal(klasor.size, 1);
});

test('yazılamazsa elle yedek hata verir, otomatik sessiz kalır; geçici dosya kalmaz', async () => {
  yazmaHatasi = true;
  await assert.rejects(s.icloudYedekAl(), /yazılamadı/);
  await s.icloudOtomatikDene();
  assert.equal(g().durum.kayitlar.length, 0);
  assert.equal(onbellek.size, 0);
  assert.equal(bildirilen.length, 0);
});

test('webden alınmış daha yeni yedeğin tarihi geri alınmaz', async () => {
  sunucuYedek = '2099-01-01T00:00:00Z';
  await s.icloudYedekAl();
  assert.equal(bildirilen.length, 0);
});

test('başka hesap öncekinin yedeklerini ve ayarını görmez; dönünce kayıtlar durur', async () => {
  await s.icloudYedekAl();
  const ben = `u${sira}`;
  await s.icloudKullanici('');
  assert.equal(g().durum.kayitlar.length, 0);
  await s.icloudKullanici(`baska${sira}`);
  assert.equal(g().durum.otomatik, false);
  await s.icloudKullanici(ben);
  assert.equal(g().durum.kayitlar.length, 1);
  assert.equal(g().durum.otomatik, true);
});
