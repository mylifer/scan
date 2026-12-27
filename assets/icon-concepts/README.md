# Simge konseptleri

Uygulama simgesi için 20 öneri (1024×1024 SVG). Köşe yuvarlaması iOS/Android tarafından uygulanır.
Seçilen konsept `assets/icon.svg` yerine konup PNG dosyaları (`icon.png`, `android-icon-*.png`, `favicon.png`, `splash-icon.png`) ondan üretilmelidir.

> **Şu an kullanılan simge bu listeden değil:** "Yüzde" (mor zemin, beyaz çizgi, turuncu nokta). Kaynağı `assets/icon.svg`; bütün boylar `node scripts/render-icons.cjs` ile üretilir (telefon, Android, web paneli). `splash-icon.png` bilerek saydamdır: telefonun duran açılış ekranı düz mordur, canlandırma (`src/components/AcilisOrtusu.tsx`) onun üstünden başlar; dosya silinirse Expo duran ekranı beyaz yapar. Web panelindeki işaret: `web/src/components/app-icon.tsx`.

| # | Dosya | Fikir |
|---|-------|-------|
| 01 | `01-klasik-tarama.svg` | **Klasik Tarama** — Mevcut simgenin rafine hâli: fiş, tarama köşeleri ve yeşil tarama çizgisi. |
| 02 | `02-lazer.svg` | **Lazer** — Gece mavisi zemin, fişi kesen parlak lazer ışını. |
| 03 | `03-lira.svg` | **Lira** — Turuncu zemin üzerinde ₺ işaretli fiş; para takibini öne çıkarır. |
| 04 | `04-minimal.svg` | **Minimal** — Beyaz zemin, düz mavi fiş silüeti. Sade ve kolay okunur. |
| 05 | `05-vizor.svg` | **Vizör** — Koyu mor zeminde kamera vizörü ve ortada ₺. |
| 06 | `06-onayli.svg` | **Onaylı** — Camgöbeği zemin, fişin köşesinde yeşil onay rozeti: “okundu, kaydedildi”. |
| 07 | `07-kdv-yuzde.svg` | **KDV Yüzdesi** — Mercan zeminde yüzde işaretli fiş; KDV takibine gönderme. |
| 08 | `08-yigin.svg` | **Yığın** — Üst üste üç fiş; toplu tarama özelliğini anlatır. |
| 09 | `09-yapay-zeka.svg` | **Yapay Zekâ** — Mor–pembe geçişli zemin, fişin üstünde parıltılar: yapay zekâ ile okuma. |
| 10 | `10-pasta-grafik.svg` | **Pasta Grafik** — Açık zemin, fişin önünde kategori dağılımı grafiği. |
| 11 | `11-yirtik.svg` | **Yırtık Fiş** — Sarı zeminde iki ucu yırtık, eğik siyah çizgili fiş. Eğlenceli ve dikkat çekici. |
| 12 | `12-barkod.svg` | **Barkod** — Siyah zeminde sarı barkod ve kırmızı tarama çizgisi. |
| 13 | `13-buyutec.svg` | **Büyüteç** — Gök mavisi zemin, fişteki toplamı büyüten büyüteç. |
| 14 | `14-f-monogram.svg` | **F Monogramı** — Kırmızı zeminde fiş biçiminde beyaz levha, içinde F harfi (Fiş). |
| 15 | `15-bar-grafik.svg` | **Yükselen Grafik** — Yeşil zeminde fiş ve yükselen harcama çubukları. |
| 16 | `16-cuzdan.svg` | **Cüzdan** — Kehribar zeminde cüzdandan çıkan fiş; harcama takibi. |
| 17 | `17-termal-rulo.svg` | **Termal Rulo** — Arduvaz zeminde yazar kasa kâğıt rulosu; POS fişinin kaynağı. |
| 18 | `18-telefon.svg` | **Telefonla Tara** — Mavi zeminde telefon ekranında taranan fiş. |
| 19 | `19-takvim-25.svg` | **Ayın 25'i** — Takvim yaprağında 25; her ayın 25'indeki KDV hatırlatıcısına gönderme. |
| 20 | `20-cizgi.svg` | **Çizgi Sanatı** — Koyu yeşil zeminde ince çizgiyle çizilmiş fiş ve ₺; zarif ve modern. |

`19-takvim-25.svg` içindeki "25" metin olarak çizilir; seçilirse yola (path) çevrilmelidir.
