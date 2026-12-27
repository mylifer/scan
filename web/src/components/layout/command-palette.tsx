"use client";

import { Header, Label, ListBox, Modal, SearchField } from "@heroui/react";
import { aggregateFirms } from "@shared/lib/firms";
import { formatTL, isoToTrDate } from "@shared/lib/format";
import { normalizeForSearch, receiptMatcher } from "@shared/lib/search";
import type { ReceiptRecord } from "@shared/types/receipt";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Autocomplete } from "react-aria-components";
import { useKalemArama } from "@/hooks/use-kalem-arama";
import { type EFatura, efaturaMatcher, kayitliFaturalar, type Yon } from "@/lib/efatura";
import { filterFirmsByName } from "@/lib/firms";
import { NAV_ITEMS } from "@/lib/nav";
import { listReceipts } from "@/lib/receipts";

const OLAY = "arama-penceresi";
/** Arama penceresini açar (kenar çubuğu, üst çubuk, ⌘K) */
export const aramayiAc = () => window.dispatchEvent(new Event(OLAY));

/** ⌘K / Ctrl+K: sayfalar, fişler, fişlerin içindeki ürünler, firmalar ve e-Faturalar tek kutuda aranır */
export function CommandPalette() {
  const [acik, setAcik] = useState(false);
  useEffect(() => {
    const ac = () => setAcik(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      setAcik((a) => !a);
    };
    window.addEventListener(OLAY, ac);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OLAY, ac);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <Modal.Backdrop isOpen={acik} onOpenChange={setAcik}>
      <Modal.Container placement="top" scroll="inside">
        <Modal.Dialog aria-label="Ara" className="sm:max-w-xl">
          {acik ? <Arama kapat={() => setAcik(false)} /> : null}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

interface Sonuc {
  id: string;
  ad: string;
  aciklama?: string;
  tutar?: string;
  href: string;
}

const EN_COK = 6;

function Arama({ kapat }: { kapat: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [fisler, setFisler] = useState<ReceiptRecord[] | null>(null);
  const [faturalar] = useState<{ yon: Yon; fatura: EFatura }[]>(() => kayitliFaturalar());
  const kalemler = useKalemArama(q);
  useEffect(() => {
    let iptal = false;
    listReceipts().then(
      (r) => !iptal && setFisler(r),
      () => !iptal && setFisler([]),
    );
    return () => {
      iptal = true;
    };
  }, []);

  const firmalar = useMemo(() => aggregateFirms(fisler ?? []), [fisler]);
  const gruplar = useMemo(() => {
    const aranan = q.trim();
    const sayfalar = NAV_ITEMS.filter((n) => normalizeForSearch(n.title).includes(normalizeForSearch(aranan)));
    const l: { baslik: string; sonuclar: Sonuc[] }[] = [
      { baslik: "Sayfalar", sonuclar: sayfalar.slice(0, aranan ? 4 : 20).map((n) => ({ id: `sayfa:${n.href}`, ad: n.title, href: `${n.href}/` })) },
    ];
    if (aranan) {
      const uyar = receiptMatcher(aranan);
      const bulunan = (fisler ?? []).filter((r) => uyar(r) || kalemler.has(r.id));
      l.push({
        baslik: "Fişler",
        sonuclar: [
          ...bulunan.slice(0, EN_COK).map((r) => ({
            id: `fis:${r.id}`,
            ad: r.firma_adi,
            aciklama: [isoToTrDate(r.tarih), ...(kalemler.get(r.id)?.slice(0, 2) ?? [])].join(" · "),
            tutar: formatTL(r.toplam_tutar),
            href: `/fisler/detay/?id=${encodeURIComponent(r.id)}`,
          })),
          ...(bulunan.length > EN_COK ? [{ id: "fis:hepsi", ad: `${bulunan.length} fişin hepsini göster`, href: `/fisler/?ara=${encodeURIComponent(aranan)}` }] : []),
        ],
      });
      l.push({
        baslik: "Firmalar",
        sonuclar: filterFirmsByName(firmalar, aranan)
          .slice(0, 4)
          .map((f) => ({ id: `firma:${f.name}`, ad: f.name, aciklama: `${f.count} fiş`, tutar: formatTL(f.total), href: `/firmalar/?ara=${encodeURIComponent(f.name)}` })),
      });
      const faturaUyar = efaturaMatcher(aranan);
      l.push({
        baslik: "e-Faturalar",
        sonuclar: faturalar
          .filter(({ fatura }) => faturaUyar(fatura))
          .slice(0, EN_COK)
          .map(({ yon, fatura: f }) => ({
            id: `fatura:${yon}:${f.ettn || f.belgeNo}`,
            ad: f.unvan,
            aciklama: `${yon === "gelen" ? "Gelen" : "Giden"} · ${isoToTrDate(f.tarih)} · ${f.belgeNo}`,
            tutar: f.paraBirimi === "TRY" ? formatTL(f.tutar) : undefined,
            href: `/efaturalar/?yon=${yon}&ay=${f.tarih.slice(0, 7)}&ara=${encodeURIComponent(f.belgeNo || f.unvan)}`,
          })),
      });
    }
    return l.filter((g) => g.sonuclar.length);
  }, [q, fisler, firmalar, faturalar, kalemler]);

  return (
    <Autocomplete>
      <Modal.Header>
        <SearchField aria-label="Fiş, ürün, firma, e-Fatura ya da sayfa ara" variant="secondary" fullWidth autoFocus value={q} onChange={setQ}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Fiş, ürün, firma, e-Fatura ya da sayfa ara…" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
      </Modal.Header>
      <Modal.Body>
        <ListBox
          aria-label="Arama sonuçları"
          onAction={(k) => {
            const s = gruplar.flatMap((g) => g.sonuclar).find((x) => x.id === k);
            if (!s) return;
            kapat();
            router.push(s.href);
          }}
          renderEmptyState={() => <p className="p-4 text-center text-sm text-muted">{fisler ? "Sonuç bulunamadı." : "Aranıyor…"}</p>}
        >
          {gruplar.map((g) => (
            <ListBox.Section key={g.baslik} aria-label={g.baslik}>
              <Header>{g.baslik}</Header>
              {g.sonuclar.map((s) => (
                <ListBox.Item key={s.id} id={s.id} textValue={s.ad}>
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="block truncate">{s.ad}</Label>
                      {s.aciklama ? <span className="block truncate text-xs text-muted tabular-nums">{s.aciklama}</span> : null}
                    </div>
                    {s.tutar ? <span className="shrink-0 text-sm tabular-nums">{s.tutar}</span> : null}
                  </div>
                </ListBox.Item>
              ))}
            </ListBox.Section>
          ))}
        </ListBox>
        {q.trim() ? <p className="p-2 text-xs text-muted">e-Faturalar bu tarayıcıda daha önce açılan aylar içinde aranır.</p> : null}
      </Modal.Body>
    </Autocomplete>
  );
}
