# Devir notu: Scan

> Bu ilk not 27 Aralık 2026'da README'den ve commit geçmişinden çıkarıldı; sohbetlerde kalan
> kararları içermez. Yanlış ya da eksik görürsen düzelt.

> Sürüm sürüm ne değişti: `CHANGELOG.md`. Eski ve ayrıntılı devir belgesi (1.60.0'a kadar):
> `CLAUDE_CODE_HANDOVER.md`. Güncel kurallar: `AGENTS.md`.

## Şu an (27 Aralık 2026)

- Yayın dalı `claude/pos-receipt-scanner-app-tk3b0z`, sürüm **1.66.1** (telefon) ve **1.15.0** (web).
- 1.66.0'ın TestFlight sürümü (derleme 9) açılırken çöküyordu; 1.66.1'de düzeltildi. Neden: hazır
  iPhone parçaları birbirine uymayan sürümlerdeydi, artık sabitler (`yerelSurumler.test.ts`).

## Yarım kalan

- 1.66.1 telefona ancak **yeni bir TestFlight sürümüyle** gelir ("iPhone uygulaması" iş akışı,
  `action: build`). Yapılıp yapılmadığı burada bilinmiyor; önce Actions'a bakılmalı.
- `claude/quirky-hawking-kxodn1` (24 Kasım): web'den e-Fatura / e-Arşiv **kesme** özelliği, test
  kilidiyle yazıldı, **birleştirilmedi**. Yayın dalının çok gerisinde.
- `claude/trusting-clarke-kmioed` (14 Kasım): QNB sunucu hatasında yeniden deneme, birleştirilmemiş
  görünüyor. Aynı iş sonradan başka yoldan yapılmış olabilir; önce karşılaştırılmalı.

## Sıradaki adım

- 1.66.1'in TestFlight sürümünü denetlemek.
