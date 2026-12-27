# 🧾 Fiş Tarayıcı

Türkiye'deki POS fişlerini kamerayla okuyup gider ve KDV takibi yapan Expo (React Native) uygulaması.

- **Kamera:** Tam ekran, dokunarak netleme, flaş, fiş hizalama çerçevesi
- **Yapay zekâ ile okuma:** Gemini (`gemini-2.5-flash`, yoğunlukta yedek modellere geçer), Supabase fonksiyonu (`supabase/functions/analyze-receipt`) üzerinden; anahtar uygulamada bulunmaz. Fiş no ve satıcının VKN/TCKN'si de okunur
- **Düzenlenebilir form:** Okunan değerleri kontrol edip düzeltme, kaydetmeden önce doğrulama (TOPLAM/TOPKDV karışıklığı kontrolü)
- **Supabase:** E-posta ile giriş, `receipts` tablosu (RLS açık), sıkıştırılmış fiş görselleri (~50–120 KB)
- **Toplu tarama:** Arka arkaya çekim / galeriden çoklu seçim → taslaklar Supabase'de saklanır → topluca veya planlanan saatte taranır → tek tek kontrol edilip kaydedilir (`supabase/migrations/002_receipt_drafts.sql` gerekir)
- **Planlı tarama sunucuda:** Planlanan saatte fişler uygulama açılmadan okunur, bitince telefona bildirim gelir (`012_ortak_tercihler_planli_tarama.sql`, `supabase/functions/planli-tarama`)
- **Giderler, tahmini kâr, ay kapanışı:** Fişler ve gelen e-Faturalar birlikte (aynı alışveriş bir kez); kâr ve geçici vergi tahmini; beyannameden önce yapılacaklar listesi; muhasebeciye tek akışta gönderme
- **Ana sayfa ve Raporlar:** Aylık / Yıllık / Tüm Zamanlar; toplam gider, KDV alacağı (%1 / %10 / %20), geçen ayla karşılaştırma, aylık bütçe çubuğu, son 12 ay grafiği, kategori dağılımı, arama, kategori filtresi, sıralama, aylara göre gruplama, kaydırarak silme; internetsizken son veriler gösterilir
- **25 hazır kategori + kendi kategorileriniz** (Ayarlar → Kategoriler; seçicide yazıp tek dokunuşla eklenir) ve **kategori hafızası:** bir firmayı hangi kategoriyle kaydettiyseniz sonraki fişleri de öyle gelir (`supabase/migrations/006_receipt_extras.sql`)
- **Fiş no, VKN/TCKN, not ve etiketler:** VKN/TCKN kontrol hanesi doğrulanır; mükerrer fiş uyarısı fiş no ve VKN'yi de kullanır; arama not ve etiketlerde (#proje) de çalışır
- **Fiş ekleme:** Kamera, galeri, toplu çekim ya da **elle** (fotoğrafsız; sonradan fotoğraf eklenebilir)
- **e-Arşiv / e-Fatura:** PDF'ten (yapay zekâ) ya da faturadaki GİB karekodundan (kesin değerler) otomatik doldurma
- **e-Faturalar (QNB eSolutions):** Ayarlar → e-Faturalar; gelen ve giden (e-Fatura + e-Arşiv) faturalar ay ay, satıcı/alıcı unvanı ve tutarıyla; e-Faturaya dokununca kalemler ve KDV dökümü (yalnızca görüntüleme). Supabase fonksiyonu `qnb-efatura` üzerinden; QNB bilgileri sunucuda durur. Kurulum: GitHub secret'ları `QNB_USER`, `QNB_PASS`, `QNB_VKN`, `QNB_ALLOWED_EMAILS` → "Supabase fonksiyonunu yayınla" iş akışı
- **Face ID kilidi**, **ana ekran kısayolları** (simgeye basılı tutunca) ve **iPad** desteği (yeni TestFlight derlemesiyle)
- **Fiş detayı:** Düzenleme, tam ekran yakınlaştırılabilir fotoğraf, paylaşma, mükerrer fiş ve şüpheli KDV uyarıları
- **Dışa aktarma:** Excel (.xlsx; her fişin yanında fotoğrafı, tıklayınca kendi sayfasında tam boyutu; çok aylı dönemlerde "Aylar" sayfası) ve Muhasebe Paketi (Excel + tüm fotoğraflar, ZIP; akış olarak üretilir)
- **Fiş kalemleri:** Ürün satırları fiş okunurken aynı istekte okunur (kota harcamaz) ve fiş detayında listelenir. Eski fişler, Gemini günlük kotası yenilenmeden önceki saatte o gün kullanılmayan kotayla sunucuda okunur (`009_receipt_items.sql`, `supabase/functions/kalem-doldur`); Ayarlar → Fiş Kalemleri'nde deneme yapılabilir
- **Faaliyet kontrolü:** Ayarlar'a vergi levhanızdaki faaliyeti yazınca, okunan fişlerdeki ve gelen e-Faturalardaki ilgisiz ürünler kendiliğinden "faaliyet dışı" işaretlenir (`011_faaliyet.sql`); işaret bilgidir, KDV hesabını değiştirmez
- **KDV dengesi:** Ay ay kestiğim / düşebileceğim KDV, son beyannameden devreden KDV (`010_user_extras_yedek.sql`); e-Faturasıyla aynı alışveriş olan fişler (geç gönderilenler dahil) iki kez sayılmaz
- **Fiş işaretleri:** "Faaliyet dışı" (hatırlatma, hesabı değiştirmez) ve "KDV'ye dahil değil" (harcamada kalır, KDV hesabına katılmaz); tek tek ya da toplu, süzülebilir ve geri alınabilir
- **Ayarlar:** Hesap, aylık bütçe (hesaba kaydedilir, web paneliyle ortak; `008_user_settings.sql`), KDV hatırlatıcısı (iPhone, her ayın 25'i), depolama kullanımı, kategoriler, yapay zekâ modeli, hata kayıtları (telefon ve web hataları birlikte), sürüm bilgisi

## Web paneli (masaüstü)

`web/` klasöründeki Next.js 16 + HeroUI v3 paneli her güncellemede **https://mylifer.github.io/scan/** adresinde
yayınlanır: fişler, e-Faturalar, giderler, KDV, ay kapanışı, tahmini kâr, bütçe, firmalar, kategoriler, vergi takvimi, ayarlar (çöp kutusu, yedek,
hata kayıtları). Telefonla aynı hesabı ve veritabanını kullanır. Geliştirme ve kurallar: `AGENTS.md`,
`CLAUDE_CODE_HANDOVER.md`. Yayın için GitHub repo ayarlarında şunlar gerekir:

- **Settings → Secrets and variables → Actions** altında `SUPABASE_ACCESS_TOKEN` ve `GEMINI_API_KEY` secret'ları
  (Gemini anahtarı yalnızca "Supabase fonksiyonunu yayınla" iş akışında Supabase'e yazılır; uygulamaya gömülmez)
- **Settings → Pages → Source: GitHub Actions**

## iPhone uygulaması (Expo Go, ücretsiz)

Uygulama App Store'daki ücretsiz **Expo Go** içinde çalışır. Her güncellemede `.github/workflows/ios.yml`
EAS Update ile yeni sürümü yayınlar; telefonda uygulamayı kapatıp açmak yeterlidir.
Açma bağlantısı: `exp://u.expo.dev/e4446685-6bd2-4e1c-b0d0-cb1c025e1905?channel-name=production`
Gerekli secret: `EXPO_TOKEN`.

## iPhone uygulaması (TestFlight)

Uygulama kendi adı ve simgesiyle TestFlight'tan da kurulabilir. Expo Go'ya giden güncellemeler TestFlight
uygulamasına da gider; yeni derleme yalnızca yerel (native) bir paket eklendiğinde gerekir.

**Yeni TestFlight sürümü (bilgisayar gerekmez):** GitHub → Actions → "iPhone uygulaması" → Run workflow →
`action: build`. Derleme ~10-20 dakika sürer ve bitince otomatik olarak TestFlight'a gönderilir; Apple'ın
işlemesi 5-15 dakika daha sürer.

- İmza sertifikası ve profili ilk derlemede otomatik oluşturuldu (EAS'te saklı).
- TestFlight'a gönderim için uygulama numarası App Store Connect anahtarıyla otomatik bulunur.
- Gerekli GitHub secret'ları: `EXPO_TOKEN`, `ASC_API_KEY_P8` (.p8 dosyasının içeriği),
  `ASC_KEY_ID`, `ASC_ISSUER_ID`, `APPLE_TEAM_ID` (App Store Connect API anahtarı, Admin rolünde).

**Diğer eylemler:** `submit` son derlemeyi yeniden TestFlight'a gönderir, `logs` son derlemenin EAS
kaydındaki hataları gösterir.

Not: Uygulamanın teknik adı Türkçe harfsiz `FisTarayici`'dir (Türkçe harfler derleme araçlarında hedef adını
bozuyordu); telefonda görünen ad `ios.infoPlist.CFBundleDisplayName` ile "Fiş Tarayıcı"dır.

## Sürümler ve geri dönüş

Her sürüm ve commit kodu [CHANGELOG.md](CHANGELOG.md) içindedir. Eski bir sürüme dönmek için Actions'ta
iş akışını **ref** kutusuna commit kodunu yazarak çalıştırın (ayrıntılar CHANGELOG'da).

## Kurulum (geliştirici)

### 1. Supabase

1. Supabase Dashboard'da **SQL Editor**'ü açın, `supabase/migrations/001_receipts.sql` dosyasının içeriğini yapıştırıp çalıştırın.
   Bu işlem tabloyu, RLS kurallarını ve özel `receipt-images` bucket'ını oluşturur.
2. **Authentication > Providers > Email** ayarının açık olduğundan emin olun.
   Uygulamada üye olma ekranı yoktur: **Authentication > Users > Add user** ile kendi hesabınızı ekleyin ve
   **Authentication > Sign In / Providers** sayfasında "Allow new users to sign up" ayarını kapatın.
3. **Project Settings > API** sayfasından Project URL ve Publishable key (ya da eski adıyla `anon` key) değerlerini alın.
4. Sonraki kurulumlar (`002`–`012`) Actions → **"Veritabanı kurulumu"** iş akışıyla uygulanır (yalnız ekleme yapar,
   fişlere dokunmaz, tekrar çalıştırılabilir). Kurulmamış bir özellik varsa uygulama eski davranışla çalışmaya devam eder.

### 2. Ortam değişkenleri

```bash
cp .env.example .env
```

`.env` dosyasını doldurun: Supabase URL ve anahtarı, [Google AI Studio](https://aistudio.google.com/apikey)'dan alacağınız Gemini API anahtarı.

### 3. Çalıştırma

```bash
npm install
npx expo start
```

Telefonda **Expo Go** ile QR kodu okutun. Native modül eklerseniz development build gerekir:
`npx expo run:android` / `npx expo run:ios`.

### 4. Testler

```bash
npm test                                   # birim testleri (CI'da her yayında çalışır)
NODE_PATH=$(npm root -g) npm run test:e2e  # tarayıcı testleri: web'i dist-e2e/'ye derler, ana akışları dener
NODE_PATH=$(npm root -g) npm run test:e2e:web  # aynısı web paneli (web/) için
```

Uçtan uca testler (`e2e/`) sahte bir Supabase (`https://e2e.supabase.co`) ve sahte Gemini kullanır; gerçek
veritabanına dokunmaz. Fiş tarihleri bugüne göre üretildiği için takvimden bağımsızdır. Playwright ve Chromium
gerekir (`CHROMIUM_PATH` ile tarayıcı yolu verilebilir).

## Mimari: VisionService

```
src/services/vision/
├── VisionService.ts        ← arayüz: analyzeReceipt(image) → ReceiptData
├── receiptPrompt.ts        ← ortak system prompt + JSON şeması
├── parseReceiptJson.ts     ← ortak doğrulama/normalize (sayı, tarih, kategori)
├── GeminiVisionAdapter.ts  ← @google/genai
├── ClaudeVisionAdapter.ts  ← Anthropic Messages API (hazır, çalışır durumda)
└── index.ts                ← getVisionService(): env'e göre adapter seçer
```

Ekranlar yalnızca `getVisionService()` fonksiyonunu kullanır. **Claude'a geçmek için:**

```env
EXPO_PUBLIC_VISION_PROVIDER=claude
EXPO_PUBLIC_ANTHROPIC_API_KEY=sk-ant-...
```

Yeni bir sağlayıcı eklemek için `VisionService` arayüzünü uygulayan bir sınıf yazıp `index.ts` dosyasındaki `switch` bloğuna ekleyin.

## ⚠️ Güvenlik notu

Veritabanı ve fotoğraflar satır düzeyinde güvenlikle (RLS) korunur: her kullanıcı yalnızca kendi fişlerini görür.
Gemini anahtarı yalnızca Supabase'de gizli değer olarak durur; fişler `supabase/functions/analyze-receipt` ile
okunur ve bu fonksiyonu yalnızca giriş yapmış kullanıcılar çağırabilir. Yayın iş akışları pakette bir Google API
anahtarı bulursa yayını durdurur. Önerilenler:

1. **Yeni hesap açılışını kapatın.** Uygulamayı yalnızca siz kullanıyorsanız: Supabase → Authentication →
   Sign In / Providers → **Allow new users to sign up** kapalı. Böylece başkaları hesap açıp depolamanızı kullanamaz.
2. **Eski Gemini anahtarını yenileyin.** 1.36.0'dan önceki sürümlerde anahtar web paketinin içindeydi; bir kez
   açığa çıkmış sayılır. Google AI Studio'da yeni anahtar oluşturup eskisini silin → GitHub'da `GEMINI_API_KEY`
   secret'ını güncelleyin → Actions'ta **"Supabase fonksiyonunu yayınla"** iş akışını çalıştırın. Faturalandırmayı
   açarsanız Google AI Studio'da harcama sınırı da koyun.

## Depolama (Supabase Free Plan)

| Kopya | Çözünürlük | Kalite | Boyut |
|---|---|---|---|
| AI'a gönderilen | 1600px genişlik | %75 | Saklanmaz |
| Arşiv (Storage) | 900px genişlik | %45 | ~50–120 KB |

1 GB'lık free plan kotasına yaklaşık 10.000 fiş sığar. Bucket, dosya başına 1 MB sınırıyla (taslaklar AI için daha yüksek çözünürlükte tutulur, kaydedilince silinir) ve yalnızca JPEG kabul edecek şekilde yapılandırılmıştır.
