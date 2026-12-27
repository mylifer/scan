import { amountToInput, formatTL, normalizeTrDate, parseAmount, round2, todayTr, trDateToIso, tutarHatasi } from './format';
import { categoryLabel } from './categories';
import { faturaSiniriUyarisi } from './faturaSiniri';
import { isaretli, KDV_DISI } from './fisIsareti';
import { kdvTutarsizligi, tutarsizlikMetni } from './fisTutarlilik';
import { dilimTavani, KISISEL_DILIMLER, kisiselAnahtar, kisiselOku } from './kisisel';
import { fisKdvAyi, kdvSuresiGecti } from './kdvAy';
import type { KdvTutarlari } from './kdvOrani';
import { kalemToplami } from './kalemler';
import { cleanFisNo, cleanNote, cleanTaxId, parseTags, tagsToInput, taxIdError } from './receiptExtras';
import type { FisKalemi, Kategori, KisiselKisim, ReceiptData, ReceiptField } from '../types/receipt';

/** Kişisel kısmın form alanları (KDV dahil tutarlar) */
export interface KisiselForm {
  t0: string;
  t1: string;
  t10: string;
  t20: string;
  /** Tutarlar ürün seçilerek bulunduysa seçilen ürünlerin sırası */
  kalemler?: number[];
}

/** Formda tutarlar metin olarak tutulur ki kullanıcı "12,5" gibi ara değerler yazabilsin. */
export interface ReceiptFormValues {
  firmaAdi: string;
  tarih: string;
  toplamTutar: string;
  kdvYuzde1: string;
  kdvYuzde10: string;
  kdvYuzde20: string;
  kategori: ReceiptData['kategori'];
  /** İade fişi: tutarlar formda artı yazılır, kayda eksi geçer */
  iade?: boolean;
  /** Kişisel kısım açıksa; yoksa fişin tamamı işle ilgilidir */
  kisisel?: KisiselForm;
  /** Kayıtta kişisel kısım vardı: kapatılırsa kayıttan da silinir */
  kisiselKayitli?: boolean;
  fisNo: string;
  vkn: string;
  notlar: string;
  /** Virgülle ayrılmış etiketler */
  etiketler: string;
  /** Yapay zekânın emin olamadığı alanlar; kullanıcı alanı değiştirince listeden çıkar */
  belirsiz?: ReceiptField[];
  /** Okunan kalemler: formda düzenlenmez, kayda olduğu gibi taşınır */
  kalemler?: FisKalemi[];
}

const bosTutar = (n: number) => (n ? amountToInput(n) : '');

export const kisiselForma = (k: KisiselKisim): KisiselForm => ({
  t0: bosTutar(k.t0),
  t1: bosTutar(k.t1),
  t10: bosTutar(k.t10),
  t20: bosTutar(k.t20),
  ...(k.kalemler?.length ? { kalemler: k.kalemler } : {}),
});

export const bosKisisel = (): KisiselForm => ({ t0: '', t1: '', t10: '', t20: '' });

const kisiselSayilar = (k: KisiselForm | undefined): KisiselKisim | null =>
  k ? kisiselOku({ t0: parseAmount(k.t0), t1: parseAmount(k.t1), t10: parseAmount(k.t10), t20: parseAmount(k.t20), kalemler: k.kalemler }) : null;

const formKdv = (v: ReceiptFormValues): KdvTutarlari => ({ 1: parseAmount(v.kdvYuzde1), 10: parseAmount(v.kdvYuzde10), 20: parseAmount(v.kdvYuzde20) });

export function toFormValues(d: ReceiptData): ReceiptFormValues {
  return {
    firmaAdi: d.firmaAdi,
    tarih: d.tarih,
    toplamTutar: amountToInput(Math.abs(d.toplamTutar)),
    kdvYuzde1: amountToInput(Math.abs(d.kdvYuzde1)),
    kdvYuzde10: amountToInput(Math.abs(d.kdvYuzde10)),
    kdvYuzde20: amountToInput(Math.abs(d.kdvYuzde20)),
    kategori: d.kategori,
    fisNo: d.fisNo ?? '',
    vkn: d.vkn ?? '',
    notlar: d.notlar ?? '',
    etiketler: tagsToInput(d.etiketler),
    ...(d.toplamTutar < 0 ? { iade: true } : {}),
    ...(d.kisisel ? { kisisel: kisiselForma(d.kisisel), kisiselKayitli: true } : {}),
    ...(d.eminOlunmayanlar?.length ? { belirsiz: [...d.eminOlunmayanlar] } : {}),
    ...(d.kalemler ? { kalemler: d.kalemler } : {}),
  };
}

/** Bir alan düzenlenince o alanın "emin değilim" işaretini kaldırır */
export function setFormField<K extends keyof ReceiptFormValues>(v: ReceiptFormValues, key: K, value: ReceiptFormValues[K]): ReceiptFormValues {
  const next = { ...v, [key]: value };
  if (v.belirsiz?.includes(key as ReceiptField)) {
    const rest = v.belirsiz.filter((f) => f !== key);
    if (rest.length) next.belirsiz = rest;
    else delete next.belirsiz;
  }
  return next;
}

/** Boş form (tarih her çağrıda bugünün tarihi) */
export const emptyForm = (): ReceiptFormValues => ({
  firmaAdi: '',
  tarih: todayTr(),
  toplamTutar: '',
  kdvYuzde1: '0,00',
  kdvYuzde10: '0,00',
  kdvYuzde20: '0,00',
  kategori: 'ofis gideri',
  fisNo: '',
  vkn: '',
  notlar: '',
  etiketler: '',
});

/** Tutarların işareti: iade fişinde eksi (0 eksi olmaz) */
const isaretle = (n: number, iade: boolean | undefined) => (iade && n ? -Math.abs(n) : n);

export function fromFormValues(v: ReceiptFormValues): ReceiptData {
  const data: ReceiptData = {
    firmaAdi: v.firmaAdi.trim(),
    tarih: normalizeTrDate(v.tarih) ?? v.tarih.trim(),
    toplamTutar: isaretle(parseAmount(v.toplamTutar), v.iade),
    kdvYuzde1: isaretle(parseAmount(v.kdvYuzde1), v.iade),
    kdvYuzde10: isaretle(parseAmount(v.kdvYuzde10), v.iade),
    kdvYuzde20: isaretle(parseAmount(v.kdvYuzde20), v.iade),
    kategori: v.kategori,
  };
  // Ek alanlar yalnızca doluysa eklenir (boşsa kayıtta null/[] olarak yazılır)
  const fisNo = cleanFisNo(v.fisNo ?? '');
  const vkn = cleanTaxId(v.vkn ?? '');
  const notlar = cleanNote(v.notlar);
  const etiketler = parseTags(v.etiketler ?? '');
  if (fisNo) data.fisNo = fisNo;
  if (vkn) data.vkn = vkn;
  if (notlar) data.notlar = notlar;
  if (etiketler.length) data.etiketler = etiketler;
  // Ürün satırlarının işareti fişinkiyle aynı olsun (iade seçimi okumadan sonra değiştirilmiş olabilir)
  if (v.kalemler) data.kalemler = kalemToplami(v.kalemler) < 0 === !!v.iade ? v.kalemler : v.kalemler.map((k) => ({ ...k, tutar: -k.tutar }));
  const kisisel = v.iade ? null : kisiselSayilar(v.kisisel);
  if (kisisel || v.kisiselKayitli) data.kisisel = kisisel;
  return data;
}

/**
 * Kaydetmeden önce kontrol; hata yoksa boş dizi döner.
 * `kayitliVkn`: düzenlenen fişin kayıtlı VKN'si. VKN'ye dokunulmadıysa kontrol hanesi tutmasa da kayıt engellenmez
 * (eski fişin başka alanı düzeltilebilsin); formda uyarı olarak görünür. Yeni ya da değiştirilmiş VKN engellenir.
 */
export function validateForm(v: ReceiptFormValues, opts: { kayitliVkn?: string | null } = {}): string[] {
  const errors: string[] = [];
  if (!v.firmaAdi.trim()) errors.push('Firma adı boş olamaz.');
  if (!normalizeTrDate(v.tarih)) errors.push('Tarih GG.AA.YYYY biçiminde olmalı.');
  const alanlar: [string, string][] = [
    ['Toplam tutar', v.toplamTutar],
    ['%1 KDV', v.kdvYuzde1],
    ['%10 KDV', v.kdvYuzde10],
    ['%20 KDV', v.kdvYuzde20],
    ...(v.kisisel && !v.iade ? KISISEL_DILIMLER.map((d): [string, string] => [`Kişisel kısım (${dilimAdi(d)})`, v.kisisel![kisiselAnahtar(d)]]) : []),
  ];
  let okunamadi = false;
  for (const [ad, metin] of alanlar) {
    const hata = tutarHatasi(metin ?? '');
    if (!hata) continue;
    okunamadi = true;
    errors.push(
      hata === 'eksi'
        ? `${ad} eksi olamaz. İade fişiyse "İade fişi" seçeneğini açıp tutarları artı yazın.`
        : `${ad} anlaşılamadı: "${metin.trim()}". Örneğin 1.234,56 biçiminde yazın.`,
    );
  }
  if (!okunamadi) {
    const toplam = parseAmount(v.toplamTutar);
    const kdv = formKdv(v);
    if (toplam <= 0) errors.push('Toplam tutar 0’dan büyük olmalı.');
    if (round2(kdv[1] + kdv[10] + kdv[20]) > toplam) {
      errors.push('Toplam KDV, toplam tutardan büyük olamaz. TOPLAM ile TOPKDV karışmış olabilir.');
    } else if (toplam > 0) errors.push(...kisiselHatalari(v, toplam, kdv));
  }
  const vkn = cleanTaxId(v.vkn ?? '');
  const dokunulmadi = !!vkn && vkn === cleanTaxId(opts.kayitliVkn ?? '') && (vkn.length === 10 || vkn.length === 11);
  const taxError = dokunulmadi ? null : taxIdError(v.vkn ?? '');
  if (taxError) errors.push(taxError);
  return errors;
}

export const dilimAdi = (d: 0 | 1 | 10 | 20) => (d ? `%${d} KDV'li` : "KDV'siz");

/** Kişisel kısım fişteki alışverişi aşamaz (dilim dilim ve toplamda) */
function kisiselHatalari(v: ReceiptFormValues, toplam: number, kdv: KdvTutarlari): string[] {
  const k = v.iade ? null : kisiselSayilar(v.kisisel);
  if (!k) return [];
  if (round2(k.t0 + k.t1 + k.t10 + k.t20) > toplam) return ['Kişisel kısım, fişin toplamından büyük olamaz.'];
  const tarih = trDateToIso(v.tarih) ?? '';
  return KISISEL_DILIMLER.flatMap((d) => {
    const tutar = k[kisiselAnahtar(d)];
    const tavan = dilimTavani(d, toplam, kdv, tarih);
    if (!tutar || tutar <= tavan) return [];
    if (d && !kdv[d]) return [`Fişte %${d} KDV yok; kişisel kısmı doğru dilime yazın.`];
    return [`Kişisel kısım (${dilimAdi(d)}) ${formatTL(tutar)}; fişte bu dilimde yaklaşık ${formatTL(tavan)} alışveriş var.`];
  });
}

/** KDV'ler toplamla uyuşmuyorsa açıklaması (kaydetmeden önce onay istenir); uyuşuyorsa null */
export function tutarUyarisi(v: ReceiptFormValues): string | null {
  const toplam = parseAmount(v.toplamTutar);
  const t = kdvTutarsizligi(trDateToIso(v.tarih) ?? '', toplam, formKdv(v));
  return t ? tutarsizlikMetni(t, toplam) : null;
}

/**
 * Muhasebeciye gönderilmiş bir fişte, muhasebecinin kayıtlarını değiştirecek bir düzeltme yapıldı mı (mobil ve web
 * ortak)? Firma adı, not ve öteki etiketler sayılmaz.
 */
export function muhasebeyiEtkiler(once: ReceiptData, sonra: ReceiptData): boolean {
  const ozet = (d: ReceiptData) =>
    JSON.stringify([
      d.tarih,
      round2(d.toplamTutar),
      round2(d.kdvYuzde1),
      round2(d.kdvYuzde10),
      round2(d.kdvYuzde20),
      d.fisNo ?? '',
      d.vkn ?? '',
      isaretli(d, KDV_DISI),
      d.kisisel ? [d.kisisel.t0, d.kisisel.t1, d.kisisel.t10, d.kisisel.t20] : null,
    ]);
  return ozet(once) !== ozet(sonra);
}

/** Gönderilmiş fiş düzeltildikten sonra sorulan soru (mobil ve web) */
export const YENIDEN_GONDER = {
  baslik: 'Bu fiş muhasebeciye gönderilmişti',
  metin:
    'Düzeltilmiş hâlini de göndermek için "gönderildi" işaretini kaldırabilirsiniz: fiş bir sonraki gönderime girer ve KDV\'si, yeniden gönderdiğiniz aya göre hesaplanır. Muhasebecinize kendiniz haber verecekseniz işaret kalsın.',
  kaldir: 'İşareti Kaldır',
  kalsin: 'Gönderildi Kalsın',
} as const;

/** En yüksek KDV oranı %20 → KDV, KDV dahil toplamın en fazla 20/120'si (%16,67) olabilir. */
const MAX_KDV_SHARE = 20 / 120;

/**
 * Kaydı engellemeyen ama dikkat edilmesi gereken durumlar (formun altında gösterilir).
 * Hatalar için validateForm'a bakın.
 */
export function formWarnings(v: ReceiptFormValues, today = new Date()): string[] {
  const warnings: string[] = [];
  const iso = trDateToIso(v.tarih);
  if (iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (date > start) warnings.push('Fiş tarihi ileri bir tarih. Tarihi kontrol edin.');
    const yearAgo = new Date(start);
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    const buAy = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`;
    if (kdvSuresiGecti(iso, fisKdvAyi({ tarih: iso, muhasebe_gonderildi_at: null }, buAy))) {
      warnings.push(`Fiş ${y} tarihli. KDV indirim süresi dolduğu için bu ay gönderilirse KDV'si indirilemez. Tarih doğru mu?`);
    } else if (date < yearAgo) warnings.push('Fiş bir yıldan eski. Tarih doğru mu?');
  }
  const total = parseAmount(v.toplamTutar);
  const kdv = parseAmount(v.kdvYuzde1) + parseAmount(v.kdvYuzde10) + parseAmount(v.kdvYuzde20);
  if (total > 0 && kdv <= total && kdv > total * MAX_KDV_SHARE + 0.05) {
    warnings.push('KDV, toplamın %16,7’sinden fazla görünüyor (en yüksek oran %20). Matrah ile KDV karışmış olabilir.');
  } else if (kdv <= total) {
    const tutar = tutarUyarisi(v);
    if (tutar) warnings.push(tutar);
  }
  if (total > 0 && kdv === 0) warnings.push('Hiç KDV girilmedi. POS fişlerinde genellikle KDV bulunur.');
  const sinir = iso && !v.iade ? faturaSiniriUyarisi({ tarih: iso, toplam: total, belgeNo: v.fisNo }) : null;
  if (sinir) warnings.push(sinir);
  if (v.iade) warnings.push('İade fişi: tutarı giderlerinizden, KDV\'si düşeceğiniz KDV\'den çıkarılır. Alışı "KDV\'ye dahil değil" yaptıysanız bu fişi de öyle işaretleyin.');
  const unusual = unusualRates(v.kategori, { 1: parseAmount(v.kdvYuzde1), 10: parseAmount(v.kdvYuzde10), 20: parseAmount(v.kdvYuzde20) });
  if (unusual.length) {
    const list = unusual.map((r) => `%${r}`).join(' ve ');
    warnings.push(`${categoryLabel(v.kategori)} fişlerinde ${list} KDV pek görülmez. Tutarın doğru dilime yazıldığını ve kategoriyi kontrol edin.`);
  }
  // Kontrol hanesi tutmayan VKN yazarken de görünsün (kaydı validateForm engeller); yarım numarada uyarı yok
  const vknDigits = cleanTaxId(v.vkn ?? '');
  const taxError = vknDigits.length === 10 || vknDigits.length === 11 ? taxIdError(v.vkn ?? '') : null;
  if (taxError) warnings.push(taxError);
  return warnings;
}

type Rate = 1 | 10 | 20;

/**
 * Kategoride pek görülmeyen KDV dilimleri (yalnızca emin olunan durumlar; uyarıdır, kaydı engellemez):
 * akaryakıt, araç bakım ve iletişim %20; restoran, konaklama ve giyimde %1 beklenmez
 * (yemek/konaklama/giyim %10, alkol ve bazı ürünler %20). Market gibi karışık kategoriler kontrol edilmez.
 */
const UNUSUAL_RATES: Partial<Record<Kategori, Rate[]>> = {
  akaryakıt: [1, 10],
  'araç bakım': [1, 10],
  iletişim: [1, 10],
  restoran: [1],
  konaklama: [1],
  giyim: [1],
  teknoloji: [1],
};

export function unusualRates(kategori: Kategori, amounts: Record<Rate, number>): Rate[] {
  return (UNUSUAL_RATES[kategori] ?? []).filter((r) => amounts[r] > 0);
}
