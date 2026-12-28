# Devir notu: Scan

> Bu ilk not 27 Aralık 2026'da README'den ve commit geçmişinden çıkarıldı; sohbetlerde kalan
> kararları içermez. Yanlış ya da eksik görürsen düzelt.

> Sürüm sürüm ne değişti: `CHANGELOG.md`. Eski ve ayrıntılı devir belgesi (1.60.0'a kadar):
> `CLAUDE_CODE_HANDOVER.md`. Güncel kurallar: `AGENTS.md`.

## Şu an (28 Aralık 2026)

- Yayın dalı `claude/pos-receipt-scanner-app-tk3b0z`, yayında **1.67.1** (telefon) ve **1.15.1** (web), 28 Aralık.
- **1.68.0** (web 1.16.0, `bd7e8bd`) çalışma dalında (`claude/focused-darwin-skx70w`) hazır, testleri tamam: veri kontrolü
  uyarılarına "Sorun Değil" (`src/lib/kontrol.ts`). Yayın için kullanıcının onayı bekleniyor; TestFlight gerekmez.
- 1.66.1 (derleme 10) TestFlight'ta; kullanıcı açıldığını doğruladı. 1.66.0'ın (derleme 9) açılış çökmesi
  birbirine uymayan hazır iPhone parçalarındandı, artık sabitler (`yerelSurumler.test.ts`).
- 1.67.0: iCloud yedeği (elle ve haftalık otomatik). Kurallar `AGENTS.md`, "iCloud backup".

## Kararlar

- iCloud yedeğinde klasörü kullanıcı bir kez seçer. Uygulamaya özel iCloud alanı seçilmedi: derleme
  App Store Connect anahtarıyla yapıldığından Apple'daki iCloud alanı otomatik açılamıyor, kullanıcının
  geliştirici sitesinde elle kurulum yapması ve imzanın değişmesi gerekiyordu.
- `react-native-cloud-storage` kullanılmadı: dosyanın iCloud'a gerçekten yüklenip yüklenmediğini bildirmiyor.
- Google Drive kullanıcıya anlatıldı; iCloud'u seçti.
- Hatalı VKN kaydı engellemez (kullanıcının isteği): numara silinir, fiş VKN'siz kaydedilir. Geçerli olup resmi
  unvanı firma adına benzemeyen numara silinmez (dükkân adı olabilir), yalnızca uyarı görünür.

## Yarım kalan

- iCloud yedeği gerçek iPhone'da henüz denenmedi (klasör seçimi, yükleme durumu, Wi-Fi denetimi).
  `modules/icloud-yedek` bulut ortamında derlenemez; EAS'te hatasız derlendi.
- `claude/quirky-hawking-kxodn1` (24 Kasım): web'den e-Fatura / e-Arşiv **kesme** özelliği, test
  kilidiyle yazıldı, **birleştirilmedi**. Yayın dalının çok gerisinde.
- `claude/trusting-clarke-kmioed` (14 Kasım): QNB sunucu hatasında yeniden deneme, birleştirilmemiş
  görünüyor. Aynı iş sonradan başka yoldan yapılmış olabilir; önce karşılaştırılmalı.

## Sıradaki adım

- 1.68.0'ı onay gelince yayın dalına göndermek (web ve iPhone güncellemesi).
  Gönderilecek son commit `[skip ci]` taşımamalı, yoksa yayın iş akışları çalışmaz.
- Olası devam: mükerrer sorusunda "Farklı Fiş, Kaydet" denince fişler kendiliğinden "mükerrer değil" sayılabilir
  (şu an sayılmıyor, uyarı sonra yine çıkıyor). Kullanıcıya soruldu.
- Kaydettikten sonra boş kalan ekran tarayıcı testinde görüldü ve düzeltildi; gerçek iPhone'da olup olmadığı
  bilinmiyor; 1.67.1 yayında, kullanıcıya sorulmalı.
- 1.67.0 (derleme 11) 27 Aralık'ta Apple'a gönderildi. Kullanıcıdan TestFlight'tan güncelleyip iCloud
  yedeğini denemesi istendi; sonucunu beklemek.
