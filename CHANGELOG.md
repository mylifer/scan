# Sürüm Geçmişi

Her sürümün yanındaki **commit kodu**, o sürüme geri dönmek için kullanılır.

## Geri dönüş nasıl yapılır?

1. GitHub'da **Actions** sekmesini açın: https://github.com/mylifer/scan/actions
2. Soldan **"Web sürümünü yayınla"** iş akışını seçin → sağdaki **"Run workflow"** düğmesi.
3. **ref** kutusuna aşağıdaki tablodan dönmek istediğiniz sürümün commit kodunu yazın → **Run workflow**.
4. iPhone (Expo Go) için aynısını **"iPhone uygulaması"** iş akışında, `action: update` seçerek yapın.
5. Tekrar en son sürüme dönmek için aynı adımları **ref boş** bırakarak yapın.

> Not: Geri dönüş yalnızca yayını eski koda çevirir; veritabanındaki fişlerinize dokunmaz.

**Sağlam yedek:** 1.24.0'ın tam hâli GitHub'da ayrı bir dalda saklanıyor: `backup/stable-1.24.0` (commit `070c18b`). Geri dönmek için **ref** kutusuna `070c18b` yazmanız yeterli.

---

## 1.69.0 · Web 1.17.0 — `a58929f`
- **Gönderimler (telefon ve web):** muhasebeciye gönderildi olarak işaretlenen fişler "Kasım 2026 Gönderimi" gibi ay ay listelenir; her ayın fiş sayısı, toplamı, KDV'si ve hangi KDV dönemine girdiği görünür. Bir aya girince fişler gönderildikleri güne göre sıralanır, fişe dokununca açılır. Geçmiş gönderimler de listededir. Telefonda ana sayfada ve Ay Kapanışı'nda, web'de sol menüde.

## 1.68.0 · Web 1.16.0 — `c4d5266`
- **"Sorun Değil":** "Kontrol edilmesi gereken fişler" uyarısı (web) ve Ay Kapanışı'ndaki mükerrer ve hatalı VKN uyarıları (telefon ve web) tek tek ya da topluca kapatılabilir. Karar iki uygulamada da geçerlidir, hiçbir tutarı değiştirmez.
- Kaydederken "Farklı Fiş, Kaydet" denmişse aynı uyarı sonradan yeniden çıkmaz.
- Aynı fişin yeni bir kaydı eklenirse uyarı geri gelir. Kararı geri almak için web'de "Geri Al"a basın ya da fişteki "mükerrer değil" / "VKN kontrol edildi" etiketini silin.

## 1.67.1 · Web 1.15.1 — `82c3c39`
- **Hatalı VKN artık kaydı durdurmuyor (telefon ve web):** geçersiz numara silinir, fiş VKN'siz kaydedilir ve bu, kayıt mesajında yazar. Yapay zekânın yanlış okuduğu numara forma hiç yazılmaz; okunamayan VKN toplu onayda da fişi bekletmez.
- **Düzeltme (telefon uygulaması):** fiş kaydedildikten sonra ekran boş kalabiliyordu; "Kaydetmeden Çık" da aynı nedenle takılabiliyordu.
- **Fiş sayfasında muhasebe durumu:** en üstte "Muhasebeciye gönderildi" ve günü ya da "Muhasebeciye gönderilmedi" yazar (telefonda bilgi en alttaydı, web'de yoktu).

## 1.67.0 — `56a2ad0`
- **iCloud'a yedek (iPhone):** Ayarlar → Yedek'te bir kez iCloud Drive klasörü seçilir; "Tam Yedek Al" bundan sonra sormadan o klasöre koyar. "Başka Yere Kaydet" eski paylaşım menüsünü açar.
- **Otomatik iCloud yedeği:** uygulama açıldığında son yedeğin üzerinden bir hafta geçtiyse, fişler değiştiyse ve Wi-Fi varsa kendiliğinden yedek alır (değişiklik olmasa da 28 günde bir).
- Yedek, iCloud'a yüklendiği görülünce "alındı" sayılır. Son 3 yedek kalır; eskiler ancak yenisi yüklendikten sonra silinir, klasördeki başka dosyalara dokunulmaz.
- iCloud doluysa, klasöre ulaşılamıyorsa ya da fotoğraf eksikse ana sayfada ve Ayarlar'da uyarı çıkar.
- Kurulum: yeni bir TestFlight sürümü gerekir ("iPhone uygulaması" → `action: build`). Eski sürümde yedek eskisi gibi çalışır.

## 1.66.1 — `2a247b3`
- **Düzeltme (iPhone):** 1.66.0'ın TestFlight sürümü (derleme 9) açılır açılmaz kapanıyordu. Uygulamanın hazır parçalarından biri, telefonun çekirdek parçasında olmayan bir şeyi arıyordu; hepsi birbirine uyan sürümlere getirildi ve yeniden bozulmasını önleyen bir test eklendi.
- Kurulum: yeni bir TestFlight sürümü gerekir ("iPhone uygulaması" → `action: build`).

## 1.66.0 · Web 1.15.0 — `e5d01d1`
- **Yeni simge (mobil + web):** Mor zeminde beyaz yüzde işareti ve turuncu nokta. iPhone'un karanlık ve tek renkli ikon görünümleri için ayrı halleri var. Web panelinde giriş sayfası, menü ve tarayıcı sekmesi de yeni simgeyi kullanır.
- **Açılış canlandırması (mobil):** Uygulama baştan açılırken noktadan yüzde işareti doğar (1,4 sn). Arka plandan dönüşte oynamaz; "Hareketi Azalt" açıkken simge kıpırdamaz.
- Kurulum: ana ekrandaki simge ve mor açılış zemini yalnızca yeni bir TestFlight sürümüyle gelir ("iPhone uygulaması" → `action: build`); canlandırma güncellemeyle de gelir.

## 1.65.0 · Web 1.14.0 — `a5947b5`
- **İade fişi (mobil + web):** Mağazaya geri verdiğiniz ürünün fişini "İade fişi" olarak kaydedebilirsiniz; giderden ve düşülecek KDV'den çıkar.
- **Bir kısmı kişisel fiş (mobil + web):** Fişteki kişisel ürünleri işaretleyin ya da tutarını yazın; o kısmın KDV'si düşülmez, tahmini kârda gider sayılmaz. Toplam harcamada kalır.
- **Gönderilmiş fişi düzeltme (web):** Muhasebeyi ilgilendiren bir düzeltmede, telefondaki gibi yeniden gönderilip gönderilmeyeceği sorulur.
- **Tutar denetimi (mobil + web):** KDV'si toplamına uymayan fiş kaydedilmeden önce sorulur, toplu onayda atlanır. Anlaşılmayan tutar 0 sayılmaz, uyarı çıkar.
- **Hesap düzeltmeleri:** Geç gönderilen fişin e-Faturası her durumda bulunur, iki kez sayılmaz. "KDV'ye dahil değil" işareti, e-Faturası da olan fişlerde de geçerli. Aynı fatura listede iki kez gelirse bir kez sayılır. Kestiğiniz iade faturaları giderlerden düşülür.
- **Kesin olmayan sonuç uyarısı:** Alınamayan ay, eksik olabilecek liste, KDV bilgisi gelmeyen ya da dövizli fatura varsa sonucun üstünde "Bu ayın KDV'si kesin değil" yazar.
- Kurulum: dal yayına birleşince "Veritabanı kurulumu" (013) kendiliğinden çalışır.

## 1.64.0 · Web 1.13.0 — `29671e6`
- **Gönderim günü (mobil + web):** Fişleri "gönderildi" olarak işaretlerken günü seçebilirsiniz; seçmezseniz bugün yazılır. Yanlış günle işaretlenmiş fişlerin günü de sonradan düzeltilebilir. Pencerede KDV'nin hangi döneme yazılacağı görünür; ileri bir gün ya da fişin tarihinden önceki bir gün kabul edilmez.
- **Düzeltme:** Geniş ekranda fiş başlığında tarih yerine "Invalid Date" yazıyordu; düzeltildi.

## Altyapı (sürüm numarası değişmedi) — `972f11b`
- **Güvenlik:** Eski fişlerin ürünlerini okuyan sunucu parçası, fotoğrafı indirmeden önce fişin sahibine ait olduğunu denetliyor.
- **Yayın araçları:** GitHub'daki yayın işlerinin kullandığı araçlar güncel sürümlerine yükseltildi. Uygulamada görünen bir değişiklik yok.

## 1.63.0 · Web 1.12.0 — `6ac2990`
- **Giderler (mobil + web):** Toplam gider, bütçe ve kategoriler artık fişlerle birlikte gelen e-Faturaları da sayıyor. Hem fişi hem e-Faturası olan alışveriş bir kez sayılır. Bir satıcının kategorisini değiştirirseniz o satıcının bütün faturalarına uygulanır. "Tüm Zamanlar" yalnızca fişleri gösterir.
- **Tahmini Kâr (mobil + web):** Kestiğiniz faturalar ile giderlerin KDV hariç farkı ve üç aylık geçici vergi tahmini. Maaş, kira, SGK gibi kalemler hesapta yoktur; kesin tutarı muhasebeciniz hesaplar.
- **Ay Kapanışı (mobil + web):** Beyannameden önce yapılacaklar tek listede: bekleyen taslaklar, iki kez kaydedilmiş fişler, hatalı vergi numaraları, gönderilmemiş fişler, alınamayan e-Faturalar.
- **Muhasebeciye Gönder (mobil + web):** Fişler, fotoğraflar, e-Fatura listeleri ve KDV özeti tek pakette. Fişler siz onaylayınca "gönderildi" olur.
- **Planlı tarama uygulamayı açmadan çalışıyor:** Planladığınız saatte fişleri sunucu okuyor, bitince telefona bildirim geliyor. Fişler yine siz onaylayınca kaydedilir.
- **KDV sayfası (mobil + web):** Beyan edilecek ayla açılıyor, sonuç en üstte, son güne kaç gün kaldığı yazıyor, tutarlara dokununca belgeler açılıyor. Telefon ve web aynı ay için aynı KDV'yi gösteriyor.
- **Telefon:** Ana sayfa kısaldı, grafikler Raporlar'a taşındı, fiş listesi tek ekranda toplandı.
- **Web'de fiş ekleme:** Birden fazla fotoğraf seçilebilir, sürüklenip bırakılabilir ya da yapıştırılabilir; sırayla okunur. Telefonda onay bekleyen fişler de buradan kaydedilebilir.
- **Arama:** Fişlerin içindeki ürünler de aranıyor ("toner"). Web'de ⌘K ile sayfa, fiş, firma ve e-Fatura tek kutudan bulunuyor.
- **Toplu işlemler (mobil + web):** Kategori, İşaretle, Gönderildi ve Sil her yerde aynı.
- **Düzeltmeler:** Okunamayan fiş tarihi artık sessizce bugünün tarihi olmuyor, uyarı çıkıyor. 2026 fatura sınırını aşan fişlerde hatırlatma var. Web e-Faturalar tablosunda tarihler gün.ay.yıl.
- Kurulum: dal yayına birleşince "Veritabanı kurulumu" (012) kendiliğinden çalışır. Kurulana kadar planlı tarama eskisi gibi uygulama açılınca başlar.

## 1.62.0 · Web 1.11.0 — `3903736`
- **Resmi unvan (mobil + web):** Fiş formunda VKN/TCKN okununca ya da yazılınca, numaranın e-Fatura kaydındaki resmi unvanı altında gösteriliyor. Fişteki firma adı bu unvana benzemiyorsa uyarı çıkıyor; "Firma adı yap" ile resmi unvan tek dokunuşla firma adına yazılıyor. Bilgi QNB hesabınızdan gelir.
- **Fatura karekodu:** Firmayı daha önce kaydetmediyseniz adı artık resmi kayıttan dolduruluyor. Faturadaki alıcı numarası sizin değilse ya da hiç yazılmamışsa uyarı çıkıyor.
- Resmi kayıtta yalnızca e-Fatura kullanan firmalar var; küçük işletmelerde "kayıt yok" yazabilir. Uyarılar kaydetmeyi engellemez, firma adı siz istemeden değişmez.

## 1.61.0 · Web 1.10.0 — `f456f2b`
- **Kendiliğinden "faaliyet dışı" işareti (mobil + web):** Ayarlar → Faaliyetim'e vergi levhanızdaki faaliyeti bir kez yazıyorsunuz. Bundan sonra okunan her fişte, faaliyetinizle ilişkilendirilemeyen ürünler (giyim, kozmetik, ev eşyası, oyuncak gibi) kendiliğinden işaretleniyor. Fişin tamamı ilgisizse "faaliyet dışı", yalnızca bazı ürünleri ilgisizse "kısmen faaliyet dışı" etiketi geliyor; kaydetmeden önce görüp kaldırabilirsiniz.
- **Gelen e-Faturalar (mobil + web):** Faturaların ürün satırları da kontrol ediliyor. Listede etiketi, fatura detayında hangi satırların ilgisiz olduğu, üstte toplam adet ve KDV görünüyor. Her fatura bir kez kontrol edilir; sizin elle verdiğiniz karar değişmez. Web'de yalnızca bu faturalar süzülebilir.
- **Fiş kalemleri:** Fiş detayında ilgisiz ürünler ve toplamları yazıyor.
- İşaretler yalnızca bilgidir, KDV hesabını değiştirmez. Yemek, yakıt, ulaşım, market gibi iş için de yapılabilecek alışverişler işaretlenmez. Elle ya da karekodla girilen fişler kontrol edilmez.
- Telefondaki listelerde fiş işareti artık satırın başında; önceden sonda olduğu için kesilip görünmeyebiliyordu.
- Kurulum: dal yayına birleşince "Veritabanı kurulumu" (011) kendiliğinden çalışır. Kurulana kadar uygulama eskisi gibi çalışır.

## 1.60.0 · Web 1.9.0 — `054320e`
- **"KDV'ye dahil değil" işareti (mobil + web):** Muhasebecinizin kabul etmediği fişleri tek tek ya da toplu işaretleyebiliyorsunuz. Fiş harcamalarınızda kalıyor, KDV hesabına, "KDV alacağı" toplamına ve Excel özetindeki alacağa katılmıyor. KDV sayfasında kaç fişin ve ne kadar KDV'nin sayılmadığı yazıyor. İşaret istediğiniz an kaldırılabilir.
- **"Faaliyet dışı" işareti (mobil + web):** İşinizle ilgisiz görünen fişler için hatırlatma. Hesabı değiştirmez; KDV sayfasında tutarı gösterilir ki muhasebecinize sorabilesiniz.
- **Süzme:** Telefonda Tüm Fişler → Fiş İşareti, web'de Fişler → İşaret ile yalnızca işaretli fişler listelenir.
- Kurulum gerekmez: işaretler fişin etiketlerinde saklanır; yedekte ve çöp kutusunda korunur.

## 1.59.0 · Web 1.8.0 — `c8e56cc`
- **Önceki dönemden devreden KDV (mobil + web):** Son KDV beyannamenizdeki "Sonraki Döneme Devreden KDV" tutarını KDV sayfasından bir kez giriyorsunuz; uygulama sonraki ayları bu tutardan başlayarak hesaplıyor ve ödenecek KDV'den düşüyor. Aradaki bir ayın e-Faturaları alınamazsa tahmini bir rakam yerine uyarı gösteriliyor. Yeni beyanname verilince tutarı güncelleyin.
- **İndirim süresi geçen fişler sayılmıyor (mobil + web):** Bir fişin KDV'si en geç izleyen yılın sonuna kadar indirilebiliyor (2024 fişi 2026'da indirilemez). Bu fişler artık toplama katılmıyor, kaç tane olduğu ve tutarı sayfada yazıyor. Yeni fişte de kaydetmeden önce uyarı çıkıyor.
- **Karışan isim düzeltildi:** Muhasebeciye geç gönderilen eski fişler "Ocak Devreden KDV" yerine "Ocak tarihli fişler" adıyla listeleniyor.
- **Vergi takvimi:** Eylül 2024'ten itibaren kaldırılan Ba-Bs formları takvimden çıkarıldı.
- **Yedek:** Fiş kayıtlarının bir kopyası her pazar veritabanında kendiliğinden saklanıyor (son 12 hafta; fotoğraflar hariç). Bu kopya aynı Supabase projesinde durduğu için, 30 gündür ZIP yedeği indirilmediyse telefon ve web hatırlatıyor.
- **Güvenlik:** Yeni üye kaydı kapatıldı, giriş ekranındaki "Hesap Oluştur" düğmesi kaldırıldı. Bilinen yüksek ve kritik açıkları olan paketler yamalandı.
- **Testler:** Web panelinin ana akışları her sürümden önce gerçek tarayıcıda deneniyor.
- Kurulum: dal yayına birleşince "Veritabanı kurulumu" (010) kendiliğinden çalışır. Kurulana kadar devreden KDV ve yedek hatırlatması görünmez, gerisi eskisi gibi çalışır.

## 1.58.0 · Web 1.7.0 — `d9e0a74`
- **Mükerrer şüphesinde fotoğraflar yan yana (mobil + web):** Aynı tarih, fiş numarası ve tutarla (ya da fiş no yoksa aynı tarih ve tutarla) kayıtlı bir fiş varsa, yeni fişin ve kayıtlı fişin fotoğrafları yan yana gösteriliyor; dokununca büyüyor. Karar sizde: aynı fişse "Aynı Fiş, Kaydetme", görsel olarak farklıysa "Farklı Fiş, Kaydet". 1.57.0'da aynı fiş numaralı fişler hiç kaydedilemiyordu; farklı iki fiş aynı numarayı taşıyorsa (ör. aynı mağazanın iki kasası) bu yanlış engelliyordu.
- **Web → Fişler uyarısı:** Aynı tarih, fiş no ve tutarlı fişler "fotoğraflarını karşılaştırın" diye gösteriliyor.

## 1.57.1 — `bdeec15`
- **Toplu taramada bağlantı kopması (mobil):** iPhone'da kısa süreli bağlantı kopmalarında (Wi-Fi/mobil veri geçişi, uygulamanın arka plandan dönmesi) fiş okuma birkaç saniye arayla iki kez daha deneniyor. Bağlantı gerçekten yoksa kuyruk ilk fişte duruyor; önceden kalan her fiş tek tek deneniyor ve hepsi "okunamadı" oluyordu. Hata mesajı artık İngilizce teknik metin yerine "İnternet bağlantısı yok gibi görünüyor".
- **Yarıda kalan taslak (mobil):** Okuma sırasında uygulama kapanırsa taslak sonsuza dek "taranıyor" olarak dönüp duruyordu; dokunulamıyor ve "Tüm Taslakları Sil" onu atlıyordu. Artık "okunamadı" olarak görünüyor: tekrar taranabiliyor ya da silinebiliyor.

## 1.57.0 · Web 1.6.0 — `36bc239`
- **Aynı fiş iki kez kaydedilemiyor (mobil + web):** Aynı tarih, fiş numarası ve tutarla kayıtlı bir fiş varsa yeni kayıt engelleniyor ve kayıtlı fiş açılabiliyor. Önceden yalnızca uyarı çıkıyor, "Yine de Kaydet" ile geçilebiliyordu; böylece aynı fişin KDV'si iki kez düşülebiliyordu. Fişte VKN okunmuyorsa fiş no ve tutar yeterli. Fiş numarası olmayan, yalnızca tarih ve tutarı aynı fişlerde eskisi gibi sorulur.
- **Hatalı VKN kaydedilmiyor (mobil + web):** Kontrol hanesi tutmayan VKN/TCKN (çoğu zaman fotoğraftan yanlış okunmuş bir rakam) artık kaydı engelliyor; yazarken de uyarı çıkıyor. Fişte VKN yoksa ya da okunmuyorsa alan boş bırakılabilir. Daha önce kaydedilmiş hatalı VKN'li bir fişin başka bir alanı düzenlenirken VKN'ye dokunulmadıysa kayıt engellenmez, yalnızca uyarı görünür.
- **Web formu:** Web panelindeki fiş formunda mükerrer kontrolü hiç yoktu; artık telefondaki kuralla aynı.
- **Kayıtlı veride kontrol (web → Fişler):** Daha önce iki kez kaydedilmiş fişler ve hatalı VKN'li fişler sayfanın üstünde bir uyarıda listeleniyor; düğmeyle yalnız bunlar gösterilip düzeltilebiliyor. Hiçbir kayıt kendiliğinden silinmez ya da değiştirilmez.

## 1.56.0 · Web 1.5.0 — `069420e`
- **Fiş kalemleri (mobil + web):** Fişteki ürün ve hizmet satırları (ad, miktar, birim fiyat, KDV oranı, tutar) artık okunuyor ve fiş detayında listeleniyor. Kalem toplamı fiş toplamını tutmuyorsa uyarı çıkıyor.
  - **Yeni fişler:** Kalemler fiş okunurken aynı istekte okunuyor; Gemini kotasından ek bir hak harcanmıyor. Toplu onayda ve formda düzeltme yapılsa da kalemler kaybolmuyor.
  - **Eski fişler:** Gemini günlük kotası yenilenmeden önceki saatte (Türkiye saatiyle kışın 10:00–10:55, yazın 09:00–09:55) o gün kullanılmayan kotayla, telefon kapalıyken bile sunucuda okunuyor. Yalnızca Flash modelleri kullanılıyor; gündüz taramalarınızın hakkına dokunulmuyor. Fişin tutar ve KDV bilgileri değişmiyor.
  - **Deneme (web → Ayarlar → Fiş Kalemleri):** Eski fişlerden 5/10/20 tanesini seçtiğiniz modelle hemen okutup kaç tanesinin toplamla tutarlı çıktığını görebilirsiniz (Flash ile Flash Lite'ı karşılaştırmak için). Okunan/bekleyen/okunamayan fiş sayıları da burada.
  - Kurulum: dal yayına birleşince "Veritabanı kurulumu" (009) ve "Supabase fonksiyonunu yayınla" iş akışları kendiliğinden çalışır; ek secret gerekmez.
- **Toplu taramada önerilen saat düzeltildi (mobil):** Kota dolunca önerilen planlama saati artık kotanın gerçekten yenilendiği saat (kışın 11:00, yazın 10:00). Önceden kışın 10:00 öneriliyordu ve tarama kota yenilenmeden başlayabiliyordu.

## 1.55.0 · Web 1.4.0 — `85d3362`
- **KDV'de çift indirim kapatıldı (mobil + web):** Muhasebeciye geç gönderilen bir fiş (ör. Eylül fişi Kasım'da gönderildi → Ekim KDV'si) artık kendi ayının gelen e-Faturalarıyla da karşılaştırılıyor. Aynı alışverişin e-Faturası varsa fişin KDV'si ikinci kez düşülmüyor ve "e-Faturayla aynı alışveriş" notunda sayılıyor.
- **Aylık bütçe hesabınızda (mobil + web):** Bütçe artık buluta kaydediliyor; telefonda girdiğiniz bütçe web panelinde de görünüyor, telefon değişince kaybolmuyor. İnternetsiz yapılan değişiklik bağlantı gelince kaydediliyor. Kurulum: Actions → "Veritabanı kurulumu" (008). Kurulum yapılana kadar bütçe eskisi gibi cihazda kalır.
- **Web hataları da kaydediliyor:** Web panelindeki beklenmeyen hatalar Ayarlar → Hata Kayıtları'nda telefon hatalarıyla birlikte görünüyor.
- **Belgeler:** Devir belgesi (CLAUDE_CODE_HANDOVER.md) ve README güncel duruma getirildi.

## 1.54.4 — `63b5831`
- **Kaydırarak silme onay soruyor (mobil):** Fişi sola kaydırıp "Sil"e dokununca artık onay isteniyor; vazgeçerseniz fiş olduğu gibi kalıyor. Çöp kutusu kurulu değilse kalıcı silme uyarısı gösteriliyor.

## 1.54.3 — `8a7de48`
- **Çöp kutusu temizliği:** 30 günü dolan fişler artık çöp kutusu ne kadar kalabalık olursa olsun en eskiden başlayarak siliniyor (önceden yalnızca son 1000 kaydın içine bakılıyordu). "Tümünü sil" gibi yüzlerce fişlik silmeler parça parça yapılıyor.

## 1.54.2 — `402b076`
- **Aylık bütçe hesaba özel (mobil):** Aynı telefonda başka hesapla girilince önceki kullanıcının bütçesi görünmüyor; çıkışta bütçe gizleniyor (web'de 1.3.1'de düzeltilmişti).
- **Yayın güvenliği:** Supabase fonksiyon yayını sabit CLI sürümüyle çalışıyor; tarayıcı testleri artık her PR'da otomatik çalışıyor.

## 1.54.1 · Web 1.3.1 — `f766ffb`
Tam kod incelemesinde bulunan hatalar düzeltildi.
- **Fotoğraf kaybı giderildi (mobil):** Toplu taramada fiş görseli yüklenemezse fiş görselsiz kaydedilir ve fotoğraf kaybolmasın diye taslak silinmez; uyarı gösterilir.
- **Hesap değişince önceki kullanıcının verisi görünmüyor (mobil + web):** Çıkış yapınca e-Fatura önbellekleri ve QNB giriş durumu temizlenir; kayıtlı e-Fatura ayları ve web'deki aylık bütçe kullanıcıya özel saklanır.
- **e-Fatura ve KDV hesapları:**
  - Web dönem özetinde e-Arşiv faturaları artık iki kez sayılmıyor; iptal ve taslak faturalar toplamlara katılmıyor.
  - KDV yalnızca KDV satırlarından hesaplanır; ÖİV/ÖTV gibi diğer vergiler KDV'ye eklenmez.
  - e-Fatura özetindeki KDV farkı tevkifatı düşer; KDV sekmesiyle aynı sonucu verir.
  - e-Fatura Excel dökümünde iptal ve dövizli faturalar ₺ toplamına katılmaz (satırlarda yine listelenir).
  - Web'de e-Faturalar toplam tutarı iade faturalarını düşüyor.
  - Seçili e-Faturaların toplamı iptalleri içermez, her para birimi ayrı gösterilir.
  - e-Fatura özeti gece yarısından sonra da bugünün faturalarını içerir.
  - QNB girişi başarısız olsa da KDV sekmesi fişleri ve kayıtlı e-Fatura verilerini gösterir.
- **Silme ve seçim (web görünümü):** Masaüstü fiş tablosundaki çöp simgesi artık onay istiyor (çöp kutusu kurulu değilse kalıcı silme uyarısı); "Seçimi Bitir" seçili fişleri temizliyor.
- **Web arama ve sayfalar:**
  - e-Fatura ve firma aramaları Türkçe harflerle çalışıyor ("ticaret" → "TİCARET").
  - Yenile sürerken dönem değiştirilirse sayfa yükleniyor durumunda takılı kalmıyor.
  - Vergi Takvimi bu yılla açılıyor; yıl seçenekleri otomatik oluşuyor.
  - e-Fatura tablosunda "Tümünü seç" kutusu doğru görünüyor.
- **Testler:** Tarayıcı (e2e) testleri son arayüz değişikliklerine göre güncellendi; 30/30 geçiyor.

## 1.54.0 · Web 1.3.0 — `7fe8205`
- **Gönderilen fişler ay ay süzülebiliyor (mobil + web):** "Kasım'da gönderilenler", "Ekim'de gönderilenler" gibi gönderim ayına göre filtre.
  - **Web Fişler:** Araç çubuğunda yeni **Gönderim** menüsü: Tümü / Bekleyenler / Tüm gönderilenler ve altında gönderim ayları (adetleriyle). Durum sütununda gönderim tarihi görünüyor; sütun başlığına tıklayınca gönderim zamanına göre sıralanıyor.
  - **Mobil Tüm Fişler:** "Yalnızca Gönderilmemişler" anahtarının yerine **Muhasebe Gönderimi** satırı; dokununca aynı seçenekler açılıyor. Fiş satırında gönderim tarihi yazıyor.
  - Gönderim ayı Türkiye saatine göre hesaplanıyor (KDV dönemi hesabıyla aynı kaynak: `gonderimAyi`).

## Web 1.2.2 — `4f41a90`
- **Fatura görüntüleme penceresi büyüdü:** PDF önizlemesi artık ekranı kaplıyor (masaüstünde kenar boşluklarıyla, mobilde tam ekran); fatura okunaklı.

## Web 1.2.1 — `474d760`
- **Form alanları ve rozetler artık kaybolmuyor:** Kart ve pencere içindeki giriş alanları gri dolgulu; soluk rozetler belirgin hâle geldi.
- **Vergi takvimi yeniden düzenlendi:** Filtreler ayrı satırda, "Geçmişi göster" anahtarı; sıradaki yükümlülük kartı net başlıklı ve renkli "kalan gün" rozetli; tabloda tarih ve gün ayrı satırlarda, başlıklar iki satıra düşmüyor; kalan süre 5 ve 15 günde renk değiştiriyor.
- KDV ve e-Fatura sayfalarındaki uyarılar HeroUI uyarı kutusuna çevrildi.

## Web 1.2.0 — `2e51bac`
- **Yeni kenar çubuğu ("Yüzen Panel"):** Kenar çubuğu artık sayfanın üstünde süzülen yuvarlak bir kart.
  - Üstte arama kutusu: menüyü filtreler, **⌘K / Ctrl+K** ile odaklanır, Enter ilk sonuca gider.
  - Logoya tıklayınca açılan menü: Yeni fiş, Ayarlar, Çıkış.
  - Altta "Yeni Fiş Tara" butonu ve kullanıcı satırı (Ayarlar / Çıkış).
  - Daraltınca (⌘B) ikon şeridine dönüyor, ikonların üzerine gelince adı görünüyor; mobilde soldan açılan çekmece.

## Web 1.1.1 — `b07f633`
- **HeroUI bileşenleri artık heroui.com'daki gibi görünüyor:** Bileşenlere verilen özel stiller (cam efekti, tablo başlık arka planı, sekme yükseklikleri, buton yuvarlatma/gradyanları vb.) kaldırıldı.
  - Tablolar HeroUI'nin kendi görünümünde (gri başlık, kart gövde); sekmelerdeki kayan gösterge, buton basma ve pencere açılış animasyonları HeroUI'deki gibi.
  - "Gelen e-Faturalar", "Tüm Zamanlar", "Tümünü Göster" sekmeleri artık iki satıra düşmüyor.
  - Arama kutuları, KPI kartları, rozetler, teslim oranı çubuğu ve kategori filtre etiketleri de HeroUI bileşenlerine çevrildi.

## Web 1.1.0 — `953a831`
- **Web panelinin tüm tasarım bileşenleri HeroUI v3'e geçti:** shadcn/ui, Radix ve sonner kaldırıldı.
  - Butonlar, kartlar, rozetler (Chip), diyaloglar (Modal / AlertDialog), açılır listeler (Select), menüler (Dropdown), sekmeler, tablolar, onay kutuları, ipuçları ve bildirimler artık HeroUI.
  - Tema korunuyor: turkuaz aksan, Geist yazı tipi, açık/koyu mod ve buzlu cam kartlar.
  - Fiş ve e-Fatura tablolarında seçim ve sıralama HeroUI tablosunun kendi özellikleriyle çalışıyor (davranış aynı).
  - Mobilde kenar menüsü HeroUI çekmecesiyle (Drawer) açılıyor.

## 1.53.2 · Web 1.0.27 — `c008823`
- **KDV sayfaları artık hemen açılıyor (mobil + web):** QNB e-Fatura servisi yavaş olduğu için sayfa açılışı uzun sürüyordu.
  - **Kalıcı önbellek:** Her ayın e-Fatura sonucu telefonda (AsyncStorage) / tarayıcıda (localStorage) saklanıyor (`kaliciDonemOku`, `readPersistedDonem`).
  - **Aşamalı gösterim:** Sayfa önce fişleri ve kayıtlı e-Fatura sonucunu gösteriyor (testte ~0,4 sn), güncel liste QNB'den arka planda geliyor. Üstte "e-Faturalar QNB'den güncelleniyor… (bugün 14:32 tarihli kayıtlı bilgiler gösteriliyor)" satırı.
  - QNB güncellenemezse boş liste yerine son kayıtlı sonuç kalıyor ve tarihiyle belirtiliyor.
  - QNB süre sınırı ekranı artık engellemediği için 120 sn'ye çıkarıldı; web'de aynı dönem için süren istek paylaşılıyor (KDV ve e-Faturalar aynı anda isterse çift istek gitmiyor).

## 1.53.1 · Web 1.0.26 — `651b64c`
- **KDV ekranı sonsuza dek yükleniyordu (mobil + web):** Ekran, fişlerle birlikte QNB'den gelen ve giden e-Faturaları da bekliyordu. QNB yanıt vermezse hiçbir şey göstermeden dönmeye devam ediyordu.
  - QNB çağrılarına 40 sn, fiş sorgusuna 30 sn süre sınırı kondu (`withTimeout`).
  - QNB gelmezse KDV fişlerle hesaplanıyor ve "e-Fatura bilgileri alınamadı" uyarısı nedeniyle birlikte gösteriliyor (dokununca / "Yenile" ile tekrar denenir).
  - Ortak yükleyici `src/lib/kdvYukle.ts` (`kdvVerileriniGetir`) mobil ve web'de aynı. 6 yeni test.

## 1.53.0 · Web 1.0.25 — `3538f2d`
- **Devreden KDV kuralı değişti (mobil + web, `src/lib/kdvAy.ts`):** Muhasebeciye bir ay içinde gönderilen fişler artık bir önceki ayın KDV'sinden düşüyor (Kasım'da gönderilen → Ekim). Gönderilmemiş fişler bulunulan aydan bir önceki ayda gösteriliyor (Kasım'dayken → Ekim); yalnızca bu ay tarihli fişler kendi ayında kalıyor. Fiş, kendi tarihinden önceki bir aya düşülmüyor. Veritabanı sorgusu mobil ve web için ortak (`kdvFisFiltresi`). 7 yeni test.
- **Toplu fiş eklemede fotoğraf kaybı giderildi (iPhone):**
  - Yükleme bağlantı kopukluğunda aynı oturumda 2 kez daha deneniyor (2 sn, 5 sn).
  - Yüklenemeyen fotoğraf artık 3 denemeden sonra sessizce silinmiyor; telefonda saklanıp uygulama öne geldiğinde yeniden deneniyor.
  - Toplu Tarama ekranında kalıcı "N fotoğraf yüklenemedi · Tekrar Dene / Vazgeç ve Sil" satırı.
  - Telefonda saklanamayan bir fotoğraf yüklenemezse kısa bildirim yerine uyarı penceresiyle yeniden eklemesi isteniyor.
- **"Tümünü Onayla" eklendi (iPhone):** Toplu Tarama ekranında ve inceleme ekranında okunan tüm fişler tek dokunuşla kaydedilebiliyor. Hatalı, olası mükerrer ya da yapay zekânın emin olamadığı alan içeren fişler kaydedilmiyor, incelemeye bırakılıyor; sonunda özet gösteriliyor.
- Kök testleri: 221 (yeni: `retry.test.ts`, `bulkApprove.test.ts`, KDV dönem testleri).

## Web 1.0.24 — `729b557`
- **Yedek geri yükleme:** Fotoğrafların içerik türü dosyanın ilk baytlarından anlaşılıyor (PNG, PDF, WebP, JPEG). Önceden hepsi `image/jpeg` olarak yükleniyordu; PNG ve PDF fişler geri yüklendikten sonra açılmayabiliyordu (`sniffImageContentType`, 1 yeni test).
- **Yedek manifesti:** Sabit "Web 0.5.0" etiketi yerine derlemedeki commit kodu yazılıyor.
- **Kök lint:** Kullanılmayan 2 import kaldırıldı; `npx expo lint` artık uyarısız.

## Web 1.0.23 — `0a47bae`
- **Apple Native Glass tasarımı tüm sayfalara yayıldı (`web/src/components/ui/card.tsx`):** Temel `Card` bileşeni cam standardına geçirildi (`rounded-2xl border-border/80 dark:border-white/[0.05] bg-card/75 backdrop-blur-xl shadow-[0_2px_16px_rgba(0,0,0,0.03)]`). KDV, Bütçe, Firmalar, Kategoriler, Vergi Takvimi, Ayarlar, Fiş formu/detayı ve Giriş ekranı artık Fişler ve e-Faturalar ile aynı kartları kullanıyor. Vurgulu kartlar (Vergi Takvimi, Dönem Analizi) koyu modda da birincil kenarlığını koruyor.
- **Çift para birimi düzeltildi:** `formatTL` zaten "₺" ile döndürdüğü halde 32 yerde sonuna " TL" ekleniyordu ("₺1.234,56 TL"). Ek kaldırıldı.
- **Çöp Kutusu:** Kategori ham metin `Badge` yerine `CategoryBadge` ile gösteriliyor.
- **Emoji kalıntısı silindi:** `category-badge.tsx` içindeki kullanılmayan 25 emoji `icon` alanı kaldırıldı.
- **Yalnızca Geist Sans:** Hata Günlüğü'ndeki `font-mono` kaldırıldı, Geist Mono fontu artık yüklenmiyor; `--font-mono` Geist Sans'a yönlendirildi.

## Web 1.0.22 — `38e17fa`
- **e-Faturalar "Tümünü Göster" artık eksik veriyi sessizce göstermiyor (`web/src/lib/efatura.ts`, `efatura-view.tsx`):**
  - Yüklenemeyen aylar ("2 ay yüklenemedi (Eylül 2026, Ekim 2026)…") ve QNB'den gelen uyarılar kalıcı bir uyarı şeridinde gösteriliyor; hiçbir ay yüklenemezse (ör. QNB bilgileri eksik) hata bildirimi çıkıyor.
  - Eksik sonuç önbelleğe alınmıyor; "Yenile" yalnızca eksik ayları tekrar çekiyor. İlk fatura ayı alınamazsa bu hata da önbelleğe alınmıyor.
  - Kapsam sınırı (en fazla 36 ay; ilk ay bilinmiyorsa son 12 ay) bilgi notu olarak yazılıyor.
  - Saf yardımcılar `tumuAyAraligi` ve `aySonuclariniBirlestir` ayrıldı, 5 yeni test eklendi.
- **Yeni sürüm sonrası "Loading chunk failed" koruması Next.js web'e taşındı:**
  - `deploy-web.yml`: Önceki yayınların `_next/static` parçaları 30 gün saklanıp pakete ekleniyor; `NEXT_PUBLIC_APP_VERSION` derlemeye veriliyor.
  - `VersionGuard`: Açık sekmeler `version.json` dosyasını odak/görünürlük değişiminde ve 5 dakikada bir okuyor; yeni sürümde "Yenile" bildirimi gösteriyor. Parça yükleme hatasında sayfa bir kez otomatik yenileniyor.
  - `(app)/error.tsx`: Panel sayfaları için cam kartlı hata ekranı (Tekrar Dene / Sayfayı Yenile).
  - 4 yeni test (`appVersion.test.ts`). Web testleri: 10 dosya, 34 test.
- **Dokümanlar:** `CLAUDE_CODE_HANDOVER.md` ve `AGENTS.md`'deki var olmayan `ublFallback.ts` referansı düzeltildi (mantık `supabase/functions/qnb-efatura/index.ts` → `tutarlariTamamla`); yeni kurallar eklendi.

## Web 1.0.21 — `b009dbb`
- **e-Faturalar sayfasına "Tümünü Göster (O Tarihe Kadar)" dönemi ve Apple Segmented Switch eklendi (`web/`):**
  - **Tümünü Göster / Aylık Segmented Denetimi (`efatura-view.tsx`):** Fişler sayfasındaki dönem anahtarıyla birebir aynı Apple Native segmented tasarımı (`[Tümünü Göster] [Aylık]`) e-Faturalar üst araç çubuğuna eklendi.
  - **O Tarihe Kadarki Tüm Faturaları Çekme (`fetchAllFaturalar` & `efatura.ts`):** İlk fatura kesilen aydan (QNB portalındaki en eski fatura ayı veya son 1-3 yıl) seçilen aya kadarki tüm aylar 3'erli paralel sorgularla güvenli bir şekilde çekilip tekilleştirilerek (`ettn` & `belgeNo` bazında) ve tarihe göre azalan sırada listelendi.
  - **Dinamik Dönem Etiketi:** Aktif ayda "Tüm Zamanlar", geçmiş bir ay seçildiğinde ise "Eylül 2026'ya Kadar (Tümü)" şeklinde gösterilen dinamik dönem etiketi; KPI kartları, Excel aktarımı, ZIP PDF indirme ve Dönem Analizi dialoguna yansıtıldı.

## Web 1.0.20 — `f1bdd62`
- **e-Faturalar sayfasındaki üst metrik widget'ları Apple Native Glass tasarımına uyarlandı (`web/`):**
  - **macOS Tahoe & Frosted Glass Kart Yapısı (`efatura-view.tsx`):** Düz ve şablon görünümlü eski `StatCard` bileşeni yerine Fişler sayfasıyla birebir uyumlu `rounded-2xl border border-border/80 dark:border-white/[0.05] bg-card/75 backdrop-blur-xl p-4.5 shadow-[0_2px_16px_rgba(0,0,0,0.03)]` buzlu cam kartları getirildi.
  - **4 Finansal Metrik Kartı:**
    - *Toplam Belge:* Mavi squircle simgesi (`FileText`), `${stats.count} Belge` rozeti, net adet ve QNB senkronizasyon durum noktası.
    - *Toplam Tutar:* Zümrüt squircle simgesi (`Receipt`), "KDV Dahil" hap rozeti, büyük punto TRY tutarı ve döviz (EUR/USD) döküm alt bilgisi.
    - *Net KDV Toplamı:* İndigo/mor squircle simgesi (`ReceiptText`), "İndirilecek / Hesaplanan KDV" rozeti ve beyanname bilgilendirme noktası.
    - *Dönem Analizi:* Amber squircle simgesi (`BarChart3`), "Rapor & Döküm" rozeti ve Matrah & KDV özet modalını tetikleyen şık Tahoe buton entegrasyonu.
  - **e-Fatura Tablo Çerçevesi:** Tabloyu saran dış kart da Tahoe cam estetiği (`rounded-2xl dark:border-white/[0.05]`) ve yumuşatılmış başlık satırıyla uyumlu hale getirildi.

## Web 1.0.19 — `08629ae`
- **Koyu modda tablo satır çizgileri (row dividers) ultra-soft %2 seviyesine çekildi (`web/`):**
  - **Ultra Düşük Kontrastlı Satır Çizgileri (`globals.css`):** Koyu modda (`.dark table tbody tr`) satırlar arasındaki yatay çizgi opaklığı `%5`'ten `%2`'ye (`rgba(255, 255, 255, 0.02) !important`) indirilerek arka planla neredeyse pürüzsüzce bütünleşen, gözü yormayan fısıltı seviyesinde bir sınır sağlandı.
  - **Başlık ve Altbilgi Çizgisi Yumuşatması (`globals.css` & `table.tsx`):** Tablo başlık satırı (`thead tr`) ve altbilgi çizgileri `%8`'den `%4`'e (`rgba(255, 255, 255, 0.04)`) çekildi.
  - **Fişler Tablosu ve Kart Sınırı (`receipts-view.tsx`):** Fiş satırları `dark:border-white/[0.02]`, iskelet satırları `dark:border-white/[0.02]` ve cam kart sınırı `dark:border-white/[0.05]` olarak güncellendi.
  - **Sistem Geneli Bütünlük:** Fişler, e-Faturalar, Bütçe, Firmalar, Vergi Takvimi ve Çöp Kutusu dahil tüm tablolarda yüksek kontrastlı ızgara hissi giderildi.

## Web 1.0.18 — `11ad07b`
- **Seçenek 02: Minimalist Monogram & Status Dot (Linear & Swiss B2B Enterprise) stili uygulandı (`web/`):**
  - **Emojisiz, Sessiz ve Profesyonel Tasarım Dili (`category-badge.tsx`):** Emojiler kaldırılarak yerine canlı ve parıldayan dairesel durum noktası (`dotColor`, örn. amber-400, rose-400, emerald-400, indigo-400 glow efektli), 2 harfli büyük harf mikro monogram (`AK`, `RE`, `MA`, `TE`, `OF`, `UL`, `KO` vb.) ve Geist typography ile kategori etiketi getirildi.
  - **Hafif & Şık Kapsayıcı (`CategoryBadge`):** Düz hatlı, yumuşak tonlu yarı saydam kapsayıcı (`bg-muted/70 border-border/80 dark:bg-zinc-900/90 dark:border-white/[0.08]`) ile hem aydınlık hem koyu modda üst seviye SaaS/Linear estetiği sağlandı.
  - **Fişler Tablosu ve Aktif Filtre Chipleri (`receipts-view.tsx`):** Fiş satırlarındaki kategori rozetleri ve filtre araç çubuğu altındaki dinamik aktif çip listesi Seçenek 02 ile güncellendi.
  - **Açılır Menülerde Durum Noktası & Monogram (`receipts-view.tsx` & `receipt-form.tsx`):** Kategori filtre menüsü ve fiş formu kategori açılır listesindeki emojiler yerine ışıltılı durum noktası ve mikro monogram kodu yerleştirildi.
  - **Kategoriler ve Bütçe Tablosu (`categories-view.tsx` & `budget-view.tsx`):** 25 hazır kategori listesi ve aylık harcama bütçe tablosu yeni stil ile tam uyumlu hale getirildi.

## Web 1.0.17 — `4059c80`
- **Koyu modda tablo satır çizgileri (row dividers) yumuşatıldı ve yüksek kontrast giderildi (`web/`):**
  - **Global Tablo Çizgisi Yumuşatması (`globals.css`):** Koyu modda (`.dark`) tablo gövdesi satırlarının alt sınır rengi `%14` parlak beyazdan `%5` opaklığa (`rgba(255, 255, 255, 0.05)`) indirilerek parlak kafes/çizgi parlaması ortadan kaldırıldı; başlık satır çizgisi ise `%8` opaklığa ayarlandı.
  - **Koyu Mod Sınır Belirteci (`globals.css`):** `.dark` kök değişkenlerindeki genel `--border` opaklığı `%14`'ten `%9`'a çekilerek tüm arayüzdeki kenarlık sertliği optimize edildi.
  - **Temel Tablo Bileşeni (`table.tsx`):** `TableRow`, `TableHeader` ve `TableFooter` bileşenlerine `dark:border-white/[0.05]` ve `dark:[&_tr]:border-white/[0.08]` tanımlanarak sistemdeki tüm tablolarda (Fişler, e-Faturalar, Firmalar, Vergi Takvimi, Bütçe, Çöp Kutusu vb.) tutarlı yumuşaklık sağlandı.
  - **Fişler Tablosu Kartı ve Satırları (`receipts-view.tsx`):** Fiş satırları ve kart kenarlıkları yumuşatılmış koyu mod değerlerine uyarlandı.

## Web 1.0.16 — `fe080cb`
- **Seçenek 04: Dual-Tone Segmentli Kategori Rozetleri (Stripe & Developer Stili) tüm sisteme uygulandı (`web/`):**
  - **Yeni `CategoryBadge` Bileşeni (`category-badge.tsx`):** Sol tarafı doymuş renkli ikon bloğu (`bg-amber-500 text-zinc-950 font-bold`), sağ tarafı yarı saydam pastel metin alanı (`bg-amber-500/10 text-amber-700 dark:text-amber-300`) ve renkli kenarlığı (`border-amber-500/30`) barındıran iki parçalı modern rozet mimarisi kuruldu.
  - **Fişler Tablosu Entegrasyonu (`receipts-view.tsx`):** Fiş satırlarındaki kategori sütununa `CategoryBadge` yerleştirildi; 25 hazır kategori ve özel kategoriler için özel renk ve ikon haritalaması sağlandı.
  - **Aktif Kategori Filtresi Chipleri:** Fişler sayfasında bir veya birden fazla kategori seçildiğinde, arama çubuğunun hemen altında tek tıkla kaldırılabilen Dual-Tone aktif filtre çipleri listelenmesi sağlandı.
  - **Kategoriler ve Bütçe Tabloları (`categories-view.tsx` & `budget-view.tsx`):** Sistem hazır kategorileri ve aylık bütçe harcama döküm tablosunda da standart `CategoryBadge` uygulanarak tasarım dili tutarlı hale getirildi.
  - **Fiş Ekleme / Düzenleme Seçicisi (`receipt-form.tsx`):** Kategori açılır menüsündeki her seçeneğin yanına ilgili kategorinin ikon glifi eklendi.

## Web 1.0.15 — `a261b27`
- **Sistem genelinde Geist tipografisi zorunlu kılındı ve font-mono kullanımı kaldırıldı (`web/` & `src/`):**
  - **Fişler Sayfası ve Kartlar (`receipts-view.tsx`):** Metrik kartlardaki tutar alanları (`₺0,00`), fiş sayıları, KDV dökümleri, teslim oranları ve fiş tablosundaki tarih/tutar sütunlarında yer alan `font-mono` sınıfları kaldırılarak sistemin asıl fontu olan `Geist Sans` (`tabular-nums font-semibold/font-bold`) tipografisine geçirildi.
  - **e-Fatura ve Modal Alanları (`efatura-view.tsx` & `fatura-detay-dialog.tsx`):** Belge no, VKN/TCKN ve ETTN alanlarındaki `font-mono` sınıfları yerine `tabular-nums` uygulanarak Geist bütünlüğü sağlandı.
  - **Vergi Takvimi ve Kategoriler (`tax-calendar-view.tsx`, `categories-view.tsx`):** Kalan gün rozeti ve kategori sayaçlarındaki `font-mono` kaldırılarak Geist Sans'a uyarlandı.
  - **Latin-Extended Türkçe Desteği (`layout.tsx`):** `Geist` ve `Geist_Mono` font tanımlarına `"latin-ext"` alt kümesi eklenerek Türkçe karakterlerin (`ş`, `ğ`, `ı`, `İ`, `ö`, `ç`) sistem fontlarına düşmeden özgün Geist glifleriyle çizilmesi sağlandı.
  - **Font Ailesi Tanımları (`globals.css` & `theme.ts`):** `--font-sans` ve paylaşılan `theme.ts` doğrudan `Geist` öncelikli hale getirildi, arayüzde yabancı font kullanımının önüne geçildi.

## Web 1.0.14 — `caf3fdc`
- **Fişler sayfasında Apple Native Glass (macOS Tahoe & Apple Wallet) tasarımı uygulandı (`web/`):**
  - **Buzlu Cam (Frosted Glass) Yüzeyler & Elevated Hiyerarşi (`receipts-view.tsx`):** Generic/şablon hissi veren düz kartlar yerine modern macOS Tahoe ve Apple Wallet estetiğinde frosted cam yüzeyler (`backdrop-blur-xl bg-card/75 border-border/80 shadow-[0_2px_16px_rgba(0,0,0,0.03)]`) uygulandı.
  - **Apple Squircle Kategori Rozetleri & Monogramlar:** Fiş tablosunda Akaryakıt (turuncu squircle ⛽️), Yemek/Restoran (gül/rose squircle 🍽️), Market/Gıda (zümrüt squircle 🛒), Teknoloji (mor/indigo squircle 💻), Ulaşım (mavi squircle 🚗) gibi iOS tasarım diliyle squircle monogramları ve renkli yarı saydam hap etiketler yerleştirildi.
  - **Hiyerarşik 4 Finansal Metrik Kartı:**
    - *Toplam Harcama:* Mavi squircle simgeli brüt harcama toplamı.
    - *Düşülebilir Toplam KDV:* Zümrüt squircle simgesi ve %1, %10, %20 oran dağılım hapları.
    - *Muhasebeye Teslim Edilen:* Mor/indigo squircle simgesi ve dinamik mini ilerleme çubuğu (progress bar) ile teslim oranı.
    - *Teslim Bekleyen Fişler:* Amber/turuncu uyarı rozeti ve bir sonraki aya devreden tutar bilgilendirmesi.
  - **Spotlight Tarzı Apple Arama ve Filtre Kontrolleri:** Spotlight tarzı arama alanı, Apple tipi `[Tüm Zamanlar | Aylık | Yıllık]` segmentli kontrol ve `‹ [Dönem] ›` chevron stepper hapı entegre edildi.
  - **Apple Wallet Boş Durum (Empty State):** Listede fiş bulunmadığında beliren parıltılı squircle ikonlu boş durum ekranı ve doğrudan fiş taramaya yönlendiren şık buton tasarlandı.

## Web 1.0.13 — `687d3b2`
- **Fişler sayfasında dönem seçimi modernize edildi ve devreden KDV entegrasyonu tamamlandı (`web/` & `src/`):**
  - **Fişler Sayfasında Varsayılan Açılış "Tüm Zamanlar" Yapıldı (`receipts-view.tsx` & `useMonthlySummary.ts`):** Fişler sayfası açıldığında doğrudan tüm zamanlara ait fişler listelenir.
  - **Açılır Menü (Dropdown) Kaldırıldı, Switch + Stepper Eklendi (`receipts-view.tsx`):** 16 seçenekli açılır menü yerine `[Tüm Zamanlar | Aylık | Yıllık]` segmentli sekmeleri eklendi. Aylık ve yıllık modda hemen yanında beliren `‹ [Ay] ›` ileri/geri butonlarıyla pratik gezinme sağlandı.
  - **Devreden Fiş KDV'si ve Dökümü (`kdvAy.ts`, `kdv-view.tsx`, `index.tsx`):** Muhasebeciye gönderilmemiş fişlerin mevcut aya devretmesi, aya göre ayrıştırılması (örn. `Ocak Devreden KDV`) ve KDV hesabına dahil edilmesi sağlandı.

## Web 1.0.12 — `c7d56e0`
- **Vergi Takvimi tablosunda geçmiş satırlar varsayılan olarak gizlendi ve gösterim onay kutusu (Checkbox) eklendi (`web/`):**
  - **Varsayılan Geçmiş Satır Gizleme (`tax-calendar-view.tsx`):** Vergi Takvimi tablosunda vadesi geçmiş olan tüm satırlar (`daysUntil < 0`) varsayılan olarak filtrelenerek gizlendi. Kullanıcı yalnızca bugün (`daysUntil === 0`) ve gelecekteki yaklaşan vergi yükümlülüklerini odaklı ve sade bir listede görür.
  - **"Geçmiş satırları göster" Filtre Onay Kutusu:** Yıl ve tür filtrelerinin yanına shadcn/ui `Checkbox` ve `Label` bileşeni eklendi. İşaretlendiğinde önceki ayların tamamlanmış yükümlülükleri de listeye dahil edilerek geçmiş durum rozetiyle (`Tamamlandı`) gösterilir.
  - **Dinamik Geçmiş Kayıt Sayacı (Badge):** Seçili yıl ve tür filtrelerine uygun kaç adet tamamlanmış geçmiş kayıt bulunduğu hesaplanarak onay kutusunun yanına rozet (`Badge`) olarak eklendi.
  - **Boş Durum Rehberliği:** Seçilen filtrede yaklaşan hiçbir yükümlülük kalmadığında tablonun boş kalmasını önleyen ve geçmiş kayıtların görüntülenebileceğini açıklayan bilgilendirici boş durum satırı (`TableRow`) eklendi.
  - **Modüler Mantık ve Birim Testleri (`taxCalendar.ts` & `taxCalendar.test.ts`):** Filtreleme ve geçmiş sayım algoritmaları saf fonksiyonlara ayrılarak 4 yeni Vitest testi ile doğrulandı.

## Web 1.0.11 — `629f858`
- **Tüm kullanıcı arayüzüne akıcı sayfa geçişleri, modern mikro etkileşimler ve animasyonlar eklendi (`web/`):**
  - **Sayfa Geçiş Animasyonu (Next.js App Router `template.tsx`):** `web/src/app/(app)/template.tsx` şablonu oluşturularak sayfalar arası her gezinmede (`/fisler`, `/efaturalar`, `/kdv`, `/butce`, `/ayarlar`, `/firmalar` vb.) sayfa içeriğinin `animate-in fade-in-50 slide-in-from-bottom-2 duration-200 ease-out` ile yukarıya doğru hafifçe süzülerek pürüzsüz belirmesi sağlandı.
  - **Taktil Buton ve Kontrol Geri Bildirimi (`button.tsx`, `checkbox.tsx`):** Butonlara basıldığında (`active:scale-[0.98] duration-150 active:duration-75`) hafif dokunsal basılma efekti tanımlandı. Onay kutularına (Checkbox) basma ve işaretlenme anında `zoom-in-75` mikro animasyonu uygulandı.
  - **Sekmeler ve Tablolar (`tabs.tsx`, `table.tsx`):** Sekme tetikleyicilerine (`TabsTrigger`) basılma mikro etkileşimi, sekme içeriklerine (`TabsContent`) `data-[state=active]:animate-in data-[state=active]:fade-in-50 duration-200` geçişi eklendi; tablo satırlarında (`TableRow`) `duration-150` hover renk yumuşatması sağlandı.
  - **Modal, Sayfa ve Açılır Menü Yumuşatması (`dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`, `dropdown-menu.tsx`, `popover.tsx`, `tooltip.tsx`):** Diyalog ve çekmece arka plan ve pencerelerindeki ani (100ms) kapanışlar 200ms `ease-out` yumuşak eğrisine uyarlandı; açılır menü, popover ve ipucu kutularında 150ms `ease-out` pürüzsüzlüğü sağlandı.
  - **Navigasyon ve Tema İyileştirmeleri (`app-sidebar.tsx`, `mobile-nav.tsx`, `theme-toggle.tsx`):** Kenar çubuğu ve mobil gezinme butonlarına `active:scale-[0.98]` / `active:scale-95` basılma hissi, kenar çubuğundaki canlı aylık fiş kartına giriş animasyonu ve tema değiştiricide hafif rotasyon mikro etkileşimi kazandırıldı.
  - **Global CSS Animasyon Altyapısı (`globals.css`):** `@keyframes fadeIn`, `@keyframes scaleIn` ve `.animate-fade-in`, `.animate-scale-in`, `.stagger-1` - `.stagger-4` sınıfları eklenerek Tailwind v4 uyumlu genel animasyon temeli hazırlandı.

## Web 1.0.10 — `2300c7b`
- **e-Fatura detay pop-up genişliği optimize edildi ve tabloda birincil aksiyon (Primary CTA) uygulandı (`web/`):**
  - **Diyalog Genişliği ve Sütun Düzeni (`fatura-detay-dialog.tsx`):** Fatura Detay pop-up'ının genişliği `sm:max-w-5xl lg:max-w-6xl xl:max-w-7xl` seviyesine çıkarıldı. 7 sütunlu Fatura Kalemleri tablosundaki her sütuna oranlı ve net genişlikler (`#`, `Mal / Hizmet`, `Miktar`, `Birim Fiyat`, `KDV %`, `KDV Tutarı`, `Tutar (KDV Hariç)`) tanımlanarak tüm sütunların yatay kaydırma gerektirmeden pop-up'a kusursuz sığması sağlandı. Modaldaki "PDF Görüntüle" butonu da birincil aksiyon stiline (`variant="default"`) geçirildi.
  - **Tabloda Fatura Görüntüleme Butonuna Primary CTA (`efatura-view.tsx`):** e-Faturalar tablosundaki satır içi fatura görüntüleme eylemi, soluk/görünmez ikon yerine turkuaz birincil aksiyon düğmesine (`variant="default" size="sm"`, `[ 📄 Görüntüle ]`) dönüştürüldü; yanına ikincil detay inceleme ikonu konumlandırılarak net bir işlem hiyerarşisi tesis edildi.

## Web 1.0.9 — `6973d5e`
- **Fatura Detay modalı ve finansal kartlardaki tutar alanları Geist Sans tipografisine uyarlandı (`web/`):**
  - **Fatura Detay Tutar Özeti Kartı (`fatura-detay-dialog.tsx`):** Sağ altta yer alan Ara Toplam, İskonto, Toplam KDV ve Ödenecek Toplam satırlarında kullanılan `font-mono` (monospace) sınıfı kaldırılarak sistemin geri kalanıyla uyumlu `Geist Sans` (`tabular-nums font-medium/font-semibold`) tipografisine geçirildi; para birimi ve rakamların modern ve tutarlı görünmesi sağlandı.
  - **Dönem Analizi ve KDV Özeti Kartları (`donem-ozet-dialog.tsx` & `kdv-view.tsx`):** Olağan dışı matrah listesi ve KDV dağılım kartlarındaki tutar gösterimlerinde `font-mono` yerine standart `tabular-nums` uygulanarak tüm parasal verilerde Geist Sans bütünlüğü sağlandı.
  - **Diyalog Primitiflerinde Font Güvencesi (`dialog.tsx` & `alert-dialog.tsx`):** Portal olarak gövdeye bağlanan modallara doğrudan `font-sans` sınıfı eklenerek Geist Sans kalıtımı pekiştirildi.

## Web 1.0.8 — `2067979`
- **Sistem genelindeki font ailesi modern Geist font ailesine geçirildi (`web/` & `src/`):**
  - **Geist Sans & Geist Mono Entegrasyonu (`layout.tsx`):** `next/font/google` üzerinden resmi `Geist` (ana metin ve arayüz) ve `Geist_Mono` (belge no, VKN, tarih, kod ve sayısal tablolar) font değişkenleri (`--font-geist-sans`, `--font-geist-mono`) kök düzenine bağlandı.
  - **Tailwind v4 Tema Eşleştirmesi (`globals.css`):** `@theme inline` altında `--font-sans` ve `--font-mono` değişkenleri Geist ailesiyle güncellendi; `font-sans`, `font-mono` sınıfları ve `code, kbd, pre` elemanları doğrudan Geist font ailesine bağlandı.
  - **Paylaşılan Tema Desteği (`theme.ts`):** `fontFamily` web tanımı Geist font ailesi öncelikli olacak şekilde güncellendi.

## Web 1.0.7 — `e681030`
- **Daraltılmış (collapsed) kenar çubuğunda logo ve butonların taşma sorunu giderildi (`web/`):**
  - **Kompakt Logo ve Tooltip Entegrasyonu (`app-sidebar.tsx`):** Kenar çubuğu daraltıldığında (`state === "collapsed"`), logonun etrafındaki sabit `p-3` başlık boşluğu ve `p-1` bağlantı dolgusu kaldırılarak `3rem` (48px) ikon genişliğine kusursuz oturan `p-1.5` ve `size-9` (36px) merkezlenmiş buton mimarisine geçildi. Daraltılmış modda logonun üzerine gelindiğinde "FişTarayıcı" ipucu (Tooltip) gösterilmesi sağlandı.
  - **Daraltılmış Mod Konteyner Boşlukları ve İkon Hizalaması:** "Yeni Fiş Tara" butonu, navigasyon menüsü ve alt panel (Footer) konteynerlerindeki geniş yatay boşluklar (`px-3`, `px-2.5`, `p-2.5`) daraltılmış modda `px-1.5` / `p-1.5` değerine indirilerek tüm ikon butonların tek dikey eksende 48px sınırları içinde taşmadan hizalanması garantilendi.
  - **shadcn/ui Sidebar Primitifi Desteği (`sidebar.tsx`):** `SidebarHeader` ve `SidebarFooter` bileşenlerine standart `group-data-[collapsible=icon]:p-1.5` seçicisi eklenerek CSS geçişleri esnasında da anlık taşmaların önüne geçildi.

## Web 1.0.6 — `6d76edb`
- **e-Faturalar tablosunda sütun başlıklarına tıklanarak sıralama yapma özelliği eklendi (`web/`):**
  - **İnteraktif Sütun Başlıkları (`SortHeader`):** Tablodaki `Tarih`, `Firma / Ünvan`, `Tür / Tip`, `KDV` ve `Toplam Tutar` sütun başlıkları tıklanabilir sıralama butonlarına dönüştürüldü. Aktif sütun yönüne göre dinamik `ArrowUp`, `ArrowDown` ve pasif durumda `ArrowUpDown` ikonları eklendi; erişilebilirlik için `aria-sort` öznitelikleri tanımlandı.
  - **Çift Yönlü Sıralama ve Akıllı Varsayılanlar (`sortEFaturaList`):**
    - `Tarih`: En yeni (desc) ↔ En eski (asc)
    - `Firma / Ünvan`: Türkçe yerel alfabe harmanlaması (`Intl.Collator("tr-TR")`) ile A-Z (asc) ↔ Z-A (desc)
    - `Tür / Tip`: Fatura tür ve profil etiketine göre A-Z (asc) ↔ Z-A (desc)
    - `KDV`: En yüksek (desc) ↔ En düşük (asc); KDV'si henüz hesaplanmamış faturalar her iki yönde de listenin sonuna yerleştirilir.
    - `Toplam Tutar`: En yüksek (desc) ↔ En düşük (asc)
  - **Toolbar Sıralama Açılır Menüsüyle Tam Senkronizasyon:** Tablo başlıklarındaki sıralama ile tablonun üstündeki sıralama açılır menüsü (`SORT_PRESETS`) birbirine senkronize bağlandı. Sütuna tıklandığında açılır kutu anında güncellenir; açılır kutudan seçim yapıldığında ise ilgili sütunun ok göstergesi ve yönü yenilenir.

## Web 1.0.5 — `8602e2d`
- **Yeni kesilen giden e-Faturalarda KDV'nin görünmeme sorunu giderildi (`web/` & `supabase/functions/qnb-efatura`):**
  - **UBL XML Otomatik KDV Tamamlama (Backend):** QNB eSolutions toplu raporlama servisi (`gidenBelgeTutarBilgileriSorgula`) yeni kesilen faturaları hemen KDV tablosuna işlemeyip gecikmeli yansıttığı için, `tutarlariTamamla` fonksiyonuna KDV kontrolü (`typeof f.kdv !== 'number'`) eklendi. KDV bilgisi henüz rapor servisine düşmemiş faturaların UBL XML'i doğrudan indirilerek `kdvToplam` ve `matrah` değerleri anında faturaya işlenir hâle getirildi.
  - **İstemci Tarafı Anlık KDV Geri Beslemesi (Frontend):** Fatura Detay Modalı (`FaturaDetayDialog`) açıldığında UBL'den çözümlenen KDV ve matrah değerlerinin ana fatura listesine (`onDetayLoaded`) anında aktarılması sağlandı; kullanıcı faturaya tıkladığı anda KDV tablodaki satıra ve dönemin toplam KDV kartına otomatik yansıtıldı.

## Web 1.0.4 — `f662a30`
- **Web uygulamasında shadcn/ui bileşenlerinin state seçicileri ve açık/koyu tema kontrastları düzeltildi (`web/`):**
  - **Tabs ve TabsTrigger Aktif/Pasif Durum Düzeltmesi (`tabs.tsx`):** Radix UI'ın DOM'a ürettiği `data-state="active"` özniteliği yerine kullanılan hatalı `data-active:` seçicisi, resmi shadcn standardı olan `data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs data-[state=active]:border` ile değiştirildi. "Gelen e-Faturalar" / "Giden e-Faturalar" ve Ayarlar sekmelerinin açık ve koyu temalarda belirgin, yüksek kontrastlı ve dokunsal geçişi sağlandı.
  - **Checkbox Seçim Durumu Düzeltmesi (`checkbox.tsx`):** Hatalı `data-checked:` seçicisi kaldırılarak standart `data-[state=checked]:bg-primary data-[state=checked]:border-primary` ve `data-[state=indeterminate]:` seçicilerine geçildi; onay kutuları tıklandığında turkuaz birincil renkle net şekilde işaretlenir hâle getirildi.
  - **Tüm Radix Primitiflerinde State Seçici Standardizasyonu (`dialog.tsx`, `alert-dialog.tsx`, `popover.tsx`, `dropdown-menu.tsx`, `select.tsx`, `sheet.tsx`, `tooltip.tsx`):** Tailwind v4 uyumsuz sahte sözde varyantlar (`data-open:`, `data-closed:`, `data-placeholder:`) elenerek standart `data-[state=open]:`, `data-[state=closed]:`, `data-[state=delayed-open]:` ve `data-[placeholder]:` sözdizimine dönüştürüldü; açılış/kapanış animasyonları eksiksiz çalışır kılındı.
  - **Kart ve Panel Kenarlıklarında Kontrast Düzeltmesi (`card.tsx`):** Koyu temada silik kalan `ring-1 ring-foreground/10` yerine resmi shadcn standardı `border border-border bg-card text-card-foreground shadow-xs` yapısına geçilerek katmanlı sayfa yapısında kart sınırları netleştirildi.
  - **Modal ve Çekmece Karartma Katmanı (Overlay) İyileştirmesi:** Neredeyse görünmez olan `bg-black/10` arka plan örtüsü, modern odaklanma sağlayan `bg-black/60 backdrop-blur-xs` ile değiştirildi.
  - **Buton, Input, Textarea ve Select Kontrastları:** Buton outline varyantı ve form girdilerinde koyu temada çamurlu gri arka plana neden olan `dark:bg-input/30` temizlendi; `bg-transparent border-input shadow-xs` ve `hover:bg-accent` ile standart yüksek kontrastlı görünüme kavuşturuldu.
  - **Tablo Başlıkları Kontrast Hiyerarşisi (`table.tsx`):** `TableHead` bileşeninde veri hücreleriyle karışan `text-foreground`, standart `text-muted-foreground font-medium` seviyesine çekilerek görsel hiyerarşi tesis edildi.

## Web 1.0.3 — `07bd0c5`
- **Web uygulamasında kenar çubuğu (Sidebar) modern SaaS ve Fintrack mimarisine göre baştan tasarlandı (`web/`):**
  - **Masaüstü SaaS Estetiği ve Marka Kimliği:** Üst kısımda yüksek çözünürlüklü marka ikonu ve tipografisi (`FişTarayıcı · Mali İşletme Portalı`), altında ise tek tıkla doğrudan fiş yüklemeyi sağlayan birincil aksiyon butonu (`+ Yeni Fiş Tara`) konumlandırıldı.
  - **Rafine Menü ve Hover Mimarisi:** Fintrack mimarisine dayalı `rounded-[10px]` satır yapısı, yumuşak `bg-primary/10` aktif durumu, turkuaz ikon vurguları (`text-primary`) ve yüksek kontrastlı `hover:bg-sidebar-accent/70` etkileşimleri uygulandı. Clunky kılcal şeritler temizlendi.
  - **Canlı Aylık Fiş Durum Kartı (`SidebarMonthlyCard`):** Fintrack'in "Net Varlık Kartı" gibi kenar çubuğuna entegre, cari aya ait harcama toplamını ve fiş adedini gerçek zamanlı gösteren ve Bütçe ekranına yönlendiren dinamik kart eklendi.
  - **Kullanıcı Profili ve Hızlı Kontroller:** Kenar çubuğu alt paneline kullanıcı e-postası ve baş harf avatarı, Ayarlar ve Tema Değiştirici (`ThemeToggle`) tek satırda ve tek tıkla oturum kapatma (`Çıkış Yap`) eylemi yerleştirildi.
  - **Akıllı Simge Modu ve Mobil Çekmece:** Masaüstü daraltma modunda (`collapsed`) simgeler Tooltip desteğiyle kompakt çalışırken, mobil ekranlarda yan çekmeceden (`Sheet`) dokunulduğunda pürüzsüz kapanma davranışı korundu.

## Web 1.0.2 — `e47bbec`
- **Web uygulamasında fatura detay ve modal taşma sorunları çözüldü, genel UI denetimi tamamlandı (`web/`):**
  - **Diyalog Genişlik ve Taşma Sorunu (`DialogContent` & `AlertDialogContent`):** `dialog.tsx` tabanındaki `sm:max-w-sm` kısıtlaması kaldırıldı. `max-w-[calc(100vw-2rem)]` ve `sm:max-w-lg` tabanıyla geniş modal sınıflarının (`sm:max-w-4xl`, `sm:max-w-5xl`) ezilmesi engellendi. Modal kapatma düğmesi (`X`) ile başlık alanının çakışmaması için sağ iç boşluk (`pr-8`) güvenceye alındı.
  - **UBL Fatura Detay Modalı (`FaturaDetayDialog`):** 7 sütunlu fatura kalemleri tablosu ve KDV döküm tablosu `overflow-x-auto` taşıyıcı içine alındı ve `min-w-[650px]` ile genişletildi; mal/hizmet adlarının kelime bazında kaydırılması (`break-words`), sayısal değerlerin tek satırda kalması (`whitespace-nowrap`) sağlandı. Satıcı ve alıcı kartlarında uzun unvan ve VKN taşmaları önlendi.
  - **Dönem Özeti ve PDF Önizleme Modalları (`DonemOzetDialog`, `PdfViewerDialog`):** Fatura dağılımı tablosuna yatay kaydırma, olağan dışı tutar listesine `truncate`/`break-words`, PDF iframe taşıyıcısına `min-h-0` ve `overflow-hidden` korumaları getirildi.
  - **Tüm Tablo ve Sayfa Konteynerlerinde UI Denetimi:** Fişler, e-Faturalar, Firmalar, Vergi Takvimi, Bütçe, Çöp Kutusu ve Hata Günlüğü tablolarına uygun `min-w` genişlikleri atanarak dar/mobil ekranlarda bozulmadan yatay kaydırılması sağlandı. Firma tablosundaki `colSpan={7}` uyumsuzluğu 6'ya düzeltildi. Ana yerleşimde (`SidebarInset` & `main`) `min-w-0` ile esnek taşıyıcı genişleme taşması engellendi.
  - **Tailwind Sınıf Çakışma Yönetimi (`@/lib/utils`):** Tüm shadcn UI bileşenlerindeki içe aktarımlar standart `tailwind-merge` destekli `cn` fonksiyonuna geçirilerek stil ezilmeleri kusursuz hale getirildi.

## Web 1.0.1 — `934f076`
- **Web uygulamasında sidebar responsive davranışı, hover ve aktif durum stilleri iyileştirildi (`web/`):**
  - **Yüksek Kontrastlı Hover ve Aktif Efektleri:** `--sidebar-accent` ve `--sidebar-background` renk değişkenleri görünür kontrast sağlayacak şekilde güncellendi. Aktif sayfa bağlantıları için turkuaz dikey hap göstergesi (`before:bg-primary`), turkuaz ikon rengi (`text-primary`) ve hafif arka plan dolgusu (`bg-primary/10`) eklendi.
  - **İmleç ve Etkileşim:** Tüm kenar çubuğu buton ve bağlantılarına `cursor-pointer` ve yumuşak 150ms geçiş animasyonları uygulandı.
  - **Mobil Drawer Kapanma Düzeltmesi:** Mobil ekranlarda yan çekmece (Sheet) açıldığında herhangi bir menü öğesine tıklandığında çekmecenin otomatik kapanması (`setOpenMobile(false)`) ve sağ üstte kapatma (`X`) butonu sağlandı.
  - **Mobil Alt Gezinti Çubuğu (`MobileNav`):** Dar ekranlarda (`md:hidden`) tek parmakla birincil ekranlar arasında (Fişler, e-Faturalar, KDV, Bütçe, Ayarlar) hızlı geçiş sağlayan alt tab bar eklendi.
  - **Masaüstü Daraltma / Genişletme:** Sidebar altında ve başlıkta tek tıkla masaüstü kenar çubuğunu simge moduna daraltan/genişleten buton ve hiyerarşik grup başlıkları eklendi.

## Web 1.0.0 — `f702dc1`
- **Yeni masaüstü-yoğun Next.js web dashboardu yayına alındı (GitHub Pages):**
  - **Modern Web Mimarisi:** Web uygulaması tamamen Expo web'den ayrılarak Next.js 16 (App Router), React 19, Tailwind v4 ve gerçek shadcn UI (radix-nova) ile baştan inşa edildi.
  - **Canlı Yayın Entegrasyonu:** `.github/workflows/deploy-web.yml` iş akışı, doğrudan `web/` klasörünü derleyip `web/out` statik çıktısını `https://mylifer.github.io/scan/` adresine yayınlayacak şekilde güncellendi.
  - **Geriye Dönük Uyumluluk ve Rollback Desteği:** GitHub Actions üzerinden eski bir commit'e dönülmek istendiğinde (`workflow_dispatch ref` girdisi), eski Expo web derleyicisine otomatik fallback sağlanarak arşiv güvenliği korundu.
  - **iOS Uygulaması İzolasyonu:** Kök Expo projesi (`src/`) ve iOS mobil uygulaması hiçbir değişiklikten etkilenmeden ve kalite kapılarından (208 birim testi) ödün verilmeden bağımsızlığını korudu.

## Web 0.5.0 — `b74b5f6`
- **Web uygulamasında Ayarlar, Çöp Kutusu, Yedekleme, Hata Günlüğü ve Yapay Zeka ile Fiş Tarama tamamlandı (`web/`):**
  - **Ayarlar Hub (`/ayarlar`):** Oturum & profil yönetimi, çıkış yapma, sistem bilgisi ve açık/koyu/sistem tema geçişleri.
  - **Çöp Kutusu (`TrashTab`):** Silinen fişlerin 30 gün boyunca listelenmesi, kalan gün sayaçları (`trashLeftLabel`), tek tıkla geri alma (`restoreFromTrash`), kalıcı silme ve tümünü boşaltma onay dialogu.
  - **Tam Yedek Al & Geri Yükle (`BackupTab`):** Tüm fiş ve görselleri tek `.zip` arşivinde indirme, yedek yükleme önizlemesi (yeni fişler vs. mevcut fişler), akıllı çift kayıt önleme ve canlı aktarım ilerleme çubuğu.
  - **Hata Günlüğü (`ErrorLogTab`):** Sistem hatalarının listesi, detay/stack trace modalı ve hata kayıtlarını temizleme.
  - **Yapay Zeka ile Masaüstü Fiş Tarama (`ReceiptForm` & `vision.ts`):** Masaüstünden sürükle-bırak veya dosya seçimiyle görsel yükleme, Supabase Edge Function üzerinden Gemini analizi ve form alanlarının (firma, tarih, tutar, KDV dilimleri, fiş no, VKN) otomatik doldurulması.

## Web 0.4.0 — `b981f30`
- **Web uygulamasında mali araçlar ve yönetim ekranları tamamlandı (`web/`):**
  - **KDV Takibi (`/kdv`):** Aylık KDV durumu, indirilecek ve hesaplanan KDV dökümü, net ödenecek/devreden KDV kartı, orana göre matrah dağılımı ve geçmiş aylar tablosu.
  - **Vergi Takvimi (`/vergi-takvimi`):** Türkiye mali takvimi (KDV, Geçici Vergi, Gelir/Kurumlar Vergisi, Muhtasar, Ba-Bs), tatil ve hafta sonu ertelemeleri, kalan gün sayaçları ve yaklaşan ödemeler özeti.
  - **Bütçe Takibi (`/butce`):** Aylık harcama hedefi belirleme (yerel hafızalı), anlık harcama oranı ve %80 uyarı rozeti, kategori bazında harcama dağılımı ve harcama dökümü tablosu.
  - **Firmalar (`/firmalar`):** Harcama yapılan tüm firmalar, toplam harcama ve fiş adedi dökümü, arama, sıralama ve akıllı benzer firma adı birleştirme önerileri (`FirmMergeDialog`).
  - **Kategoriler (`/kategoriler`):** Hazır 25 kategori ve fiş sayıları, işletmeye özel yeni kategori ekleme, kategori adı güncelleme (fişleri otomatik aktarma) ve silme dialogları.

## Web 0.3.0 — `31730c8`
- **Web uygulamasında e-Faturalar ekranı, PDF önizleme, detay ve dışa aktarım tamamlandı (`web/`):**
  - **e-Fatura Listesi (`/efaturalar`):** Gelen / Giden sekmeleri, ay gezintisi, canlı arama, tip filtresi, sıralama, özet metrik kartları (Adet, Toplam Tutar, Net KDV, QNB kontrol durumu).
  - **Yerleşik PDF Önizleme (`PdfViewerDialog`):** shadcn Dialog içerisinde iframe ile doğrudan PDF görüntüleme ve tek tıkla PDF indirme.
  - **UBL Fatura Detayları (`FaturaDetayDialog`):** Mal/hizmet kalemleri tablosu, alıcı/satıcı bilgileri, KDV dökümü, ara toplam/iskonto/ödenecek tutar özeti ve fatura notları.
  - **Dönem Matrah & KDV Özeti (`DonemOzetDialog`):** KDV matrah analizi, giden fatura türleri dökümü ve olağan dışı yüksek tutarlı fatura uyarıları.
  - **Dışa Aktarım:** Seçili veya döneme ait tüm e-faturalar için Excel tablosu veya PDF arşivi (ZIP) indirme.
  - **Modüler Mimari:** `pdfCache` servisindeki dolaylı React Native bağımlılığı izole edilerek web derleyicileriyle (Turbopack) tam uyumlu saf hale getirildi.

## Web 0.2.0 — `100998a`
- **Web uygulamasında Fişler ekranı, düzenleme/detay ve veri katmanı tamamlandı (`web/`):**
  - **Fiş Listesi (`/fisler`):** Arama çubuğu, dönem ve kategori filtreleri, özet kartları (Toplam, Fiş Sayısı, KDV, Gönderilenler), sıralanabilir başlıklar, satır ve toplu seçim.
  - **Toplu İşlemler:** Seçili veya döneme ait fişler için Excel dışa aktarımı, fotoğraflı muhasebe paketi (ZIP), muhasebeye gönderildi işareti ve çöp kutusuna taşıma.
  - **Fiş Düzenleme & Detay (`/fisler/detay?id=...`):** Fiş görseli önizleme, firma, tarih, kategori, hızlı KDV hesaplama (%20, %10, %1, sıfırla), matrah özeti, fiş no, VKN, etiketler ve notlar.
  - **Yeni Fiş Ekleme (`/fisler/yeni`):** Manuel fiş ekleme ve isteğe bağlı fotoğraf yükleme.
  - **Ortak Veri Katmanı:** iOS ve Web arasında saf TypeScript mantığı (`receiptRows`, `accountingPackage`, `receiptExport`, `download`) paylaşıldı.

## Web 0.1.0 — `b6cd354`
- **Yeni web uygulamasının iskeleti (`web/`) eklendi (henüz yayında değil; Expo web yayında kalmaya devam ediyor):**
  - **Yığın:** Next.js 16 (App Router, statik export, `basePath: /scan`), React 19, Tailwind v4 ve gerçek shadcn (radix-nova) bileşenleri — fintrack-os ile aynı.
  - **Düzen:** Daraltılabilir kenar çubuğu (Fişler, e-Faturalar, KDV, Vergi Takvimi, Firmalar, Kategoriler, Bütçe, Ayarlar), başlık çubuğu, açık/koyu/sistem tema ve kullanıcı menüsü (Çıkış).
  - **Oturum:** Supabase e-posta/şifre girişi ve istemci tarafı oturum koruması.
  - **Ortak kod:** `@shared/*` ile iOS uygulamasındaki saf TS modülleri web'de kullanılabiliyor.
  - Çalıştırma: `cd web && npm install && npm run dev`; kontrol: `npm run web:check`.

## 1.52.1 — `4aaeba6`
- **iOS uygulamasında e-Fatura PDF açılışındaki "Creating blobs from 'ArrayBuffer' and 'ArrayBufferView' are not supported" hatası giderildi:**
  - **React Native Blob Uyumluluğu (`pdfCache`):** React Native'in (iOS/Android) dahili Blob polyfill'i `ArrayBuffer` veya `Uint8Array` parametresi alamaz ve istisna fırlatır. İframe için kullanılan `Blob` ve `URL.createObjectURL` mantığı yalnızca `document` tanımlı olan web tarayıcısı ortamıyla sınırlandırıldı.
  - **iOS Dosya Yazma ve Paylaşım Senkronizasyonu (`exportReceipts`):** Expo SDK 58'in modern `File.write()` asenkron API'si `await` ile güvenceye alınarak dosyanın tamamen yazılması ve iOS paylaşım menüsüne (`sharePdf`) eksiksiz teslim edilmesi sağlandı.
  - **Mobilde Otomatik Önizleme ve Hızlı Paylaşım:** iOS'ta PDF modalı açıldığında indirme tamamlandığı anda yerel iOS QuickLook / Paylaşım sayfası otomatik açılarak gereksiz çift tıklama adımı ortadan kaldırıldı; dileyen kullanıcılar için modal içi "PDF'i Aç / Paylaş" butonu da korundu.

## 1.52.0 — `f7f5fc8`
- **Web sürümü masaüstünde yerel Shadcn UI tasarımına ve zengin web UX mimarisine dönüştürüldü:**
  - **Yeni Shadcn UI Web Bileşenleri (`src/components/web/`):**
    - `Button`: `default`, `secondary`, `outline`, `ghost`, `destructive` varyantları, `default`, `sm`, `lg`, `icon` boyutları, yüklenme göstergesi, ikon desteği ve web imleç davranışları.
    - `Input`: Odak halkası (focus ring), sol ikon yuvası, tek tıkla temizleme ve klavye kısayolu desteği.
    - `Switch`: Modern Shadcn kayar anahtar (toggle switch) bileşeni.
    - `PageHeader`: Sayfa başlığı, açıklama metni, durum rozeti, geri butonu (`onBack`) ve sayfa eylem çubuğu.
    - `StatCard`: Üst mikro etiket, ikon, büyük rakam ve açıklama içeren istatistik kartı.
    - `ReceiptTable`: Fişler için masaüstü veri tablosu; tarih/tutar sıralama, kategori rozetleri, etiketler ve çoklu seçim desteği.
    - `Card` & `Table`: `StyleProp` ve `TextStyle` desteğiyle esnek web uyumluluğu.
  - **Ana Sekme Sayfalarının Masaüstü Yenilenmesi:**
    - **Fişler & Giderler (`/`):** Başlık altında hızlı işlem butonları (Fiş Tara, Çoklu Fotoğraf, Elle Ekle, Taslaklar), Shadcn `ReceiptTable` veri tablosu, filtreler ve sağ kolonda trend/hızlı erişim kartları.
    - **e-Faturalar (`/efatura`):** Masaüstü sayfa başlığı, yenileme butonu, denetim kartı ve hizalanmış `EFaturaTable`.
    - **KDV Dengesi (`/kdv`):** Sayfa başlığı ve alt bölümdeki iOS satırları yerine Shadcn işlem kartları.
    - **Ayarlar (`/settings`):** 7 adet ardışık iOS listesi yerine masaüstünde modern 2 sütunlu Shadcn kart ızgarası (Profil, Depolama & Kullanım göstergesi, Yedekleme, Takip & Vergi ayarları, Yapay Zekâ Motoru ve Uygulama Bilgileri).
  - **İç Sayfaların (Detay ve Alt Ekranlar) Masaüstü Web Dönüşümü:**
    - **Fiş Detayı (`/receipt/[id]`):** Sayfa başlığı (geri butonu, firma adı, paylaş/fotoğraf/sil/kaydet aksiyonları), sol kolonda orijinal fiş fotoğrafı ve muhasebe durumu toggle kartı; sağ kolonda Shadcn kartları içinde yapılandırılmış fiş formu.
    - **Fiş Formu (`ReceiptForm`):** Masaüstünde 3 adet Shadcn Kartına (Fiş Bilgileri, Tutar & KDV Dağılımı, Ek Bilgiler & Notlar) dönüştürüldü. Elle fiş ekleme (`/manual`), inceleme (`/review`) ve toplu inceleme ekranları otomatik olarak masaüstü web tasarımına kavuştu.
    - **Fatura Detayı (`/efatura-detay`):** Masaüstünde sayfa başlığı, PDF indir/paylaş aksiyonları, 4'lü metrik özet kartları, kalemler Shadcn tablosu, satıcı/alıcı detay kartı ve toplamlar özeti kartı.
    - **Kategoriler (`/categories`):** Yeni kategori ekleme formu, özel kategoriler tablosu (düzenle/sil aksiyonları) ve hazır kategoriler ızgarası.
    - **Firmalar (`/firms`):** Sıralama butonları, filtreleme alanı ve detay bağlantılı Shadcn firma tablosu.
    - **Firma Detayı (`/firm/[key]`):** Metrik kartları, KDV dağılım kartı ve firmaya ait fişlerin Shadcn `ReceiptTable` tablosu.
    - **Vergi Takvimi (`/tax-calendar`):** Muhtasar/Ba-Bs geçiş anahtarı, aylık Shadcn kartları, aciliyet rozetleri ve açıklama kutuları.
    - **Son Silinenler (`/trash`):** Sayfa başlığı, tümünü temizle aksiyonu ve tek tek geri alma/kalıcı silme destekli Shadcn tablosu.
    - **e-Fatura Özeti (`/efatura-ozet`):** Metrik kartları, KDV dengesi kartı, QNB denetim kartı ve aylık KDV farkı dökümü tablosu.
  - **Mobil Uyumluluğu:** Mobil ekranlarda (`!wide`) mevcut iOS/Android native deneyimi ve akışı %100 korunmuştur.

## 1.51.1 — `85bb546`
- **e-Fatura seçim arayüzü hiza ve tutarlılık düzeltmeleri:**
  - **Masaüstü Tablo Sütun Hizalaması:** Onay kutusu sütunu (`checkCol`) sabit 48px genişlik, esnemeyi önleyen flex kuralları ve ortalı yerleşimle yeniden düzenlendi. Tarih başlığı ve metinlerinin onay kutusuyla yapışması engellendi; başlık kutusu ile satır kutularının dikey ekseni birebir hizalandı.
  - **Mükerrer Onay Kutusu Kaldırıldı:** Seçim araç çubuğundaki (`EFaturaExportBar`) gereksiz ikinci onay kutusu kaldırılarak net bir sayaç rozeti (`[50] 50 fatura seçildi`) ve toplam tutar bilgisine dönüştürüldü.
  - **Ekran Altında Sabit Yüzen Çubuk:** Dışa aktarma çubuğu sayfa akışının içinden çıkarılarak sayfanın altında sabit yüzen (floating bar) bir panele dönüştürüldü. Böylece fatura seçildiğinde tablonun aşağı sıçraması önlendi.
  - **Mobil Görünüm Uyumu:** Mobilde seçim modunda fatura simgelerinin değişmesi yerine, iOS tasarımına ve fiş listesine uygun olarak sağ kenarda yuvarlak seçim rozetleri gösterildi.

## 1.51.0 — `d055851`
- **e-Fatura sayfasında tekli ve çoklu fatura seçimi ile toplu Excel ve PDF dışa aktarma (export):**
  - **Fatura Seçim Desteği:** Masaüstü tablosunda her satır için onay kutusu (checkbox) ve tablo başlığında "Tümünü Seç / Temizle" (kısmi seçim destekli indeterminate durum) eklendi. Seçilen satırlar belirgin renkle vurgulanır.
  - **Mobil Cihaz Desteği:** Mobilde fatura kartına uzun basarak (long-press) veya başlık yanındaki çoklu seçim düğmesine dokunarak seçim moduna geçilebilir.
  - **Toplu İşlem Çubuğu (`EFaturaExportBar`):** Seçilen fatura sayısı ve seçili faturaların toplam tutarını dinamik gösteren, ekranın altında sabit yüzen eylem çubuğu.
  - **Excel Dışa Aktarma (`.xlsx`):** Seçilen faturalar; Belge No, ETTN, Tarih, Yön, Tür, Firma Adı, VKN/TCKN, Matrah, KDV Tutarı, Toplam Tutar ve Para Birimi sütunları ile formüllü toplam satırı içeren biçimlendirilmiş bir Excel çalışma kitabına dönüştürülüp indirilir/paylaşılır.
  - **PDF ve Toplu PDF Paketi (ZIP) Dışa Aktarma:**
    - Tek bir fatura seçildiyse doğrudan faturanın kendi PDF dosyası indirilir veya paylaşılır.
    - Birden fazla fatura seçildiyse tüm PDF'ler canlı indirme ilerleme durumuyla çekilir; ardından tüm PDF'ler ve faturaların özet Excel listesi `ZIP` arşivi içinde paketlenerek tek tıkla teslim edilir (`ZipStream`).

## 1.50.1 — `d10e740`
- **Web sürümünde yeni yayın sonrası sayfa geçişlerindeki "Loading module failed" hatası giderildi:**
  - **Önceki Parçaları Koruma:** GitHub Actions yayın iş akışında (`deploy-web.yml`) önceki derlemenin JS parçaları önbellekten geri yüklenerek silinmesi engellendi; böylece açık sekmesi olan kullanıcılar 404 hatası almaz.
  - **Otomatik Sayfa Yenileme:** Tarayıcıda eski parçanın bulunamadığı durumlarda (`Loading module failed`), sayfa otomatik olarak yeni sürüme geçecek şekilde yenilenir.
  - **Hata Yakalama (ErrorBoundary):** Parça yükleme hatalarında "Bir Şeyler Ters Gitti" yerine kullanıcıya "Yeni Sürüm Yayınlandı" ekranı ve doğrudan "Sayfayı Yenile" butonu sunulur.
  - **Kenar Çubuğu Güncelleme Bildirimi:** Sol menüdeki sürüm etiketinin yanına "Yenile ↻" rozeti eklendi.

## 1.50.0 — `243b69f`
- **e-Fatura listesinde satır bazında anında PDF görüntüleme ve açılır pencere (popup):**
  - **Masaüstü Tablosu:** Her fatura satırına özel `PDF Görüntüle` butonu eklendi; tıklanınca faturanın orijinal PDF'i popup pencere içinde açılır.
  - **Dahili Önizleme Penceresi (Modal):** Web tarayıcısında dosyayı bilgisayara/İndirilenler klasörüne indirmeye zorlamadan, tarayıcının yerleşik PDF görüntüleyicisiyle sayfa üzerinde açılır. Firma unvanı, fatura türü (e-Arşiv / e-Fatura / İade), belge no, tarih, tutar bilgileri, cihazına kaydetmek isteyenler için "İndir" butonu ve `Escape` tuşu ile hızlı kapatma desteği sunar.
  - **Sıfır Bekleme & Akıllı Önbellekleme (`pdfCache`):** Fare imleci satırın veya PDF butonunun üzerine geldiğinde (`hover`), PDF arka planda sessizce çekilip hafızada önbelleğe alınır. Butona tıklandığında ağ gecikmesi olmadan (0ms) anında açılır; mükerrer istekler otomatik birleştirilir (deduplication).
  - **Mobil Desteği:** Dar ekranda (telefon) liste satırına eklenen PDF simgesiyle aynı önizleme penceresine hızlı erişim sağlandı.

## 1.49.0 — `7094d8a`
- **Web sürümü Shadcn UI tasarım diliyle baştan yenilendi:**
  - **Tasarım Sistemi:** Inter tipografisi, zinc/neutral renk paleti, 1 piksellik belirgin kart kenarlıkları ve modern koyu/açık mod uyumu
  - **Shadcn Sidebar (Sol Menü):** Marka başlığı, v1.49.0 rozeti, kategori başlığı, aktif göstergeli ve hover efektli gezinme butonları ve kullanıcı profil alanı
  - **Shadcn Kartlar ve Özet Kutuları:** Fişler ve e-Faturalar özet kutuları (StatTiles, SummaryCard) Shadcn Card yapısıyla yenilendi; trend yüzdeleri renkli rozet (Badge) olarak gösteriliyor
  - **e-Fatura Tablosu:** Shadcn Data Table stiline geçirildi; e-Arşiv, İade, İptal ve Hariç etiketleri Shadcn Badge bileşenleriyle netleştirildi, sütun başlıkları ve hover geçişleri modernleştirildi
  - **Kontroller ve Seçiciler:** Dönem ve Gelen/Giden filtrelerinde Shadcn Tabs bileşeni; arama alanında ⌘K rozetli Shadcn Input stili; modern butonlar (Button)
  - Mobil (iOS/Android) deneyim korunarak masaüstü web görünümü radikal biçimde modernleştirildi

## 1.48.0 — `25c8278`
- **Web sürümü masaüstünde pano olarak açılıyor** (tarayıcı penceresi 1024 pikselden genişse): solda sabit menü (Fişler · e-Faturalar · KDV · Ayarlar), sayfalar ekranın tamamını kullanıyor
  - **Fişler:** solda toplam gider, son 12 ay grafiği ve fiş listesi; sağda fiş ekleme düğmeleri, öne çıkanlar, KDV dağılımı, kategoriler ve dışa aktarma
  - **e-Faturalar:** üstte özet kutuları (fatura sayısı, toplam, KDV), altında tarih · firma · belge no · matrah · KDV · tutar sütunlu tablo; sütun başlığına tıklayınca o sütuna göre sıralanır
  - **KDV:** kestiğim, düşebileceğim ve sonuç kartları yan yana
- KDV sonuç kartında hesabın iki kalemi (beyan edeceğim / düşebileceğim) ayrı satırlarda
- Web'de koyu temada detay sayfalarının kenarları açık gri görünüyordu; düzeltildi
- Telefon ve dar pencere görünümü değişmedi

## 1.47.1 — `3b64633`
- **Web sürümü açılmıyordu (yalnızca yükleniyor dairesi görünüyordu); düzeltildi.** Expo SDK 58 ile sayfa iskeletinin uygulama dosyalarını kendisi eklemesi gerekiyor; eklenmediği için tarayıcı uygulamayı hiç yüklemiyordu

## 1.47.0 — `81edf78`
- **İade faturaları KDV hesabına girdi:** Kestiğiniz iade faturasının (iade ettiğiniz alış) KDV'si artık *Düşebileceğim KDV*'den düşülüyor; daha önce ayrı gösterilip hesaba katılmıyordu, bu yüzden ödenecek KDV olduğundan az görünüyordu. KDV sekmesinde "İade ettiğim alışlar" satırı, Tüm Aylar özetinde indirilecek KDV bu düşülmüş hâliyle
- Ana sayfadaki arama çubuğunda koyu temada yazı siyah görünüyordu; düzeltildi
- e-Faturalar, KDV ve Ayarlar sekmelerinin üstündeki büyük boşluk giderildi (iPhone)

## 1.46.1 — `d1468c5`
- e-Faturalar listesinde **sıralama**: liste başlığının sağındaki düğmeyle En Yeni, En Eski, En Yüksek/Düşük Tutar, En Yüksek KDV, Firma (A–Z). Seçim telefonda hatırlanır

## 1.46.0 — `f29a349`
- **Yeni gezinme: alt sekmeler.** Fişler · e-Faturalar · KDV · Ayarlar. Ayarlar artık açılır pencere değil; e-Faturalar ve KDV ana sekme. Fiş, fatura detayı, kamera gibi ekranlar sekmenin üstünde açılır, geri tuşu hep geldiğiniz sekmeye döner
- **KDV sekmesi (yeni):** Seçilen ay için *Kestiğim KDV* (giden faturalar; alıcının ödediği tevkifat düşülerek beyan edilecek tutar), *Düşebileceğim KDV* (gelen e-Faturalar ve taranan fişler, ayrı satırlarda) ve *Bu ay ödenecek / sonraki aya devreden KDV*. Hem e-Faturası hem fişi olan alışveriş iki kez sayılmaz (aynı gün, aynı tutar, aynı VKN). İade faturaları ayrı gösterilir. Renkler anlam taşımaz; her rakamın ne olduğu yanında yazar
- Tüm Aylar (genel özet) ve Vergi Takvimi KDV sekmesinden açılır
- e-Faturalar ve KDV sekmeleri aynı ayın verisini QNB'ye iki kez sormaz

## 1.45.1 — `03f263c`
- e-Fatura Özeti: olağan dışı yüksek tutarlı giden faturalar artık varsayılan olarak toplamlara katılmıyor ("Toplamlara Dahil Et" anahtarıyla geri alınabilir). Aylık listede de KDV ve tutar toplamına girmiyor, satırında "Toplama dahil değil" yazıyor

## 1.45.0 — `c00fd55`
- **e-Fatura Özeti (yeni ekran):** e-Faturalar → Genel Özet. İlk faturadan bugüne gelen/giden sayıları, matrah, hesaplanan ve indirilecek KDV, fark, tevkifat, iade faturalarının KDV'si (ayrı), indirilecek KDV'nin oranlara dağılımı, yıllık ve aylık döküm. Olağan dışı yüksek tutarlı giden faturalar ayrıca uyarılır. Geçmiş aylar telefonda saklanır
- **Aylık listelerde KDV:** Her faturanın KDV'si satırda; Özet'te dönemin KDV toplamı ve matrahı, iade faturaları ayrı
- Gönderilmemiş taslak faturalar artık listede görünmüyor (QNB kontrolünde hesaba katılıyor)
- Bazı faturalarda alıcı/satıcı adı yerine VKN görünüyordu; düzeltildi

## 1.44.0 — `b24caa5`
- **QNB kontrolü:** Her ay, listedeki e-Fatura sayısı QNB'nin kendi sayımıyla karşılaştırılır (Özet'te "QNB Kontrolü"). Eksik varsa taşınmış eski faturalar kendiliğinden aranır — artık gelen faturalarda da ve listenin bir kısmı eksik olduğunda da. Yine eksik kalırsa uyarı çıkar
- **Son 12 Ayı Denetle:** e-Faturalar ekranının altında; her ay için gelen/giden sayısını QNB'ninkiyle karşılaştırır
- Eksik alıcı/tarih/tutar bilgileri daha hızlı tamamlanır (5'erli, en fazla 25 fatura)

## 1.43.7 — `8a96b10`
- Eski (QNB'nin taşıdığı) giden faturalar: ek tarama tutar ve durum sorgularıyla ETTN'leri bulur; alıcı, tarih ve tutar faturanın kendisinden tamamlanır. Detay ve PDF, normal indirme olmazsa "taşınan belgeler" metodundan alınır
- e-Arşiv oluşturma zamanı sorgusu QNB'nin istediği YYYYAAGGSSDDSS biçiminde

## 1.43.6 — `8721918`
- Giden listesi boşsa ek tarama: QNB'nin giden belge sayısı, portal (gönderim tarihi), web servis (belge tarihi) ve e-Arşiv (oluşturma zamanı); bulunanlar listeye eklenir, sonuçlar notta yazar

## 1.43.5 — `37986f1`
- Giden e-Faturalarda tutar 0 görünüyordu: Türkçe biçimli tutarlar (1.234,56) okunuyor; tutar yine yoksa QNB'nin tutar sorgusundan ya da faturanın kendisinden tamamlanıyor

## 1.43.4 — `239427e`
- Giden portal e-Faturaları: QNB'nin istediği belgeVersiyon eklendi; başka zorunlu alan isterse bilinen varsayılanla kendiliğinden yeniden denenir, sayfalı sonuçlar da okunur

## 1.43.3 — `64af47f`
- Giden e-Faturalar: QNB portalından kesilen faturalar da listeleniyor (gidenBelgeleriListelePortal); alıcı unvanı ve tutarıyla

## 1.43.2 — `7351c23`
- e-Faturalar: farklı tarih biçimleri (15.10.2026, saatli, epoch) tanınıyor; tarihi tanınmayan e-Arşiv faturası artık listeden düşmüyor
- Giden listesi boşsa QNB e-Arşiv servisinin kaç kayıt döndürdüğü yazıyor

## 1.43.1 — `c0b9f5a`
- Giden e-Arşiv faturaları: QNB sayfa başına en fazla 100 fatura kabul ediyor; sorgu 100'lük sayfalarla yapılıyor, tarih YYYYAAGG

## 1.43.0 — `23a9b00`
- **Fatura PDF'i:** Fatura detayında "PDF'i Aç": iPhone'da paylaşım menüsü (Dosyalar'a kaydet, yazdır, gönder), web'de indirilir
- **Giden e-Arşiv faturaları:** Sorgu, QNB'nin beklediği alanlarla düzeltildi (mukellefVkn, faturaTarihiBaslangic/Bitis)
- e-Arşiv faturalarına da dokunulabilir: kalemler, KDV ve PDF

## 1.42.0 — `7c4e522`
- **e-Fatura detayı:** e-Faturalar'da bir faturaya dokununca kalemler (miktar, birim fiyat, KDV oranı), KDV dökümü, ara toplam ve ödenecek tutar görünür (QNB'den faturanın kendisi okunur)
- **Giden e-Arşiv faturaları:** Giden sekmesinde e-Fatura ile birlikte e-Arşiv faturaları da listelenir; iptal edilenler işaretlenir ve toplama girmez. e-Arşiv alınamazsa sebebi ekranda yazar
- e-Arşiv servisinde giriş sorunu olursa gelen faturalar etkilenmez

## 1.41.3 — `f0cd4bc`
- e-Faturalar: QNB hesabı bloke olduğunda açık uyarı ("portaldan/destekten açtırın"); sunucu bu durumda 1 saat QNB'ye istek atmaz
- "Tekrar dene"ye dokununca "Deneniyor…" göstergesi

## 1.41.2 — `2f12c1d`
- e-Faturalar: QNB şifresinin sonunda yapıştırırken gelen satır sonu/boşluk girişi bozuyordu; QNB bilgileri artık kenar boşluklarından temizleniyor
- Yayın iş akışı QNB secret'larının biçimini (değerleri göstermeden) denetliyor

## 1.41.1 — `a59928f`
- e-Faturalar'da "yetkisi yok" uyarısı artık giriş yapılan e-postayı da gösteriyor; uzun hata mesajları kesilmeden okunuyor
- `QNB_ALLOWED_EMAILS` içinde tırnak, noktalı virgül ya da boşluk olsa da adres tanınıyor

## 1.41.0 — `e595c65`
- **e-Faturalar (QNB eSolutions):** Ayarlar → e-Faturalar. Gelen ve giden e-faturalar ay ay; satıcı/alıcı unvanı, fatura tarihi, belge no ve tutarı, üstte fatura sayısı ve dönem toplamı. Yalnızca görüntüleme, QNB'de hiçbir şey değiştirilmez
- QNB bilgileri uygulamada değil, Supabase'de saklanır (`qnb-efatura` fonksiyonu); faturaları yalnızca izin verilen hesap görür
- QNB girişi başarısız olursa otomatik tekrar denenmez (hesap kilitlenmesin)

## 1.40.0 — `f5e5b83`
- **Tüm Fişler'de toplu işaretleme:** "Seç" → "Tümünü Seç" (arama ve filtreye uyan bütün fişler, farklı aylar dahil) → "Gönderildi". "Yalnızca Gönderilmemişler" filtresi burada da var
- **iPhone'da "Yeni sürüm hazır":** Yeni güncelleme indirilince ana sayfada uyarı çıkar, dokununca hemen yüklenir (önceden uygulamayı tamamen kapatıp açmak gerekiyordu)
- Çok sayıda fiş birlikte işaretlenirken ya da kategorisi değiştirilirken istekler 100'erli gruplara bölünüyor

## 1.39.0 — `5405738`
- **Muhasebeciye gönderildi işareti:** Fişin detayında "Muhasebeciye Gönderildi" anahtarı; ana sayfada "Seç" → "Gönderildi" ile birden fazla fiş birlikte işaretlenir ya da işareti kaldırılır. Gönderilen fişlerin satırında yeşil kâğıt uçak simgesi görünür
- **Dışa aktarımda hariç tutma:** Excel ve Muhasebe Paketi'nin üstünde "Gönderilenleri Hariç Tut" anahtarı (son seçiminiz hatırlanır); altında kaç fişin aktarılacağı yazar. Dışa aktarım hiçbir fişi kendiliğinden işaretlemez
- "Yalnızca Gönderilmemişler" filtresi (dönemde gönderilmiş fiş varsa listenin üstünde)
- Gönderilmiş bir fişin tutarı ya da tarihi düzeltilirse, düzeltilmiş hâlinin de gönderilebilmesi için işaretin kaldırılması önerilir
- Seçim çubuğundaki düğme yazıları dar ekranda iki satıra kaymıyor

## 1.38.0 — `01c4d83`
- **e-Arşiv / e-Fatura PDF'i:** Elle Fiş Ekle → "PDF'ten Doldur" ile mailden gelen faturanın PDF'i seçilir, yapay zekâ satıcıyı, tarihi, ödenecek tutarı, KDV'yi, fatura numarasını ve satıcının VKN'sini doldurur (alıcının numarası karıştırılmaz)
- **Fatura karekodu:** Elle Fiş Ekle → "Karekodu Okut" ile e-Arşiv/e-Fatura çıktısındaki GİB karekodu okunur; tutar, KDV, tarih, fatura no ve VKN yapay zekâsız ve hatasız gelir. Firma adı karekodda olmadığı için bu VKN ile daha önce kaydettiğiniz fişten alınır (yoksa yazmanız istenir)
- **Face ID kilidi:** Ayarlar → Güvenlik. Açıkken uygulama açılışta ve 1 dakikadan uzun arka planda kaldıktan sonra Face ID ister (olmazsa telefon şifresi); uygulama değiştiricide içerik gizlenir
- **Ana ekran kısayolları:** Uygulama simgesine basılı tutunca Fiş Tara, Fatura Karekodu Okut, Elle / PDF Fatura Ekle ve Toplu Tarama
- **iPad desteği:** Uygulama iPad'e de kurulabiliyor; listeler geniş ekranda ortada, okunabilir genişlikte
- Face ID, kısayollar ve iPad yeni TestFlight derlemesiyle gelir; Expo Go'da ve eski derlemede bu özellikler görünmez (uygulama sorunsuz çalışmaya devam eder)

## 1.37.0 — `added62`
- **Güvenlik:** Fişler artık uygulamanın Supabase sunucusundaki fonksiyonla okunuyor. Gemini anahtarı web sürümünün ve iPhone uygulamasının içinde bulunmuyor; yayın sırasında pakette anahtar bulunursa yayın durduruluyor. Fonksiyonu yalnızca giriş yapmış kullanıcı çağırabiliyor (oturum sunucuda doğrulanıyor). Yayın öncesi canlı sistemde geçici bir test hesabıyla uçtan uca deneniyor. (Not: 1.30.0'dan eski bir sürüme geri dönülürse fiş okuma çalışmaz.)
- **Fiş no ve VKN/TCKN:** Yapay zekâ fişteki fiş numarasını ve firmanın vergi/TC kimlik numarasını da okuyor; formda düzeltilebiliyor. VKN/TCKN'nin kontrol hanesi doğrulanıyor, tutmazsa uyarı çıkıyor (okuma hatası olabilir)
- **Daha güvenilir mükerrer uyarısı:** Fiş no ve VKN varsa onlarla karşılaştırılıyor. Aynı gün aynı tutarlı iki ayrı fiş (farklı fiş no) artık yanlışlıkla "zaten kayıtlı" sayılmıyor; tutarı yanlış okunmuş aynı fiş ise yakalanıyor
- **Not ve etiketler:** Her fişe not ve etiket (ör. "X projesi", "müşteri yemeği") eklenebiliyor; daha önce kullanılan etiketler öneri olarak çıkıyor. Arama not, etiket (#proje), fiş no ve VKN'de de çalışıyor; etiketler fiş satırında görünüyor
- **12 yeni kategori:** Sağlık, Eğitim, Kira, Sigorta, Abonelik, Reklam, Vergi ve Harç, Banka Masrafı, Yapı Market, Kişisel Bakım, Hediye, Eğlence (toplam 25)
- **Kendi kategorileriniz:** Kategori seçicide arama yapıp yazdığınız adı tek dokunuşla kategori olarak ekleyebiliyorsunuz. Ayarlar → Kategoriler'den yeniden adlandırma ve silme yapılabiliyor (fişler yeni ada ya da seçtiğiniz kategoriye taşınıyor). Yapay zekâ kendi kategorilerinizi de seçebiliyor
- Excel'e Fiş No, VKN/TCKN, Etiketler ve Not sütunları eklendi; paylaşım metni ve tam yedek de bu bilgileri içeriyor (eski yedekler okunmaya devam ediyor)
- **Hata kayıtları:** Uygulamada beklenmeyen bir hata olursa Ayarlar → Hata Kayıtları'nda görünüyor; ayrıntısı kopyalanıp paylaşılabiliyor (internet kesintileri ve yapay zekâ yoğunluğu kaydedilmiyor)
- Veritabanı güncellemesi (006) GitHub Actions ile otomatik uygulanıyor; yapılmamışsa ana sayfada "Veritabanını güncelle" adımı çıkıyor

## 1.36.0 — `2073e0b`
- **Yeni uygulama simgesi:** fiş, tarama köşeleri ve yeşil tarama çizgisi. iPhone, Android ve web (ana ekrana ekleme) simgelerinin hepsi yenilendi. TestFlight'ta görünmesi için yeni derleme gerekir; Expo Go kendi simgesini göstermeye devam eder
- Android'de simgenin arkasında ikinci, büyük bir fiş görünüyordu; artık yalnızca mavi zemin var

## 1.35.2 — `302643a`
- TestFlight derlemesi artık GitHub'dan tek tıkla yapılıyor (bilgisayar gerekmez). Uygulamanın teknik adı Türkçe harfsiz "FisTarayici" oldu; telefonda görünen adı yine "Fiş Tarayıcı"

## 1.35.1 — `a0eac38`
- Fotoğraflı Excel ve Muhasebe Paketi: dosyanın sonu bazen eksik yazılıyordu; Excel açarken "bazı öğelerde sorun" uyarısı veriyordu. Artık dosya eksiksiz yazılıyor

## 1.35.0 — `e2cbc14`
- **TestFlight hazırlığı:** uygulama artık Expo Go'nun yanında kendi adı ve simgesiyle TestFlight'tan da kurulabilecek. Aynı güncellemeler ikisine birden gider
- TestFlight uygulamasında bildirim izni uyarısı "Expo Go" yerine "Fiş Tarayıcı" diyor; bildirimlerdeki "Fiş Tarayıcı" alt başlığı yalnızca Expo Go'da ekleniyor (kendi uygulamasında ad zaten görünüyor)

## 1.34.4 — `3e59de5`
- Vergi hatırlatıcısı ve aylık özet bildirimlerinde başlığın altında artık **"Fiş Tarayıcı"** yazıyor. Uygulama Expo Go içinde çalıştığı için iPhone bildirimi Expo Go adı ve simgesiyle gösteriyor (bu, Expo Go'nun sınırı); alt başlık bildirimin bu uygulamadan geldiğini belli ediyor. Zaten kurulu bildirimler uygulama bir kez açılınca yenilenir

## 1.34.3 — `095fc91`
- Fotoğraflı Excel: fotoğraf sayfasındaki "← Fişlere dön" artık belirgin bir düğme (mavi çerçeveli, büyük yazı) ve fotoğrafı aşağı kaydırınca da en üstte sabit kalıyor

## 1.34.2 — `bb022c0`
- Fotoğraflı Excel: küçük fotoğrafa tıklayınca bazen başka bir fişin fotoğrafı görünüyordu (kayma). Artık her fişin fotoğrafı kendi sayfasında ("Fiş 1", "Fiş 2"…) ve tıklayınca doğrudan o fotoğraf açılıyor

## 1.34.1 — `9fc825d`
- Muhasebe Paketi (ZIP) Mac'te çift tıklayınca açılmıyordu ("Hata 0 - Tanımsız hata"); artık Arşiv İzlencesi dahil her programla açılıyor. Fotoğraflı Excel dosyası da aynı yöntemle yazılıyor

## 1.34.0 — `4b68eab`
- **Fotoğraflı Excel:** "Excel'e Aktar" artık fiş fotoğraflarını da Excel'in içine koyuyor. Her fişin yanında küçük fotoğrafı var; fotoğrafa tıklayınca tam boyutu açılıyor, oradan "← Fişlere dön" ile geri dönülüyor. Muhasebeciye tek dosya göndermek yeterli
- İndirilemeyen fotoğraf olursa Excel yine oluşuyor, o fişin yanında "indirilemedi" yazıyor

## 1.33.1 — `9af8ac6`
- Expo SDK 58'e geçildi: Expo Go'nun yeni sürümü SDK 57 projelerini açmıyordu ("Project is incompatible with this version of Expo Go")

## 1.33.0 — `781fd32`
- **Son Eklenenler** (ana sayfa): uygulamaya en son eklediğiniz 30 fiş, eklenme zamanıyla (fiş üzerindeki tarihten bağımsız)
- **Çoklu** düğmesi (ana sayfanın altında): "Arka Arkaya Çek" ya da "Galeriden Seç (en fazla 50)". Fişler arka planda okunur, okunanlar sırayla incelemeye gelir
- Kamerada ilk fişten sonra "Sıradakini çekin; bitince İncele'ye basın" ipucu

## 1.32.1 — `2412ed4`
- Gemini kotası dolup okuma durunca kamerada bazı fişlerin "okunuyor" işareti dönmeye devam ediyordu; artık "okunamadı" görünüyor
- Hızlı çekim sürerken Toplu Tarama açılırsa okunmuş fişler tekrar "Şimdi Tara"ya düşüp ikinci kez okunabiliyordu (boşuna kota); liste artık canlı güncelleniyor
- Tüm Fişler ve Firma Detayı'nda "daha göster" ile açılan fişler, bir fişe girip geri dönünce kapanmıyor
- Tüm Fişler'in çevrimdışı kopyası binlerce fişte de saklanıyor
- Adında "%25" gibi ifadeler geçen firmaların detay sayfası boş açılıyordu

## 1.32.0 — `f804819`
- **Hızlı çekim:** "Fiş Tara"da fotoğrafı çektikten sonra kamera açık kalır; fiş arka planda Gemini'ye gider, siz hemen sonrakini çekersiniz. Üstte "3 fiş · 1 okunuyor · 2 hazır" gibi durum, köşedeki küçük resimde son fişin durumu görünür
- **İncele:** okunan fişleri sırayla açar; okunmakta olanlar hazır oldukça sıraya eklenir. Çıkarsanız okuma arka planda sürer, fişler ana sayfadaki Taslaklar'da bekler
- Toplu Tarama'da "İncele ve Kaydet" artık okuma sürerken de kullanılabilir

## 1.31.0 — `c063a3d`
- **Tüm Fişler** (ana sayfa → Tüm Fişler): bugüne kadar girilen bütün fişler, aylara göre gruplu; toplam gider ve KDV, arama ve sıralama
- **Firmalar** (ana sayfa → Firmalar): fiş girilen tüm firmalar, toplam harcama, fiş sayısı ve son fiş tarihiyle; aranabilir, sıralanabilir
- **Firma Detayı:** firmaya dokununca o firmanın toplamı, KDV alacağı, KDV dağılımı (%1/%10/%20), ortalama fiş, ilk/son fiş tarihi ve tüm fişleri

## 1.30.0 — `9018e9b`
- **Son Silinenler (çöp kutusu):** Silinen fiş 30 gün boyunca Ayarlar → Son Silinenler'de durur, fotoğrafıyla birlikte geri alınabilir; süre dolunca kalıcı silinir. Veritabanı güncellemesi yapıldı (005)
- **Firma Adlarını Birleştir** (Ayarlar → Veriler): "MİGROS TİCARET A.Ş.", "Migros", "MIGROS" gibi yazımları tek ada toplar; hangi adın kullanılacağını ve hangi yazımların dahil olacağını siz seçersiniz
- **Toplu düzenleme:** Ana sayfada sağ üstteki "Seç" ile birden çok fişi işaretleyip kategorisini tek seferde değiştirin ya da silin
- **KDV oranı kontrolü:** Kategoriye göre pek görülmeyen KDV dilimi girilirse uyarır (ör. akaryakıtta %10, restoranda %1). Kaydı engellemez
- **Emin olunamayan alanlar:** Yapay zekâ fişte net okuyamadığı alanları turuncu işaretler; düzeltince işaret kalkar. Ek istek harcamaz
- **Aylık Özet Bildirimi** (Ayarlar → Takip): her ayın 1'inde geçen ayın gider, KDV ve fiş sayısı; dokununca o ayın özeti açılır

## 1.29.1 — `b08221d`
- Çok büyük bir yedeği geri yüklerken iPhone'un belleği dolup uygulamanın kapanabilmesi düzeltildi (fotoğraflar artık 20'şerli gruplar hâlinde açılıyor)
- Geri yüklemede bir fotoğraf yüklenemezse o fiş eklenmiyor; yedeği yeniden yükleyince fotoğrafıyla birlikte ekleniyor (önceden fotoğrafsız eklenip bir daha düzeltilemiyordu)
- Vergi hatırlatıcısını hızlıca açıp kapatınca bildirimlerin yine de gelmesi düzeltildi
- Ekran okuyucu (VoiceOver) anahtarların adını okuyor

## 1.29.0 — `9a01092`
- **Vergi Takvimi** (Ayarlar → Takip): önümüzdeki 12 ayın KDV, geçici vergi ve yıllık gelir vergisi son günleri; istenirse muhtasar ve Ba-Bs. Son gün hafta sonuna ya da bayrama denk gelirse ilk iş gününe kaydırılır (ör. Nisan 2026 KDV → 1 Haziran). Arife ve 28 Ekim gibi yarım günler turuncu notla işaretlenir. 2026–2027 bayram tarihleri iki ayrı kaynakla doğrulandı
- **Vergi Hatırlatıcısı:** eski "her ayın 25'i" hatırlatıcısının yerine; her son günden 3 gün önce 10:00'da ve son gün 09:00'da bildirim. Açık olan eski hatırlatıcı kendiliğinden yenisine geçer
- **Öne Çıkanlar** (ana sayfa, aylık görünüm): geçen aya göre en çok artan/azalan kategori, en çok harcanan firma, en büyük fiş, KDV oranı ve bu ayın gidişatı. Yapay zekâ kullanmaz, kota harcamaz
- **Tam Yedek** (Ayarlar → Yedek): tüm fişler ve fotoğraflar tek dosyada; iPhone'da Dosyalar → iCloud Drive'a kaydedilebilir. **Yedekten Geri Yükle** hesapta zaten olan fişleri atlar, hiçbir şeyi silmez; aynı yedek iki kez yüklense de kopya oluşmaz
- Düzeltme: Ayarlar'daki anahtarlar (ör. hatırlatıcı) web'de ekran okuyuculara devre dışı görünüyordu

## 1.28.0 — `3f007e8`
- **Toplu çekimde fotoğraf kaybolmuyor (iPhone):** Fotoğraf çekilir çekilmez telefonda kalıcı olarak saklanıyor; uygulama yükleme bitmeden kapanırsa bir sonraki açılışta "Önceki çekimden kalan N fotoğraf yükleniyor" deyip kaldığı yerden yüklüyor
- **Şifremi unuttum:** Giriş ekranında e-posta yazıp "Şifremi Unuttum"a dokunun; gelen bağlantı tarayıcıda açılır, yeni şifre belirlenir, sonra uygulamada yeni şifreyle giriş yapılır. Tek seferlik ayar gerekir: Supabase → Authentication → URL Configuration → Redirect URLs'e `https://mylifer.github.io/scan/` ekleyin

## 1.27.1 — `6d1a0ed`
- Bildirim paketi artık uygulama açılırken değil, yalnızca gerektiğinde ve korumalı yükleniyor (yüklenemezse hatırlatıcı satırı gizlenir, uygulama yine açılır)
- Not: Telefonun 1.21.1'de kalmasının asıl nedeni, Expo Go'daki "Son açılanlar" kaydının eski bir sürüme sabitlenmiş olmasıydı. Uygulamayı her zaman şu bağlantıyla açın: `exp://u.expo.dev/e4446685-6bd2-4e1c-b0d0-cb1c025e1905?channel-name=production`

## 1.27.0 — `e96e222`
- **Kaydetmeden çıkma uyarısı:** Fiş detayında değişiklik yapıp geri dönerseniz, elle eklemede formu doldurup Vazgeç'e basarsanız ya da okunmuş fişi kaydetmeden geri dönerseniz "Kaydetmeden Çık" onayı sorulur (önceden bilgiler sessizce kayboluyordu)
- **Gemini anahtarını sunucuda tutma seçeneği hazır:** `supabase/functions/analyze-receipt` + "Supabase fonksiyonunu yayınla" iş akışı. Varsayılan davranış değişmedi; etkinleştirme adımları README'de
- **Kalıcı tarayıcı testleri:** `e2e/` klasöründe 7 ana akış (`npm run test:e2e`), sahte Supabase ile; gerçek veritabanına dokunmaz

## 1.26.0 — `3e0699e`
İkinci kod incelemesi ve düzeltmeler:
- Gemini yedek modellerinden biri kullanımdan kalkmışsa (404) kalan yedekler denenmiyordu; artık zincir devam ediyor
- Kamera izni bir kez reddedilince "İzin Ver" çalışmıyordu; artık "Ayarları Aç" çıkıyor (iPhone)
- KDV hatırlatıcısı uygulama açıkken gösterilmeyebiliyordu (iPhone)
- Muhasebe Paketi: telefon hafızası dolarsa çökme yerine hata mesajı; hata sonrası yarım dosya kalmıyor
- Web'de onay menüsünün mesajına dokunmak işlemi sessizce iptal ediyordu
- Arka arkaya gelen bildirimlerden ikincisi kaybolabiliyordu
- Kategori hafızası daha az veri indiriyor ve kullanıcıya bağlı
- Tek fiş taramasında fotoğraf bir kez açılıyor (daha az bellek)
- Giriş ekranında çift istek, web'de aynı fotoğrafı tekrar seçememe düzeltildi
- VoiceOver (ekran okuyucu) desteği iyileştirildi
- Altyapı: kullanılmayan iki paket kaldırıldı; web yayını yarıda iptal edilmiyor

## 1.25.0 — `f732eae`
Kod incelemesi ve hata düzeltmeleri (davranışı görünür biçimde değiştirmez, yalnızca hataları giderir):
- "15.000" gibi Türkçe binlik yazımı 15 olarak okunuyordu (bütçe ve tutar alanları)
- Aylar arasında hızlı geçişte başlık bir ayı, liste başka bir ayı gösterebiliyordu; Excel yanlış ayın fişleriyle oluşabiliyordu
- Kaydet'e hızlı çift dokunuşta (iPhone) aynı fiş iki kez kaydedilebilirdi
- Toplu incelemede taslak silinemeyince kaydedilen fiş için "Kaydedilemedi" deniyordu (tekrar kaydedip çift kayıt riski); hızlı geçişte yanlış fotoğraf gösterilebiliyordu
- Toplu taramada tek bir bağlantı hatası kuyruğu sessizce durduruyordu; okunan sonuç kaybolabiliyordu
- Çevrimdışı önbellek kullanıcıya bağlandı (aynı cihazda başka hesap öncekinin verisini görmez) ve boyut sınırı getirildi
- Planlama, plan iptali, taslak silme hataları artık gösteriliyor
- Taslak önizlemeleri 1 saat sonra açılmıyordu
- Muhasebe Paketi (ZIP) artık akış olarak üretiliyor: yıllık binlerce fotoğraflı paket belleği doldurup uygulamayı çökertmez
- Ana sayfada arama/sıralama daha hızlı; kuruş yuvarlama (1,005 → 1,01) ve Excel'de geçersiz karakter düzeltmeleri; geçici dosya/bellek temizliği
- Altyapı: eksik expo-font bağımlılığı eklendi; iPhone yayınına lint denetimi; CI'da gizli anahtarlar güvenli aktarılıyor

## 1.24.0 — `6e88335`
- Fiş no, vergi no, ödeme şekli ve not alanları (1.22.0) isteğiniz üzerine kaldırıldı; form, Excel ve mükerrer kontrolü 1.21.1'deki hâline döndü. KDV hatırlatıcısı ve diğer özellikler duruyor
- 1.22.0'daki veritabanı güncellemesini yaptıysanız bir şey yapmanıza gerek yok; eklenen boş sütunlar zararsızdır

## 1.23.0 — `e23b6ac`
- **KDV hatırlatıcısı (iPhone):** Ayarlar → Takip → KDV Hatırlatıcısı açılınca her ayın 25'i saat 10:00'da "geçen ayın fişlerini muhasebecinize gönderin" bildirimi gelir (beyanname son günü ayın 28'i). İlk açılışta bildirim izni istenir. Web sürümünde bu ayar görünmez

## 1.22.0 — `f463693`
- **Fiş ayrıntıları:** Satıcının vergi numarası (VKN/TCKN), fiş numarası ve ödeme şekli (Kart/Nakit) artık yapay zekâ tarafından fişten okunur ve kaydedilir; isteğe bağlı not alanı eklendi. Hepsi Excel'e yeni sütunlar olarak (muhasebe kaydı için), paylaşılan fiş metnine ve aramaya dahil
- **Daha iyi mükerrer kontrolü:** Aynı satıcı vergi no + aynı fiş no, tutar yanlış okunmuş olsa bile aynı fiş olarak uyarılır
- Tek seferlik veritabanı güncellemesi gerekir: ana sayfadaki "Veritabanını güncelle" satırı (`supabase/migrations/005_receipt_details.sql`; önceki kategori kurulumlarını da içerir). Güncelleme yapılana kadar yeni alanlar gizli kalır, uygulama eskisi gibi çalışır

## 1.21.1 — `d25cb05`
- Toplu taramada indirilen geçici fotoğraflar işlendikten sonra temizlenir (bellek ve telefon alanı)
- Ekran okuyucu (VoiceOver) için taslak kutucuklarına, kamera ve grafik düğmelerine açıklamalar eklendi

## 1.21.0 — `ea9dc4d`
- **Aylara göre gruplama:** Yıllık ve Tüm Zamanlar görünümünde (tarihe göre sıralıyken) fişler ay başlıkları altında listelenir: "Eylül 2026 · 12 fiş · ₺8.450"

## 1.20.0 — `dfbb458`
- **Aylık bütçe:** Ayarlar → Takip → Aylık Bütçe. Ana sayfanın özet kartında (aylık görünüm) çubuk ve "₺X kaldı" / "₺X aşıldı" görünür; %80'den sonra turuncu, aşılınca kırmızı. Çubuğa dokunarak bütçe değiştirilebilir. Bu cihazda saklanır, kurulum gerektirmez

## 1.19.1 — `ebbee16`
- İç düzenleme: ana sayfa kodu küçük parçalara ayrıldı (özet kartı, dönem seçici, dışa aktarma, kategoriler, fiş satırı). Görünüm ve davranış aynı

## 1.19.0 — `e04361f`
- **Kota dolunca planla:** Toplu tarama Gemini kotası/yoğunluğu yüzünden durursa Toplu Tarama ekranında nedeni ve "Kalan N Fişi Planla" düğmesi çıkar; önerilen saat günlük hakkın yenilendiği saattir

## 1.18.0 — `6f2e789`
- **Sıralama:** Fişler listesinin sağ üstünden En Yeni / En Eski / En Yüksek Tutar / En Düşük Tutar
- **Fişi paylaş:** Fiş detayında "Paylaş" ile fotoğraf ve bilgiler (firma, tarih, tutar, KDV dilimleri) WhatsApp, Mail vb. ile tek dokunuşta gönderilir. Paylaşım menüsü olmayan bilgisayar tarayıcılarında bilgiler panoya kopyalanır

## 1.17.0 — `0d2907d`
- **İnternetsiz açılış:** Ana sayfa son yüklenen verileri cihazda saklar; bağlantı yokken boş kalmaz, üstte "Çevrimdışı · Son veriler (saat)" yazar. Bağlantı gelince dokunarak yenilenir. Açılış da daha hızlı (önce kayıtlı veri, sonra güncel veri). Çıkış yapınca bu kayıtlar silinir

## 1.16.0 — `7ccb3b1`
- **Sonradan fotoğraf ekleme:** Fiş detayında "Fotoğraf Ekle" (fotoğrafsız, elle eklenen fişler için) ya da "Fotoğrafı Değiştir"; kamerayla çekilebilir veya galeriden seçilebilir. Eski fotoğraf silinir, yer kaplamaz

## 1.15.0 — `95e14eb`
- **Kategori hafızası:** Bir firmanın fişini daha önce hangi kategoriyle kaydettiyseniz, o firmanın yeni fişlerinde yapay zekânın tahmini yerine sizin seçiminiz kullanılır ("Kategori, bu firmanın önceki fişinizden alındı" notu çıkar). "MİGROS TİCARET A.Ş." ile "Migros Tic. AŞ" aynı firma sayılır. Toplu taramada da çalışır

## 1.14.0 — `d99fe38`
- **Giyim kategorisi** (kıyafet, ayakkabı, iş kıyafeti). Kurulum kodu güncellendi (`004_giyim_category.sql`): 1.13.0 kurulumunu yapmış olsanız da olmasanız da ana sayfadaki "Yeni kategorileri etkinleştir" adımını bir kez yapmanız yeterli

## 1.13.0 — `eb517e6`
- **7 yeni kategori:** Ulaşım (taksi, otopark, otoyol), Araç Bakım (servis, lastik, yıkama), Konaklama, İletişim (telefon, internet), Faturalar (elektrik, su, doğalgaz), Kargo ve Diğer. Yapay zekâ fişleri bu kategorilere de ayırır
- Tek seferlik kurulum gerekir: ana sayfadaki "Yeni kategorileri etkinleştir" satırı adım adım anlatır (`supabase/migrations/003_more_categories.sql`). Mevcut fişler etkilenmez
- Kurulum yapılmadan yeni bir kategoriyle kaydedilirse anlaşılır bir uyarı çıkar

## 1.12.1 — `a2e3620`
- **Düzeltme (iPhone, iOS 26):** Arama çubuğu ekranın altına inip "Elle / Fiş Tara" düğmelerinin üstüne biniyordu; artık başlığın altında sabit

## 1.12.0 — `470136b`
- **Elle fiş ekleme:** Ana sayfanın altındaki "Elle" düğmesiyle fotoğrafsız fiş eklenebilir (e-posta ile gelen e-Arşiv faturaları, kaybolan fişler). Aynı fiş uyarısı burada da çalışır

## 1.11.0 — `a8b966d`
- **Geçen ayla karşılaştırma:** Aylık özet kartında "Geçen ay ₺X"; geçmiş aylarda ayrıca "%12 fazla / az" (bu ay bitmediği için yüzde gösterilmez)
- **Tüm Zamanlarda Ara:** Arama o ayda sonuç bulamazsa tek dokunuşla tüm fişlerde arar

## 1.10.0 — `aa91707`
- **Yeni sürüm bildirimi (web / Ana Ekran):** iPhone eski sürümü önbellekte tutuyorsa ana sayfanın üstünde "Yeni sürüm hazır" satırı çıkar; dokununca güncellenir

## 1.9.0 — `3373880`
- **Excel'de "Aylar" sayfası:** Fişler birden çok aya yayılıyorsa (yıllık / tüm zamanlar) ay ay fiş sayısı, toplam, %1/%10/%20 KDV ve KDV hariç tutar; muhasebeci aylık KDV beyannamesini doğrudan buradan okuyabilir
- **"Taslak Olarak Sakla":** Tek fiş taramasında Gemini yoğun ya da kota doluysa fotoğraf kaybolmaz; tek dokunuşla taslaklara eklenir, sonra Toplu Tarama'dan taranır
- README güncellendi: güncel özellikler, Expo Go, geri dönüş ve güvenlik önerileri

## 1.8.0 — `3b5da77`
- **Yıllık görünüm:** Ana sayfada Aylık / Yıllık / Tüm Zamanlar. Yıllar arasında oklarla gezilebilir; Excel ve Muhasebe Paketi o yılın fişleriyle "Fisler_2026.xlsx" gibi adlandırılır (yıllık gelir vergisi beyannamesi için)
- Görünümler arası geçişte seçili zaman korunur (2025 yılındayken "Aylık"a basınca Aralık 2025 açılır)
- Grafikte "Bu aya git" artık her görünümde çalışır

## 1.7.0 — `20ef4f7`
- **Toplu çekimde bekleme yok:** Fotoğraflar arka planda sırayla yükleniyor; kameradan hemen sonraki fişe geçebilirsiniz. Toplu Tarama ekranında "N fotoğraf yükleniyor…" satırı görünür
- **Taslak menüsü:** Bir taslağa dokununca: Fotoğrafı Görüntüle, (hatalıysa) Tekrar Tara, Taslağı Sil
- **Tüm Taslakları Sil** düğmesi (onay sorarak)

## 1.6.0 — `3ab4ef2`
- **Muhasebe Paketi (ZIP):** Dönemin Excel dosyası + tüm fiş fotoğrafları tek dosyada; fotoğraflar "2026-09-14_migros_337,30.jpg" gibi adlandırılır. İndirme ilerlemesi gösterilir
- **Düzeltme (iPhone):** Toplu taramada taslak fotoğrafının indirilmesi iPhone'da başarısız olabiliyordu (React Native'de Blob'dan bayt okunamıyor); artık dosya olarak indiriliyor

## 1.5.0 — `793eeb2`
- **Son 12 Ay grafiği** (Sağlık uygulaması tarzı): her ay KDV hariç tutar + KDV olarak; çubuğa dokununca o ayın toplamı ve KDV'si üstte görünür, aylık görünümde "Bu aya git" ile o aya geçilir. Renkler açık ve koyu modda renk körlüğü denetiminden geçirildi

## 1.4.0 — `055a755`
- **Tam ekran fotoğraf görüntüleyici:** Fiş fotoğrafına dokununca tam ekran açılır; iki parmakla yakınlaştırma, sürükleyerek gezinme, çift dokunarak yakınlaştırma/sıfırlama (Fotoğraflar uygulaması gibi)

## 1.3.0 — `949fdb0`
- **Mükerrer fiş uyarısı:** Aynı tarih ve tutarda bir fiş zaten kayıtlıysa kaydetmeden önce sorar (tek tarama, toplu inceleme ve düzenlemede)
- **Akıllı uyarılar:** İleri tarih, bir yıldan eski tarih, %20 sınırını aşan KDV (matrah/KDV karışması) ve hiç KDV girilmemesi durumunda formun üstünde turuncu uyarı

## 1.2.0 — `dce4791`
- **Arama:** Firma adına ya da tutara göre ("migros", "337", "1.500"). iPhone'da büyük başlığın altındaki sistem arama çubuğu; Türkçe harf ve büyük/küçük harf farkı gözetmez
- **Kategori filtresi:** Kategoriler bölümünde bir kategoriye dokununca liste o kategoriye göre süzülür; tekrar dokununca kaldırılır

## 1.1.0 — `feccd16`
- **Ayarlar ekranı** (sol üstteki profil simgesi): hesap bilgisi, fiş sayısı, fotoğrafların 1 GB'lık ücretsiz alandan ne kadar kullandığı (gösterge), tüm fişleri Excel'e aktarma, kullanılan yapay zekâ modeli, sürüm ve sürüm geçmişi, çıkış

## 1.0.3 — `e427d45`
- Beklenmeyen bir hatada beyaz ekran yerine "Bir Şeyler Ters Gitti" ekranı ve **Tekrar Dene** düğmesi
- Teknik hata mesajları anlaşılır Türkçeye çevrildi (internet yok, oturum süresi doldu, hatalı şifre vb.)

## 1.0.2 — `b76dd8e`
- 34 otomatik test (tutar/tarih okuma, AI yanıtı çözümleme, form doğrulama, Excel, planlama)
- Kod denetimi (lint) ve testler her yayından önce çalışır; hata varsa yayın yapılmaz
- Gece yarısını geçince elle girilen fişin tarihinin dün kalması düzeltildi
- React uyarıları giderildi (animasyon ve durum yönetimi)

## 1.0.1 — `905e2f5`
- Sürüm numarası uygulamada görünür (ör. "Sürüm 1.0.1 (a1b2c3d)")
- Yayın iş akışlarına **geri dönüş** (ref) seçeneği
- Bu sürüm geçmişi dosyası

## 1.0.0 — `03db3f4` ✅ kararlı
İlk kararlı sürüm.
- Tek fiş tarama (Gemini, yedek modellerle), düzenlenebilir form, Supabase'e kayıt
- Toplu tarama: taslaklar, toplu okuma, planlı tarama, inceleme akışı
- Apple tasarım dili (SF Symbols, gruplu listeler, karanlık mod, buzlu cam çubuklar)
- Aylık / Tüm zamanlar özeti, kategori ve KDV dağılımı
- Fiş düzenleme ve silme (kaydırarak silme dahil)
- Excel'e aktarma (Fişler + Özet sayfaları)
- Uygulama ikonu; web (GitHub Pages) ve iPhone (Expo Go) yayınları

### 1.0.0 öncesi önemli ara noktalar
| Commit | Açıklama |
|---|---|
| `bba59de` | Yeni tasarım + ana sayfa zıplama düzeltmesi |
| `a6b57e9` | Apple tarzı yeniden tasarım |
| `b350e1f` | Eski tasarım, toplu tarama ve kurulum ekranı dahil son sürüm |
