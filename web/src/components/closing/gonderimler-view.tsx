"use client";

import { Alert, Button, Card, Skeleton, Table } from "@heroui/react";
import { buttonVariants } from "@heroui/styles";
import { ayAdiYil } from "@shared/lib/devredenKdv";
import { formatTL, isoToTrDate } from "@shared/lib/format";
import { type AyGonderimi, GONDERIM_YOK, gonderimBasligi, gonderimler, gonderimOzetMetni, kdvDonemiMetni } from "@shared/lib/gonderimler";
import { ArrowLeft, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CategoryBadge } from "@/components/category-badge";
import { Adresli } from "@/components/layout/adresli";
import { PageHeader } from "@/components/layout/page-header";
import { useFisler } from "@/hooks/use-giderler";
import { SendDialog } from "./send-dialog";

/** Muhasebeciye yapılan gönderimler, ay ay; `?ay=2026-11` o ayın fişlerini açar */
export function GonderimlerView() {
  return <Adresli>{(p) => <Icerik ay={p("ay")} />}</Adresli>;
}

function Icerik({ ay }: { ay?: string }) {
  const { fisler, hata, yenile } = useFisler();
  const [gonder, setGonder] = useState(false);
  const liste = useMemo(() => (fisler ? gonderimler(fisler) : null), [fisler]);
  const secilen = ay ? liste?.find((g) => g.ay === ay) : undefined;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {ay ? (
          <div className="flex items-center gap-3">
            <Link href="/gonderimler/" aria-label="Geri" className={buttonVariants({ variant: "outline", size: "sm", isIconOnly: true })}>
              <ArrowLeft className="size-4" />
            </Link>
            <PageHeader title={gonderimBasligi(ay)} description={secilen ? `${gonderimOzetMetni(secilen.ozet)} · ${kdvDonemiMetni(secilen)}` : undefined} />
          </div>
        ) : (
          <>
            <PageHeader title="Gönderimler" description="Muhasebeciye gönderilen fişler, gönderildikleri aya göre." />
            <Button size="sm" onPress={() => setGonder(true)}>
              <Send className="size-4" /> Muhasebeciye Gönder
            </Button>
          </>
        )}
      </div>
      {hata ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{hata}</Alert.Title>
          </Alert.Content>
        </Alert>
      ) : !liste ? (
        <Skeleton className="h-64 w-full" />
      ) : ay ? (
        secilen ? (
          <FisTablosu g={secilen} />
        ) : (
          <Bos metin="Bu ay gönderildi olarak işaretli fiş yok." />
        )
      ) : liste.length ? (
        <AyTablosu liste={liste} />
      ) : (
        <Bos metin={GONDERIM_YOK} />
      )}
      {gonder ? <SendDialog onClose={() => setGonder(false)} onSent={yenile} /> : null}
    </div>
  );
}

const Bos = ({ metin }: { metin: string }) => (
  <Card>
    <Card.Content className="py-12 text-center text-sm text-muted">{metin}</Card.Content>
  </Card>
);

function AyTablosu({ liste }: { liste: AyGonderimi[] }) {
  const router = useRouter();
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Gönderimler" className="min-w-[640px]" onRowAction={(k) => router.push(`/gonderimler/?ay=${k}`)}>
          <Table.Header>
            <Table.Column isRowHeader>Gönderim</Table.Column>
            <Table.Column>KDV Dönemi</Table.Column>
            <Table.Column className="text-right">Fiş</Table.Column>
            <Table.Column className="text-right">KDV</Table.Column>
            <Table.Column className="text-right">Toplam</Table.Column>
          </Table.Header>
          <Table.Body>
            {liste.map((g) => (
              <Table.Row key={g.ay} id={g.ay}>
                <Table.Cell>
                  <div className="font-medium">{g.baslik}</div>
                  <div className="text-sm text-muted">{g.gunler.map((x) => x.baslik).join(", ")}</div>
                </Table.Cell>
                <Table.Cell>{g.kdvAylari.map(ayAdiYil).join(", ")}</Table.Cell>
                <Table.Cell className="text-right tabular-nums">{g.ozet.adet}</Table.Cell>
                <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(g.ozet.kdv)}</Table.Cell>
                <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(g.ozet.toplam)}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}

function FisTablosu({ g }: { g: AyGonderimi }) {
  const router = useRouter();
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label={g.baslik} className="min-w-[760px]" onRowAction={(k) => router.push(`/fisler/detay/?id=${encodeURIComponent(String(k))}`)}>
          <Table.Header>
            <Table.Column isRowHeader>Firma</Table.Column>
            <Table.Column>Fiş Tarihi</Table.Column>
            <Table.Column>Fiş No</Table.Column>
            <Table.Column>Kategori</Table.Column>
            <Table.Column>Gönderildiği Gün</Table.Column>
            <Table.Column className="text-right">KDV</Table.Column>
            <Table.Column className="text-right">Tutar</Table.Column>
          </Table.Header>
          <Table.Body>
            {g.gunler.flatMap((x) =>
              x.fisler.map((r) => (
                <Table.Row key={r.id} id={r.id}>
                  <Table.Cell>{r.firma_adi}</Table.Cell>
                  <Table.Cell className="whitespace-nowrap tabular-nums">{isoToTrDate(r.tarih)}</Table.Cell>
                  <Table.Cell>{r.fis_no ?? "—"}</Table.Cell>
                  <Table.Cell>
                    <CategoryBadge category={r.kategori} />
                  </Table.Cell>
                  <Table.Cell className="whitespace-nowrap tabular-nums">{x.baslik}</Table.Cell>
                  <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(r.toplam_kdv)}</Table.Cell>
                  <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(r.toplam_tutar)}</Table.Cell>
                </Table.Row>
              )),
            )}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
