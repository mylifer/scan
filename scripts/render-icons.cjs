// assets/icon.svg dosyasından uygulamanın ve web panelinin tüm simge dosyalarını üretir.
// Kullanım: node scripts/render-icons.cjs   (Playwright + Chromium gerekir)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets/icon.svg'), 'utf8');

// Android uyarlanabilir simgede ön plan, güvenli alana sığması için küçültülür.
const ANDROID_SCALE = 0.7;

// iPhone'un koyu görünümü: aynı şekil, gece zemini. Tek renk görünümü: gri tonlu; rengi iOS verir.
const KOYU = '#bg stop:first-child{stop-color:#2A2244} #bg stop:last-child{stop-color:#0E0B19}';
const GRI = '#background{fill:#000} #nokta{fill:#b4b4b4}';

const outputs = [
  { file: 'assets/icon.png', size: 1024 },
  { file: 'assets/icon-dark.png', size: 1024, css: KOYU },
  { file: 'assets/icon-tinted.png', size: 1024, css: GRI },
  { file: 'public/icon-512.png', size: 512 },
  { file: 'public/apple-touch-icon.png', size: 180 },
  { file: 'web/src/app/apple-icon.png', size: 180 },
  { file: 'assets/favicon.png', size: 48, rounded: true },
  { file: 'assets/android-icon-background.png', size: 1024, hide: ['foreground'] },
  { file: 'assets/android-icon-foreground.png', size: 1024, hide: ['background'], scale: ANDROID_SCALE },
  {
    file: 'assets/android-icon-monochrome.png',
    size: 1024,
    hide: ['background'],
    scale: ANDROID_SCALE,
    css: '#cizgi{stroke:#000} #nokta{fill:#000}',
  },
  // Tarayıcı sekmesi: web/src/app/favicon.ico içine konacak boylar
  ...[16, 32, 48, 256].map((size) => ({ ico: true, size, rounded: true })),
];

/** PNG'leri tek .ico dosyasında toplar */
function icoYap(parcalar) {
  const bas = Buffer.alloc(6 + 16 * parcalar.length);
  bas.writeUInt16LE(1, 2);
  bas.writeUInt16LE(parcalar.length, 4);
  let konum = bas.length;
  parcalar.forEach(({ size, png }, i) => {
    const k = 6 + 16 * i;
    bas.writeUInt8(size % 256, k);
    bas.writeUInt8(size % 256, k + 1);
    bas.writeUInt16LE(1, k + 4);
    bas.writeUInt16LE(32, k + 6);
    bas.writeUInt32LE(png.length, k + 8);
    bas.writeUInt32LE(konum, k + 12);
    konum += png.length;
  });
  return Buffer.concat([bas, ...parcalar.map((p) => p.png)]);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  const ico = [];
  for (const o of outputs) {
    const radius = o.rounded ? 'border-radius:22.5%;overflow:hidden;' : '';
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block}${o.css ?? ''}</style>` +
        `<div id="box" style="width:${o.size}px;height:${o.size}px;${radius}">${source}</div>`,
    );
    await page.evaluate(({ size, hide, scale }) => {
      const svg = document.querySelector('svg');
      svg.setAttribute('width', size);
      svg.setAttribute('height', size);
      for (const id of hide ?? []) document.getElementById(id)?.remove();
      if (scale) {
        const t = 512 * (1 - scale);
        document.getElementById('foreground').setAttribute('transform', `translate(${t} ${t}) scale(${scale})`);
      }
    }, o);
    const png = await page.locator('#box').screenshot({ omitBackground: true });
    if (o.ico) {
      ico.push({ size: o.size, png });
      continue;
    }
    fs.writeFileSync(path.join(root, o.file), png);
    console.log('yazıldı:', o.file);
  }
  fs.writeFileSync(path.join(root, 'web/src/app/favicon.ico'), icoYap(ico));
  await browser.close();
})();
