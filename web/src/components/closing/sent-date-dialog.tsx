"use client";

import { parseDate } from "@internationalized/date";
import { Alert, Button, Calendar, Modal } from "@heroui/react";
import { gonderimAni, gonderimGunu, gonderimGunuBilgisi, gonderimGunuHatasi } from "@shared/lib/gonderim";
import { todayIso } from "@shared/lib/taxCalendar";
import type { ReceiptRecord } from "@shared/types/receipt";
import { useState } from "react";
import { I18nProvider } from "react-aria-components";

/** Muhasebeciye gönderim günü: varsayılan bugün; geç işaretlenen fişlerde gerçek gün seçilir */
export function SentDateDialog({
  fisler,
  onClose,
  onSelect,
}: {
  fisler: Pick<ReceiptRecord, "tarih" | "muhasebe_gonderildi_at">[];
  onClose: () => void;
  onSelect: (at: string) => void;
}) {
  const bugun = todayIso();
  const [gun, setGun] = useState(() => gonderimGunu(fisler, bugun));
  const hata = gonderimGunuHatasi(gun, fisler, bugun);
  return (
    <Modal.Backdrop isOpen onOpenChange={(a) => !a && onClose()}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-md">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>Gönderim Günü</Modal.Heading>
            <p className="text-sm text-muted">{fisler.length} fişi muhasebeciye hangi gün gönderdiniz?</p>
          </Modal.Header>
          <Modal.Body className="flex flex-col items-center gap-4">
            <I18nProvider locale="tr-TR">
              <Calendar aria-label="Gönderim günü" value={parseDate(gun)} maxValue={parseDate(bugun)} onChange={(d) => setGun(d.toString())}>
                <Calendar.Header>
                  <Calendar.Heading />
                  <Calendar.NavButton slot="previous" />
                  <Calendar.NavButton slot="next" />
                </Calendar.Header>
                <Calendar.Grid>
                  <Calendar.GridHeader>{(d) => <Calendar.HeaderCell>{d}</Calendar.HeaderCell>}</Calendar.GridHeader>
                  <Calendar.GridBody>{(d) => <Calendar.Cell date={d} />}</Calendar.GridBody>
                </Calendar.Grid>
              </Calendar>
            </I18nProvider>
            <Alert status={hata ? "danger" : "default"}>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>{hata ?? gonderimGunuBilgisi(gun, fisler)}</Alert.Description>
              </Alert.Content>
            </Alert>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" onPress={onClose}>
              Vazgeç
            </Button>
            <Button isDisabled={!!hata} onPress={() => onSelect(gonderimAni(gun))}>
              Bu Günle İşaretle
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
