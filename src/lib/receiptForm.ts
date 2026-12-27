import { amountToInput, normalizeTrDate, parseAmount, todayTr, trDateToIso } from './format';
import { categoryLabel } from './categories';
import { faturaSiniriUyarisi } from './faturaSiniri';
import { fisKdvAyi, kdvSuresiGecti } from './kdvAy';
import { cleanFisNo, cleanNote, cleanTaxId, parseTags, tagsToInput, taxIdError } from './receiptExtras';
import type { FisKalemi, Kategori, ReceiptData, ReceiptField } from '../types/receipt';

/** Formda tutarlar metin olarak tutulur ki kullanıcı "12,5" gibi ara değerler yazabilsin. */
export interface ReceiptFormValues {
  firmaAdi: string;
  tarih: string;
  toplamTutar: string;
  kdvYuzde1: string;
  kdvYuzde10: string;
  kdvYuzde20: string;
  kategori: ReceiptData['kategori'];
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

export function toFormValues(d: ReceiptData): ReceiptFormValues {
  return {
    firmaAdi: d.firmaAdi,
    tarih: d.tarih,
    toplamTutar: amountToInput(d.toplamTutar),
    kdvYuzde1: amountToInput(d.kdvYuzde1),
    kdvYuzde10: amountToInput(d.kdvYuzde10),
    kdvYuzde20: amountToInput(d.kdvYuzde20),
    kategori: d.kategori,
    fisNo: d.fisNo ?? '',
    vkn: d.vkn ?? '',
    notlar: d.notlar ?? '',
    etiketler: tagsToInput(d.etiketler),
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

export function fromFormValues(v: ReceiptFormValues): ReceiptData {
  const data: ReceiptData = {
    firmaAdi: v.firmaAdi.trim(),
    tarih: normalizeTrDate(v.tarih) ?? v.tarih.trim(),
    toplamTutar: parseAmount(v.toplamTutar),
    kdvYuzde1: parseAmount(v.kdvYuzde1),
    kdvYuzde10: parseAmount(v.kdvYuzde10),
    kdvYuzde20: parseAmount(v.kdvYuzde20),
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
  if (v.kalemler) data.kalemler = v.kalemler;
  return data;
}

/**
 * Kaydetmeden önce kontrol; hata yoksa boş dizi döner.
 * `kayitliVkn`: düzenlenen fişin kayıtlı VKN'si. VKN'ye dokunulmadıysa kontrol hanesi tutmasa da kayıt engellenmez
 * (eski fişin başka alanı düzeltilebilsin); formda uyarı olarak görünür. Yeni ya da değiştirilmiş VKN engellenir.
 */
export function validateForm(v: ReceiptFormValues, opts: { kayitliVkn?: string | null } = {}): string[] {
  const d = fromFormValues(v);
  const errors: string[] = [];
  if (!d.firmaAdi) errors.push('Firma adı boş olamaz.');
  if (!normalizeTrDate(v.tarih)) errors.push('Tarih GG.AA.YYYY biçiminde olmalı.');
  if (d.toplamTutar <= 0) errors.push('Toplam tutar 0’dan büyük olmalı.');
  if (d.kdvYuzde1 + d.kdvYuzde10 + d.kdvYuzde20 > d.toplamTutar) {
    errors.push('Toplam KDV, toplam tutardan büyük olamaz. TOPLAM ile TOPKDV karışmış olabilir.');
  }
  const vkn = cleanTaxId(v.vkn ?? '');
  const dokunulmadi = !!vkn && vkn === cleanTaxId(opts.kayitliVkn ?? '') && (vkn.length === 10 || vkn.length === 11);
  const taxError = dokunulmadi ? null : taxIdError(v.vkn ?? '');
  if (taxError) errors.push(taxError);
  return errors;
}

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
  }
  if (total > 0 && kdv === 0) warnings.push('Hiç KDV girilmedi. POS fişlerinde genellikle KDV bulunur.');
  const sinir = iso ? faturaSiniriUyarisi({ tarih: iso, toplam: total, belgeNo: v.fisNo }) : null;
  if (sinir) warnings.push(sinir);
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
