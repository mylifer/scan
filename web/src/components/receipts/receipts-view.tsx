"use client";

import { allCategories, categoryLabel } from "@shared/lib/categories";
import { FAALIYET_DISI, type FisIsareti, ISARET_ETIKETLERI, type IsaretFiltresi, isaretFiltresineUyar, isaretiVar, isaretli, KDV_DISI, KISISEL_ETIKETI, KISMEN_ETIKETI, kismenFaaliyetDisi } from "@shared/lib/fisIsareti";
import { kdvDisiToplam } from "@shared/lib/kisisel";
import { formatTL, isoToTrDate } from "@shared/lib/format";
import { periodRange, stepPeriod, switchMode, type Period } from "@shared/lib/period";
import { hataliVknler, kontrolMaddeleri, type KontrolMaddesi, mukerrerGruplari } from "@shared/lib/kontrol";
import { receiptMatcher } from "@shared/lib/search";
import { matchesSentFilter, sentDateShort, sentFilterLabel, sentMonthGroups, sentMonthLabel, type SentFilter } from "@shared/lib/sentFilter";
import { isSent, summarizeReceipts } from "@shared/lib/summary";
import { kalemNotu } from "@shared/services/supabase/kalemArama";
import type { Kategori, ReceiptRecord } from "@shared/types/receipt";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FileSpreadsheet,
  Filter,
  Flag,
  Image as ImageIcon,
  Package,
  Plus,
  Receipt,
  ReceiptText,
  Send,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Alert, AlertDialog, Button, Card, Checkbox, Chip, Dropdown, Header, Label, SearchField, type Selection, Skeleton, Table, Tabs, toast, ProgressBar, Tag, TagGroup } from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { SendDialog } from "@/components/closing/send-dialog";
import { SentDateDialog } from "@/components/closing/sent-date-dialog";
import { SorunDegilDialog } from "@/components/closing/sorun-degil-dialog";
import { KategoriMenusu } from "@/components/expenses/kategori-sec";
import { useKalemArama } from "@/hooks/use-kalem-arama";
import { deleteReceipt, isaretleReceipts, listReceipts, loadCustomCategories, markReceiptsSent, updateReceiptsCategory } from "@/lib/receipts";
import { exportExcel, exportPackage } from "@/lib/receiptExport";
import { sortRows, type SortColumn, type SortState } from "@/lib/receiptTable";
import { CategoryBadge, getCategoryVisuals } from "@/components/category-badge";
import { BackupReminder } from "@/components/settings/backup-reminder";
import { Adresli } from "@/components/layout/adresli";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
const ISARETLER: FisIsareti[] = [KDV_DISI, FAALIYET_DISI];

/** Adresten gelen süzgeçler (arama penceresi ve diğer sayfaların bağlantıları) */
export interface FisSuzgeci {
  ara?: string;
  kategori?: string;
  gonderim?: string;
}

type Loaded = { key: string; rows: ReceiptRecord[]; error?: string };

export function ReceiptsView({ suzgec = {} }: { suzgec?: FisSuzgeci }) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>({ mode: "all" });
  const [reloadTick, setReloadTick] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [categories, setCategories] = useState<readonly string[]>(() => allCategories());
  const [query, setQuery] = useState(suzgec.ara ?? "");
  const [catFilter, setCatFilter] = useState<Set<string>>(() => new Set(suzgec.kategori ? [suzgec.kategori] : []));
  const [sentFilter, setSentFilter] = useState<SentFilter>(suzgec.gonderim === "unsent" ? "unsent" : "all");
  const [gonder, setGonder] = useState(false);
  const [gunSec, setGunSec] = useState(false);
  /** "Sorun Değil" penceresinde seçilecek uyarılar */
  const [kapat, setKapat] = useState<KontrolMaddesi[] | null>(null);
  /** Fişlerin içindeki ürünlerde bulunanlar ("toner") */
  const kalemler = useKalemArama(query);
  const [isaretFiltresi, setIsaretFiltresi] = useState<IsaretFiltresi>("all");
  /** Veri kontrolü: yalnız hatalı VKN'li ya da kesin mükerrer fişleri göster */
  const [sorunFiltre, setSorunFiltre] = useState<"vkn" | "mukerrer" | null>(null);
  const [sort, setSort] = useState<SortState>({ column: "tarih", dir: "desc" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const range = useMemo(() => periodRange(period), [period]);
  const periodKey = period.mode === "all" ? "all" : `${period.mode[0]}${period.offset}`;
  const loadKey = `${periodKey}:${reloadTick}`;
  const loading = loaded?.key !== loadKey;

  useEffect(() => {
    let active = true;
    listReceipts(range ? { from: range.from, to: range.to } : undefined).then(
      (rows) => active && setLoaded({ key: loadKey, rows }),
      (e: unknown) => active && setLoaded({ key: loadKey, rows: [], error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      active = false;
    };
  }, [loadKey, range]);

  useEffect(() => {
    loadCustomCategories().then(() => setCategories(allCategories()));
  }, []);

  const rows = useMemo(() => (loading ? [] : (loaded?.rows ?? [])), [loading, loaded]);
  // Seçili dönemdeki veri sorunları: kontrol hanesi tutmayan VKN/TCKN ve aynı fişin iki kaydı (KDV'yi iki kez düşürür)
  const sorunlar = useMemo(() => {
    const gruplar = mukerrerGruplari(rows);
    return {
      vkn: new Set(hataliVknler(rows).map((r) => r.id)),
      mukerrer: new Set(gruplar.flat().map((r) => r.id)),
      grup: gruplar.length,
    };
  }, [rows]);
  // Sorunlar düzeltilince süzgeç kendiliğinden kalkar (boş tablo kalmasın)
  const aktifSorun = sorunFiltre && sorunlar[sorunFiltre].size > 0 ? sorunFiltre : null;
  const filtered = useMemo(() => {
    const match = receiptMatcher(query);
    return sortRows(
      rows.filter(
        (r) =>
          (match(r) || kalemler.has(r.id)) &&
          (catFilter.size === 0 || catFilter.has(r.kategori)) &&
          matchesSentFilter(r, sentFilter) &&
          isaretFiltresineUyar(r, isaretFiltresi) &&
          (!aktifSorun || sorunlar[aktifSorun].has(r.id)),
      ),
      sort,
    );
  }, [rows, query, kalemler, catFilter, sentFilter, isaretFiltresi, sort, aktifSorun, sorunlar]);
  // Gönderim ayları: seçili dönemdeki fişlerin gönderildiği aylar (seçili ay listede yoksa da gösterilir, kaldırılabilsin)
  const sentMonths = useMemo(() => {
    const groups = sentMonthGroups(rows);
    const isMonth = sentFilter !== "all" && sentFilter !== "unsent" && sentFilter !== "sent";
    return isMonth && !groups.some((g) => g.key === sentFilter) ? [...groups, { key: sentFilter, label: sentMonthLabel(sentFilter), count: 0 }] : groups;
  }, [rows, sentFilter]);
  const isSentMonth = sentFilter !== "all" && sentFilter !== "unsent" && sentFilter !== "sent";
  const summary = useMemo(() => summarizeReceipts(filtered), [filtered]);
  const sentCount = useMemo(() => filtered.filter(isSent).length, [filtered]);
  const pendingCount = Math.max(0, summary.fisSayisi - sentCount);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  const selectedRows = filtered.filter((r) => selected.has(r.id));

  function resetView() {
    setSelected(new Set());
    setPage(0);
  }

  function toggleSort(column: SortColumn) {
    setSort((s) => (s.column === column ? { column, dir: s.dir === "asc" ? "desc" : "asc" } : { column, dir: column === "firma_adi" || column === "kategori" ? "asc" : "desc" }));
  }

  // Başlıktaki "tümünü seç" sayfadakileri değil, filtrelenmiş TÜM fişleri seçer.
  function onTableSelection(keys: Selection) {
    setSelected(keys === "all" ? new Set(filtered.map((r) => r.id)) : new Set([...keys].map(String)));
  }

  const exportRows = selectedRows.length ? selectedRows : filtered;
  const exportLabel = range?.label ?? "Tüm zamanlar";

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const onExcel = () =>
    run("excel", async () => {
      exportExcel(exportRows, exportLabel, range?.fileTag);
      toast.success(`${exportRows.length} fiş Excel'e aktarıldı`);
    });

  const onPackage = () =>
    run("zip", async () => {
      const id = toast("Paket hazırlanıyor…", { isLoading: true, timeout: 0 });
      try {
        const res = await exportPackage(exportRows, exportLabel, range?.fileTag, (d, t) => {
          toast.update(id, `Fotoğraflar indiriliyor… ${d}/${t}`, { isLoading: true, timeout: 0 });
        });
        toast.update(id, `Paket hazır: ${res.photos} fotoğraf${res.failed ? `, ${res.failed} indirilemedi` : ""}`, {
          variant: "success",
          isLoading: false,
          timeout: 4000,
        });
      } catch (err) {
        toast.close(id);
        throw err;
      }
    });

  const onMarkSent = (sent: boolean, gun?: string) =>
    run("sent", async () => {
      const n = await markReceiptsSent(selectedRows.map((r) => r.id), sent, gun);
      toast.success(sent ? `${n} fiş gönderildi olarak işaretlendi` : `${n} fişin işareti kaldırıldı`);
      resetView();
      setReloadTick((t) => t + 1);
    });

  const onIsaret = (isaret: FisIsareti, acik: boolean) =>
    run("isaret", async () => {
      const n = await isaretleReceipts(selectedRows.map((r) => r.id), isaret, acik);
      toast.success(acik ? `${n} fiş işaretlendi: ${ISARET_ETIKETLERI[isaret]}` : `${n} fişin işareti kaldırıldı`);
      resetView();
      setReloadTick((t) => t + 1);
    });

  const onKategori = (k: Kategori) =>
    run("kategori", async () => {
      const n = await updateReceiptsCategory(selectedRows.map((r) => r.id), k);
      toast.success(`${n} fiş ${categoryLabel(k)} yapıldı`);
      resetView();
      setReloadTick((t) => t + 1);
    });

  const onDelete = () =>
    run("delete", async () => {
      let trash = 0;
      for (const r of selectedRows) if ((await deleteReceipt(r.id)) === "trash") trash++;
      toast.success(trash ? `${selectedRows.length} fiş Son Silinenler'e taşındı` : `${selectedRows.length} fiş silindi`);
      setConfirmDelete(false);
      resetView();
      setReloadTick((t) => t + 1);
    });

  return (
    <div className="flex flex-col gap-5">
      {/* Apple Native Glass Üst Başlık & Aksiyon */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Fişler</h1>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-accent/10 text-accent border border-accent/15">
              {exportLabel}
            </span>
          </div>
          <p className="text-xs text-muted mt-0.5">
            Taranan harcama ve POS fişlerinin konsolide dökümü, vergi ve muhasebe takibi
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button size="sm" variant="secondary" onPress={() => setGonder(true)}>
            <Send className="size-4" /> Muhasebeciye Gönder
          </Button>
          <Link
            href="/fisler/yeni/"
            className={buttonVariants({ size: "sm" })}
          >
            <Plus className="size-4 stroke-[2.5]" />
            <span>Yeni Fiş</span>
          </Link>
        </div>
      </div>

      {/* Apple Native Glass Metrik Kartları (Tahoe Glass) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Kart 1: Toplam Harcama */}
        <Card className="relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <div className="size-9 rounded-2xl bg-gradient-to-tr from-blue-600 to-sky-400 text-white flex items-center justify-center shadow-sm shadow-sky-500/25">
              <CreditCard className="size-4.5 stroke-[2]" />
            </div>
            <Chip size="sm" variant="soft" color="accent" className="tabular-nums">
              {summary.fisSayisi} Fiş
            </Chip>
          </div>
          <div className="text-xs font-medium text-muted">Fiş Toplamı</div>
          <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums mt-0.5">
            {loading ? <Skeleton className="h-7 w-28 my-0.5" /> : `${formatTL(summary.toplamGider)}`}
          </div>
          <div className="text-[11px] text-muted mt-1 flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-sky-500"></span>
            <Link href="/giderler/" className="underline underline-offset-2">e-Faturalar dahil giderler</Link>
          </div>
        </Card>

        {/* Kart 2: İndirilebilir KDV */}
        <Card className="relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <div className="size-9 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white flex items-center justify-center shadow-sm shadow-emerald-500/25">
              <ReceiptText className="size-4.5 stroke-[2]" />
            </div>
            <Chip size="sm" variant="soft" color="success">
              Fişlerden
            </Chip>
          </div>
          <div className="text-xs font-medium text-muted">Fişlerdeki KDV</div>
          <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            {loading ? <Skeleton className="h-7 w-28 my-0.5" /> : `${formatTL(summary.toplamKdv - kdvDisiToplam(filtered))}`}
          </div>
          <div className="text-[11px] text-muted mt-1 tabular-nums truncate">
            %1: {formatTL(summary.kdv1)} · %10: {formatTL(summary.kdv10)} · %20: {formatTL(summary.kdv20)}
          </div>
        </Card>

        {/* Kart 3: Muhasebeye Teslim Oranı */}
        <Card className="relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <div className="size-9 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white flex items-center justify-center shadow-sm shadow-indigo-500/25">
              <CheckCircle2 className="size-4.5 stroke-[2]" />
            </div>
            <Chip size="sm" variant="soft" color="accent" className="tabular-nums">
              %{summary.fisSayisi > 0 ? Math.round((sentCount / summary.fisSayisi) * 100) : 0} Oran
            </Chip>
          </div>
          <div className="text-xs font-medium text-muted">Muhasebeye Teslim Edilen</div>
          <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums mt-0.5">
            {loading ? <Skeleton className="h-7 w-24 my-0.5" /> : `${sentCount} / ${summary.fisSayisi}`}
          </div>
          <ProgressBar
            aria-label="Muhasebeye teslim oranı"
            size="sm"
            className="mt-2"
            value={summary.fisSayisi > 0 ? (sentCount / summary.fisSayisi) * 100 : 0}
          >
            <ProgressBar.Track>
              <ProgressBar.Fill />
            </ProgressBar.Track>
          </ProgressBar>
        </Card>

        {/* Kart 4: İşlem Bekleyen Fişler */}
        <Card className="relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <div className="size-9 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-400 text-white flex items-center justify-center shadow-sm shadow-amber-500/25">
              <Clock className="size-4.5 stroke-[2]" />
            </div>
            {pendingCount > 0 ? (
              <Chip size="sm" variant="soft" color="warning">
                İşlem Bekliyor
              </Chip>
            ) : (
              <Chip size="sm" variant="soft" color="success">
                Eksik Yok
              </Chip>
            )}
          </div>
          <div className="text-xs font-medium text-muted">Teslim Bekleyen Fişler</div>
          <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums mt-0.5">
            {loading ? <Skeleton className="h-7 w-20 my-0.5" /> : `${pendingCount} Fiş`}
          </div>
          <div className="text-[11px] text-muted mt-1">
            {pendingCount > 0 ? "Gönderilince önceki ayın KDV'sinden düşer" : "Tüm fişler muhasebeleştirildi"}
          </div>
        </Card>
      </div>

      {/* Apple Spotlight Arama, Segmented Switch & Filtre Araç Çubuğu */}
      <Card className="flex flex-row flex-wrap items-center gap-2.5">
        {/* Spotlight Tarzı Arama Alanı */}
        <SearchField
          variant="secondary"
          aria-label="Fişlerde ara"
          className="flex-1 min-w-[220px] max-w-sm"
          value={query}
          onChange={(v) => {
              setQuery(v);
              resetView();
            }}
        >
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Firma, ürün, not, etiket, tutar ara…" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>

        {/* Dönem seçici (HeroUI Tabs) */}
        <Tabs className="w-fit shrink-0"
          selectedKey={period.mode}
          onSelectionChange={(key) => {
            setPeriod((p) => switchMode(p, key as Period["mode"]));
            resetView();
          }}
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Dönem">
                <Tabs.Tab id="all" className="whitespace-nowrap">
                  Tüm Zamanlar
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="month" className="whitespace-nowrap">
                  Aylık
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="year" className="whitespace-nowrap">
                  Yıllık
                  <Tabs.Indicator />
                </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>

        {/* İleri/Geri Butonları (Aylık/Yıllık seçildiğinde belirir) */}
        {period.mode !== "all" && (
          <div className="flex items-center gap-1 rounded-xl border border-border/70 bg-background/80 px-1.5 h-8 shadow-xs">
            <Button
              type="button"
              variant="ghost"
              size="sm" isIconOnly
             
              onPress={() => {
                setPeriod((p) => stepPeriod(p, -1));
                resetView();
              }}
              aria-label={period.mode === "month" ? "Önceki ay" : "Önceki yıl"}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="min-w-24 text-center text-xs font-semibold capitalize px-1">
              {range?.label}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm" isIconOnly
             
              isDisabled={period.offset >= 0}
              onPress={() => {
                setPeriod((p) => stepPeriod(p, 1));
                resetView();
              }}
              aria-label={period.mode === "month" ? "Sonraki ay" : "Sonraki yıl"}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        )}

        {/* Kategori Filtresi */}
        <Dropdown>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "gap-1.5",
              )}
            >
              <Filter className="size-3.5" /> Kategori
              {catFilter.size > 0 && (
                <Chip size="sm" variant="secondary" className="tabular-nums">
                  {catFilter.size}
                </Chip>
              )}
            </Button>
          <Dropdown.Popover placement="bottom start" className="max-h-80 w-60 overflow-y-auto">
            <Dropdown.Menu
              aria-label="Kategoriye göre filtrele"
              onAction={(key) => {
                if (key === "__temizle") {
                  setCatFilter(new Set());
                  resetView();
                }
              }}
            >
              <Dropdown.Section
                selectionMode="multiple"
                selectedKeys={catFilter}
                onSelectionChange={(keys) => {
                  setCatFilter(keys === "all" ? new Set(categories) : new Set([...keys].map(String)));
                  resetView();
                }}
              >
                <Header className="text-xs font-semibold">Kategoriye Göre Filtrele</Header>
                {categories.map((k) => {
                  const v = getCategoryVisuals(k);
                  return (
                    <Dropdown.Item key={k} id={k} textValue={categoryLabel(k)}>
                      <span className={cn("size-2 rounded-full shrink-0", v.dotColor)} />
                      <span className="text-[10px] font-bold text-muted w-4">{v.initial}</span>
                      <Label className="text-xs">{categoryLabel(k)}</Label>
                      <Dropdown.ItemIndicator className="ms-auto" />
                    </Dropdown.Item>
                  );
                })}
              </Dropdown.Section>
              {catFilter.size > 0 ? (
                <Dropdown.Section>
                  <Dropdown.Item id="__temizle" textValue="Filtreyi temizle" variant="danger">
                    <X className="size-3.5" />
                    <Label className="text-xs">Filtreyi temizle</Label>
                  </Dropdown.Item>
                </Dropdown.Section>
              ) : null}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>

        {/* Muhasebe gönderim filtresi: bekleyenler, gönderilenler ya da gönderim ayı */}
        <Dropdown>
          <Button variant="outline" size="sm" className="gap-1.5">
            <Send className="size-3.5" /> {sentFilter === "all" ? "Gönderim" : sentFilterLabel(sentFilter)}
          </Button>
          <Dropdown.Popover placement="bottom start" className="max-h-96 w-64 overflow-y-auto">
            <Dropdown.Menu aria-label="Muhasebe gönderimine göre filtrele">
              <Dropdown.Section
                selectionMode="single"
                selectedKeys={isSentMonth ? [] : [sentFilter]}
                onSelectionChange={(keys) => {
                  const k = keys === "all" ? "all" : ([...keys][0] as SentFilter | undefined);
                  setSentFilter(k ?? "all");
                  resetView();
                }}
              >
                <Header className="text-xs font-semibold">Muhasebe Durumu</Header>
                <Dropdown.Item id="all" textValue="Tümü">
                  <Label className="text-xs">Tümü</Label>
                  <Dropdown.ItemIndicator className="ms-auto" />
                </Dropdown.Item>
                <Dropdown.Item id="unsent" textValue="Bekleyenler">
                  <Label className="text-xs">Bekleyenler</Label>
                  <Dropdown.ItemIndicator className="ms-auto" />
                </Dropdown.Item>
                <Dropdown.Item id="sent" textValue="Gönderilenler">
                  <Label className="text-xs">Tüm gönderilenler</Label>
                  <Dropdown.ItemIndicator className="ms-auto" />
                </Dropdown.Item>
              </Dropdown.Section>
              {sentMonths.length ? (
                <Dropdown.Section
                  selectionMode="single"
                  selectedKeys={isSentMonth ? [sentFilter] : []}
                  onSelectionChange={(keys) => {
                    const k = keys === "all" ? undefined : ([...keys][0] as SentFilter | undefined);
                    setSentFilter(k ?? "all");
                    resetView();
                  }}
                >
                  <Header className="text-xs font-semibold">Gönderim Ayı</Header>
                  {sentMonths.map((g) => (
                    <Dropdown.Item key={g.key} id={g.key} textValue={`${g.label} gönderilenler`}>
                      <Label className="text-xs">{g.label}</Label>
                      <span className="text-[11px] text-muted tabular-nums">{g.count}</span>
                      <Dropdown.ItemIndicator className="ms-auto" />
                    </Dropdown.Item>
                  ))}
                </Dropdown.Section>
              ) : null}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>

        {/* Fiş işareti filtresi: faaliyet dışı ya da KDV'ye dahil değil */}
        <Dropdown>
          <Button variant="outline" size="sm" className="gap-1.5">
            <Flag className="size-3.5" /> {isaretFiltresi === "all" ? "İşaret" : ISARET_ETIKETLERI[isaretFiltresi]}
          </Button>
          <Dropdown.Popover placement="bottom start" className="w-64">
            <Dropdown.Menu
              aria-label="Fiş işaretine göre filtrele"
              selectionMode="single"
              selectedKeys={[isaretFiltresi]}
              onSelectionChange={(keys) => {
                setIsaretFiltresi(keys === "all" ? "all" : (([...keys][0] as IsaretFiltresi | undefined) ?? "all"));
                resetView();
              }}
            >
              <Dropdown.Item id="all" textValue="Tümü">
                <Label className="text-xs">Tümü</Label>
                <Dropdown.ItemIndicator className="ms-auto" />
              </Dropdown.Item>
              {ISARETLER.map((i) => (
                <Dropdown.Item key={i} id={i} textValue={ISARET_ETIKETLERI[i]}>
                  <Label className="text-xs">{ISARET_ETIKETLERI[i]}</Label>
                  <span className="text-[11px] text-muted tabular-nums">{rows.filter((r) => isaretiVar(r, i)).length}</span>
                  <Dropdown.ItemIndicator className="ms-auto" />
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>

        {/* Dışa Aktarım Düğmeleri */}
        <div className="ml-auto flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onPress={onExcel}
            isDisabled={!exportRows.length || !!busy}
            className="gap-1.5"
          >
            <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onPress={onPackage}
            isDisabled={!exportRows.length || !!busy}
            className="gap-1.5"
          >
            <Package className="size-3.5 text-sky-600 dark:text-sky-400" /> Paket (ZIP)
          </Button>
        </div>
      </Card>

      <BackupReminder />

      {/* Veri kontrolü: hatalı VKN ve kesin mükerrer fişler */}
      {!loading && (sorunlar.vkn.size > 0 || sorunlar.mukerrer.size > 0) && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Kontrol edilmesi gereken fişler</Alert.Title>
            <Alert.Description>
              {sorunlar.mukerrer.size > 0 &&
                `${sorunlar.grup} grup fiş aynı tarih, fiş no ve tutarla kayıtlı. Fotoğraflarını karşılaştırın: aynı fişse fazladan kaydı silin, yoksa KDV'si iki kez düşülür. `}
              {sorunlar.vkn.size > 0 &&
                `${sorunlar.vkn.size} fişte VKN/TCKN geçerli değil; fişle karşılaştırıp düzeltin ya da fişte okunmuyorsa boş bırakın.`}
            </Alert.Description>
            <div className="mt-2 flex flex-wrap gap-2">
              {sorunlar.mukerrer.size > 0 && (
                <Button
                  size="sm"
                  variant={aktifSorun === "mukerrer" ? "primary" : "secondary"}
                  onPress={() => {
                    setSorunFiltre((f) => (f === "mukerrer" ? null : "mukerrer"));
                    resetView();
                  }}
                >
                  Mükerrerler ({sorunlar.mukerrer.size} kayıt)
                </Button>
              )}
              {sorunlar.vkn.size > 0 && (
                <Button
                  size="sm"
                  variant={aktifSorun === "vkn" ? "primary" : "secondary"}
                  onPress={() => {
                    setSorunFiltre((f) => (f === "vkn" ? null : "vkn"));
                    resetView();
                  }}
                >
                  Hatalı VKN ({sorunlar.vkn.size})
                </Button>
              )}
              <Button size="sm" variant="secondary" onPress={() => setKapat(kontrolMaddeleri(rows).filter((m) => !aktifSorun || m.tur === aktifSorun))}>
                Sorun Değil
              </Button>
              {aktifSorun && (
                <Button
                  size="sm"
                  variant="ghost"
                  onPress={() => {
                    setSorunFiltre(null);
                    resetView();
                  }}
                >
                  Tüm Fişleri Göster
                </Button>
              )}
            </div>
          </Alert.Content>
        </Alert>
      )}

      {!loading && kalemNotu(kalemler, filtered) ? <p className="text-sm text-muted">{kalemNotu(kalemler, filtered)}</p> : null}

      {/* Aktif kategori filtreleri (HeroUI TagGroup, X ile kaldırılır) */}
      {catFilter.size > 0 && (
        <Card className="flex flex-row flex-wrap items-center gap-2">
          <TagGroup
            aria-label="Filtrelenen kategoriler"
            onRemove={(keys) => {
              setCatFilter((s) => new Set([...s].filter((k) => !keys.has(k))));
              resetView();
            }}
          >
            <Label>Filtrelenen Kategoriler</Label>
            <TagGroup.List>
              {Array.from(catFilter).map((k) => (
                <Tag key={k} id={k} textValue={categoryLabel(k)}>
                  <span className={cn("size-2 rounded-full shrink-0", getCategoryVisuals(k).dotColor)} />
                  {categoryLabel(k)}
                </Tag>
              ))}
            </TagGroup.List>
          </TagGroup>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onPress={() => {
              setCatFilter(new Set());
              resetView();
            }}
            className="ml-auto"
          >
            Tümünü Kaldır
          </Button>
        </Card>
      )}

      {/* Çoklu Seçim Eylem Şeridi */}
      {selectedRows.length > 0 && (
        <Card className="flex flex-row flex-wrap items-center gap-2 text-sm animate-in fade-in-50">
          <span className="font-semibold text-foreground">{selectedRows.length} fiş seçildi</span>
          <span className="text-muted tabular-nums">· {formatTL(summarizeReceipts(selectedRows).toplamGider)}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {/* Telefonla aynı dört işlem: Kategori, İşaretle, Gönderildi, Sil */}
            <KategoriMenusu etiket="Seçili fişlerin kategorisi" onSec={(k) => void onKategori(k)}>
              <Button size="sm" variant="outline" className="gap-1.5" isDisabled={!!busy}>
                <Tags className="size-3.5" /> Kategori
              </Button>
            </KategoriMenusu>
            <Dropdown>
              <Button size="sm" variant="outline" className="gap-1.5" isDisabled={!!busy}>
                <Flag className="size-3.5" /> İşaretle
              </Button>
              <Dropdown.Popover placement="bottom end" className="w-72">
                <Dropdown.Menu
                  aria-label="Seçili fişlere işaret koy"
                  onAction={(key) => {
                    const [islem, isaret] = String(key).split("|");
                    void onIsaret(isaret as FisIsareti, islem === "koy");
                  }}
                >
                  {ISARETLER.flatMap((i) => {
                    const adet = selectedRows.filter((r) => isaretiVar(r, i)).length;
                    const eksik = selectedRows.some((r) => !isaretli(r, i));
                    return [
                      ...(eksik
                        ? [
                            <Dropdown.Item key={`koy|${i}`} id={`koy|${i}`} textValue={ISARET_ETIKETLERI[i]}>
                              <Label className="text-xs">{ISARET_ETIKETLERI[i]}</Label>
                              <span className="ms-auto text-[11px] text-muted">{i === KDV_DISI ? "KDV hesabından çıkar" : "yalnızca hatırlatma"}</span>
                            </Dropdown.Item>,
                          ]
                        : []),
                      ...(adet
                        ? [
                            <Dropdown.Item key={`kaldir|${i}`} id={`kaldir|${i}`} textValue={`${ISARET_ETIKETLERI[i]} işaretini kaldır`}>
                              <Label className="text-xs">{`"${ISARET_ETIKETLERI[i]}" işaretini kaldır`}</Label>
                            </Dropdown.Item>,
                          ]
                        : []),
                    ];
                  })}
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
            <Dropdown>
              <Button size="sm" variant="outline" className="gap-1.5" isDisabled={!!busy}>
                <Send className="size-3.5" /> Gönderildi
              </Button>
              <Dropdown.Popover placement="bottom end" className="w-72">
                <Dropdown.Menu aria-label="Muhasebe gönderimi" onAction={(k) => (k === "gun" ? setGunSec(true) : void onMarkSent(k === "koy"))}>
                  <Dropdown.Item id="koy" textValue="Muhasebeciye bugün gönderildi">
                    <Label className="text-xs">Muhasebeciye bugün gönderildi</Label>
                  </Dropdown.Item>
                  <Dropdown.Item id="gun" textValue="Gönderim gününü seç">
                    <Label className="text-xs">Gönderim gününü seç…</Label>
                  </Dropdown.Item>
                  <Dropdown.Item id="kaldir" textValue="Gönderildi işaretini kaldır">
                    <Label className="text-xs">Gönderildi işaretini kaldır</Label>
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
            <Button size="sm" variant="danger-soft" className="gap-1.5" onPress={() => setConfirmDelete(true)} isDisabled={!!busy}>
              <Trash2 className="size-3.5" /> Sil
            </Button>
            <Button size="sm" variant="ghost" onPress={() => setSelected(new Set())}>
              Seçimi temizle
            </Button>
          </div>
        </Card>
      )}

      {/* Apple Glass Fiş Tablosu */}
      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label="Fişler" className="min-w-[700px]"
            selectionMode="multiple"
              selectedKeys={selected}
              onSelectionChange={onTableSelection}
              disabledKeys={loading ? Array.from({ length: 6 }, (_, i) => `iskelet-${i}`) : ["bos"]}
              sortDescriptor={{ column: sort.column, direction: sort.dir === "asc" ? "ascending" : "descending" }}
            onSortChange={(d) => toggleSort(d.column as SortColumn)}
          >
            <Table.Header>
              <Table.Column className="w-10">
                <Checkbox
                  slot="selection"
                  aria-label="Tümünü seç"
                  variant="secondary"
                >
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                  </Checkbox.Content>
                </Checkbox>
              </Table.Column>
              <SortHead label="Tarih" column="tarih" />
              <SortHead label="Firma & Fiş No" column="firma_adi" isRowHeader />
              <SortHead label="Kategori" column="kategori" />
              <SortHead label="KDV Tutarı" column="toplam_kdv" align="right" />
              <SortHead label="Toplam Tutar" column="toplam_tutar" align="right" />
              <SortHead label="Durum" column="gonderim" align="right" className="w-32" />
            </Table.Header>
            <Table.Body>
              {loading &&
                Array.from({ length: 6 }, (_, i) => (
                  <Table.Row key={i} id={`iskelet-${i}`}>
                    <Table.Cell colSpan={7}>
                      <Skeleton className="h-6 w-full rounded-xl" />
                    </Table.Cell>
                  </Table.Row>
                ))}

              {!loading &&
                visible.map((r) => {
                  const href = `/fisler/detay/?id=${encodeURIComponent(r.id)}`;
                  const catVisual = getCategoryVisuals(r.kategori);
                  const isDelivered = isSent(r);

                  return (
                    <Table.Row
                      key={r.id}
                      id={r.id}
                      onAction={() => router.push(href)}
                    >
                      <Table.Cell>
                        <Checkbox
                          slot="selection"
                          aria-label={`${r.firma_adi} seç`}
                          variant="secondary"
                        >
                          <Checkbox.Content>
                            <Checkbox.Control>
                              <Checkbox.Indicator />
                            </Checkbox.Control>
                          </Checkbox.Content>
                        </Checkbox>
                      </Table.Cell>

                      {/* Tarih */}
                      <Table.Cell className="tabular-nums text-xs text-muted whitespace-nowrap">
                        {isoToTrDate(r.tarih)}
                      </Table.Cell>

                      {/* Firma, Squircle Monogram & Fiş No */}
                      <Table.Cell className="max-w-72">
                        <Link
                          href={href}
                          className="flex items-center gap-2.5 truncate font-medium group-hover:text-accent transition-colors"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div
                            className={cn(
                              "size-8 rounded-xl flex items-center justify-center text-xs font-bold shadow-xs shrink-0 select-none",
                              catVisual.squircle,
                            )}
                          >
                            <span>
                              {r.firma_adi ? r.firma_adi.slice(0, 2).toLocaleUpperCase("tr-TR") : catVisual.initial}
                            </span>
                          </div>
                          <div className="truncate">
                            <div className="truncate font-semibold text-foreground text-xs md:text-sm">
                              {r.firma_adi || "İsimsiz Firma"}
                            </div>
                            {r.fis_no && (
                              <div className="text-[11px] text-muted tabular-nums">Fiş: #{r.fis_no}</div>
                            )}
                          </div>
                          {r.image_path && (
                            <ImageIcon className="size-3.5 shrink-0 text-muted/70" aria-label="Fotoğraflı" />
                          )}
                        </Link>
                      </Table.Cell>

                      {/* Kategori Minimalist Monogram & Status Dot Rozeti (Option 02) */}
                      <Table.Cell>
                        <div className="flex flex-wrap items-center gap-1">
                          <CategoryBadge category={r.kategori} />
                          {r.toplam_tutar < 0 ? (
                            <Chip size="sm" variant="secondary" className="whitespace-nowrap">İade</Chip>
                          ) : null}
                          {r.kisisel ? (
                            <Chip size="sm" variant="secondary" className="whitespace-nowrap">{KISISEL_ETIKETI}</Chip>
                          ) : null}
                          {ISARETLER.filter((i) => isaretli(r, i)).map((i) => (
                            <Chip key={i} size="sm" variant="soft" color={i === KDV_DISI ? "danger" : "warning"} className="whitespace-nowrap">
                              {ISARET_ETIKETLERI[i]}
                            </Chip>
                          ))}
                          {kismenFaaliyetDisi(r) ? (
                            <Chip size="sm" variant="soft" color="warning" className="whitespace-nowrap">{KISMEN_ETIKETI}</Chip>
                          ) : null}
                        </div>
                      </Table.Cell>

                      {/* KDV Tutarı */}
                      <Table.Cell className="text-right text-xs text-muted tabular-nums">
                        {formatTL(r.toplam_kdv)}
                      </Table.Cell>

                      {/* Toplam Tutar */}
                      <Table.Cell className="text-right text-sm font-bold tabular-nums text-foreground">
                        {formatTL(r.toplam_tutar)}
                      </Table.Cell>

                      {/* Muhasebe Durumu */}
                      <Table.Cell className="text-right">
                        {isDelivered ? (
                          <div className="flex flex-col items-end gap-0.5">
                            <Chip size="sm" variant="soft" color="success">
                              <Check className="size-3 stroke-[2.5]" /> Gönderildi
                            </Chip>
                            <span className="text-[11px] text-muted tabular-nums whitespace-nowrap">{sentDateShort(r.muhasebe_gonderildi_at!)}</span>
                          </div>
                        ) : (
                          <Chip size="sm" variant="soft" color="warning">
                            <span className="size-1.5 rounded-full bg-amber-500"></span> Bekliyor
                          </Chip>
                        )}
                      </Table.Cell>
                    </Table.Row>
                  );
                })}

              {/* Apple-style Boş Durum (Empty State) */}
              {!loading && !filtered.length && (
                <Table.Row id="bos">
                  <Table.Cell colSpan={7} className="text-center">
                    <div className="max-w-md mx-auto space-y-3.5">
                      <div className="size-14 rounded-3xl bg-gradient-to-tr from-sky-500/20 to-blue-500/20 text-sky-500 flex items-center justify-center mx-auto border border-sky-500/20 shadow-xs">
                        <Receipt className="size-7 stroke-[1.75]" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-base font-semibold text-foreground">
                          {loaded?.error
                            ? "Fişler Yüklenemedi"
                            : rows.length
                              ? "Aramanıza Uygun Fiş Bulunamadı"
                              : "Bu Dönemde Henüz Fiş Yok"}
                        </h4>
                        <p className="text-xs text-muted leading-relaxed">
                          {loaded?.error
                            ? loaded.error
                            : rows.length
                              ? "Farklı bir arama terimi, kategori ya da gönderim filtresi deneyebilirsiniz."
                              : "Seçili dönemde kayıtlı bir harcama veya POS fişi bulunmuyor. Yeni bir fiş ekleyerek başlayabilirsiniz."}
                        </p>
                      </div>
                      {!rows.length && !loaded?.error && (
                        <div className="pt-1">
                          <Link
                            href="/fisler/yeni/"
                            className={buttonVariants({ size: "sm" })}
                          >
                            <Plus className="size-3.5" /> Yeni Fiş Tara
                          </Link>
                        </div>
                      )}
                    </div>
                  </Table.Cell>
                </Table.Row>
              )}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>

      {/* Sayfalama Kontrolleri */}
      {!loading && filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-end gap-2 text-xs text-muted tabular-nums">
          <span>
            {currentPage * PAGE_SIZE + 1}–{Math.min(filtered.length, (currentPage + 1) * PAGE_SIZE)} / {filtered.length}
          </span>
          <Button
            variant="outline"
            size="sm" isIconOnly
            aria-label="Önceki sayfa"
            isDisabled={currentPage === 0}
            onPress={() => setPage(currentPage - 1)}
            className="size-7"
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm" isIconOnly
            aria-label="Sonraki sayfa"
            isDisabled={currentPage >= pageCount - 1}
            onPress={() => setPage(currentPage + 1)}
            className="size-7"
          >
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      )}

      {gunSec ? (
        <SentDateDialog
          fisler={selectedRows}
          onClose={() => setGunSec(false)}
          onSelect={(at) => {
            setGunSec(false);
            void onMarkSent(true, at);
          }}
        />
      ) : null}
      {kapat ? <SorunDegilDialog maddeler={kapat} onClose={() => setKapat(null)} onDone={() => setReloadTick((t) => t + 1)} /> : null}
      {gonder ? <SendDialog onClose={() => setGonder(false)} onSent={() => setReloadTick((t) => t + 1)} /> : null}

      {/* Silme Onay Modalı */}
      <AlertDialog.Backdrop isOpen={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>{selectedRows.length} fiş silinsin mi?</AlertDialog.Heading>
              <p className="text-sm text-muted">
                Fişler Son Silinenler&apos;e taşınır ve 30 gün içinde geri alınabilir.
              </p>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" size="sm" isDisabled={busy === "delete"}>
                Vazgeç
              </Button>
              <Button size="sm"
                variant="danger"
                isDisabled={busy === "delete"}
                onPress={() => {
                  void onDelete();
                }}
              >
                {busy === "delete" ? "Siliniyor…" : "Sil"}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </div>
  );
}

function SortHead({
  label,
  column,
  align,
  isRowHeader,
  className,
}: {
  label: string;
  column: SortColumn;
  align?: "right";
  isRowHeader?: boolean;
  className?: string;
}) {
  return (
    <Table.Column
      id={column}
      allowsSorting
      isRowHeader={isRowHeader}
      className={cn(align === "right" && "text-right", className)}
    >
      {({ sortDirection }) => (
        <Table.SortableColumnHeader
          sortDirection={sortDirection}
          className={cn("text-xs font-semibold", align === "right" && "justify-end")}
        >
          {label}
        </Table.SortableColumnHeader>
      )}
    </Table.Column>
  );
}

export function ReceiptsPage() {
  return <Adresli>{(p) => <ReceiptsView suzgec={{ ara: p("ara"), kategori: p("kategori"), gonderim: p("gonderim") }} />}</Adresli>;
}
