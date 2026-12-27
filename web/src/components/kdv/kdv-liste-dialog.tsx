"use client";

import { Chip, Modal, Table } from "@heroui/react";
import { formatTL, isoToTrDate } from "@shared/lib/format";
import { type KdvListe, listeKdv } from "@shared/lib/kdvListe";
import { useRouter } from "next/navigation";

/** KDV ekranında tıklanan tutarı oluşturan fişler ya da faturalar */
export function KdvListeDialog({ liste, onClose }: { liste: KdvListe; onClose: () => void }) {
  const router = useRouter();
  const satirlar = [
    ...liste.fisler.map((r) => ({
      id: r.id,
      ad: r.firma_adi,
      tarih: r.tarih,
      belgeNo: r.fis_no ?? "—",
      kdv: listeKdv(liste, r),
      tutar: r.toplam_tutar,
      ac: () => router.push(`/fisler/detay/?id=${encodeURIComponent(r.id)}`),
    })),
    ...liste.faturalar.map((f) => ({
      id: f.ettn || f.belgeNo,
      ad: f.unvan,
      tarih: f.tarih,
      belgeNo: f.belgeNo,
      kdv: f.kdv,
      tutar: f.tutar,
      ac: undefined,
    })),
  ];
  return (
    <Modal.Backdrop isOpen onOpenChange={(o) => !o && onClose()}>
      <Modal.Container scroll="inside">
        <Modal.Dialog className="sm:max-w-3xl">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>
              {liste.baslik} <Chip size="sm" variant="secondary">{satirlar.length}</Chip>
            </Modal.Heading>
            {liste.aciklama ? <p className="text-sm text-muted">{liste.aciklama}</p> : null}
          </Modal.Header>
          <Modal.Body>
            <Table>
              <Table.ScrollContainer>
                <Table.Content aria-label={liste.baslik} className="min-w-[560px]" onRowAction={(k) => satirlar.find((s) => s.id === k)?.ac?.()}>
                  <Table.Header>
                    <Table.Column isRowHeader>Firma</Table.Column>
                    <Table.Column>Tarih</Table.Column>
                    <Table.Column>Belge No</Table.Column>
                    <Table.Column className="text-right">KDV</Table.Column>
                    <Table.Column className="text-right">Tutar</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {satirlar.map((s) => (
                      <Table.Row key={s.id} id={s.id}>
                        <Table.Cell>{s.ad}</Table.Cell>
                        <Table.Cell className="whitespace-nowrap tabular-nums">{isoToTrDate(s.tarih)}</Table.Cell>
                        <Table.Cell>{s.belgeNo}</Table.Cell>
                        <Table.Cell className="text-right whitespace-nowrap tabular-nums">{typeof s.kdv === "number" ? formatTL(s.kdv) : "—"}</Table.Cell>
                        <Table.Cell className="text-right whitespace-nowrap tabular-nums">{formatTL(s.tutar)}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          </Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
