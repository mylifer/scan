"use client";

import { Alert, Button, Checkbox, Modal, toast } from "@heroui/react";
import { type KontrolMaddesi, sorunDegilAciklamasi, sorunDegilYaz } from "@shared/lib/kontrol";
import { useState } from "react";
import { isaretleReceipts } from "@/lib/receipts";

/** Veri kontrolü uyarılarını "sorun değil" diye kapatır; hangileri olduğu seçilir, karar geri alınabilir */
export function SorunDegilDialog({ maddeler, onClose, onDone }: { maddeler: KontrolMaddesi[]; onClose: () => void; onDone: () => void }) {
  const [haric, setHaric] = useState<ReadonlySet<string>>(new Set());
  const [yaziyor, setYaziyor] = useState(false);
  const secilen = maddeler.filter((m) => !haric.has(m.anahtar));

  const geriAl = async () => {
    try {
      await sorunDegilYaz(secilen, isaretleReceipts, false);
      onDone();
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : "Geri alınamadı.");
    }
  };
  const kaydet = async () => {
    setYaziyor(true);
    try {
      await sorunDegilYaz(secilen, isaretleReceipts);
      toast.success(`${secilen.length} uyarı kapatıldı`, { actionProps: { children: "Geri Al", onPress: () => void geriAl() } });
      onDone();
      onClose();
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : "Kaydedilemedi.");
      onDone();
      setYaziyor(false);
    }
  };

  return (
    <Modal.Backdrop isOpen onOpenChange={(o) => !o && onClose()}>
      <Modal.Container scroll="inside">
        <Modal.Dialog className="sm:max-w-lg">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>Sorun değil mi?</Modal.Heading>
            <p className="text-sm text-muted">Gerçekten hatalı olanların seçimini kaldırın.</p>
          </Modal.Header>
          <Modal.Body className="flex flex-col gap-4">
            {maddeler.map((m) => (
              <Checkbox
                key={m.anahtar}
                variant="secondary"
                isSelected={!haric.has(m.anahtar)}
                onChange={(acik) =>
                  setHaric((s) => {
                    const y = new Set(s);
                    if (acik) y.delete(m.anahtar);
                    else y.add(m.anahtar);
                    return y;
                  })
                }
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  <span className="text-sm tabular-nums">{m.baslik}</span>
                </Checkbox.Content>
              </Checkbox>
            ))}
            {secilen.length ? (
              <Alert status={secilen.some((m) => m.tur === "mukerrer") ? "warning" : "default"}>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description>{sorunDegilAciklamasi(secilen)}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : null}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" onPress={onClose}>
              Vazgeç
            </Button>
            <Button isDisabled={!secilen.length || yaziyor} onPress={() => void kaydet()}>
              Uyarıyı Kapat ({secilen.length})
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
