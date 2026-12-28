"use client";

import { Alert, Button, Chip, Skeleton, Table } from "@heroui/react";
import { ayKapanisi, KAPANIS_LISTE_ADI, type KapanisIsi } from "@shared/lib/ayKapanisi";
import { beyanDonemi, beyanDurumu } from "@shared/lib/beyan";
import { ayAdiYil } from "@shared/lib/devredenKdv";
import { haricKumesi } from "@shared/lib/haricFaturalar";
import { ayEkle } from "@shared/lib/kdvAy";
import type { KdvDonemi } from "@shared/lib/kdvDonemi";
import { kontrolMaddeleri, type KontrolMaddesi } from "@shared/lib/kontrol";
import { fisListesi, type KdvListe } from "@shared/lib/kdvListe";
import { todayIso } from "@shared/lib/taxCalendar";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { KdvListeDialog } from "@/components/kdv/kdv-liste-dialog";
import { DonemSecici } from "@/components/layout/donem-secici";
import { PageHeader } from "@/components/layout/page-header";
import { taslakSayisi } from "@/lib/drafts";
import { kdvDonemiYukle } from "@/lib/kdv-donemi";
import { useUserExtras } from "@/lib/user-extras";
import { SendDialog } from "./send-dialog";
import { SorunDegilDialog } from "./sorun-degil-dialog";

const EYLEM: Record<KapanisIsi["anahtar"], string> = {
  taslak: "Taslakları Aç",
  mukerrer: "Fişleri Gör",
  tutar: "Fişleri Gör",
  vkn: "Fişleri Gör",
  gonderilmemis: "Gönder",
  efatura: "Yeniden Dene",
  devreden: "KDV Hesabına Git",
};

/** Ay kapanışı: beyannameden önce tamamlanacak işler tek listede */
export function ClosingView() {
  const router = useRouter();
  const bugun = todayIso();
  const buAy = bugun.slice(0, 7);
  const [ay, setAy] = useState(() => beyanDonemi(bugun));
  const [tur, setTur] = useState(0);
  const [d, setD] = useState<{ ay: string; donem: KdvDonemi | null; taslak: number | null; hata: string | null } | null>(null);
  const [liste, setListe] = useState<KdvListe | null>(null);
  const [gonder, setGonder] = useState(false);
  const [kapat, setKapat] = useState<KontrolMaddesi[] | null>(null);
  const { extras } = useUserExtras();

  useEffect(() => {
    let iptal = false;
    Promise.all([kdvDonemiYukle(ay), taslakSayisi()]).then(
      ([donem, taslak]) => !iptal && setD({ ay, donem, taslak, hata: null }),
      (e: unknown) => !iptal && setD({ ay, donem: null, taslak: null, hata: e instanceof Error ? e.message : "Bilgiler alınamadı." }),
    );
    return () => {
      iptal = true;
    };
  }, [ay, tur]);

  const v = d?.ay === ay ? d : null;
  const sonuc = useMemo(
    () => (v?.donem ? ayKapanisi({ ...v.donem, taslak: v.taslak, devredenVar: extras ? !!extras.devreden : null, haric: haricKumesi(extras?.haric), simdikiAy: buAy }) : null),
    [v, extras, buAy],
  );
  const beyan = beyanDurumu(ay, bugun);

  function ac(is: KapanisIsi) {
    if (is.anahtar === "taslak") router.push("/fisler/yeni/?taslak=1");
    else if (is.anahtar === "gonderilmemis") setGonder(true);
    else if (is.anahtar === "devreden") router.push("/kdv/");
    else if (is.anahtar === "efatura") setTur((t) => t + 1);
    else setListe(fisListesi(KAPANIS_LISTE_ADI[is.anahtar] ?? is.baslik, is.fisler, is.aciklama));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader title="Ay Kapanışı" description="KDV beyannamesinden önce tamamlanacak işler." />
        <div className="flex flex-wrap items-center gap-3">
          <DonemSecici baslik={ayAdiYil(ay)} geri={() => setAy((a) => ayEkle(a, -1))} ileri={ay < buAy ? () => setAy((a) => ayEkle(a, 1)) : undefined} />
          <Button size="sm" onPress={() => setGonder(true)}>
            <Send className="size-4" /> Muhasebeciye Gönder
          </Button>
        </div>
      </div>

      <Alert status={v?.hata ? "danger" : beyan.yakin ? "warning" : "default"}>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{v?.hata ?? (sonuc ? (sonuc.kalan ? `${sonuc.kalan} iş kaldı` : "Her şey tamam") : "Kontrol ediliyor…")}</Alert.Title>
          <Alert.Description>{beyan.metin}</Alert.Description>
        </Alert.Content>
      </Alert>

      {!sonuc && !v?.hata ? <Skeleton className="h-64 w-full" /> : null}
      {sonuc ? (
        <Table>
          <Table.ScrollContainer>
            <Table.Content aria-label="Ay kapanışı işleri" className="min-w-[560px]">
              <Table.Header>
                <Table.Column isRowHeader>İş</Table.Column>
                <Table.Column>Durum</Table.Column>
                <Table.Column className="text-right">İşlem</Table.Column>
              </Table.Header>
              <Table.Body>
                {sonuc.isler.map((is) => (
                  <Table.Row key={is.anahtar} id={is.anahtar}>
                    <Table.Cell>
                      <div className="font-medium">{is.baslik}</div>
                      {is.aciklama ? <div className="text-sm text-muted">{is.aciklama}</div> : null}
                    </Table.Cell>
                    <Table.Cell>
                      {is.durum === "bilgi" ? (
                        <Chip size="sm" variant="secondary">
                          Bilgi
                        </Chip>
                      ) : (
                        <Chip size="sm" variant="soft" color={is.durum === "tamam" ? "success" : "warning"}>
                          {is.durum === "tamam" ? "Tamam" : "Yapılacak"}
                        </Chip>
                      )}
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      {is.durum === "tamam" ? null : (
                        <div className="flex justify-end gap-2">
                          {is.anahtar === "mukerrer" || is.anahtar === "vkn" ? (
                            <Button size="sm" variant="ghost" onPress={() => setKapat(kontrolMaddeleri(is.fisler).filter((m) => m.tur === is.anahtar))}>
                              Sorun Değil
                            </Button>
                          ) : null}
                          <Button size="sm" variant="secondary" onPress={() => ac(is)}>
                            {EYLEM[is.anahtar]}
                          </Button>
                        </div>
                      )}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      ) : null}
      <p className="text-sm text-muted">Liste yalnızca hatırlatmadır; hiçbir fişi kendiliğinden değiştirmez. Taslak sayısı bütün aylar içindir.</p>

      {liste ? <KdvListeDialog liste={liste} onClose={() => setListe(null)} /> : null}
      {kapat ? <SorunDegilDialog maddeler={kapat} onClose={() => setKapat(null)} onDone={() => setTur((t) => t + 1)} /> : null}
      {gonder ? <SendDialog onClose={() => setGonder(false)} onSent={() => setTur((t) => t + 1)} /> : null}
    </div>
  );
}
