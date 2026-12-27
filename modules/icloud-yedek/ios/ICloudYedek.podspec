Pod::Spec.new do |s|
  s.name           = 'ICloudYedek'
  s.version        = '1.0.0'
  s.summary        = 'Yedeği kullanıcının seçtiği iCloud Drive klasörüne koyar'
  s.description    = 'Seçilen klasörü hatırlar, dosyayı kopyalar ve iCloud yükleme durumunu bildirir.'
  s.license        = 'MIT'
  s.author         = 'Fis Tarayici'
  s.homepage       = 'https://github.com/mylifer/scan'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.swift'
end
