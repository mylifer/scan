"use client";

import { getCategoryVisuals } from "@/components/category-badge";
import { cn } from "@/lib/utils";
import { allCategories, categoryLabel } from "@shared/lib/categories";
import { formatTL, isoToTrDate, parseAmount, round2, trDateToIso } from "@shared/lib/format";
import { farkliFisYaz } from "@shared/lib/kontrol";
import { gonderimDurumu } from "@shared/lib/gonderim";
import { FAALIYET_DISI, type FisIsareti, ISARET_ETIKETLERI, isaretle, isaretli, KDV_DISI } from "@shared/lib/fisIsareti";
import { gecerliVkn, parseTags, tagsToInput, vknSilindiNotu } from "@shared/lib/receiptExtras";
import {
  emptyForm,
  formWarnings,
  fromFormValues,
  muhasebeyiEtkiler,
  setFormField,
  toFormValues,
  tutarUyarisi,
  validateForm,
  YENIDEN_GONDER,
  type ReceiptFormValues,
} from "@shared/lib/receiptForm";
import { recordToData } from "@shared/services/supabase/receiptRows";
import { gercekOran, icindekiKdv } from "@shared/lib/kdvOrani";
import type { FisKalemi, Kategori, ReceiptRecord } from "@shared/types/receipt";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertDialog, Button, Card, Chip, Input, Label, ListBox, Select, Skeleton, Switch, TextArea, toast } from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { PageHeader } from "@/components/layout/page-header";
import {
  applyLearnedCategory,
  createReceipt,
  deleteReceipt,
  findPossibleDuplicates,
  getImageUrl,
  isaretleReceipts,
  loadCustomCategories,
  markReceiptsSent,
  updateReceipt,
  type MukerrerFis,
} from "@/lib/receipts";
import { analyzeReceiptFile, fisDosyasiMi } from "@/lib/vision";
import { KisiselCard } from "./kisisel-card";
import { useResmiUnvan } from "@/hooks/use-resmi-unvan";
import { unvanNotu } from "@shared/lib/unvan";

const ISARETLER: { isaret: FisIsareti; aciklama: string }[] = [
  { isaret: KDV_DISI, aciklama: "Harcamalarda kalır, KDV hesabına katılmaz." },
  { isaret: FAALIYET_DISI, aciklama: "Yalnızca hatırlatma, hesabı değiştirmez." },
];

/** Formdaki fiş: alanlar, fotoğraf ve okuma durumu */
export interface FormDurumu {
  form: ReceiptFormValues;
  file: File | null;
  previewUrl: string | null;
  analyzing: boolean;
}

export const bosFormDurumu = (): FormDurumu => ({ form: emptyForm(), file: null, previewUrl: null, analyzing: false });

interface ReceiptFormProps {
  initialRecord?: ReceiptRecord;
  loadingRecord?: boolean;
  /** Kayıtlı fişin ürünleri (kişisel kısım seçimi için); yeni fişte form kendi ürünlerini kullanır */
  kalemler?: readonly FisKalemi[];
  /** Yeni fişlerde form durumu sıradaki fişe aittir (birden fazla fotoğraf; bkz. new-receipts.tsx) */
  sira?: {
    durum: FormDurumu;
    degistir: (f: (d: FormDurumu) => FormDurumu) => void;
    /** Seçilen, sürüklenen dosyalar */
    dosyaEkle: (files: File[]) => void;
    /** Kaydetmeden önce; false dönerse kaydedilmez */
    once: () => Promise<boolean>;
    /** Kaydedildi: true ise ekranda kalınır (sıradaki ya da boş form) */
    kaydedildi: (yenisiniEkle: boolean) => boolean;
    /** Sırada bekleyen başka fiş var mı */
    devamVar: boolean;
  };
}

export function ReceiptForm({ initialRecord, loadingRecord, kalemler, sira }: ReceiptFormProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isEditing = Boolean(initialRecord);

  const [yerel, setYerel] = useState<FormDurumu>(() => ({
    ...bosFormDurumu(),
    ...(initialRecord ? { form: toFormValues(recordToData(initialRecord)) } : {}),
  }));
  const { form, file: photoFile, previewUrl, analyzing } = sira?.durum ?? yerel;
  const degistir = sira?.degistir ?? setYerel;
  const setForm = (v: ReceiptFormValues | ((f: ReceiptFormValues) => ReceiptFormValues)) =>
    degistir((d) => ({ ...d, form: typeof v === "function" ? v(d.form) : v }));
  /** Hangi düğmeyle kaydedildi: "Kaydet, Yenisini Ekle" ekranda kalır */
  const yenisiRef = useRef(false);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [categories, setCategories] = useState<readonly Kategori[]>([]);
  /** Kaydetmeden önce bulunan aynı/benzer fişler (onay penceresi) */
  const [mukerrer, setMukerrer] = useState<MukerrerFis[] | null>(null);
  /** Mükerrer penceresinde kayıtlı fişin fotoğrafı (yeni fişinkiyle yan yana karşılaştırılır) */
  const [mukerrerFoto, setMukerrerFoto] = useState<string | null>(null);

  /** KDV'leri toplamıyla uyuşmayan fişte kaydetmeden önce sorulan açıklama */
  const [tutarOnay, setTutarOnay] = useState<string | null>(null);
  /** Gönderilmiş fiş düzeltildi: düzeltilmiş hâli de gönderilsin mi */
  const [yenidenGonder, setYenidenGonder] = useState(false);
  const [isaretKalkiyor, setIsaretKalkiyor] = useState(false);

  // Özel kategorileri yükle
  useEffect(() => {
    void loadCustomCategories().then(() => {
      setCategories(allCategories());
    });
  }, []);

  // Varsa mevcut görselin signed URL'ini yükle
  useEffect(() => {
    if (!initialRecord?.image_path) return;
    let cancelled = false;
    void getImageUrl(initialRecord.image_path).then((url) => {
      if (!cancelled && url) setExistingImageUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [initialRecord?.image_path]);

  const updateField = <K extends keyof ReceiptFormValues>(key: K, value: ReceiptFormValues[K]) => {
    setForm((prev) => setFormField(prev, key, value));
  };

  const scanFile = async (file: File) => {
    degistir((d) => ({ ...d, analyzing: true }));
    try {
      const data = await applyLearnedCategory(await analyzeReceiptFile(file));
      setForm(toFormValues(data));
      toast.success(`Yapay zeka fişi okudu: ${data.firmaAdi || "Fiş"} (${formatTL(data.toplamTutar)})`);
      if (data.eminOlunmayanlar?.length) toast.warning(`Lütfen şu alanları kontrol edin: ${data.eminOlunmayanlar.join(", ")}`);
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Yapay zeka fişi okuyamadı.");
    } finally {
      degistir((d) => ({ ...d, analyzing: false }));
    }
  };

  const dosyalarSecildi = (files: File[]) => {
    const uygun = files.filter(fisDosyasiMi);
    if (uygun.length < files.length) toast.danger("Yalnızca fotoğraf ya da PDF eklenebilir.");
    if (!uygun.length) return;
    if (sira) {
      sira.dosyaEkle(uygun);
      return;
    }
    const file = uygun[0]!;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    degistir((d) => ({ ...d, file, previewUrl: URL.createObjectURL(file) }));
    void scanFile(file);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    dosyalarSecildi([...(e.target.files ?? [])]);
    // Aynı dosya yeniden seçilebilsin
    e.target.value = "";
  };

  const handleClearPhoto = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    degistir((d) => ({ ...d, file: null, previewUrl: null }));
  };

  // Hızlı KDV hesaplama yardımcıları
  const applyQuickKdv = (rate: 1 | 10 | 20 | 0) => {
    const total = parseAmount(form.toplamTutar);
    if (total <= 0) {
      toast.info("Önce toplam tutarı girin.");
      return;
    }
    if (rate === 0) {
      setForm((prev) => ({
        ...prev,
        kdvYuzde1: "0,00",
        kdvYuzde10: "0,00",
        kdvYuzde20: "0,00",
      }));
      return;
    }
    const kdv = round2(icindekiKdv(total, gercekOran(rate, trDateToIso(form.tarih) ?? "")));
    const kdvStr = kdv.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    setForm((prev) => ({
      ...prev,
      kdvYuzde1: rate === 1 ? kdvStr : "0,00",
      kdvYuzde10: rate === 10 ? kdvStr : "0,00",
      kdvYuzde20: rate === 20 ? kdvStr : "0,00",
    }));
  };

  // Canlı hesaplamalar
  const totalAmount = parseAmount(form.toplamTutar);
  const kdv1 = parseAmount(form.kdvYuzde1);
  const kdv10 = parseAmount(form.kdvYuzde10);
  const kdv20 = parseAmount(form.kdvYuzde20);
  const totalKdv = round2(kdv1 + kdv10 + kdv20);
  const matrah = round2(Math.max(0, totalAmount - totalKdv));

  const warnings = useMemo(() => formWarnings(form), [form]);
  const resmi = unvanNotu(form.firmaAdi, useResmiUnvan(form.vkn));

  const save = async (data: ReturnType<typeof fromFormValues>) => {
    setSubmitting(true);
    try {
      if (sira && !(await sira.once())) return;
      if (initialRecord) {
        await updateReceipt(initialRecord, data, photoFile);
        toast.success(`Fiş başarıyla güncellendi${vknSilindiNotu(form.vkn)}`);
        // Muhasebeciye gönderilmiş fiş düzeltildiyse: düzeltilmiş hâli de gönderilsin mi?
        if (initialRecord.muhasebe_gonderildi_at && muhasebeyiEtkiler(recordToData(initialRecord), data)) {
          setYenidenGonder(true);
          return;
        }
      } else {
        await createReceipt(data, photoFile);
        toast.success(`Fiş başarıyla kaydedildi${vknSilindiNotu(form.vkn)}`);
      }
      if (!sira?.kaydedildi(yenisiRef.current)) router.push("/fisler/");
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Fiş kaydedilemedi.");
    } finally {
      setSubmitting(false);
    }
  };

  /** Gönderilmiş fiş sorusunun cevabı; sonra listeye dönülür */
  const gonderimCevabi = async (kaldir: boolean) => {
    if (kaldir && initialRecord) {
      setIsaretKalkiyor(true);
      try {
        await markReceiptsSent([initialRecord.id], false);
        toast.success("Gönderildi işareti kaldırıldı; fiş sonraki gönderime girer.");
      } catch (err) {
        toast.danger(err instanceof Error ? err.message : "İşaret kaldırılamadı.");
        return;
      } finally {
        setIsaretKalkiyor(false);
      }
    }
    setYenidenGonder(false);
    router.push("/fisler/");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateForm(form);
    if (errors.length > 0) {
      toast.danger(errors[0]);
      return;
    }
    const data = fromFormValues(form);
    const uyari = tutarUyarisi(form);
    if (uyari && (!initialRecord || muhasebeyiEtkiler(recordToData(initialRecord), data))) {
      setTutarOnay(uyari);
      return;
    }
    await mukerrerKontrol(data);
  };

  const mukerrerKontrol = async (data: ReturnType<typeof fromFormValues>) => {
    // Mükerrer kontrolü: yeni fişte her zaman, düzenlemede yalnız tarih/tutar/fiş no/VKN değiştiyse (mobille aynı)
    const initial = initialRecord ? recordToData(initialRecord) : null;
    const keyChanged =
      !initial ||
      data.tarih !== initial.tarih ||
      round2(data.toplamTutar) !== round2(initial.toplamTutar) ||
      (data.fisNo ?? "") !== (initial.fisNo ?? "") ||
      (data.vkn ?? "") !== gecerliVkn(initial.vkn);
    if (keyChanged) {
      setSubmitting(true);
      const dups = await findPossibleDuplicates(data, initialRecord?.id);
      setSubmitting(false);
      if (dups.length) {
        setMukerrerFoto(dups[0]!.image_path ? await getImageUrl(dups[0]!.image_path).catch(() => null) : null);
        setMukerrer(dups);
        return;
      }
    }
    await save(data);
  };

  const handleDelete = async () => {
    if (!initialRecord) return;
    setDeleting(true);
    try {
      const result = await deleteReceipt(initialRecord.id);
      if (result === "trash") {
        toast.success("Fiş Son Silinenler'e taşındı (30 gün geri alınabilir).");
      } else {
        toast.success("Fiş kalıcı olarak silindi.");
      }
      router.push("/fisler/");
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Silme işlemi başarısız.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loadingRecord) {
    return (
      <div className="space-y-6">
        <PageHeader title="Fiş Yükleniyor…" />
        <Card>
          <Card.Content className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </Card.Content>
        </Card>
      </div>
    );
  }

  const activeCategories = categories.length > 0 ? categories : allCategories();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3">
            <Link href="/fisler/" aria-label="Geri" className={buttonVariants({ variant: "outline", size: "sm", isIconOnly: true })}>
              <ArrowLeft className="size-4" />
            </Link>
            <PageHeader
              title={isEditing ? "Fişi Düzenle" : "Yeni Fiş Ekle"}
              description={
                isEditing
                  ? `${initialRecord?.firma_adi ?? ""} fişinin detayları`
                  : "Fotoğrafları ekleyin ya da bilgileri elle girin"
              }
            />
          </div>
          {initialRecord && (
            <Chip size="sm" variant="soft" color={initialRecord.muhasebe_gonderildi_at ? "success" : "warning"}>
              {gonderimDurumu(initialRecord.muhasebe_gonderildi_at)}
            </Chip>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isEditing && (
            <Button
              type="button"
              variant="danger-soft"
              size="sm"
              onPress={() => setConfirmDelete(true)}
              isDisabled={submitting}
            >
              <Trash2 className="size-4" />
              Sil
            </Button>
          )}
          <Link href="/fisler/" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Vazgeç
          </Link>
          {sira && !sira.devamVar && (
            <Button
              type="submit"
              form="receipt-form"
              variant="secondary"
              size="sm"
              isDisabled={submitting || analyzing}
              onPress={() => {
                yenisiRef.current = true;
              }}
            >
              Kaydet, Yenisini Ekle
            </Button>
          )}
          <Button
            type="submit"
            form="receipt-form"
            size="sm"
            isDisabled={submitting || analyzing}
            onPress={() => {
              yenisiRef.current = false;
            }}
            className="gap-1.5"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Kaydediliyor…
              </>
            ) : (
              <>
                <Save className="size-4" />
                {sira?.devamVar ? "Kaydet ve Sonrakine Geç" : "Kaydet"}
              </>
            )}
          </Button>
        </div>
      </div>

      <form id="receipt-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Sol 2 kolon: Form Alanları */}
        <div className="space-y-6 lg:col-span-2">
          {/* Ana Bilgiler */}
          <Card>
            <Card.Header>
              <Card.Title>Temel Bilgiler</Card.Title>
              <Card.Description>Firma, tarih ve kategori alanları zorunludur.</Card.Description>
            </Card.Header>
            <Card.Content className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="firmaAdi">
                  Firma Adı <span className="text-danger">*</span>
                </Label>
                <Input fullWidth variant="secondary"
                  id="firmaAdi"
                  placeholder="Örn: Migros, Shell, Metro Grossmarket"
                  value={form.firmaAdi}
                  onChange={(e) => updateField("firmaAdi", e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="tarih">
                    Tarih <span className="text-danger">*</span>
                  </Label>
                  <Input fullWidth variant="secondary"
                    id="tarih"
                    placeholder="GG.AA.YYYY (Örn: 24.10.2026)"
                    value={form.tarih}
                    onChange={(e) => updateField("tarih", e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Select
                    variant="secondary"
                    className="w-full gap-2"
                    placeholder="Kategori seçin"
                    value={form.kategori}
                    onChange={(key) => updateField("kategori", String(key) as Kategori)}
                  >
                    <Label>
                      Kategori <span className="text-danger">*</span>
                    </Label>
                    <Select.Trigger>
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover className="max-h-60">
                      <ListBox>
                        {activeCategories.map((kat) => {
                          const v = getCategoryVisuals(kat);
                          return (
                            <ListBox.Item key={kat} id={kat} textValue={categoryLabel(kat)}>
                              <span className="flex items-center gap-2">
                                <span className={cn("size-2 rounded-full shrink-0", v.dotColor)} />
                                <span className="text-[10px] font-bold text-muted w-4">{v.initial}</span>
                                <span>{categoryLabel(kat)}</span>
                              </span>
                              <ListBox.ItemIndicator />
                            </ListBox.Item>
                          );
                        })}
                      </ListBox>
                  </Select.Popover>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="toplamTutar">
                  Toplam Tutar (TL) <span className="text-danger">*</span>
                </Label>
                <Input fullWidth variant="secondary"
                  id="toplamTutar"
                  placeholder="0,00"
                  className="tabular-nums"
                  value={form.toplamTutar}
                  onChange={(e) => updateField("toplamTutar", e.target.value)}
                  required
                />
              </div>
            </Card.Content>
          </Card>

          {/* KDV Dağılımı */}
          <Card>
            <Card.Header className="flex flex-row items-center justify-between space-y-0">
              <div>
                <Card.Title>KDV Dağılımı</Card.Title>
                <Card.Description>Fişteki vergi dilimlerini belirtin.</Card.Description>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onPress={() => applyQuickKdv(20)}
                >
                  %20 KDV
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onPress={() => applyQuickKdv(10)}
                >
                  %10 KDV
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onPress={() => applyQuickKdv(1)}
                >
                  %1 KDV
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onPress={() => applyQuickKdv(0)}
                >
                  Sıfırla
                </Button>
              </div>
            </Card.Header>
            <Card.Content className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="kdvYuzde1">%1 KDV (TL)</Label>
                  <Input fullWidth variant="secondary"
                    id="kdvYuzde1"
                    placeholder="0,00"
                    className="tabular-nums"
                    value={form.kdvYuzde1}
                    onChange={(e) => updateField("kdvYuzde1", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="kdvYuzde10">%10 KDV (TL)</Label>
                  <Input fullWidth variant="secondary"
                    id="kdvYuzde10"
                    placeholder="0,00"
                    className="tabular-nums"
                    value={form.kdvYuzde10}
                    onChange={(e) => updateField("kdvYuzde10", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="kdvYuzde20">%20 KDV (TL)</Label>
                  <Input fullWidth variant="secondary"
                    id="kdvYuzde20"
                    placeholder="0,00"
                    className="tabular-nums"
                    value={form.kdvYuzde20}
                    onChange={(e) => updateField("kdvYuzde20", e.target.value)}
                  />
                </div>
              </div>

              <Switch isSelected={!!form.iade} onChange={(acik) => updateField("iade", acik)}>
                <Switch.Content>
                  <Switch.Control>
                    <Switch.Thumb />
                  </Switch.Control>
                  <span className="flex flex-col">
                    <span className="text-sm">İade fişi</span>
                    <span className="text-xs text-muted">Mağazaya geri verdiğiniz ürünün fişi. Tutarları artı yazın; giderden ve düşülecek KDV&apos;den çıkarılır.</span>
                  </span>
                </Switch.Content>
              </Switch>

              {/* Özet Matrah / KDV çubuğu */}
              <div className="flex flex-wrap items-center justify-between rounded-lg border bg-default/40 p-3 text-xs">
                <div className="space-y-0.5">
                  <span className="text-muted">KDV Hariç Matrah:</span>
                  <div className="font-semibold tabular-nums text-foreground">{formatTL(matrah)}</div>
                </div>
                <div className="space-y-0.5 text-right">
                  <span className="text-muted">Toplam KDV:</span>
                  <div className="font-semibold tabular-nums text-foreground">{formatTL(totalKdv)}</div>
                </div>
                <div className="space-y-0.5 text-right">
                  <span className="text-muted">Genel Toplam:</span>
                  <div className="font-semibold tabular-nums text-foreground">{formatTL(totalAmount)}</div>
                </div>
              </div>
            </Card.Content>
          </Card>

          {!form.iade && <KisiselCard form={form} onChange={setForm} kalemler={kalemler ?? form.kalemler ?? []} />}

          {/* Ek Bilgiler */}
          <Card>
            <Card.Header>
              <Card.Title>Ek Bilgiler</Card.Title>
              <Card.Description>Fiş no, vergi kimlik numarası, etiket ve notlar.</Card.Description>
            </Card.Header>
            <Card.Content className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="fisNo">Fiş / Belge No</Label>
                  <Input fullWidth variant="secondary"
                    id="fisNo"
                    placeholder="Örn: 0042 veya ABC2026..."
                    value={form.fisNo}
                    onChange={(e) => updateField("fisNo", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vkn">VKN / TCKN</Label>
                  <Input fullWidth variant="secondary"
                    id="vkn"
                    placeholder="10 veya 11 haneli numara"
                    value={form.vkn}
                    onChange={(e) => updateField("vkn", e.target.value)}
                    maxLength={11}
                  />
                </div>
              </div>

              {resmi && (
                <div className="flex flex-wrap items-center gap-3">
                  <p className={cn("min-w-0 flex-1 text-sm", resmi.uyari ? "text-warning" : "text-muted")}>{resmi.metin}</p>
                  {resmi.unvan && (
                    <Button type="button" size="sm" variant="tertiary" onPress={() => updateField("firmaAdi", resmi.unvan!)}>
                      Firma adı yap
                    </Button>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="etiketler">Etiketler</Label>
                <Input fullWidth variant="secondary"
                  id="etiketler"
                  placeholder="Virgülle ayırın: yemek, temsil, yazılım"
                  value={form.etiketler}
                  onChange={(e) => updateField("etiketler", e.target.value)}
                />
              </div>

              {ISARETLER.map(({ isaret, aciklama }) => (
                <Switch
                  key={isaret}
                  isSelected={isaretli({ etiketler: parseTags(form.etiketler) }, isaret)}
                  onChange={(acik) => updateField("etiketler", tagsToInput(isaretle(parseTags(form.etiketler), isaret, acik)))}
                >
                  <Switch.Content>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                    <span className="flex flex-col">
                      <span className="text-sm">{ISARET_ETIKETLERI[isaret]}</span>
                      <span className="text-xs text-muted">{aciklama}</span>
                    </span>
                  </Switch.Content>
                </Switch>
              ))}

              <div className="space-y-2">
                <Label htmlFor="notlar">Notlar</Label>
                <TextArea fullWidth variant="secondary"
                  id="notlar"
                  placeholder="Fişle ilgili ek açıklamalar..."
                  rows={3}
                  value={form.notlar}
                  onChange={(e) => updateField("notlar", e.target.value)}
                />
              </div>
            </Card.Content>
          </Card>

          {/* Uyarılar */}
          {warnings.length > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                Dikkat Edilmesi Gerekenler
              </div>
              <ul className="list-inside list-disc space-y-1 pl-1">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Sağ 1 kolon: Görsel / Fotoğraf Yükleme ve Önizleme */}
        <div className="space-y-6">
          <Card>
            <Card.Header>
              <Card.Title>Fiş Fotoğrafı</Card.Title>
              <Card.Description>
                {previewUrl || existingImageUrl
                  ? "Fişin taranmış görüntüsü."
                  : "İsteğe bağlı fiş fotoğrafı yükleyebilirsiniz."}
              </Card.Description>
            </Card.Header>
            <Card.Content className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                multiple={!!sira}
                aria-label="Fiş fotoğrafı seç"
                className="hidden"
                onChange={handlePhotoSelect}
              />

              {/* Görsel Önizleme Alanı */}
              {previewUrl || existingImageUrl ? (
                <div className="space-y-3">
                  <div className="relative flex aspect-3/4 w-full items-center justify-center overflow-hidden rounded-lg border bg-default/30">
                    {photoFile?.type === "application/pdf" ? (
                      <span className="text-sm text-muted">{photoFile.name}</span>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={previewUrl ?? existingImageUrl ?? ""} alt="Fiş görseli" className="max-h-full max-w-full object-contain" />
                    )}
                    {analyzing && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-xs p-4 text-center">
                        <Loader2 className="size-8 animate-spin text-accent mb-2" />
                        <p className="text-xs font-semibold text-foreground">Yapay Zeka Okuyor…</p>
                        <p className="text-[10px] text-muted mt-0.5">
                          Firma, tarih, tutar ve KDV dilimleri taranıyor
                        </p>
                      </div>
                    )}
                  </div>

                  {photoFile && !analyzing && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onPress={() => void scanFile(photoFile)}
                      className="w-full gap-1.5"
                    >
                      <Sparkles className="size-3.5 text-accent" />
                      Yapay Zeka ile Tekrar Tara
                    </Button>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onPress={() => fileInputRef.current?.click()}
                      isDisabled={analyzing}
                    >
                      <Camera className="size-4" />
                      {sira ? "Fotoğraf Ekle" : "Değiştir"}
                    </Button>
                    {previewUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm" isIconOnly
                        onPress={handleClearPhoto}
                        isDisabled={analyzing}
                        aria-label="Yeni seçimi kaldır"
                      >
                        <X className="size-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex aspect-3/4 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-muted/30 p-6 text-center transition-colors hover:border-accent/50 hover:bg-default/30"
                >
                  <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                    <Sparkles className="size-6 text-accent" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">{sira ? "Fişleri buraya bırakın ya da tıklayın" : "Fotoğraf Yükle & AI ile Tara"}</p>
                    <p className="text-xs text-muted">
                      {sira ? "Birden fazla fotoğraf seçebilir ya da kopyaladığınızı yapıştırabilirsiniz (⌘V); bilgiler otomatik dolar" : "Tıklayın veya fotoğraf dosyasını seçin; bilgiler otomatik dolsun"}
                    </p>
                  </div>
                  <Chip size="sm" variant="secondary">
                    JPG, PNG, PDF
                  </Chip>
                </div>
              )}
            </Card.Content>
          </Card>
        </div>
      </form>

      {/* KDV'leri toplamıyla uyuşmayan fiş */}
      <AlertDialog.Backdrop isOpen={!!tutarOnay} onOpenChange={(open) => !open && setTutarOnay(null)}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>Tutarlar uyuşmuyor</AlertDialog.Heading>
              <p className="text-sm text-muted">{tutarOnay}</p>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" size="sm">Düzelt</Button>
              <Button
                size="sm"
                onPress={() => {
                  setTutarOnay(null);
                  void mukerrerKontrol(fromFormValues(form));
                }}
              >
                Yine de Kaydet
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>

      {/* Gönderilmiş fiş düzeltildi */}
      <AlertDialog.Backdrop isOpen={yenidenGonder} onOpenChange={(open) => !open && !isaretKalkiyor && void gonderimCevabi(false)}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>{YENIDEN_GONDER.baslik}</AlertDialog.Heading>
              <p className="text-sm text-muted">{YENIDEN_GONDER.metin}</p>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <Button variant="tertiary" size="sm" isDisabled={isaretKalkiyor} onPress={() => void gonderimCevabi(false)}>
                {YENIDEN_GONDER.kalsin}
              </Button>
              <Button size="sm" isDisabled={isaretKalkiyor} onPress={() => void gonderimCevabi(true)}>
                {YENIDEN_GONDER.kaldir}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>

      {/* Silme Onay Penceresi */}
      <AlertDialog.Backdrop isOpen={Boolean(mukerrer)} onOpenChange={(open) => !open && setMukerrer(null)}>
        <AlertDialog.Container size="lg">
          <AlertDialog.Dialog>
            {mukerrer?.[0] && (
              <>
                <AlertDialog.Header>
                  <AlertDialog.Heading>Bu fiş daha önce kaydedilmiş olabilir</AlertDialog.Heading>
                  <p className="text-sm text-muted">
                    <span className="tabular-nums">
                      {mukerrer[0].firma_adi} · {isoToTrDate(mukerrer[0].tarih)} · {formatTL(mukerrer[0].toplam_tutar)}
                      {mukerrer[0].fis_no ? ` · Fiş no ${mukerrer[0].fis_no}` : ""}
                    </span>
                    {mukerrer[0].mukerrer === "kesin" ? " aynı fiş numarası ve tutarla kayıtlı." : " aynı tarih ve tutarla kayıtlı."}
                    {mukerrer.length > 1 ? ` (${mukerrer.length - 1} benzer fiş daha var.)` : ""} Fotoğrafları karşılaştırın: aynı
                    fişse kaydetmeyin, yoksa KDV&apos;si iki kez düşülür.
                  </p>
                </AlertDialog.Header>
                <AlertDialog.Body>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { etiket: "Yeni fiş", url: photoFile?.type === "application/pdf" ? null : (previewUrl ?? existingImageUrl), pdf: photoFile?.type === "application/pdf" },
                      { etiket: "Kayıtlı fiş", url: mukerrerFoto, pdf: false },
                    ].map(({ etiket, url, pdf }) => (
                      <div key={etiket} className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-muted">{etiket}</span>
                        {url ? (
                          <a href={url} target="_blank" rel="noreferrer" aria-label={`${etiket} fotoğrafını yeni sekmede aç`}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- imzalı Storage adresi / yerel önizleme */}
                            <img src={url} alt={etiket} className="h-72 w-full rounded-lg bg-default object-contain" />
                          </a>
                        ) : (
                          <div className="flex h-72 items-center justify-center rounded-lg bg-default text-sm text-muted">
                            {pdf ? "PDF belge" : "Fotoğraf yok"}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </AlertDialog.Body>
                <AlertDialog.Footer>
                  <Button slot="close" variant="tertiary" size="sm">
                    Aynı Fiş, Kaydetme
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      const id = mukerrer[0]!.id;
                      setMukerrer(null);
                      router.push(`/fisler/detay/?id=${encodeURIComponent(id)}`);
                    }}
                  >
                    Kayıtlı Fişi Aç
                  </Button>
                  <Button
                    size="sm"
                    onPress={() => {
                      const data = fromFormValues(form);
                      const benzerler = mukerrer;
                      setMukerrer(null);
                      setSubmitting(true);
                      void farkliFisYaz(data, benzerler, isaretleReceipts).then(() => save(data));
                    }}
                  >
                    Farklı Fiş, Kaydet
                  </Button>
                </AlertDialog.Footer>
              </>
            )}
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>

      <AlertDialog.Backdrop isOpen={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>Fiş silinsin mi?</AlertDialog.Heading>
              <p className="text-sm text-muted">
                Bu fiş Son Silinenler&apos;e taşınacaktır. 30 gün içinde çöp kutusundan geri alabilirsiniz.
              </p>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" size="sm" isDisabled={deleting}>Vazgeç</Button>
              <Button size="sm"
                variant="danger"
                isDisabled={deleting}
                onPress={() => {
                  void handleDelete();
                }}
              >
                {deleting ? "Siliniyor…" : "Sil"}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </div>
  );
}
