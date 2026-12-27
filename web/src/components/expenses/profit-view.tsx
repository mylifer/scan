"use client";

import { Alert, Label, ListBox, Select, Skeleton, Table } from "@heroui/react";
import { ayAdiYil } from "@shared/lib/devredenKdv";
import { formatTL, round2 } from "@shared/lib/format";
import { araliktakiAylar } from "@shared/lib/giderler";
import { haricKumesi } from "@shared/lib/haricFaturalar";
import { aylikKar, ceyrekKarlari, GECICI_VERGI_ORANI, KAR_UYARISI, type Mukellef } from "@shared/lib/tahminiKar";
import { todayIso } from "@shared/lib/taxCalendar";
import { useMemo, useState, useSyncExternalStore } from "react";
import { DonemSecici, TutarKarti } from "@/components/layout/donem-secici";
import { PageHeader } from "@/components/layout/page-header";
import { useEFaturaAylari, useFisler } from "@/hooks/use-giderler";
import { useUserExtras } from "@/lib/user-extras";

const KEY = "mukellef-turu:v1";
const dinleyiciler = new Set<() => void>();
const abone = (f: () => void) => {
  dinleyiciler.add(f);
  return () => void dinleyiciler.delete(f);
};
function mukellefOku(): Mukellef {
  try {
    return localStorage.getItem(KEY) === "sirket" ? "sirket" : "sahis";
  } catch {
    return "sahis";
  }
}
function mukellefYaz(m: Mukellef) {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    // depolama kapalı
  }
  dinleyiciler.forEach((f) => f());
}

const oranAdi = (m: Mukellef) => `${m === "sahis" ? "Şahıs işletmesi" : "Şirket"} (%${GECICI_VERGI_ORANI[m] * 100})`;
const isaretli = (n: number) => (n < 0 ? `−${formatTL(-n)}` : formatTL(n));

/** Tahmini kâr ve geçici vergi: yılın faturaları ve fişlerinden, yalnızca bilgi amaçlı */
export function ProfitView() {
  const simdikiAy = todayIso().slice(0, 7);
  const buYil = Number(simdikiAy.slice(0, 4));
  const [yil, setYil] = useState(buYil);
  const mukellef = useSyncExternalStore(abone, mukellefOku, () => "sahis" as const);
  const aylar = useMemo(() => araliktakiAylar(`${yil}-01-01`, `${yil + 1}-01-01`, simdikiAy), [yil, simdikiAy]);
  const { fisler, hata } = useFisler(`${yil}-01-01`, `${yil + 1}-01-01`);
  const giden = useEFaturaAylari("giden", aylar);
  const gelen = useEFaturaAylari("gelen", aylar);
  const { extras } = useUserExtras();
  const haric = useMemo(() => haricKumesi(extras?.haric), [extras]);
  const k = useMemo(
    () => (fisler ? aylikKar(aylar, { giden: giden.faturalar, gelen: gelen.faturalar, fisler, haric }) : null),
    [aylar, giden.faturalar, gelen.faturalar, fisler, haric],
  );
  const ceyrekler = k ? ceyrekKarlari(k.aylar, mukellef) : [];
  const toplam = (alan: "gelir" | "gider" | "kar") => round2((k?.aylar ?? []).reduce((t, a) => t + a[alan], 0));
  const vergi = round2(ceyrekler.reduce((t, c) => t + (c.vergi ?? 0), 0));
  const yukleniyor = giden.yukleniyor || gelen.yukleniyor;
  const eksik = new Set([...giden.eksikAylar, ...gelen.eksikAylar]).size;
  const notlar = [
    hata ?? "",
    yukleniyor ? "e-Faturalar yükleniyor; tutarlar değişecek." : "",
    eksik ? `${eksik} ayın e-Faturaları alınamadı; sonuç eksik.` : "",
    k?.dovizli ? `${k.dovizli} dövizli fatura hesaba katılmadı.` : "",
    k?.faaliyetDisi.adet
      ? `"Faaliyet dışı" işaretli ${k.faaliyetDisi.adet} fiş (${formatTL(k.faaliyetDisi.tutar)}) gidere dahil. Muhasebeciniz bunları gider yazmazsa kâr o kadar artar.`
      : "",
  ].filter(Boolean);
  const kutu = (n: number) => (k ? formatTL(n) : <Skeleton className="h-8 w-32" />);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader title="Tahmini Kâr" description="Kesilen faturalar ile giderlerin KDV hariç farkı ve geçici vergi tahmini." />
        <DonemSecici baslik={String(yil)} birim="yıl" geri={() => setYil((y) => y - 1)} ileri={yil < buYil ? () => setYil((y) => y + 1) : undefined} />
      </div>

      {notlar.length ? (
        <Alert status={hata || eksik ? "warning" : "default"}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{notlar.join(" ")}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <TutarKarti baslik="Gelir (KDV hariç)" tutar={kutu(toplam("gelir"))} />
        <TutarKarti baslik="Gider (KDV hariç)" tutar={kutu(toplam("gider"))} />
        <TutarKarti baslik={toplam("kar") >= 0 ? "Tahmini Kâr" : "Tahmini Zarar"} tutar={kutu(Math.abs(toplam("kar")))} />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-base font-semibold">Geçici Vergi Tahmini</h2>
        <Select className="w-60" value={mukellef} onChange={(v) => mukellefYaz(v as Mukellef)}>
          <Label>İşletme türü</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {(["sahis", "sirket"] as const).map((m) => (
                <ListBox.Item key={m} id={m} textValue={oranAdi(m)}>
                  {oranAdi(m)}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
      </div>
      <KarTablosu
        etiket="Üç aylık dönemler"
        ilk="Dönem"
        son="Geçici Vergi"
        satirlar={[
          ...ceyrekler.map((c) => ({ id: String(c.ceyrek), ad: c.ad, gelir: c.gelir, gider: c.gider, kar: c.kar, son: c.vergi === null ? "Yıllık beyanda" : formatTL(c.vergi) })),
          ...(ceyrekler.length ? [{ id: "yil", ad: "Yıl Toplamı", gelir: toplam("gelir"), gider: toplam("gider"), kar: toplam("kar"), son: formatTL(vergi) }] : []),
        ]}
      />
      <p className="text-sm text-muted">{KAR_UYARISI}</p>

      <h2 className="text-base font-semibold">Aylar</h2>
      <KarTablosu etiket="Aylara göre kâr" ilk="Ay" satirlar={(k?.aylar ?? []).map((a) => ({ id: a.ay, ad: ayAdiYil(a.ay), ...a }))} />
    </div>
  );
}

function KarTablosu({ etiket, ilk, son, satirlar }: { etiket: string; ilk: string; son?: string; satirlar: { id: string; ad: string; gelir: number; gider: number; kar: number; son?: string }[] }) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label={etiket} className="min-w-[560px]">
          <Table.Header>
            <Table.Column isRowHeader>{ilk}</Table.Column>
            <Table.Column className="text-right">Gelir</Table.Column>
            <Table.Column className="text-right">Gider</Table.Column>
            <Table.Column className="text-right">Kâr</Table.Column>
            {son ? <Table.Column className="text-right">{son}</Table.Column> : null}
          </Table.Header>
          <Table.Body renderEmptyState={() => <p className="p-6 text-center text-sm text-muted">Yükleniyor…</p>}>
            {satirlar.map((s) => (
              <Table.Row key={s.id} id={s.id}>
                <Table.Cell className="font-medium">{s.ad}</Table.Cell>
                <Table.Cell className="text-right whitespace-nowrap tabular-nums">{isaretli(s.gelir)}</Table.Cell>
                <Table.Cell className="text-right whitespace-nowrap tabular-nums">{isaretli(s.gider)}</Table.Cell>
                <Table.Cell className="text-right font-semibold whitespace-nowrap tabular-nums">{isaretli(s.kar)}</Table.Cell>
                {son ? <Table.Cell className="text-right whitespace-nowrap tabular-nums">{s.son}</Table.Cell> : null}
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
