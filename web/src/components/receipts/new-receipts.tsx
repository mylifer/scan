"use client";

import { Alert, Button, Card, Chip, Spinner, toast } from "@heroui/react";
import { formatTL, parseAmount } from "@shared/lib/format";
import { emptyForm, toFormValues } from "@shared/lib/receiptForm";
import type { ReceiptDraft } from "@shared/types/receipt";
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Adresli } from "@/components/layout/adresli";
import { alinabilirTaslaklar, taslagiSil, taslakDosyasi, taslakDuruyor, taslakSonucYaz } from "@/lib/drafts";
import { applyLearnedCategory } from "@/lib/receipts";
import { analyzeReceiptFile, fisDosyasiMi } from "@/lib/vision";
import { bosFormDurumu, type FormDurumu, ReceiptForm } from "./receipt-form";

interface SiraFisi extends FormDurumu {
  id: string;
  okuma: "yok" | "sirada" | "okunuyor" | "hazir" | "hata";
  hata?: string;
  /** Telefondan alınan taslak: kaydedilince silinir */
  taslak?: ReceiptDraft;
}

let sayac = 0;
const yeniFis = (ek: Partial<SiraFisi> = {}): SiraFisi => ({ ...bosFormDurumu(), id: `fis-${++sayac}`, okuma: "yok", ...ek });
const elDegmemis = (f: SiraFisi) => !f.file && !f.taslak && JSON.stringify(f.form) === JSON.stringify(emptyForm());

/** Yeni fişler: birden fazla fotoğraf sırayla okunur, tek tek kontrol edilip kaydedilir */
export function NewReceipts({ taslaklariAc = false }: { taslaklariAc?: boolean }) {
  const [fisler, setFisler] = useState<SiraFisi[]>(() => [yeniFis({ id: "ilk" })]);
  const [aktifId, setAktifId] = useState("ilk");
  const [taslaklar, setTaslaklar] = useState<ReceiptDraft[]>([]);
  const [aliniyor, setAliniyor] = useState(false);
  const [uzerinde, setUzerinde] = useState(false);
  const aktif = fisler.find((f) => f.id === aktifId) ?? fisler[0]!;

  const yaz = useCallback((id: string, f: (d: SiraFisi) => SiraFisi) => setFisler((l) => l.map((x) => (x.id === id ? f(x) : x))), []);

  /* Okuma sırası: aynı anda bir fiş okunur (yapay zekânın dakikalık sınırı) */
  const okunacak = useRef<{ id: string; file: File; taslak?: ReceiptDraft }[]>([]);
  const calisiyor = useRef(false);
  const kaldirilan = useRef(new Set<string>());
  const calistir = useCallback(async () => {
    if (calisiyor.current) return;
    calisiyor.current = true;
    try {
      for (let is = okunacak.current.shift(); is; is = okunacak.current.shift()) {
        const { id, file, taslak } = is;
        if (kaldirilan.current.has(id)) continue;
        yaz(id, (d) => ({ ...d, okuma: "okunuyor" }));
        try {
          const data = await applyLearnedCategory(await analyzeReceiptFile(file));
          yaz(id, (d) => ({ ...d, form: toFormValues(data), okuma: "hazir", analyzing: false }));
          if (taslak) void taslakSonucYaz(taslak.id, data);
        } catch (e) {
          const hata = e instanceof Error ? e.message : "Fiş okunamadı.";
          yaz(id, (d) => ({ ...d, okuma: "hata", hata, analyzing: false }));
          toast.danger(hata);
        }
      }
    } finally {
      calisiyor.current = false;
    }
  }, [yaz]);

  const siraya = useCallback(
    (yeniler: SiraFisi[]) => {
      if (!yeniler.length) return;
      // Boş duran form yerini gelen fişlere bırakır; doldurulmaya başlanmışsa durur
      setFisler((l) => [...l.filter((f) => !elDegmemis(f)), ...yeniler]);
      setAktifId((a) => (fisler.some((f) => f.id === a && !elDegmemis(f)) ? a : yeniler[0]!.id));
      for (const f of yeniler) if (f.okuma === "sirada") okunacak.current.push({ id: f.id, file: f.file!, taslak: f.taslak });
      void calistir();
    },
    [calistir, fisler],
  );

  const dosyaEkle = useCallback(
    (files: File[]) => {
      const uygun = files.filter(fisDosyasiMi);
      if (uygun.length < files.length) toast.danger("Yalnızca fotoğraf ya da PDF eklenebilir.");
      siraya(uygun.map((file) => yeniFis({ file, previewUrl: URL.createObjectURL(file), okuma: "sirada", analyzing: true })));
    },
    [siraya],
  );

  // Kopyalanan ekran görüntüsü ya da fotoğraf yapıştırılabilir; metin yapıştırmaya karışılmaz
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter(fisDosyasiMi);
      if (!files.length) return;
      e.preventDefault();
      dosyaEkle(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [dosyaEkle]);

  // Kaydedilmemiş fiş varken sekme yanlışlıkla kapanmasın
  const kaydedilmemis = fisler.some((f) => !elDegmemis(f));
  useEffect(() => {
    if (!kaydedilmemis) return;
    const sor = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", sor);
    return () => window.removeEventListener("beforeunload", sor);
  }, [kaydedilmemis]);

  // Telefondan bekleyen taslaklar
  const taslaklariAl = useCallback(
    async (liste: ReceiptDraft[]) => {
      setAliniyor(true);
      try {
        const yeniler: SiraFisi[] = [];
        for (const t of liste) {
          const file = await taslakDosyasi(t).catch(() => null);
          if (!file) {
            toast.danger("Bir taslağın fotoğrafı indirilemedi.");
            continue;
          }
          const ortak = { file, previewUrl: URL.createObjectURL(file), taslak: t };
          yeniler.push(t.result ? yeniFis({ ...ortak, form: toFormValues(t.result), okuma: "hazir" }) : yeniFis({ ...ortak, okuma: "sirada", analyzing: true }));
        }
        setTaslaklar((l) => l.filter((t) => !yeniler.some((y) => y.taslak!.id === t.id)));
        siraya(yeniler);
      } finally {
        setAliniyor(false);
      }
    },
    [siraya],
  );
  const taslakAlRef = useRef(taslaklariAl);
  useEffect(() => {
    taslakAlRef.current = taslaklariAl;
  }, [taslaklariAl]);
  useEffect(() => {
    let iptal = false;
    void alinabilirTaslaklar().then((l) => {
      if (iptal) return;
      setTaslaklar(l);
      if (taslaklariAc && l.length) void taslakAlRef.current(l);
    });
    return () => {
      iptal = true;
    };
  }, [taslaklariAc]);

  function cikar(id: string): SiraFisi[] {
    kaldirilan.current.add(id);
    const x = fisler.find((f) => f.id === id);
    if (x?.previewUrl) URL.revokeObjectURL(x.previewUrl);
    const kalan = fisler.filter((f) => f.id !== id);
    const liste = kalan.length ? kalan : [yeniFis()];
    setFisler(liste);
    if (aktif.id === id) setAktifId(liste[0]!.id);
    return kalan;
  }

  const sirada = fisler.length > 1 || !!fisler[0]?.file;
  return (
    <div
      className="space-y-6"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setUzerinde(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setUzerinde(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setUzerinde(false);
        dosyaEkle([...e.dataTransfer.files]);
      }}
    >
      {uzerinde ? (
        <Alert status="accent">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Fişleri bırakın, sırayla okunsun</Alert.Title>
          </Alert.Content>
        </Alert>
      ) : null}
      {taslaklar.length ? (
        <Alert>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Telefonunuzda onay bekleyen {taslaklar.length} fiş var</Alert.Title>
            <Alert.Description>Buradan kontrol edip kaydedebilirsiniz; kaydettiğiniz fiş telefondaki listeden kalkar.</Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="secondary" isDisabled={aliniyor} onPress={() => void taslaklariAl(taslaklar)}>
            {aliniyor ? "Alınıyor…" : "Buraya Al"}
          </Button>
        </Alert>
      ) : null}
      {sirada ? (
        <Card>
          <Card.Header>
            <Card.Title>Sıradaki Fişler ({fisler.length})</Card.Title>
            <Card.Description>Okunan fişi kontrol edip kaydedin; kaydedince sıradaki açılır.</Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-row flex-wrap gap-2">
            {fisler.map((f, i) => {
              const ad = f.form.firmaAdi || f.taslak ? f.form.firmaAdi || "Telefondaki fiş" : f.file?.name || `Fiş ${i + 1}`;
              const tutar = parseAmount(f.form.toplamTutar);
              return (
                <div key={f.id} className="flex items-center gap-1">
                  <Button size="sm" variant={f.id === aktif.id ? "primary" : "secondary"} aria-pressed={f.id === aktif.id} onPress={() => setAktifId(f.id)}>
                    {f.okuma === "okunuyor" ? <Spinner size="sm" color="current" /> : null}
                    <span className="max-w-44 truncate">{ad}</span>
                    {tutar ? <span className="tabular-nums">{formatTL(tutar)}</span> : null}
                  </Button>
                  {f.okuma === "sirada" ? (
                    <Chip size="sm" variant="secondary">
                      Sırada
                    </Chip>
                  ) : f.okuma === "hata" ? (
                    <Chip size="sm" variant="soft" color="danger">
                      Okunamadı
                    </Chip>
                  ) : null}
                  <Button size="sm" variant="ghost" isIconOnly aria-label={`${ad} fişini sıradan çıkar`} onPress={() => cikar(f.id)}>
                    <X className="size-3.5" />
                  </Button>
                </div>
              );
            })}
          </Card.Content>
        </Card>
      ) : null}
      {aktif.okuma === "hata" ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Fiş okunamadı</Alert.Title>
            <Alert.Description>{aktif.hata} Bilgileri elle girebilir ya da &quot;Tekrar Tara&quot; diyebilirsiniz.</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      <ReceiptForm
        key={aktif.id}
        sira={{
          durum: aktif,
          degistir: (f) => yaz(aktif.id, (d) => ({ ...d, ...f(d) })),
          dosyaEkle,
          devamVar: fisler.length > 1,
          once: async () => {
            if (!aktif.taslak || (await taslakDuruyor(aktif.taslak.id))) return true;
            toast.warning("Bu fiş telefonda kaydedilmiş ya da silinmiş; tekrar kaydedilmedi.");
            cikar(aktif.id);
            return false;
          },
          kaydedildi: (yenisiniEkle) => {
            if (aktif.taslak) void taslagiSil(aktif.taslak);
            const kalan = cikar(aktif.id);
            if (kalan.length || yenisiniEkle) window.scrollTo({ top: 0 });
            return kalan.length > 0 || yenisiniEkle;
          },
        }}
      />
    </div>
  );
}

export function NewReceiptsPage() {
  return <Adresli>{(p) => <NewReceipts taslaklariAc={p("taslak") === "1"} />}</Adresli>;
}
