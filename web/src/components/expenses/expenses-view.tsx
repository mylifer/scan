"use client";

import { Alert, Button, Chip, ProgressBar, SearchField, Skeleton, Table, Tabs, toast } from "@heroui/react";
import { allCategories, categoryLabel } from "@shared/lib/categories";
import { formatTL, isoToTrDate, round2 } from "@shared/lib/format";
import { type Gider, giderKategorileri, giderNotu, saticiAnahtari } from "@shared/lib/giderler";
import { donemOku, type Period, periodRange, stepPeriod, switchMode } from "@shared/lib/period";
import { receiptMatcher } from "@shared/lib/search";
import type { Kategori } from "@shared/types/receipt";
import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CategoryBadge } from "@/components/category-badge";
import { FaturaDetayDialog } from "@/components/efatura/fatura-detay-dialog";
import { DonemSecici, TutarKarti } from "@/components/layout/donem-secici";
import { Adresli } from "@/components/layout/adresli";
import { PageHeader } from "@/components/layout/page-header";
import { useGiderler } from "@/hooks/use-giderler";
import type { EFatura } from "@/lib/efatura";
import { loadCustomCategories } from "@/lib/receipts";
import { KategoriMenusu } from "./kategori-sec";

const SAYFA = 50;

/** Ortak giderler: fişler ve gelen e-Faturalar tek listede; aynı alışveriş bir kez sayılır */
export function ExpensesView({ donem, kategori: ilkKategori }: { donem?: string; kategori?: string }) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>(() => {
    const p = donemOku(donem);
    return p && p.mode !== "all" ? p : { mode: "month", offset: 0 };
  });
  const range = periodRange(period)!;
  const { liste, hata, eksik, yukleniyor, kategoriler } = useGiderler(range);
  const [kategori, setKategori] = useState<Kategori | null>((ilkKategori as Kategori | undefined) ?? null);
  const [arama, setArama] = useState("");
  const [gorunen, setGorunen] = useState(SAYFA);
  const [fatura, setFatura] = useState<EFatura | null>(null);
  const [, setKategoriTuru] = useState<readonly string[]>([]);
  useEffect(() => {
    void loadCustomCategories().then(() => setKategoriTuru(allCategories()));
  }, []);

  const dagilim = useMemo(() => giderKategorileri(liste?.giderler ?? []), [liste]);
  const gosterilen = useMemo(() => {
    const uyar = receiptMatcher(arama);
    return (liste?.giderler ?? []).filter(
      (g) =>
        (!kategori || g.kategori === kategori) &&
        uyar(g.fis ?? { firma_adi: g.firma, toplam_tutar: g.tutar, vkn: g.vkn, fis_no: g.fatura?.belgeNo ?? null, notlar: null, etiketler: [] }),
    );
  }, [liste, kategori, arama]);
  const toplam = round2(gosterilen.reduce((t, g) => t + g.tutar, 0));
  const not = liste ? giderNotu(liste, eksik) : null;

  function donemSec(p: Period) {
    setPeriod(p);
    setGorunen(SAYFA);
  }

  async function kategoriYaz(g: Gider, k: Kategori) {
    try {
      await kategoriler.kaydet(saticiAnahtari(g.fatura!), k);
      toast.success(`${g.firma} e-Faturaları: ${categoryLabel(k)}`);
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : "Kategori kaydedilemedi.");
    }
  }

  const ac = (g: Gider) => (g.kaynak === "fis" ? router.push(`/fisler/detay/?id=${encodeURIComponent(g.id)}`) : setFatura(g.fatura ?? null));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader title="Giderler" description="Fişler ve gelen e-Faturalar birlikte. Hem fişi hem e-Faturası olan alışveriş bir kez sayılır." />
        <div className="flex flex-wrap items-center gap-3">
          <Tabs selectedKey={period.mode} onSelectionChange={(k) => donemSec(switchMode(period, k as Period["mode"]))}>
            <Tabs.ListContainer>
              <Tabs.List aria-label="Dönem">
                <Tabs.Tab id="month">
                  Aylık
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="year">
                  Yıllık
                  <Tabs.Indicator />
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
          </Tabs>
          <DonemSecici
            baslik={range.label}
            birim={period.mode === "year" ? "yıl" : "ay"}
            geri={() => donemSec(stepPeriod(period, -1))}
            ileri={period.mode !== "all" && period.offset < 0 ? () => donemSec(stepPeriod(period, 1)) : undefined}
          />
        </div>
      </div>

      {hata ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Giderler alınamadı</Alert.Title>
            <Alert.Description>{hata}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {yukleniyor || not ? (
        <Alert status={eksik ? "warning" : "default"}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{[yukleniyor ? "e-Faturalar yükleniyor; toplam değişebilir." : "", not ?? ""].filter(Boolean).join(" ")}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <TutarKarti baslik="Toplam Gider" tutar={liste ? formatTL(liste.toplam) : <Skeleton className="h-8 w-32" />} />
        <TutarKarti baslik="Giderlerdeki KDV" tutar={liste ? formatTL(liste.kdv) : <Skeleton className="h-8 w-32" />} />
        <TutarKarti baslik="Belgeler" tutar={liste ? `${liste.fisAdet} fiş + ${liste.faturaAdet} e-Fatura` : <Skeleton className="h-8 w-32" />} />
      </div>

      {dagilim.length ? (
        <Table>
          <Table.ScrollContainer>
            <Table.Content aria-label="Kategorilere göre giderler" className="min-w-[480px]" onRowAction={(k) => setKategori((s) => (s === k ? null : (String(k) as Kategori)))}>
              <Table.Header>
                <Table.Column isRowHeader>Kategori</Table.Column>
                <Table.Column className="text-right">Adet</Table.Column>
                <Table.Column className="text-right">Toplam</Table.Column>
                <Table.Column className="w-48">Pay</Table.Column>
              </Table.Header>
              <Table.Body>
                {dagilim.map((d) => {
                  const pay = liste && liste.toplam > 0 ? Math.max(0, (d.toplam / liste.toplam) * 100) : 0;
                  return (
                    <Table.Row key={d.kategori} id={d.kategori}>
                      <Table.Cell>
                        <CategoryBadge category={d.kategori} />
                      </Table.Cell>
                      <Table.Cell className="text-right tabular-nums">{d.adet}</Table.Cell>
                      <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(d.toplam)}</Table.Cell>
                      <Table.Cell>
                        <ProgressBar aria-label={`${categoryLabel(d.kategori)} payı`} size="sm" value={pay} valueLabel={`%${Math.round(pay)}`}>
                          <ProgressBar.Output />
                          <ProgressBar.Track>
                            <ProgressBar.Fill />
                          </ProgressBar.Track>
                        </ProgressBar>
                      </Table.Cell>
                    </Table.Row>
                  );
                })}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <SearchField aria-label="Giderlerde ara" className="w-full max-w-sm" value={arama} onChange={setArama}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Firma, tutar ya da belge no ara…" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        {kategori ? (
          <Button size="sm" variant="tertiary" onPress={() => setKategori(null)}>
            {categoryLabel(kategori)} süzgecini kaldır
          </Button>
        ) : null}
        <span className="ms-auto text-sm text-muted tabular-nums">
          {gosterilen.length} gider · {formatTL(toplam)}
        </span>
      </div>

      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label="Giderler" className="min-w-[680px]" onRowAction={(k) => ac(gosterilen.find((g) => g.id === k)!)}>
            <Table.Header>
              <Table.Column>Tarih</Table.Column>
              <Table.Column isRowHeader>Firma</Table.Column>
              <Table.Column>Belge</Table.Column>
              <Table.Column>Kategori</Table.Column>
              <Table.Column className="text-right">KDV</Table.Column>
              <Table.Column className="text-right">Tutar</Table.Column>
            </Table.Header>
            <Table.Body renderEmptyState={() => <p className="p-6 text-center text-sm text-muted">{!liste || yukleniyor ? "Yükleniyor…" : "Gider yok."}</p>}>
              {gosterilen.slice(0, gorunen).map((g) => (
                <Table.Row key={g.id} id={g.id}>
                  <Table.Cell className="whitespace-nowrap tabular-nums">{isoToTrDate(g.tarih)}</Table.Cell>
                  <Table.Cell className="max-w-72 truncate font-medium">{g.firma}</Table.Cell>
                  <Table.Cell>
                    <Chip size="sm" variant="secondary" className="whitespace-nowrap">
                      {g.kaynak === "efatura" ? "e-Fatura" : g.fatura ? "Fiş ve e-Fatura" : "Fiş"}
                    </Chip>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1">
                      <CategoryBadge category={g.kategori} />
                      {g.kaynak === "efatura" && kategoriler.secilen ? (
                        <KategoriMenusu etiket={`${g.firma} faturalarının kategorisi`} onSec={(k) => void kategoriYaz(g, k)}>
                          <Button size="sm" variant="ghost" isIconOnly aria-label={`${g.firma} kategorisini değiştir`}>
                            <Pencil className="size-3.5" />
                          </Button>
                        </KategoriMenusu>
                      ) : null}
                    </div>
                  </Table.Cell>
                  <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(g.kdv)}</Table.Cell>
                  <Table.Cell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatTL(g.tutar)}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      {gosterilen.length > gorunen ? (
        <Button variant="secondary" size="sm" onPress={() => setGorunen((n) => n + SAYFA)}>
          {gosterilen.length - gorunen} gider daha göster
        </Button>
      ) : null}
      <p className="text-sm text-muted">e-Faturaların kategorisi aynı firmanın fişlerinden bulunur. Kalem simgesiyle değiştirirseniz o firmanın bütün faturalarına uygulanır.</p>

      {fatura ? <FaturaDetayDialog fatura={fatura} yon="gelen" open onOpenChange={(o) => !o && setFatura(null)} /> : null}
    </div>
  );
}

export function ExpensesPage() {
  return <Adresli>{(p) => <ExpensesView donem={p("donem")} kategori={p("kategori")} />}</Adresli>;
}
