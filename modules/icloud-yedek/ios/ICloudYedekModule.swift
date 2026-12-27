import ExpoModulesCore
import Foundation
import Network
import UIKit
import UniformTypeIdentifiers

/// Yedek dosyasını kullanıcının bir kez seçtiği iCloud Drive klasörüne koyar.
/// Klasörün izni "yer imi" olarak saklanır; uygulama kapanıp açılınca da geçerlidir.
/// Uygulamaya özel iCloud alanı kullanılmaz: Apple tarafında ek kurulum ve imza değişikliği gerekmez.
public class ICloudYedekModule: Module {
  private static let anahtar = "icloud-yedek-klasoru"
  private var secici: KlasorSecici?

  public func definition() -> ModuleDefinition {
    Name("ICloudYedek")

    // Klasör seçtirir. Vazgeçilirse null.
    AsyncFunction("klasorSec") { (promise: Promise) in
      MainActor.assumeIsolated {
        self.secimiAc(promise)
      }
    }.runOnQueue(.main)

    // Seçili klasörün adı; hiç seçilmediyse null. Klasör silinmişse ya da iCloud kapalıysa hata verir.
    AsyncFunction("klasor") { () throws -> String? in
      guard UserDefaults.standard.data(forKey: Self.anahtar) != nil else {
        return nil
      }
      return try Self.klasorle { $0.lastPathComponent }
    }

    AsyncFunction("klasoruUnut") {
      UserDefaults.standard.removeObject(forKey: Self.anahtar)
    }

    // Uygulamanın geçici dosyasını klasöre kopyalar. Aynı adda dosya varsa üzerine yazmaz, hata verir.
    AsyncFunction("kaydet") { (kaynak: URL, ad: String) throws -> Void in
      try Self.klasorle { klasor in
        let hedef = try klasor.appendingPathComponent(Self.temizAd(ad), isDirectory: false)
        try Self.yazarak(hedef, secenek: []) { url in
          try FileManager.default.copyItem(at: kaynak, to: url)
        }
      }
    }

    // Dosyaların iCloud durumu: yuklendi | bekliyor | dolu | hata | bilinmiyor | yok
    AsyncFunction("durumlar") { (adlar: [String]) throws -> [String: String] in
      try Self.klasorle { klasor in
        var sonuc: [String: String] = [:]
        for ad in adlar {
          sonuc[ad] = try Self.durum(klasor, Self.temizAd(ad))
        }
        return sonuc
      }
    }

    AsyncFunction("sil") { (ad: String) throws -> Void in
      try Self.klasorle { klasor in
        let hedef = try klasor.appendingPathComponent(Self.temizAd(ad), isDirectory: false)
        try Self.yazarak(hedef, secenek: .forDeleting) { url in
          try FileManager.default.removeItem(at: url)
        }
      }
    }

    // Wi-Fi gibi ücretsiz bir bağlantı var mı (mobil veri, kişisel erişim noktası ve Az Veri Modu: hayır)
    AsyncFunction("ucretsizBaglanti") { (promise: Promise) in
      let izleyici = NWPathMonitor()
      izleyici.pathUpdateHandler = { yol in
        izleyici.pathUpdateHandler = nil
        izleyici.cancel()
        promise.resolve(yol.status == .satisfied && !yol.isExpensive && !yol.isConstrained)
      }
      izleyici.start(queue: DispatchQueue(label: "icloud-yedek-baglanti"))
    }
  }

  @MainActor
  private func secimiAc(_ promise: Promise) {
    guard secici == nil else {
      promise.reject("ERR_SECIM_ACIK", "Klasör seçimi zaten açık.")
      return
    }
    guard let ekran = appContext?.utilities?.currentViewController() else {
      promise.reject("ERR_EKRAN_YOK", "Klasör seçme ekranı açılamadı.")
      return
    }
    let yeni = KlasorSecici { url in
      self.secici = nil
      guard let url = url else {
        promise.resolve(nil)
        return
      }
      do {
        let ad = try Self.klasoruSakla(url)
        promise.resolve(ad)
      } catch let hata as Exception {
        promise.reject(hata)
      } catch {
        promise.reject("ERR_KLASOR", error.localizedDescription)
      }
    }
    secici = yeni
    let pencere = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.folder], asCopy: false)
    pencere.allowsMultipleSelection = false
    pencere.modalPresentationStyle = .pageSheet
    pencere.delegate = yeni
    pencere.presentationController?.delegate = yeni
    ekran.present(pencere, animated: true)
  }

  private static func hata(_ kod: String, _ mesaj: String) -> Exception {
    Exception(name: "ICloudYedekHatasi", description: mesaj, code: kod)
  }

  private static func klasoruSakla(_ url: URL) throws -> String {
    let erisim = url.startAccessingSecurityScopedResource()
    defer {
      if erisim { url.stopAccessingSecurityScopedResource() }
    }
    guard bulutta(url) else {
      throw hata("ERR_ICLOUD_DEGIL", "Seçilen klasör iCloud Drive'da değil.")
    }
    let yerImi = try url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil)
    UserDefaults.standard.set(yerImi, forKey: anahtar)
    return url.lastPathComponent
  }

  private static func bulutta(_ url: URL) -> Bool {
    FileManager.default.isUbiquitousItem(at: url) || url.path.contains("/Mobile Documents/")
  }

  private static func klasorle<T>(_ calistir: (URL) throws -> T) throws -> T {
    let ulasilamadi = hata("ERR_KLASOR_YOK", "iCloud klasörüne ulaşılamıyor.")
    guard let yerImi = UserDefaults.standard.data(forKey: anahtar) else {
      throw ulasilamadi
    }
    var eskidi = false
    guard let url = try? URL(resolvingBookmarkData: yerImi, options: [], relativeTo: nil, bookmarkDataIsStale: &eskidi) else {
      throw ulasilamadi
    }
    let erisim = url.startAccessingSecurityScopedResource()
    defer {
      if erisim { url.stopAccessingSecurityScopedResource() }
    }
    // Silinen klasörü yer imi çöp kutusunda bulmaya devam eder: oraya yedek konmaz
    var klasorMu: ObjCBool = false
    guard !url.path.contains("/.Trash/"),
          FileManager.default.fileExists(atPath: url.path, isDirectory: &klasorMu), klasorMu.boolValue else {
      throw ulasilamadi
    }
    if eskidi, let yeni = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) {
      UserDefaults.standard.set(yeni, forKey: anahtar)
    }
    return try calistir(url)
  }

  private static func temizAd(_ ad: String) throws -> String {
    guard !ad.isEmpty, !ad.contains("/"), !ad.hasPrefix(".") else {
      throw hata("ERR_AD", "Geçersiz dosya adı.")
    }
    return ad
  }

  private static func yazarak(_ hedef: URL, secenek: NSFileCoordinator.WritingOptions, _ calistir: (URL) throws -> Void) throws {
    var duzenHatasi: NSError?
    var isHatasi: Error?
    NSFileCoordinator().coordinate(writingItemAt: hedef, options: secenek, error: &duzenHatasi) { url in
      do {
        try calistir(url)
      } catch {
        isHatasi = error
      }
    }
    if let sorun = duzenHatasi {
      throw hata("ERR_YAZMA", sorun.localizedDescription)
    }
    if let sorun = isHatasi {
      throw hata("ERR_YAZMA", sorun.localizedDescription)
    }
  }

  private static func durum(_ klasor: URL, _ ad: String) -> String {
    let dosya = klasor.appendingPathComponent(ad, isDirectory: false)
    guard FileManager.default.fileExists(atPath: dosya.path) else {
      // Yer açmak için telefondan kaldırılmış ama iCloud'da duran dosya (eski iOS sürümleri)
      let yerTutucu = klasor.appendingPathComponent(".\(ad).icloud", isDirectory: false)
      return FileManager.default.fileExists(atPath: yerTutucu.path) ? "yuklendi" : "yok"
    }
    let alanlar: Set<URLResourceKey> = [.ubiquitousItemIsUploadedKey, .ubiquitousItemUploadingErrorKey]
    guard let deger = try? dosya.resourceValues(forKeys: alanlar) else {
      return "bilinmiyor"
    }
    if deger.ubiquitousItemIsUploaded == true {
      return "yuklendi"
    }
    if let sorun = deger.ubiquitousItemUploadingError {
      return sorun.code == NSUbiquitousFileNotUploadedDueToQuotaError ? "dolu" : "hata"
    }
    return deger.ubiquitousItemIsUploaded == nil ? "bilinmiyor" : "bekliyor"
  }
}

private final class KlasorSecici: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private var bitti: ((URL?) -> Void)?

  init(_ bitti: @escaping (URL?) -> Void) {
    self.bitti = bitti
  }

  private func bitir(_ url: URL?) {
    let bildir = bitti
    bitti = nil
    bildir?(url)
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    bitir(urls.first)
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    bitir(nil)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    bitir(nil)
  }
}
