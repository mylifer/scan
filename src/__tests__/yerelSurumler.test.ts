import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const oku = (yol: string) => JSON.parse(readFileSync(new URL(`../../${yol}`, import.meta.url), 'utf8'));

/**
 * 1.66.0'ın ilk TestFlight derlemesi açılır açılmaz çöktü: güvenlik yamaları expo-modules-core'u yenilemiş,
 * React Native 0.88.0'da kalmıştı; hazır derlenmiş parça, çekirdekte olmayan bir sınıfı arıyordu.
 * Bu parçalar birlikte derlenir: her biri, kurulu expo sürümünün birlikte çıktığı sürümde olmalı.
 * Yenilemek için önce expo'yu, sonra hepsini birlikte yükseltin (npx expo install --fix) ve TestFlight'ta deneyin.
 */
describe('telefonun hazır derlenmiş parçaları', () => {
  it('expo sürümünün birlikte çıktığı sürümlerdedir', () => {
    const beklenen: Record<string, string> = {
      ...oku('node_modules/expo/package.json').dependencies,
      ...oku('node_modules/expo/bundledNativeModules.json'),
    };
    const farklar: string[] = [];
    let bakilan = 0;
    for (const [ad, aralik] of Object.entries(beklenen)) {
      if (!/^(expo-|react-native)/.test(ad) || ['react-native-web', 'expo-modules-autolinking', 'expo-modules-cli', 'expo-server'].includes(ad)) continue;
      if (!existsSync(new URL(`../../node_modules/${ad}/package.json`, import.meta.url))) continue;
      bakilan += 1;
      const kurulu = oku(`node_modules/${ad}/package.json`).version;
      if (kurulu !== aralik.replace(/^[~^]/, '')) farklar.push(`${ad}: beklenen ${aralik}, kurulu ${kurulu}`);
    }
    assert.ok(bakilan > 20, `yalnızca ${bakilan} parça bulundu`);
    assert.deepEqual(farklar, []);
  });
});
