# Devir notu: Scan

> Bu ilk not 27 Aralık 2026'da README'den ve commit geçmişinden çıkarıldı; sohbetlerde kalan
> kararları içermez. Yanlış ya da eksik görürsen düzelt.

> Sürüm sürüm ne değişti: `CHANGELOG.md`. Eski ve ayrıntılı devir belgesi (1.60.0'a kadar):
> `CLAUDE_CODE_HANDOVER.md`. Güncel kurallar: `AGENTS.md`.

## Şu an (27 Aralık 2026)

- Yayın dalı `claude/pos-receipt-scanner-app-tk3b0z`, sürüm **1.67.0** (telefon) ve **1.15.0** (web).
- 1.66.1 (derleme 10) TestFlight'ta; kullanıcı açıldığını doğruladı. 1.66.0'ın (derleme 9) açılış çökmesi
  birbirine uymayan hazır iPhone parçalarındandı, artık sabitler (`yerelSurumler.test.ts`).
- 1.67.0: iCloud yedeği (elle ve haftalık otomatik). Kurallar `AGENTS.md`, "iCloud backup".

## Kararlar

- iCloud yedeğinde klasörü kullanıcı bir kez seçer. Uygulamaya özel iCloud alanı seçilmedi: derleme
  App Store Connect anahtarıyla yapıldığından Apple'daki iCloud alanı otomatik açılamıyor, kullanıcının
  geliştirici sitesinde elle kurulum yapması ve imzanın değişmesi gerekiyordu.
- `react-native-cloud-storage` kullanılmadı: dosyanın iCloud'a gerçekten yüklenip yüklenmediğini bildirmiyor.
- Google Drive kullanıcıya anlatıldı; iCloud'u seçti.

## Yarım kalan

- `modules/icloud-yedek` (Swift) bu ortamda derlenemiyor; 1.67.0'ın TestFlight derlemesi ilk gerçek derlemesi.
  Gerçek iPhone'da da henüz denenmedi (klasör seçimi, yükleme durumu, Wi-Fi denetimi).
- `claude/quirky-hawking-kxodn1` (24 Kasım): web'den e-Fatura / e-Arşiv **kesme** özelliği, test
  kilidiyle yazıldı, **birleştirilmedi**. Yayın dalının çok gerisinde.
- `claude/trusting-clarke-kmioed` (14 Kasım): QNB sunucu hatasında yeniden deneme, birleştirilmemiş
  görünüyor. Aynı iş sonradan başka yoldan yapılmış olabilir; önce karşılaştırılmalı.

## Sıradaki adım

- 1.67.0'ın TestFlight derlemesine Actions'tan bakmak ("iPhone uygulaması", `action: build`); sonra
  kullanıcıdan iCloud yedeğini denemesini istemek.
