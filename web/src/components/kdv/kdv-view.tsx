"use client";

import { ayFarki, beyanDonemi, beyanDurumu } from "@shared/lib/beyan";
import { ayAdiYil, devredenHesapla, devredenNotu, type DevredenSonuc, netSonuc } from "@shared/lib/devredenKdv";
import { isaretNotlari } from "@shared/lib/fisIsareti";
import { formatTL } from "@shared/lib/format";
import { haricKumesi, haricNotu } from "@shared/lib/haricFaturalar";
import { ayEkle, devredenFisAylari, devredenIadeAylari, kdvAyAyrintisi } from "@shared/lib/kdvAy";
import { ONCEKI_YOK, type OncekiFaturalar, oncekiFaturalariGetir } from "@shared/lib/kdvDonemi";
import { faturaListesi, fisListesi, KDV_KESIN_DEGIL, type KdvListe, kdvUyarilari, sayilanFisler, SAYILMAYAN } from "@shared/lib/kdvListe";
import { FIS_TIMEOUT_MS, kdvVerileriniGetir } from "@shared/lib/kdvYukle";
import { faturaIsaretNotu } from "@shared/services/efatura/faturaIsaretleri";
import { withTimeout } from "@shared/lib/retry";
import { todayIso } from "@shared/lib/taxCalendar";
import type { ReceiptRecord } from "@shared/types/receipt";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Flag,
  Info,
  Pencil,
  Receipt,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Card, Chip, Link, Skeleton, Spinner, toast } from "@heroui/react";
import { PageHeader } from "@/components/layout/page-header";
import { ayOffset, fetchDonemFaturalar, getMonthBounds, readPersistedDonem, type EFatura } from "@/lib/efatura";
import { faturaIsaretDeposu, useFaturaIsaretleri } from "@/lib/fatura-isaretleri";
import { saveHaric } from "@/lib/haric";
import { ayKdvSonucu, kayitliFaturalar } from "@/lib/kdv-donemi";
import { listReceiptsForKdv } from "@/lib/receipts";
import { useUserExtras } from "@/lib/user-extras";
import { DevredenDialog } from "./devreden-dialog";
import { KdvListeDialog } from "./kdv-liste-dialog";

export function KdvView() {
  // Beyan edilecek ayla açılır (genellikle geçen ay); bu ay henüz tamamlanmadı
  const [offset, setOffset] = useState(() => ayFarki(beyanDonemi(todayIso()), todayIso()));
  const [liste, setListe] = useState<KdvListe | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [state, setState] = useState<{
    key: string;
    loading: boolean;
    gelen: EFatura[];
    giden: EFatura[];
    fisler: ReceiptRecord[];
    /** Geç gönderilen fişlerin kendi aylarındaki e-Faturalar (yalnızca eşleştirme için) */
    onceki: OncekiFaturalar;
    /** QNB'nin "liste eksik olabilir" uyarıları */
    uyarilar: string[];
    error: string | null;
    /** e-Faturalar QNB'den güncelleniyor ya da alınamadı; `at`: gösterilen kayıtlı sonucun zamanı */
    qnb: { durum: "yukleniyor" | "hata"; at: number | null; mesaj?: string } | null;
  }>({
    key: "initial",
    loading: true,
    gelen: [],
    giden: [],
    fisler: [],
    onceki: ONCEKI_YOK,
    uyarilar: [],
    error: null,
    qnb: null,
  });

  const monthInfo = useMemo(() => getMonthBounds(offset), [offset]);
  const activeKey = `${monthInfo.baslangic}`;
  const loading = state.key !== activeKey || state.loading;
  // "Yenile" sürerken ay değişirse eski ayın sonucu yeni ayın yerine yazılmasın
  const activeKeyRef = useRef(activeKey);
  useEffect(() => {
    activeKeyRef.current = activeKey;
  }, [activeKey]);

  // Dönem verilerini çek
  const yukleKdv = useCallback(async (force: boolean, iptal: () => boolean = () => false) => {
    const key = activeKey;
    const to = `${ayEkle(monthInfo.baslangic.slice(0, 7), 1)}-01`;
    const kGelen = readPersistedDonem("gelen", offset);
    const kGiden = readPersistedDonem("giden", offset);
    const kayitliAt = kGelen && kGiden ? Math.min(kGelen.at, kGiden.at) : null;
    try {
      const fisler = await withTimeout(listReceiptsForKdv({ from: monthInfo.baslangic, to }), FIS_TIMEOUT_MS, "Fiş sorgusu");
      if (iptal()) return;
      // Devreden fişler kendi aylarının e-Faturalarıyla eşleştirilir (aynı KDV iki kez indirilmesin)
      const ay = monthInfo.baslangic.slice(0, 7);
      setState({
        key,
        loading: false,
        gelen: kGelen?.data.faturalar ?? [],
        giden: kGiden?.data.faturalar ?? [],
        fisler,
        onceki: {
          gelen: devredenFisAylari(fisler, ay).flatMap((m) => kayitliFaturalar("gelen", m) ?? []),
          giden: devredenIadeAylari(fisler, ay).flatMap((m) => kayitliFaturalar("giden", m) ?? []),
          eksikAylar: [],
        },
        uyarilar: [],
        error: null,
        qnb: { durum: "yukleniyor", at: kayitliAt },
      });
      const [v, onceki] = await Promise.all([
        kdvVerileriniGetir({
          gelen: () => fetchDonemFaturalar("gelen", offset, force),
          giden: () => fetchDonemFaturalar("giden", offset, force),
          fisler: async () => fisler,
        }),
        oncekiFaturalariGetir(fisler, ay, {
          getir: (yon, m) => fetchDonemFaturalar(yon, ayOffset(m)),
          kayitli: kayitliFaturalar,
        }),
      ]);
      if (iptal()) return;
      const mesaj = v.qnbHatasi ? (v.qnbHatasi instanceof Error ? v.qnbHatasi.message : String(v.qnbHatasi)) : null;
      setState({
        key,
        loading: false,
        gelen: v.gelenOk ? v.gelen : (kGelen?.data.faturalar ?? []),
        giden: v.gidenOk ? v.giden : (kGiden?.data.faturalar ?? []),
        fisler,
        onceki,
        uyarilar: v.uyarilar,
        error: null,
        qnb: mesaj ? { durum: "hata", at: kayitliAt, mesaj } : null,
      });
      if (force) {
        if (mesaj) toast.warning("e-Faturalar güncellenemedi.");
        else toast.success("KDV verileri güncellendi.");
      }
    } catch (err) {
      if (iptal()) return;
      const msg = err instanceof Error ? err.message : "KDV verileri yüklenemedi.";
      toast.danger(msg);
      setState({ key, loading: false, gelen: [], giden: [], fisler: [], onceki: ONCEKI_YOK, uyarilar: [], error: msg, qnb: null });
    }
  }, [activeKey, monthInfo.baslangic, offset]);

  // Dönem verilerini çek: önce fişler + tarayıcıda saklı e-Fatura sonucu (anında), sonra güncel QNB
  useEffect(() => {
    let cancelled = false;
    // Yükleme her zaman eşzamansız başlar (ilk setState bir await'ten sonra gelir)
    void Promise.resolve().then(() => yukleKdv(false, () => cancelled));
    return () => {
      cancelled = true;
    };
  }, [yukleKdv]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const key = activeKey;
      setYenileme((n) => n + 1);
      await yukleKdv(true, () => activeKeyRef.current !== key);
    } finally {
      setRefreshing(false);
    }
  };

  // Gelen faturaların faaliyet işaretleri (yalnızca bilgi; bakılmamış faturalar arka planda kontrol edilir)
  const isaret = useFaturaIsaretleri();
  useEffect(() => {
    if (state.gelen.length) void faturaIsaretDeposu.yukle(state.gelen, !state.qnb);
  }, [state.gelen, state.qnb, isaret.surum]);
  const faturaNotu = state.key === activeKey ? faturaIsaretNotu(state.gelen, isaret.isaretler) : null;

  // Önceki dönemden devreden KDV: son beyannamedeki tutardan başlar, aradaki aylar hesaplanarak bulunur
  const { extras, reload: reloadExtras } = useUserExtras();
  // Olağan dışı faturalar telefondaki seçime göre hariç tutulur: iki yerde aynı KDV görünür
  const haricKaydi = extras?.haric ?? null;
  const haric = useMemo(() => haricKumesi(haricKaydi), [haricKaydi]);
  const [haricYaziliyor, setHaricYaziliyor] = useState(false);
  const haricDegistir = async (dahil: boolean) => {
    if (!haricKaydi) return;
    setHaricYaziliyor(true);
    try {
      await saveHaric({ ...haricKaydi, dahil });
      await reloadExtras();
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : "Kaydedilemedi.");
    } finally {
      setHaricYaziliyor(false);
    }
  };

  // KDV hesaplaması
  const sonucu = useMemo(() => {
    if (state.key !== activeKey) return null;
    return kdvAyAyrintisi(state.gelen, state.giden, state.fisler, haric, monthInfo.baslangic.slice(0, 7), undefined, state.onceki.gelen, state.onceki.giden);
  }, [state.key, activeKey, state.gelen, state.giden, state.fisler, state.onceki, monthInfo.baslangic, haric]);
  const kdv = sonucu?.ozet ?? null;
  const uyarilar = kdv ? kdvUyarilari(kdv, { eksikEslesmeAylari: state.onceki.eksikAylar, qnbUyarilari: state.uyarilar }) : [];
  const listeler = sonucu?.listeler;
  /** Bu aydaki, kullanıcının yine de saydırdığı olağan dışı faturalar */
  const dahilOlagandisi = haricKaydi?.dahil ? state.giden.filter((f) => haricKaydi.ettnler.includes(f.ettn.toLowerCase())).length : 0;

  const [devredenler, setDevredenler] = useState<Record<string, DevredenSonuc>>({});
  const [yenileme, setYenileme] = useState(0);
  const [duzenle, setDuzenle] = useState(false);
  const kayit = extras?.devreden ?? null;
  const hedefAy = monthInfo.baslangic.slice(0, 7);
  const devredenKey = `${hedefAy}|${kayit ? `${kayit.ay}:${kayit.tutar}` : ""}`;
  const kayitAy = kayit?.ay;
  const kayitTutar = kayit?.tutar;
  useEffect(() => {
    let iptal = false;
    const k = kayitAy !== undefined && kayitTutar !== undefined ? { ay: kayitAy, tutar: kayitTutar } : null;
    void devredenHesapla(k, hedefAy, (m) => ayKdvSonucu(m, haric)).then((d) => {
      if (!iptal) setDevredenler((s) => ({ ...s, [devredenKey]: d }));
    });
    return () => {
      iptal = true;
    };
  }, [devredenKey, hedefAy, kayitAy, kayitTutar, haric, yenileme]);
  const devreden = extras ? devredenler[devredenKey] : undefined;
  const sonuc = netSonuc(kdv?.sonuc ?? 0, devreden?.durum === "var" ? devreden.tutar : 0);

  const beyan = beyanDurumu(hedefAy, todayIso());
  const ayAdi = monthInfo.label.split(" ")[0] ?? "";
  const isOdenecek = sonuc > 0;
  const isDevreden = sonuc < 0;

  return (
    <div className="space-y-6">
      {/* Başlık ve Ay Seçici */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="KDV Durumu"
          description="Giden faturalarda hesaplanan KDV ile gelen faturalar ve fişlerden düşülebilir KDV karşılaştırması."
        />

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-lg border bg-surface px-2 py-1 shadow-xs">
            <Button
              type="button"
              variant="ghost"
              size="sm" isIconOnly
              onPress={() => setOffset((o) => o - 1)}
              aria-label="Önceki ay"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-28 text-center text-sm font-semibold">{monthInfo.label}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm" isIconOnly
              isDisabled={offset >= 0}
              onPress={() => setOffset((o) => o + 1)}
              aria-label="Sonraki ay"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onPress={handleRefresh}
            isDisabled={refreshing || loading}
            className="gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Yenile
          </Button>
        </div>
      </div>

      {!loading && state.key === activeKey && state.qnb ? (
        state.qnb.durum === "yukleniyor" ? (
          <Alert status="accent">
            <Alert.Indicator>
              <Spinner size="sm" />
            </Alert.Indicator>
            <Alert.Content>
              <Alert.Title>e-Faturalar QNB&apos;den güncelleniyor…</Alert.Title>
              <Alert.Description>
                {state.qnb.at
                  ? `Tutarlar ${saatEtiketi(state.qnb.at)} tarihli kayıtlı e-Fatura bilgileriyle gösteriliyor.`
                  : "İlk yükleme: tutarlar şimdilik yalnızca fişlerden; e-Faturalar gelince eklenir."}
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : (
          <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>e-Faturalar güncellenemedi</Alert.Title>
              <Alert.Description>
                {(state.qnb.mesaj ?? "Bilinmeyen hata").replace(/\.+$/, "")}.{" "}
                {state.qnb.at
                  ? `${saatEtiketi(state.qnb.at)} tarihli kayıtlı e-Fatura bilgileri gösteriliyor.`
                  : "KDV şimdilik yalnızca fişlerle hesaplandı; e-Fatura tutarları eksik."}{" "}
                &quot;Yenile&quot; ile tekrar deneyin.
              </Alert.Description>
            </Alert.Content>
          </Alert>
        )
      ) : null}

      {uyarilar.length ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{KDV_KESIN_DEGIL}</Alert.Title>
            <Alert.Description>{uyarilar.join(" ")}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      <div className={`flex items-center gap-1.5 text-sm ${beyan.yakin ? "font-medium text-warning" : "text-muted"}`}>
        <Clock className="size-4 shrink-0" />
        {beyan.metin}
      </div>

      {(listeler?.haric.length ?? 0) > 0 || dahilOlagandisi > 0 ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Olağan dışı yüksek tutarlı fatura</Alert.Title>
            <Alert.Description>
              {listeler?.haric.length ? haricNotu(listeler.haric.length) : `${dahilOlagandisi} olağan dışı fatura isteğinizle hesaba katıldı.`} Seçiminiz telefonda da geçerlidir.
            </Alert.Description>
          </Alert.Content>
          {listeler?.haric.length ? (
            <Button size="sm" variant="secondary" onPress={() => setListe(faturaListesi("Olağan Dışı Faturalar", listeler.haric, "giden", SAYILMAYAN.haric))}>
              Göster
            </Button>
          ) : null}
          <Button size="sm" variant="secondary" isDisabled={haricYaziliyor} onPress={() => void haricDegistir(!haricKaydi?.dahil)}>
            {haricKaydi?.dahil ? "Hariç tut" : "Yine de say"}
          </Button>
        </Alert>
      ) : null}

      {/* Ana Net KDV Sonuç Kartı */}
      <Card
        className={
          loading
            ? ""
            : isOdenecek
              ? "border-amber-500/40 bg-amber-500/5 dark:bg-amber-500/10"
              : isDevreden
                ? "border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-500/10"
                : "border-default"
        }
      >
        <Card.Header>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted">
              <Calculator className="size-4" />
              {monthInfo.label} KDV Özeti
            </div>
            {!loading && kdv && (
              <Chip size="sm" color={isOdenecek ? "danger" : "default"} variant={isOdenecek || isDevreden ? "soft" : "secondary"}>
                {isOdenecek ? "Tahmini Ödenecek KDV" : isDevreden ? "Sonraki Aya Devreden KDV" : "Sıfır Fark"}
              </Chip>
            )}
          </div>
          <Card.Title className="text-3xl tabular-nums">
            {loading ? (
              <Skeleton className="h-9 w-48" />
            ) : kdv ? (
              `${formatTL(Math.abs(sonuc))}`
            ) : (
              "—"
            )}
          </Card.Title>
          <Card.Description>
            {loading ? (
              <Skeleton className="h-4 w-72" />
            ) : isOdenecek ? (
              "Kestiğiniz faturalardaki KDV, indirilecek ve devreden KDV'den fazla olduğu için bu tutarın devlete ödenmesi beklenir."
            ) : isDevreden ? (
              "İndirilecek ve devreden KDV, hesaplanan KDV'den fazla olduğu için kalan tutar bir sonraki aya devreder."
            ) : (
              "Hesaplanan ve indirilecek KDV tutarları birbirine eşittir."
            )}
          </Card.Description>
        </Card.Header>
      </Card>

      {/* Önceki dönemden devreden KDV (kurulum yapılmadıysa gösterilmez) */}
      {extras ? (
        <Card>
          <Card.Header>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Card.Title>Önceki Dönemden Devreden KDV</Card.Title>
              <Button size="sm" variant="outline" className="gap-1.5" onPress={() => setDuzenle(true)}>
                <Pencil className="size-3.5" />
                {kayit ? `${ayAdiYil(kayit.ay)} beyannamesi: ${formatTL(kayit.tutar)}` : "Devreden KDV Ekle"}
              </Button>
            </div>
            <Card.Description>{devreden ? devredenNotu(devreden) : "Devreden KDV hesaplanıyor…"}</Card.Description>
          </Card.Header>
          {devreden?.durum === "var" && kdv && !loading ? (
            <Card.Content className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Bu ayın farkı (hesaplanan − indirilecek):</span>
                <span className="tabular-nums">{formatTL(kdv.sonuc)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Önceki dönemden devreden:</span>
                <span className="tabular-nums">{devreden.tutar > 0 ? `−${formatTL(devreden.tutar)}` : formatTL(0)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 font-semibold">
                <span>{isDevreden ? "Sonraki aya devreden:" : "Tahmini ödenecek:"}</span>
                <span className="tabular-nums">{formatTL(Math.abs(sonuc))}</span>
              </div>
            </Card.Content>
          ) : null}
        </Card>
      ) : null}
      {liste ? <KdvListeDialog liste={liste} onClose={() => setListe(null)} /> : null}
      {duzenle ? <DevredenDialog kayit={kayit} onClose={() => setDuzenle(false)} onSaved={reloadExtras} /> : null}

      {/* İki Sütunlu Ayrıntı: Kestiğim KDV vs Düşülebilir KDV */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Sol Sütun: Kestiğim Faturalar (Hesaplanan KDV) */}
        <Card>
          <Card.Header>
            <div className="flex items-center justify-between">
              <Card.Title>1. Kestiğim Faturalar (Hesaplanan)</Card.Title>
              <TrendingUp className="size-4 text-amber-500" />
            </div>
            <Card.Description>Giden satış faturalarından doğan KDV yükümlülüğü</Card.Description>
          </Card.Header>
          <Card.Content className="space-y-4">
            <div className="space-y-2 rounded-lg border bg-default/20 p-4 text-sm font-sans">
              <div className="flex justify-between">
                <ListeAc ad={`Faturada Yazan KDV (${kdv?.kestigim.adet ?? 0})`} onPress={listeler?.satis.length ? () => setListe(faturaListesi("Kestiğim Faturalar", listeler.satis, "giden")) : undefined} />
                <span className="font-medium tabular-nums">
                  {loading ? <Skeleton className="h-4 w-20" /> : `${formatTL(kdv?.kestigim.faturada ?? 0)}`}
                </span>
              </div>
              {(kdv?.kestigim.tevkifat ?? 0) > 0 && (
                <div className="flex justify-between text-muted">
                  <span>Tevkifat Kesintisi (Alıcı öder):</span>
                  <span className="tabular-nums">
                    -{formatTL(kdv?.kestigim.tevkifat ?? 0)}
                  </span>
                </div>
              )}
              <div className="border-t pt-2 flex justify-between font-semibold">
                <span>Beyan Edilecek KDV:</span>
                <span className="tabular-nums text-foreground">
                  {loading ? <Skeleton className="h-4 w-24" /> : `${formatTL(kdv?.kestigim.beyan ?? 0)}`}
                </span>
              </div>
            </div>

            <div className="text-xs text-muted">
              Toplam <span className="font-semibold text-foreground">{kdv?.kestigim.adet ?? 0}</span> adet giden satış faturası dahil edildi.
            </div>
          </Card.Content>
        </Card>

        {/* Sağ Sütun: Düşülebilir KDV (İndirilecek) */}
        <Card>
          <Card.Header>
            <div className="flex items-center justify-between">
              <Card.Title>2. Düşülebilir KDV (İndirilecek)</Card.Title>
              <TrendingDown className="size-4 text-emerald-500" />
            </div>
            <Card.Description>Alış faturaları ve taranan POS fişlerinden düşülecek KDV</Card.Description>
          </Card.Header>
          <Card.Content className="space-y-4">
            <div className="space-y-2 rounded-lg border bg-default/20 p-4 text-sm font-sans">
              <div className="flex justify-between">
                <ListeAc
                  ikon={<FileSpreadsheet className="size-3.5" />}
                  ad={`Gelen e-Faturalar (${kdv?.gelenEfatura.adet ?? 0})`}
                  onPress={listeler?.gelen.length ? () => setListe(faturaListesi("Gelen e-Faturalar", listeler.gelen, "gelen")) : undefined}
                />
                <span className="font-medium tabular-nums">
                  {loading ? <Skeleton className="h-4 w-20" /> : `${formatTL(kdv?.gelenEfatura.kdv ?? 0)}`}
                </span>
              </div>

              {/* Taranan POS Fişleri (Bu ayın fişleri) */}
              <div className="flex justify-between">
                <ListeAc
                  ikon={<Receipt className="size-3.5" />}
                  ad={`${(kdv?.fis.devredenler?.length ?? 0) > 0 ? `${ayAdi} Fişleri` : "Taranan POS Fişleri"} (${kdv?.fis.buAyAdet ?? kdv?.fis.adet ?? 0})`}
                  onPress={listeler?.fisler[hedefAy]?.length ? () => setListe(sayilanFisler(`${ayAdi} Fişleri`, listeler.fisler[hedefAy])) : undefined}
                />
                <span className="font-medium tabular-nums">
                  {loading ? <Skeleton className="h-4 w-20" /> : `${formatTL(kdv?.fis.buAyKdv ?? kdv?.fis.kdv ?? 0)}`}
                </span>
              </div>

              {/* Daha eski tarihli olup bu dönemde indirilen fişler */}
              {kdv?.fis.devredenler?.map((d) => (
                <div key={d.ay} className="flex justify-between text-muted">
                  <ListeAc
                    ikon={<Clock className="size-3.5 text-amber-500" />}
                    ad={`${d.etiket} (${d.adet})`}
                    onPress={() => setListe(sayilanFisler(d.etiket, listeler?.fisler[d.ay]))}
                  />
                  <span className="font-medium tabular-nums text-foreground">
                    {formatTL(d.kdv)}
                  </span>
                </div>
              ))}

              {(kdv?.iade.adet ?? 0) > 0 && (
                <div className="flex justify-between text-danger">
                  <ListeAc ad={`Kestiğim İadeler (${kdv?.iade.adet} adet)`} onPress={() => setListe(faturaListesi("İade Ettiğim Alışlar", listeler?.iade ?? [], "giden"))} />
                  <span className="tabular-nums">
                    -{formatTL(kdv?.iade.kdv ?? 0)}
                  </span>
                </div>
              )}

              {kdv?.dahilDegil ? (
                <div className="flex justify-between text-muted">
                  <ListeAc
                    ad={`Faturası olup indirmedikleriniz (${kdv.dahilDegil.adet})`}
                    onPress={() => setListe(fisListesi("Faturası Olup İndirmedikleriniz", listeler?.dahilDegil, SAYILMAYAN.dahilDegil))}
                  />
                  <span className="tabular-nums">{formatTL(-kdv.dahilDegil.kdv)}</span>
                </div>
              ) : null}

              <div className="border-t pt-2 flex justify-between font-semibold">
                <span>Toplam Düşülebilir KDV:</span>
                <span className="tabular-nums text-foreground">
                  {loading ? <Skeleton className="h-4 w-24" /> : `${formatTL(kdv?.dusulebilir ?? 0)}`}
                </span>
              </div>
            </div>

            {kdv?.fis.suresiGecen ? (
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <Clock className="size-3.5 shrink-0 text-amber-500" />
                <span>
                  {kdv.fis.suresiGecen.adet} fişin KDV&apos;si ({formatTL(kdv.fis.suresiGecen.kdv)}) sayılmadı: indirim süresi fişin
                  yılını izleyen yılın sonunda doluyor.
                </span>
              </div>
            ) : null}

            {kdv && [...isaretNotlari(kdv.fis), faturaNotu].filter((n): n is string => !!n).map((not) => (
              <div key={not} className="flex items-center gap-1.5 text-xs text-muted">
                <Flag className="size-3.5 shrink-0 text-amber-500" />
                <span>{not}</span>
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              {listeler?.eslesen.length ? (
                <Button size="sm" variant="tertiary" onPress={() => setListe(fisListesi("e-Faturası Olan Fişler", listeler.eslesen, SAYILMAYAN.eslesen))}>
                  e-Faturası olan fişler ({listeler.eslesen.length})
                </Button>
              ) : null}
              {listeler?.suresiGecen.length ? (
                <Button size="sm" variant="tertiary" onPress={() => setListe(fisListesi("Süresi Dolan Fişler", listeler.suresiGecen, SAYILMAYAN.suresiGecen))}>
                  Süresi dolan fişler ({listeler.suresiGecen.length})
                </Button>
              ) : null}
              {listeler?.kdvDisi.length ? (
                <Button size="sm" variant="tertiary" onPress={() => setListe(fisListesi("KDV'ye Dahil Olmayanlar", listeler.kdvDisi, SAYILMAYAN.kdvDisi))}>
                  KDV&apos;ye dahil etmedikleriniz ({listeler.kdvDisi.length})
                </Button>
              ) : null}
            </div>

            {(kdv?.fis.eslesen ?? 0) > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <Info className="size-3.5 text-accent shrink-0" />
                <span>
                  {kdv?.fis.eslesen} adet fiş gelen e-Faturayla mükerrer olmaması için otomatik hariç tutuldu.
                </span>
              </div>
            )}
          </Card.Content>
        </Card>
      </div>

      {/* Hesaplama Açıklaması */}
      <Card>
        <Card.Content className="space-y-2 text-xs text-muted">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <Info className="size-4 text-accent" />
            KDV Hesabı Nasıl Yapılır?
          </div>
          <p>
            Hesaplanan KDV (Beyan) ile İndirilecek KDV (Gelen faturalar + Fişler − İadeler) arasındaki fark alınır.
            Muhasebeciye bir ay içinde gönderilen fişler bir önceki ayın KDV&apos;sinden düşer (Kasım&apos;da gönderilen → Ekim).
            Henüz gönderilmemiş fişler de bu ay gönderilecekleri varsayılarak bir önceki ayda gösterilir; bu ay tarihli fişler ise kendi ayında kalır.
            Daha eski tarihli fişler kendi ayının adıyla ayrıca listelenir. Son beyannamenizden devreden KDV varsa sonuçtan düşülür.
            Bilgi amaçlıdır; beyanname için muhasebecinize danışın.
          </p>
        </Card.Content>
      </Card>
    </div>
  );
}

function saatEtiketi(at: number): string {
  const d = new Date(at);
  const saat = d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  return new Date().toDateString() === d.toDateString()
    ? `bugün ${saat}`
    : `${d.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })} ${saat}`;
}

/** Tutar satırının adı; listesi varsa tıklanınca o tutarı oluşturan kayıtları açar */
function ListeAc({ ad, ikon, onPress }: { ad: string; ikon?: React.ReactNode; onPress?: () => void }) {
  return (
    <span className="flex items-center gap-1.5 text-muted">
      {ikon}
      {onPress ? <Link onPress={onPress}>{ad}</Link> : <span>{ad}</span>}
    </span>
  );
}
