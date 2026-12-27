# SCAN PROJESİ — CLAUDE CODE DEVİR VE GELİŞTİRME YÖNERGESİ (HANDOVER)
**Tarih:** 13 Kasım 2026 (ilk sürüm: 1 Kasım 2026)  
**Güncel Sürüm:** 1.60.0 · Web 1.9.0  
**Ana (yayın) dalı:** `claude/pos-receipt-scanner-app-tk3b0z` — Claude Code oturumları kendi dallarında çalışır ve PR ile buraya birleştirir  
**Canlı Web Yayını:** https://mylifer.github.io/scan/  

---

## 1. YÖNETİCİ ÖZETİ VE MİMARİ DÖNÜŞÜM

Claude Code'un bıraktığı **v1.48.0** sürümünden itibaren projede iki paralel ve köklü dönüşüm gerçekleştirilmiştir:

1. **Mobil Uygulama (Expo SDK 58 / React Native):** Kök dizinde (`src/`) korunmuş, test kapsamı 211 teste yükseltilmiş, e-fatura PDF blob hatası çözülmüş ve mobil kararlılığı %100 muhafaza edilmiştir.
2. **Yeni Web Mimarisi (`web/` — Next.js 16 + HeroUI v3):** Mobil web kısıtlamalarını aşmak ve tam teşekküllü bir masaüstü paneli sunmak amacıyla bağımsız bir **Next.js 16 (App Router), React 19, Tailwind CSS v4** projesi kurulmuştur. Başlangıçta shadcn/ui kullanılmış, **Web 1.1.0'da tamamen HeroUI v3'e geçilmiştir** (shadcn/Radix/sonner yoktur, geri getirilmez).

> Aşağıdaki Faz 1–3 tarihçesi geçmiş kaydıdır; o dönemin stil kararlarının (cam efekti, shadcn sınıfları, `%2` tablo çizgileri) bir kısmı Web 1.1.x'te kaldırılmıştır. **Güncel kurallar için Bölüm 4'e ve `AGENTS.md`'ye bakın.**

---

## 2. GERÇEKLEŞTİRİLEN BÜTÜN GELİŞTİRMELER (KRONOLOJİK DÖKÜM)

### Faz 1: Hibrit/Mobil Düzeltmeleri ve İlk Web Genişletmeleri (v1.49.0 – v1.52.1)
- **1.49.0 (`7094d8a`):** Web arayüzünün ilk shadcn/ui tasarım sistemi ile yenilenmesi.
- **1.50.0 (`243b69f`):** e-Faturalarda satır içi anında PDF önizleme penceresi (modal) ve hover anında arka planda çeken sıfır gecikmeli `pdfCache` mimarisi.
- **1.50.1 (`d10e740`):** Yeni derleme sonrası tarayıcıdaki açık sekmelerde "Loading module failed" (404 chunk) hatasını önleyen CI chunk önbellekleme ve ErrorBoundary otomatik yenileme sistemi.
- **1.51.0 (`d055851`):** e-Faturalarda tekli ve çoklu onay kutusu seçimi; toplu Excel (`.xlsx`) ve toplu PDF paketi (`ZIP` / `ZipStream`) dışa aktarımı.
- **1.51.1 (`85bb546`):** Tablo onay kutusu sütun hizalama, mükerrer kutuların temizlenmesi ve ekran altına sabit yüzen eylem çubuğu (`floating bar`).
- **1.52.0 (`f7f5fc8`):** Web panelinin tüm iç sayfalarının (Fişler, e-Faturalar, KDV Dengesi, Ayarlar, Fiş/Fatura Detayları, Kategoriler, Firmalar, Vergi Takvimi, Çöp Kutusu) masaüstü web UX standartlarına kavuşturulması.
- **1.52.1 (`4aaeba6`):** iOS mobil uygulamasında PDF açılışında yaşanan `Creating blobs from 'ArrayBuffer' are not supported` hatasının düzeltilmesi (`pdfCache` tarayıcı/mobil izolasyonu).

---

### Faz 2: Bağımsız Next.js 16 Web Dashboardu (`web/` Klasörü, Web 0.1.0 – Web 1.0.0)
- **Web 0.1.0 (`b6cd354`):** Next.js 16 (App Router, static export, `basePath: /scan`), React 19, Tailwind CSS v4 ve shadcn/ui iskeletinin kurulması.
- **Web 0.2.0 (`100998a`):** Fişler ekranı, filtreler, fiş düzenleme formu, toplu Excel ve fotoğraflı muhasebe paketi (ZIP) indirme motoru.
- **Web 0.3.0 (`31730c8`):** e-Faturalar ekranı, iframe tabanlı PDF önizleme dialogu, UBL fatura detayları modalı, dönem matrah/KDV analiz dialogu.
- **Web 0.4.0 (`b981f30`):** KDV takibi, Türkiye mali mevzuatına uygun Vergi Takvimi (resmi tatil ve hafta sonu ertelemeleriyle), Bütçe takip ekranı, Firma listesi ve benzer firma adı birleştirme önerileri (`FirmMergeDialog`), 25 hazır + özel Kategori yönetimi.
- **Web 0.5.0 (`b74b5f6`):** Ayarlar merkezi, 30 günlük otomatik geri dönüşümlü Çöp Kutusu (`TrashTab`), tam ZIP yedekleme ve akıllı mükerrer korumalı geri yükleme (`BackupTab`), sistem hata günlüğü ve Gemini Edge Function üzerinden masaüstü fiş tarama (`ReceiptForm` & `vision.ts`).
- **Web 1.0.0 (`f702dc1`):** `.github/workflows/deploy-web.yml` iş akışının Next.js statik çıktısına (`web/out -> dist/`) geçirilerek GitHub Pages'e canlı yayına alınması (eski sürümlere dönüş için Expo fallback mimarisi korundu).

---

### Faz 3: Apple Native Glass Tasarımı, Tipografi ve Finansal Motor Geliştirmeleri (Web 1.0.1 – Web 1.0.21)
- **Web 1.0.1 (`934f076`):** Sidebar responsive davranışı, turkuaz dikey aktif haplar (`before:bg-primary`), mobil yan çekmece (`Sheet`) ve mobil alt gezinti çubuğu (`MobileNav`).
- **Web 1.0.2 (`e47bbec`):** Modal genişlik sınırlamalarının (`sm:max-w-sm`) kaldırılarak `max-w-7xl` seviyesine çıkarılması, UBL 7 sütunlu fatura kalem tablosundaki yatay kaydırma ve taşma sorunlarının giderilmesi.
- **Web 1.0.3 (`07bd0c5`):** Kenar çubuğunun modern SaaS ve FinTrack mimarisine göre baştan tasarlanması, "+ Yeni Fiş Tara" birincil CTA butonu, daraltılmış simge modu (`collapsed`), kenar çubuğuna entegre canlı aylık harcama kartı (`SidebarMonthlyCard`).
- **Web 1.0.4 (`f662a30`):** Radix UI ve Tailwind v4 uyumsuzluğu yaratan sahte state seçicilerinin resmi shadcn `data-[state=active/checked/open]` standardına dönüştürülmesi, koyu mod kart kenarlıkları ve overlay kontrast optimizasyonları.
- **Web 1.0.5 (`8602e2d`):** QNB eSolutions servisinin yeni kesilen giden faturalarda KDV'yi gecikmeli bildirmesi sorununu çözen **UBL XML Fallback** motoru. Eksik KDV'li faturaların XML'i arka planda çözümlenerek KDV tutarı ve matrahı anında listeye ve dönem toplamına yansıtılır. **Ayrı bir `ublFallback.ts` dosyası yoktur:** mantık `supabase/functions/qnb-efatura/index.ts` içindeki `tutarlariTamamla` fonksiyonunda (sunucu) ve `efatura-view.tsx` içindeki `handleDetayLoaded` geri çağrısındadır (detay açılınca istemcide tamamlama).
- **Web 1.0.6 (`6d76edb`):** e-Faturalar tablosunda sütun başlıklarına tıklanarak çift yönlü sıralama (Tarih, Firma Türkçe alfabe sıralaması `Intl.Collator("tr-TR")`, Tür, KDV ve Toplam Tutar).
- **Web 1.0.7 (`e681030`):** Daraltılmış kenar çubuğunda logo ve menü butonlarının 48px sınırında taşmasını önleyen `size-9` ve Tooltip mimarisi.
- **Web 1.0.8 – 1.0.9 (`2067979`, `6973d5e`):** Sistem genelinde Geist font ailesine geçilmesi, modal tutar özetlerindeki `font-mono` sınıflarının temizlenerek standart Geist Sans `tabular-nums` tipografisine kavuşturulması.
- **Web 1.0.10 (`2300c7b`):** e-Fatura detay modalının 7 sütunlu kalem tablosuna kusursuz sığdırılması, tablodaki satır içi fatura görüntüleme butonunun turkuaz birincil aksiyona (`[ 📄 Görüntüle ]`) dönüştürülmesi.
- **Web 1.0.11 (`629f858`):** UI geneline akıcı sayfa geçiş animasyonları (`template.tsx`), taktil dokunsal basılma geri bildirimi (`active:scale-[0.98]`), modal/çekmece 200ms `ease-out` yumuşak eğrileri.
- **Web 1.0.12 (`c7d56e0`):** Vergi Takvimi tablosunda vadesi geçmiş kayıtların varsayılan olarak gizlenmesi, "Geçmiş satırları göster" onay kutusu ve dinamik geçmiş sayacı rozeti.
- **Web 1.0.13 (`687d3b2`):** Fişler sayfasında hantal 16 seçenekli açılır menünün kaldırılarak Apple Native `[Tüm Zamanlar | Aylık | Yıllık]` segmented switch ve ay stepper'ına (`‹ [Ay] ›`) geçilmesi; muhasebeye gönderilen fişlerin düşülen KDV izolasyonu ve **devreden KDV hesaplama motoru**.
- **Web 1.0.14 (`caf3fdc`):** Fişler sayfasında **Apple Native Glass (macOS Tahoe & Apple Wallet)** tasarımına geçilmesi: Frosted glass kartlar (`backdrop-blur-xl bg-card/75 border-border/80`), squircle monogram ikonları, 4 hiyerarşik finansal kart ve Apple Wallet tarzı boş durum ekranı.
- **Web 1.0.15 (`a261b27`):** Sistem genelinde Geist harici tüm fontların ve `font-mono` kalıntılarının temizlenmesi, Türkçe karakter (`latin-ext`) desteğinin garantiye alınması.
- **Web 1.0.16 – 1.0.18 (`fe080cb`, `11ad07b`):** Emojiler yerine **Seçenek 02: Minimalist Monogram & Status Dot** (Linear & Swiss B2B Enterprise) stiline geçilmesi: 25 kategori için neon dairesel durum noktası (`dotColor`), 2 harfli büyük monogram (`AK`, `RE`, `MA`, `TE` vb.) ve yarı saydam Geist rozetleri.
- **Web 1.0.17 – 1.0.19 (`4059c80`, `08629ae`):** Koyu modda tablolardaki parlak beyaz ızgara hissinin tamamen yok edilmesi; satır çizgisi opaklığının `%14` -> `%5` -> **ultra-soft %2 (`rgba(255, 255, 255, 0.02) !important`)** seviyesine indirilmesi.
- **Web 1.0.20 (`f1bdd62`):** e-Faturalar sayfasındaki üst metrik kartlarının da Apple Native Glass tasarımına geçirilmesi (4 kart: Toplam Belge, Toplam Tutar, Net KDV, Dönem Analizi).
- **Web 1.0.21 (`b009dbb`):** e-Faturalar sayfasına Apple Segmented Switch ile **"Tümünü Göster (O Tarihe Kadar)"** dönemi eklenmesi. QNB portalındaki ilk faturadan seçilen aya kadar 3'erli paralel sorguyla tüm faturaları çeken ve tekilleştiren `fetchAllFaturalar` motoru.
- **Web 1.0.22 (`38e17fa`):** İnceleme düzeltmeleri.
  - *"Tümünü Göster" artık eksik veriyi sessizce göstermiyor:* Yüklenemeyen aylar ve QNB'den gelen uyarılar kalıcı bir uyarı şeridinde gösterilir. Hiçbir ay yüklenemezse hata verilir. Eksik sonuç önbelleğe alınmaz. Kapsam sınırı (36 ay, ilk ay bilinmiyorsa 12 ay) bilgi notu olarak yazılır.
  - *Yeni sürüm koruması:* Önceki yayınların `_next/static` parçaları 30 gün saklanır. Açık sekmeler `version.json` dosyasını okuyup "Yenile" bildirimi gösterir. Eski parça hatasında sayfa bir kez otomatik yenilenir (`VersionGuard`, `(app)/error.tsx`).
- **Web 1.0.23 (`0a47bae`):** Standart temizliği. Temel `Card` bileşeni cama geçirildi, böylece tüm sayfalar aynı kartları kullanıyor. Çift para birimi ("₺… TL") 32 yerde düzeltildi. Çöp Kutusu'nda `CategoryBadge` kullanılıyor. Emoji kalıntıları ve Geist Mono kaldırıldı.
- **Web 1.0.24 (`729b557`):** Yedek geri yüklemede PNG/PDF fotoğraflar doğru içerik türüyle yükleniyor, yedek manifestinde gerçek sürüm kodu var, kök lint uyarısız.
- **1.53.0 · Web 1.0.25 (`3538f2d`):** Devreden KDV kuralı "gönderim ayı − 1" olarak değişti (mobil + web). Toplu fiş eklemede yüklenemeyen fotoğraflar artık kaybolmuyor; "Tümünü Onayla" eklendi.
- **1.53.1 · Web 1.0.26 (`651b64c`):** KDV ekranları QNB yanıt vermeyince sonsuza dek yükleniyordu; QNB çağrıları süre sınırlı, gelmezse KDV fişlerle hesaplanıp uyarı gösteriliyor (`src/lib/kdvYukle.ts`).
- **1.53.2 · Web 1.0.27 (`c008823`):** KDV sayfaları kalıcı e-Fatura önbelleğiyle aşamalı açılıyor: önce fişler + kayıtlı sonuç (anında), güncel QNB arka planda.


### Faz 4: HeroUI v3, Yerel Görünüm ve Doğruluk Düzeltmeleri (Web 1.1.0 – 1.60.0 · Web 1.9.0)
- **Web 1.1.0 (`953a831`):** Tüm web bileşenleri shadcn/ui'dan HeroUI v3'e taşındı; shadcn, Radix ve sonner kaldırıldı.
- **Web 1.1.1 (`b07f633`):** HeroUI bileşenlerine verilen özel stiller (cam efekti, tablo başlık arka planı, buton gradyanları, `%2` satır çizgileri) kaldırıldı; bileşenler heroui.com'daki görünümüyle kullanılıyor.
- **Web 1.2.x (`2e51bac`, `474d760`, `4f41a90`):** Yüzen kenar çubuğu (⌘K arama, ⌘B daraltma), kart/pencere içindeki alanlar `variant="secondary"`, vergi takvimi yeniden düzeni, tam ekran PDF önizleme.
- **1.54.0 · Web 1.3.0 (`7fe8205`):** Gönderilen fişler gönderim ayına göre süzülebiliyor (`gonderimAyi`).
- **1.54.1 · Web 1.3.1 (`f766ffb`):** Tam kod incelemesi düzeltmeleri: hesap değişince önbellekler temizlenir, e-Arşiv çift sayımı, ÖİV/ÖTV'nin KDV'ye karışması, iptal/dövizli faturaların toplamlardan çıkarılması.
- **1.54.2 – 1.54.4:** Mobil bütçe kullanıcıya özel; Supabase CLI sabit; çöp kutusu temizliği sınırsız; kaydırarak silme onay ister. `86c332a`: Next.js 16.4.6 ve haftalık güvenlik taraması (`guvenlik.yml`).
- **1.55.0 · Web 1.4.0:**
  - *Devreden fişlerde çift KDV kapatıldı:* Hedef aydan eski tarihli (geç gönderilen) bir fiş, kendi ayının gelen e-Faturalarıyla da eşleştirilir (`devredenFisAylari`, `oncekiGelenleriGetir`, `kdvAyHesapla(..., oncekiGelen)`).
  - *Bütçe bulutta:* `user_settings` tablosu (008); telefon ve web aynı bütçeyi görür (`src/lib/budgetSync.ts`).
  - *Web hata kaydı:* Web paneli de yakalanmamış hataları ve sayfa hatalarını `app_errors`'a yazar (`reportError`, `ErrorReporter`).
- **1.56.0 · Web 1.5.0:** Fiş kalemleri (009 `receipt_items`): yeni fişlerde tarama sırasında okunur; eski fişler `kalem-doldur` fonksiyonuyla kota sıfırlanmadan önceki saatte okunur; Ayarlar → Fiş Kalemleri'nde model denemesi; fiş detayında kalem listesi. Toplu taramada önerilen saat kotanın gerçek yenilenme saatini (yaz 10:00 / kış 11:00) izler.
- **1.57.0 · Web 1.6.0:** Kesin mükerrer fiş (aynı tarih, fiş no ve tutar; VKN'ler çelişmiyorsa) kaydedilmez; hatalı kontrol haneli VKN/TCKN kaydı engeller (boş VKN serbest). Web fiş formuna da mükerrer kontrolü eklendi; Fişler sayfası kayıtlı verideki mükerrerleri ve hatalı VKN'leri gösterir.
- **1.57.1:** Toplu taramada bağlantı hataları (`isNetworkError`, iOS/Supabase mesajları dahil) 3 ve 8 sn arayla yeniden denenir (`withRetry(..., shouldRetry)`), kota/okuma hatası denenmez; kuyruk çalışmıyorken `processing` kalan taslak ekranda `failed` sayılır.
- **1.58.0 · Web 1.7.0:** Mükerrer şüphesinde iki fişin fotoğrafı yan yana; kesin mükerrer de kullanıcı "Farklı Fiş, Kaydet" derse kaydedilir.
- **1.59.0 · Web 1.8.0:** Beyannameden devreden KDV (`src/lib/devredenKdv.ts`, 010 `user_extras`); KDV indirim süresi sınırı; geç gönderilen fişlerin etiketi "Ocak tarihli fişler"; Ba-Bs takvimden kaldırıldı; haftalık veritabanı kopyası (`yedek.anlik`) ve 30 günlük yedek hatırlatması; yeni üye kaydı kapalı; web paneli için tarayıcı testleri (`e2e/web.cjs`).
- **1.60.0 · Web 1.9.0:** Fiş işaretleri (`src/lib/fisIsareti.ts`): "Faaliyet dışı" yalnız hatırlatma, "KDV'ye dahil değil" KDV hesabı dışında. Ayrı sütun yok; `etiketler` içindeki iki özel etiket (yedek, çöp kutusu ve arama kendiliğinden çalışır). Mobil testler parçalı çalışabilir: `E2E_PARCA=1/4 node e2e/run.cjs`.
- **1.61.0 · Web 1.10.0:** Otomatik faaliyet kontrolü (011): kullanıcı faaliyetini Ayarlar'a yazar; okunan fişler, fiş kalemleri ve gelen e-Faturalar kendiliğinden "faaliyet dışı" / "kısmen faaliyet dışı" işaretlenir (ayrıntı: bölüm C, Fiş kalemleri).
- **1.63.0 · Web 1.12.0:** Ortak giderler (fiş + gelen e-Fatura), tahmini kâr, ay kapanışı, muhasebeciye tek akışta gönderme, kısa ana sayfa + Raporlar (mobil), çoklu fiş yükleme ve ⌘K arama (web), ürünlerde arama, sunucuda planlı tarama ve bildirim (012). Kurallar: bölüm C.6–C.8.
- **1.64.0 · Web 1.13.0:** Gönderim günü seçilebilir ve sonradan düzeltilebilir (`gonderimAni`, `gonderimGunuHatasi` · `src/lib/gonderim.ts`; `SentDateHost` mobil, `SentDateDialog` web). KDV dönemi seçilen güne göre belirlenir.
- **1.65.0 · Web 1.14.0:** İade fişi (eksi tutar) ve fişin kişisel kısmı (`receipts.kisisel`, 013); tek eşleştirme kuralı (`src/lib/eslestirme.ts`), tutar/KDV uyuşmazlığı sorusu (`fisTutarlilik.ts`), KDV'nin kesin olmadığı durumlarda uyarı (`kdvUyarilari`), webde gönderilmiş fişi düzeltince yeniden gönderim sorusu. Hesaplar `hesapCekirdegi.test.ts` içinde bağımsız ikinci hesapla karşılaştırılır.
- **1.66.0 · Web 1.15.0:** Yeni simge "Yüzde" (`assets/icon.svg` → `scripts/render-icons.cjs`; web işareti `web/src/components/app-icon.tsx`) ve açılış canlandırması (`src/lib/acilis.ts`, `src/components/AcilisOrtusu.tsx`; kilit penceresinde de durur). Duran açılış rengi `app.json` → `expo-splash-screen` ile `ACILIS_RENK.duz` aynı kalmalı; saydam `splash-icon.png` silinirse duran ekran beyaz olur.
- **1.66.1:** 1.66.0'ın TestFlight derlemesi (9) açılışta çöktü: `expo-modules-core` 58.1.0, React Native 0.88.0'da olmayan `RCTStatusBarAppearance` sınıfını arıyordu. Yerel parçalar `expo` 58.0.26 ile çıkan sürümlere birebir sabit (`yerelSurumler.test.ts`); açılış canlandırması Reanimated yerine React Native `Animated` kullanır.
- **1.67.0:** iCloud yedeği: yerel modül `modules/icloud-yedek` (seçilen klasörün yer imi, iCloud yetkisi yok), kurallar `src/lib/icloudYedek.ts`, akış `src/services/backup/icloudYedek.ts`. Yalnızca 1.67.0+ TestFlight derlemesinde görünür.

---

## 3. PROJE YAPISI VE ÇALIŞMA DİZİNLERİ

```
scan/
├── src/                         # Expo / React Native Mobil Uygulama Kaynak Kodları (SDK 58)
│   ├── app/                     # Expo Router dosya tabanlı rotaları
│   ├── components/              # Mobil bileşenler
│   ├── lib/                     # Ortak saf TypeScript yardımcıları ve algoritmaları
│   └── __tests__/               # Kök testleri (Node native test runner, 298 test)
├── web/                         # YENİ Next.js 16 Masaüstü Web Uygulaması
│   ├── src/
│   │   ├── app/                 # Next.js 16 App Router
│   │   │   ├── (app)/           # Korumalı SaaS paneli rotaları
│   │   │   │   ├── fisler/      # Fişler & Giderler
│   │   │   │   ├── efaturalar/  # e-Faturalar & UBL Görüntüleyici & Tümünü Göster
│   │   │   │   ├── kdv/         # KDV Dengesi ve Raporlama
│   │   │   │   ├── butce/       # Harcama & Kategori Bütçeleri
│   │   │   │   ├── firmalar/    # Firma Listesi & Birleştirme
│   │   │   │   ├── kategoriler/ # Monogram Kategori Yönetimi
│   │   │   │   ├── vergi-takvimi/# Akıllı Vergi Yükümlülükleri
│   │   │   │   ├── ayarlar/     # Ayarlar, Çöp Kutusu, Yedekleme, Hata Günlüğü
│   │   │   │   ├── layout.tsx   # Dashboard Layout (Sidebar + Header)
│   │   │   │   └── template.tsx # Sayfa geçiş animasyonu (slide & fade)
│   │   │   ├── globals.css      # Tailwind v4 + `@import "@heroui/styles"`; yalnız turkuaz `--accent` ezilir
│   │   │   └── layout.tsx       # Root layout, Geist font tanımları (latin-ext)
│   │   ├── components/          # HeroUI tabanlı sayfa bileşenleri (components/ui yok)
│   │   └── lib/                 # Web veri katmanı (13 test dosyası, 56 Vitest testi)
├── supabase/
│   ├── migrations/              # 001–013 SQL kurulumları (yalnız ekleme yapar, tekrar çalıştırılabilir)
│   └── functions/               # analyze-receipt (Gemini), qnb-efatura (QNB SOAP + UBL KDV tamamlama),
│                                # kalem-doldur (eski fiş kalemleri), _shared/kalemler.ts (uygulamayla ortak)
├── .github/workflows/
│   ├── deploy-web.yml           # Web uygulamasını GitHub Pages'e derleyip yayınlayan iş akışı
│   ├── ios.yml                  # iOS: EAS Update / TestFlight derleme
│   ├── db-migrate.yml           # Veritabanı kurulumlarını (en son 011) Supabase'e uygular
│   ├── supabase-functions.yml   # Supabase fonksiyonlarını yayınlar
│   ├── e2e.yml / smoke-test.yml # Tarayıcı testleri (PR'larda)
│   └── guvenlik.yml             # npm audit (kilit dosyası değişince + haftalık)
└── CHANGELOG.md                 # Tüm sürümlerin ve commit kodlarının eksiksiz günlüğü
```

---

## 4. KRİTİK GELİŞTİRME YÖNERGELERİ & KURALLAR

Claude Code olarak projede çalışırken aşağıdaki kurallara **mutlaka** uyunuz:

### A. Tipografi ve Stil Kuralları
1. **Yalnızca Geist Fontu:** Sistemde `font-mono`, `Inter` veya sistem fontu kullanılmaz. Parasal değerler, tarihler ve kodlarda `font-mono` yerine `Geist Sans` ile birlikte `tabular-nums` sınıfı kullanılır (`latin-ext` destekli).
2. **Kategori Rozetleri:** Emojiler kesinlikle kullanılmaz. `CategoryBadge` bileşeni kullanılır (`dotColor` parıltılı neon nokta + 2 harfli büyük harf monogram).
3. **Tablolar:** HeroUI `Table` kendi görünümüyle kullanılır (Web 1.1.1'de `%2` satır çizgisi gibi tüm ezmeler kaldırıldı); `Card` içine sarılmaz. Kurallar: tek `Table.Column isRowHeader`, seçim kutuları `slot="selection"`, tıklanabilir satırlar `onAction`.
4. **Native HeroUI görünümü:** Web 1.1.1'den itibaren cam efekti ve tüm bileşen stil ezmeleri kaldırıldı; bileşenler heroui.com'daki görünüm ve animasyonlarıyla kullanılır. HeroUI bileşenlerine yalnız yerleşim sınıfları verilir (ayrıntı: AGENTS.md).
5. **Para Birimi:** `formatTL` sonucu "₺1.234,56" biçimindedir; sonuna " TL" eklenmez.

### B. e-Fatura ve Finansal Hesaplamalar
1. **UBL KDV Fallback:** Yeni kesilen giden faturalarda QNB servisinden KDV boş gelebilir. Mantık `supabase/functions/qnb-efatura/index.ts` → `tutarlariTamamla` içindedir (ayrı `ublFallback.ts` dosyası **yoktur**). Bilinen sınırlar: yalnızca KDV *boş* (`typeof kdv !== 'number'`) ise tamamlanır, `0` gelen KDV tamamlanmaz; istek başına en fazla 25 fatura UBL'den (5'erli paralel) tamamlanır. Fonksiyon değişikliği `supabase-functions.yml` ile yayınlanır. Bozulmamalıdır.
2. **Tümünü Göster Modu:** e-Faturalarda "Tümünü Göster" açıkken tarihe göre kümülatif sorgu (`fetchAllFaturalar`, `web/src/lib/efatura.ts`) çalışır. QNB API kotasını korumak için sorgular `limit: 3` eşzamanlı parçalarla gönderilir. Saf yardımcılar test edilir: `tumuAyAraligi` (ay aralığı, `TUMU_MAX_AY = 36`, `TUMU_VARSAYILAN_AY = 12`) ve `aySonuclariniBirlestir` (tekilleştirme, uyarıları koruma, eksik ay bildirimi). Kurallar: eksik sonuç (yüklenemeyen ay veya alınamayan ilk ay) **önbelleğe alınmaz**, hiçbir ay yüklenemezse hata fırlatılır, uyarılar kullanıcıya gösterilir.
3. **Devreden KDV Mantığı (1.53.0'dan itibaren, `src/lib/kdvAy.ts` → `fisKdvAyi`):** Muhasebeciye bir ay içinde gönderilen fişler bir önceki ayın beyannamesine girer.
   - Gönderilmiş fiş: **gönderim ayı − 1** (Kasım'da gönderilen → Ekim).
   - Gönderilmemiş fiş: **bulunulan ay − 1** (Kasım'dayken → Ekim). Son gönderimin ne zaman yapıldığına bakılmaz.
   - **İndirim süresi (`kdvSuresiGecti`):** Fişin KDV'si, tarihinin yılını izleyen yılın Aralık dönemine kadar indirilebilir (KDVK 29/3). Süresi geçen fiş toplama katılmaz, `fis.suresiGecen` ile ekranda bildirilir.
   - **Bu kural beyannamedeki "önceki dönemden devreden KDV" değildir.** O tutar kullanıcının son beyannamesinden girilir (`user_extras.kdv_devreden_ay/tutar`), sonraki aylar `devredenHesapla` ile zincirlenir (en fazla 12 ay). Aradaki ayın e-Faturaları alınamazsa tahmin yürütülmez, not gösterilir. `KdvAy.sonuc` devredensizdir; ekrandaki sonuç `netSonuc(sonuc, devreden)`.
   - Fiş tarihinden önceki bir aya düşülemez: fiş tarihi daha yeniyse kendi ayında kalır (Kasım'da eklenen Kasım fişi → Kasım).
   - KDV ekranları aşamalı yüklenir: önce fişler + kalıcı önbellekteki son e-Fatura sonucu (mobil `kaliciDonemOku`, web `readPersistedDonem`), ardından `kdvVerileriniGetir` (`src/lib/kdvYukle.ts`) ile güncel QNB. QNB süre sınırlıdır (120 sn); alınamazsa kayıtlı sonuç kalır ve uyarı gösterilir. Ekran asla QNB'yi beklerken boş kalmamalı.
   - Veritabanı sorgusu `kdvFisFiltresi` ile mobil (`getKdvReceipts`) ve web (`listReceiptsForKdv`) arasında ortaktır; kesin eleme `fisAyaAitMi` ile yapılır.
   - **Mükerrer fiş ve VKN (tek kaynak `src/lib/receiptExtras.ts`):** `duplicateLevel` aynı tarihli iki fişi `kesin` (fiş no + tutar aynı, VKN'ler çelişmiyor: biri ya da ikisi boş olabilir), `olasi` (ör. fiş no yok, tutar aynı; ya da VKN + fiş no aynı, tutar farklı) ya da `null` sayar. Her iki durumda da yeni fişin ve kayıtlı fişin **fotoğrafları yan yana** gösterilir, karar kullanıcınındır: görsel olarak farklıysa farklı fiştir ("Farklı Fiş, Kaydet"). Mobil `confirmIfDuplicate(data, excludeId, yeniFoto)` → `DuplicateCompareHost`, web `receipt-form.tsx` mükerrer penceresi. Toplu onay şüpheli fişi kaydetmez, incelemeye bırakır. Otomatik (yapay zekâ ile) görsel karşılaştırma bilerek yok: kota harcar ve yanılabilir. Tutar şartı bilerek var: aynı mağazanın farklı kasaları aynı gün aynı fiş numarasını verebilir. `taxIdError` kontrol hanesi tutmayan VKN/TCKN'yi engeller (düzenlemede kayıtlı VKN'ye dokunulmadıysa engellemez: `validateForm(v, { kayitliVkn })`, yalnız uyarı); **VKN boş bırakılabilir** (bazı fişlerde yoktur ya da okunmaz), boş VKN hiçbir yerde hata ya da uyarı değildir. Kayıtlı veri için `findDuplicateGroups` / `invalidTaxIdRows` (web Fişler uyarısı).
   - **Fiş ↔ e-Fatura eşleştirmesi:** Aynı gün, tutar ±5 kuruş ve (ikisinde de varsa) aynı VKN olan fiş sayılmaz, çünkü KDV'si gelen e-Faturada sayılmıştır. Hedef aydan eski tarihli (devreden) fişler için o fişlerin aylarının gelen e-Faturaları da getirilir (`devredenFisAylari` → en fazla 12 ay, `oncekiGelenleriGetir` → 3'erli, süre sınırlı, alınamazsa kalıcı önbellek) ve `kdvAyHesapla`'ya `oncekiGelen` olarak verilir. Bu faturaların KDV'si hedef aya **eklenmez**; yalnızca eşleştirme içindir. Yeni bir KDV ekranı yazarken bu parametreyi atlamayın, yoksa geç gönderilen fişin KDV'si iki kez indirilir.
4. **Toplu Fiş Ekleme (mobil):** Yüklenemeyen fotoğraflar **asla otomatik silinmez** (`pendingStore.markFailed` yalnızca sayar). Aynı oturumda 2 kez daha denenir (`withRetry`), uygulama öne gelince ve "Tekrar Dene" ile yeniden yüklenir; yalnızca kullanıcı "Vazgeç ve Sil" derse silinir. "Tümünü Onayla" (`lib/bulkApprove.ts`) hatalı, olası mükerrer ve yapay zekânın emin olamadığı (`belirsiz`) fişleri kaydetmez, incelemeye bırakır.

### C. Ortak Kullanıcı Verisi ve Hata Kaydı
1. **Aylık bütçe (`src/lib/budgetSync.ts`, 008 `user_settings`):** Cihazda (mobil AsyncStorage, web localStorage) kullanıcıya özel kopya + bulut. Girişte ve ekran açıldıkça (dakikada en fazla bir) buluttan okunur; bulutta satır yoksa cihaz değeri yazılır. İnternetsiz değişiklik `budget:monthly:<uid>:pending` ile işaretlenir ve sonraki eşitlemede buluttakini ezer. Tablo yoksa (008 kurulmamışsa) eskisi gibi yalnız cihazda çalışır. Bulut erişimi `setBudgetRemote` ile verilir (mobil `useAuth`, web `AuthProvider`); `lib/budget.ts` Supabase'i doğrudan içe aktarmaz (testler için).
2. **Hata kaydı (`app_errors`, 006):** Mobil `src/services/errorLog.ts`, web `web/src/lib/errorLog.ts` → `reportError`. Web'de `ErrorReporter` (kök layout) yakalanmamış hataları, `(app)/error.tsx` sayfa hatalarını yazar. İnternet hataları, eski sürüm parçası hataları (VersionGuard yeniler), tarayıcı eklentisi hataları, oturumsuz durumlar ve aynı sekmede tekrarlanan hata yazılmaz; sekme başına en fazla 30 kayıt. Kayıtlar Ayarlar → Hata Kayıtları'nda (mobil + web birlikte) görünür. Harici servis (Sentry vb.) yoktur.

3. **Fiş kalemleri (009, `receipt_items`):**
   - Kurallar, istem parçası ve şema tek yerde: `supabase/functions/_shared/kalemler.ts` (uygulama `src/lib/kalemler.ts` üzerinden kullanır; Deno'da da çalışsın diye başka dosya içe aktarmaz).
   - **Yeni fişler:** Kalemler fiş okumasıyla **aynı istekte** okunur (kota harcamaz). `ReceiptData.kalemler` formdan geçerken `ReceiptFormValues.kalemler` ile taşınır (düzenlenmez); kayıttan sonra `kalemleriKaydet` yazar ve `kalem_durumu`'nu `okundu`/`yok` yapar. Bu adım hata fırlatmaz; yazılamazsa fiş geriye dönük okumaya kalır. `kalemler === undefined` elle giriş demektir.
   - **Eski fişler:** `kalem-doldur` fonksiyonu (`--no-verify-jwt`; kimlik doğrulaması içeride). pg_cron 06:00–07:59 UTC arası 5 dakikada bir `x-kalem-cron` başlığıyla çağırır (gizli değer Vault'ta `kalem_cron_secret`, `kalem_cron_dogrula` ile doğrulanır). Fonksiyon yalnızca **Pasifik 23:00–23:55** (kota sıfırlanmadan önceki saat) çalışır, yalnızca Flash modelleri, model başına 12,5 sn aralık (dakikada 5), çağrı başına en fazla ~140 sn (Gemini isteği 40 sn, fotoğraf 15 sn sınırlı; aşılırsa fiş sıraya döner). 429/5xx'te fiş sıraya döner, model o çağrıda bırakılır. Fişler `isleniyor` ile kilitlenir (10 dk sonra yeniden alınır), 3 başarısız denemede `okunamadi`.
   - **Deneme:** Oturumlu kullanıcı `{deneme: true, model, adet≤20}`; web Ayarlar → Fiş Kalemleri (`kalemDenemesiYap` istenen sayıya ulaşana kadar art arda çağırır). Kalite ölçüsü `kalemlerTutarli` (kalem toplamı fiş toplamının ±%1'i).
   - Sunucuda hizmet anahtarıyla fotoğraf indiren her fonksiyon önce `kendiFotografi` (`_shared/fotograf.ts`) ile fotoğrafın kayıt sahibinin klasöründe olduğunu denetler.
   - Fişin tutar/KDV alanlarına **asla** dokunulmaz. Fotoğraf değişince `kalemleriSifirla` eski kalemleri siler; çöpten/yedekten geri yüklenen fişin kalemleri yoktur, `kalem_durumu` boş gelir ve yeniden okunur.
   - **Faaliyet kontrolü (011):** `user_extras.faaliyet` doluysa çalışır; kural ve şemalar `supabase/functions/_shared/faaliyet.ts`. Fişler okuma isteğinin içinde kontrol edilir (`receipt_items.faaliyet_disi` + kaydetmeden önce konan etiket); gelen e-Faturalar 8'erli gruplarla `qnb-efatura` `islem: 'faaliyet'` üzerinden bir kez kontrol edilir, karar `efatura_isaretleri` tablosunda durur (`kaynak: 'elle'` olanlar değişmez). Faaliyet değişince otomatik kararlar silinip yeniden verilir. Oturum başına en çok 120 fatura; hata olursa durur, sonraki açılışta sürer. Yapay zekâya yalnızca satıcı adı ve ürün adları gider. Elle ya da karekodla girilen fişler kontrol edilmez.
4. **Yedek (010):** Her pazar 04:17'de `yedek.al()` (pg_cron) fiş kayıtlarını dışarıya kapalı `yedek.anlik` tablosuna jsonb olarak kopyalar, son 12 kopya kalır; fotoğraf içermez ve aynı Supabase projesinde durur. Proje dışı yedek ZIP'tir: `user_extras.son_yedek_at` 30 günden eskiyse mobil ana sayfa ve web Fişler hatırlatır; fotoğrafı eksik yedek "alındı" sayılmaz.
   Kopyadan geri alma (SQL Editor; önce `select id, alindi_at, fis_adedi from yedek.anlik order by id desc`; var olan fişlere dokunmaz):
   ```sql
   do $$
   declare s text;
   begin
     select string_agg(quote_ident(column_name), ', ') into s from information_schema.columns
       where table_schema = 'public' and table_name = 'receipts' and is_generated = 'NEVER';
     execute format('insert into public.receipts (%1$s) select %1$s from jsonb_populate_recordset(null::public.receipts,
       (select icerik->''receipts'' from yedek.anlik where id = %2$s)) on conflict (id) do nothing', s, 1); -- 1: kopyanın id'si
   end $$;
   ```
5. **Üyelik:** Supabase'de yeni kayıt kapalı (`disable_signup`); uygulamada "Hesap Oluştur" yoktur.
6. **Giderler (012, `src/lib/giderler.ts`):** "Toplam Gider", bütçe, kategoriler ve tahmini kâr fişler + gelen e-Faturalardır; aynı alışverişin fişi ve e-Faturası bir kez sayılır. "Tüm Zamanlar" ve web Fişler sayfası yalnızca fiştir ("Fiş Toplamı"). Kategori satıcıya göre `efatura_kategorileri` tablosunda durur (faturalar saklanmaz). Eksik ay varsa toplam yanında not gösterilir. Arka plandaki QNB sorguları yalnız `donemGetirArkaPlan` (mobil) / `fetchDonemArkaPlan` (web) ile yapılır: ilk başarıya kadar sırayla gider ve giriş hatasında durur (QNB hesabı kilitlenmesin). Olağan dışı fatura hariç listesi `user_extras`'tadır; telefon ve web aynı KDV'yi gösterir.
7. **Planlı tarama (012, `supabase/functions/planli-tarama`):** Planlarken okuma isteği (`okumaIstegi`) taslağın `istek` sütununa yazılır. pg_cron 5 dakikada bir, zamanı gelmiş taslak varsa fonksiyonu çağırır (`x-kalem-cron`). Sunucu metni `ham`'a yazar; uygulama ya da web ilk açılışta `parseReceiptJson` ile çözümler (ikinci bir çözümleyici yazmayın). Kota/yoğunlukta 1 saat ertelenir, kalıcı hatada 3 deneme. Uygulama, sunucuya planlanan taslağı ancak 30 dakika gecikirse `claimDrafts` ile devralır. Bildirim Expo push ile gider (`bildirim_cihazlari`); telefon kaydedilemezse yerel hatırlatma kurulur (`draftPush.ts`). Kendi iOS derlemesinde push için Apple bildirim anahtarı gerekir; `app.json`'a expo-notifications eklentisi eklenmemiştir. 012 yoksa planlı taslak eskisi gibi uygulama açılınca okunur.
8. **Web adres süzgeçleri:** Fişler, e-Faturalar, Firmalar, Giderler ve Yeni Fiş süzgecini adresten alır (`components/layout/adresli.tsx`); ⌘K penceresi (`command-palette.tsx`) bu adreslere gider.

### D. Yeni Sürüm Koruması (Chunk 404)
GitHub Pages özel header göndermediği için Next.js'in `deploymentId` sürüm uyumsuzluğu koruması çalışmaz. Yerine şunlar kullanılır, kaldırılmamalıdır:
1. `deploy-web.yml` önceki yayınların `_next/static` parçalarını `actions/cache` ile saklar (30 günden eskiler budanır) ve yeni pakete ekler.
2. `deploy-web.yml` `NEXT_PUBLIC_APP_VERSION` (commit) değerini derlemeye verir ve `dist/version.json` yazar. `web/src/components/version-guard.tsx` bu dosyayı odak/görünürlük değişiminde ve 5 dakikada bir okur; sürüm değiştiyse kalıcı "Yenile" bildirimi gösterir.
3. Parça yükleme hatasında (`isChunkLoadError`, `web/src/lib/appVersion.ts`) sayfa 30 sn korumalı olarak bir kez yenilenir. Panel hata sınırı: `web/src/app/(app)/error.tsx` (Next 16'da prop adı `reset` değil `retry`).

### E. Derleme, Test ve Kalite Kapıları
Herhangi bir görevi tamamlamadan önce kök ve web dizinlerinde kalite kapılarını çalıştırınız:

```bash
# 1. Kök testleri (Mobil & ortak kodlar - 360 test):
npm test -- --run
npx expo lint
npx tsc --noEmit

# 2. Web uygulaması kontrolleri (56 test):
cd web
npm run typecheck
npm run lint
npm test
npm run build
cd ..

# 3. Tarayıcı testleri (sahte arka uç, Playwright gerekir):
npm run test:e2e       # mobil uygulamanın web derlemesi
npm run test:e2e:web   # web paneli
```

### F. Yayınlama ve Sürüm Takibi
1. Yapılan her geliştirmeyi `CHANGELOG.md` dosyasına `## <mobil> · Web <web> — <commit>` başlığıyla ekleyiniz (yalnız biri değiştiyse yalnız o). Mobil sürüm `app.json` → `expo.version`'dadır.
2. `claude/pos-receipt-scanner-app-tk3b0z` dalına push yapıldığında GitHub Actions (`deploy-web.yml`) otomatik olarak Next.js web uygulamasını derleyip GitHub Pages'e yayınlar. Başka bir dalda (ör. Claude Code oturum dalı) yapılan değişiklikler, bu dala birleştirilene kadar yayına çıkmaz.
3. API anahtarlarının istemci tarafı kodlara gömülmediğinden emin olunuz (CI kontrolü `AIza` anahtarlarını denetler).
4. Veritabanı değişikliği yeni bir `supabase/migrations/00N_*.sql` dosyasıdır (yalnız ekleme, `if not exists`, `receipt_schema_version()` artırılır); `db-migrate.yml` bu dosyayı uygulayacak ve tetikleyecek şekilde güncellenir. Uygulama, kurulum yapılmamışken de çalışmaya devam etmelidir (`PGRST205`/`42P01` → eski davranış).
