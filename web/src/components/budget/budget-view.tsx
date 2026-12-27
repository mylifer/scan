"use client";

import { categoryLabel } from "@shared/lib/categories";
import { formatTL, monthRange, parseAmount } from "@shared/lib/format";
import { budgetStatus } from "@shared/lib/budgetMath";
import { giderKategorileri, giderNotu } from "@shared/lib/giderler";
import { Edit2, Save, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Alert, Button, Card, Chip, Input, ProgressBar, Skeleton, Table, toast } from "@heroui/react";
import { DonemSecici, TutarKarti } from "@/components/layout/donem-secici";
import { PageHeader } from "@/components/layout/page-header";
import { CategoryBadge } from "@/components/category-badge";
import { useGiderler } from "@/hooks/use-giderler";
import { setMonthlyBudget, useMonthlyBudget } from "@/lib/budget";

export function BudgetView() {
  const router = useRouter();
  const [offset, setOffset] = useState(0);
  const monthlyBudget = useMonthlyBudget();
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetValue, setBudgetValue] = useState("");

  const monthInfo = useMemo(() => monthRange(offset), [offset]);
  // Harcama: fişler + gelen e-Faturalar (aynı alışveriş bir kez)
  const { liste, hata, eksik, yukleniyor } = useGiderler(monthInfo);
  const loading = !liste && !hata;
  const totalSpent = liste?.toplam ?? 0;
  const not = liste ? giderNotu(liste, eksik) : null;
  const belgeler = liste ? `${liste.fisAdet} fiş + ${liste.faturaAdet} e-Fatura` : "—";

  // Bütçe durumu
  const status = useMemo(() => {
    return budgetStatus(totalSpent, monthlyBudget ?? 0);
  }, [totalSpent, monthlyBudget]);

  // Kategori bazında dağılım
  const categoryBreakdown = useMemo(
    () => giderKategorileri(liste?.giderler ?? []).map((k) => ({ ...k, percent: totalSpent > 0 ? Math.max(0, (k.toplam / totalSpent) * 100) : 0 })),
    [liste, totalSpent],
  );

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAmount(budgetValue);
    if (parsed <= 0) {
      setMonthlyBudget(null);
      toast.success("Aylık bütçe kaldırıldı.");
    } else {
      setMonthlyBudget(parsed);
      toast.success(`Aylık bütçe ${formatTL(parsed)} olarak güncellendi.`);
    }
    setEditingBudget(false);
  };

  return (
    <div className="space-y-6">
      {/* Başlık ve Ay Seçici */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Bütçe Takibi"
          description="Aylık harcama hedefinizi belirleyin ve harcamalarınızı kategori bazında takip edin."
        />

        <DonemSecici baslik={monthInfo.label} geri={() => setOffset((o) => o - 1)} ileri={offset < 0 ? () => setOffset((o) => o + 1) : undefined} />
      </div>

      {hata || yukleniyor || not ? (
        <Alert status={hata ? "danger" : eksik ? "warning" : "default"}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{[hata ?? "", yukleniyor ? "e-Faturalar yükleniyor; toplam değişebilir." : "", not ?? ""].filter(Boolean).join(" ")}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {/* Ana Bütçe İlerleme Kartı */}
      <Card>
        <Card.Header className="flex flex-row items-start justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Wallet className="size-4 text-accent" />
              <Card.Title>Aylık Bütçe Durumu</Card.Title>
              {monthlyBudget ? (
                <Chip size="sm" color={status.level === "ok" ? "default" : "danger"} variant="soft">
                  {status.level === "over"
                    ? "Bütçe Aşıldı!"
                    : status.level === "warning"
                      ? "%80 Sınırı Aşıldı"
                      : "Bütçe Dahilinde"}
                </Chip>
              ) : (
                <Chip size="sm" variant="secondary">Bütçe Belirlenmedi</Chip>
              )}
            </div>
            <Card.Description>{monthInfo.label} dönemi toplam harcama ve bütçe analizi</Card.Description>
          </div>

          {!editingBudget ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onPress={() => {
                setBudgetValue(monthlyBudget ? String(monthlyBudget) : "");
                setEditingBudget(true);
              }}
              className="gap-1.5"
            >
              <Edit2 className="size-3.5" />
              {monthlyBudget ? "Bütçeyi Düzenle" : "Bütçe Belirle"}
            </Button>
          ) : (
            <form onSubmit={handleSaveBudget} className="flex items-center gap-2">
              <Input fullWidth variant="secondary"
                placeholder="Örn: 50.000"
                className="w-36 tabular-nums"
                value={budgetValue}
                onChange={(e) => setBudgetValue(e.target.value)}
                autoFocus
              />
              <Button type="submit" size="sm" className="gap-1">
                <Save className="size-3.5" />
                Kaydet
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onPress={() => setEditingBudget(false)}
              >
                Vazgeç
              </Button>
            </form>
          )}
        </Card.Header>

        <Card.Content className="space-y-6">
          {/* İlerleme Çubuğu */}
          {monthlyBudget ? (
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-foreground">
                  Harcanan: {loading ? "…" : `${formatTL(totalSpent)}`}
                </span>
                <span className="text-muted">
                  Hedef: {formatTL(monthlyBudget)} (%{Math.round(status.ratio * 100)})
                </span>
              </div>

              <ProgressBar
                aria-label="Bütçenin kullanılan kısmı"
                color={status.level === "over" ? "danger" : status.level === "warning" ? "warning" : "accent"}
                value={Math.min(status.ratio * 100, 100)}
              >
                <ProgressBar.Track>
                  <ProgressBar.Fill />
                </ProgressBar.Track>
              </ProgressBar>

              <div className="flex justify-between text-xs text-muted">
                {status.remaining > 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    Kalan Bütçe: {formatTL(status.remaining)}
                  </span>
                ) : (
                  <span className="text-danger font-medium">
                    Aşılan Tutar: {formatTL(status.over)}
                  </span>
                )}
                <span>{belgeler}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted">
              Henüz bir aylık bütçe belirlemediniz. &quot;Bütçe Belirle&quot; butonuna tıklayarak aylık gider hedefinizi girebilirsiniz.
            </div>
          )}
        </Card.Content>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <TutarKarti baslik="Toplam Gider" tutar={loading ? <Skeleton className="h-8 w-32" /> : formatTL(totalSpent)} />
        <TutarKarti baslik="Belgeler" tutar={loading ? <Skeleton className="h-8 w-32" /> : belgeler} />
        <TutarKarti baslik="Ortalama Gider" tutar={loading ? <Skeleton className="h-8 w-32" /> : liste?.giderler.length ? formatTL(totalSpent / liste.giderler.length) : "—"} />
      </div>

      {/* Kategori dağılımı: satıra tıklayınca o kategorinin giderleri açılır */}
      <Table>
        <Table.ScrollContainer>
          <Table.Content
            aria-label="Kategori harcama dağılımı"
            className="min-w-[500px]"
            onRowAction={(k) => router.push(`/giderler/?donem=${monthInfo.from.slice(0, 7)}&kategori=${encodeURIComponent(String(k))}`)}
          >
            <Table.Header>
              <Table.Column isRowHeader>Kategori</Table.Column>
              <Table.Column className="text-right">Adet</Table.Column>
              <Table.Column className="text-right">Toplam</Table.Column>
              <Table.Column className="w-48">Pay</Table.Column>
            </Table.Header>
            <Table.Body renderEmptyState={() => <p className="p-6 text-center text-sm text-muted">{loading ? "Yükleniyor…" : "Bu ay henüz gider yok."}</p>}>
              {categoryBreakdown.map((item) => (
                <Table.Row key={item.kategori} id={item.kategori}>
                  <Table.Cell>
                    <CategoryBadge category={item.kategori} />
                  </Table.Cell>
                  <Table.Cell className="text-right tabular-nums">{item.adet}</Table.Cell>
                  <Table.Cell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatTL(item.toplam)}</Table.Cell>
                  <Table.Cell>
                    <ProgressBar aria-label={`${categoryLabel(item.kategori)} payı`} size="sm" value={item.percent} valueLabel={`%${Math.round(item.percent)}`}>
                      <ProgressBar.Output />
                      <ProgressBar.Track>
                        <ProgressBar.Fill />
                      </ProgressBar.Track>
                    </ProgressBar>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
    </div>
  );
}
